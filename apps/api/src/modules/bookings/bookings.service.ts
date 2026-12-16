import { Injectable, StreamableFile } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  ALLOWED_DOCUMENT_FORMATS_LABEL,
  classAmountCents,
  MAX_PAYMENT_PROOF_BYTES,
  type RejectBookingInput,
  type BookingDto,
  type BookingListQuery,
  type CancelBookingInput,
  type Paginated,
} from '@estudioya/shared';
import {
  activeBookingWhere,
  overduePendingWhere,
  teacherSlotsLockKey,
} from '../../common/active-bookings';
import { ApiProblem, conflict, forbidden, notFound } from '../../common/api-problem';
import { expireOverdueBookings } from '../../common/expire-bookings';
import { detectFileType } from '../../common/file-type';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { SlotGenerationService } from '../availability/slot-generation.service';
import { AvatarUrls } from '../teachers/avatar-urls';
import { cancellationOutcome, paymentDueAtFor } from './booking-rules';
import { bookingSelect, toBookingDto, type BookingRow } from './booking.mapper';

const slotUnavailable = (detail: string) =>
  new ApiProblem(409, 'SLOT_UNAVAILABLE', 'El horario ya no está disponible', detail);
const bookingOverlap = (detail: string) =>
  new ApiProblem(409, 'BOOKING_OVERLAP', 'Ya tenés otra clase en ese horario', detail);

/**
 * Reservas. BE-04: crear, listar, ver y cancelar (BR-13). BE-08: "Ya transferí" con comprobante,
 * confirmación o rechazo del profesor y "Devolución hecha". Los jobs están en BookingJobsService.
 *
 * Vencimiento perezoso: una `PENDING_PAYMENT` con el plazo vencido (BR-06) deja de ocupar lugar en
 * el momento (`activeBookingWhere`) y se marca `EXPIRED` cuando una operación la toca.
 */
@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatars: AvatarUrls,
    private readonly slots: SlotGenerationService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Reserva un horario. En una transacción con el lock del profesor (el mismo que la sincronización
   * de horarios de BE-02) y el bloqueo de la fila del horario, como dice DATABASE.md.
   */
  async create(userId: string, slotId: string, now = new Date()): Promise<BookingDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, role: true },
    });
    if (!user || user.status !== 'ACTIVE') throw notFound();
    if (user.role === 'ADMIN') throw forbidden('Un administrador no puede reservar clases.');

    const target = await this.prisma.availabilitySlot.findUnique({
      where: { id: slotId },
      select: { teacherProfileId: true },
    });
    if (!target) throw notFound('El horario no existe.');

    let bookingId: string;
    try {
      bookingId = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${teacherSlotsLockKey(target.teacherProfileId)}))`;
          await tx.$executeRaw`SELECT id FROM availability_slots WHERE id = ${slotId}::uuid FOR UPDATE`;

          const slot = await tx.availabilitySlot.findUnique({
            where: { id: slotId },
            select: {
              status: true,
              startsAt: true,
              endsAt: true,
              priceCents: true,
              maxStudents: true,
              teacherProfileId: true,
              teacher: {
                select: {
                  userId: true,
                  status: true,
                  paymentAlias: true,
                  paymentHolderName: true,
                  user: { select: { status: true } },
                },
              },
            },
          });
          // La sincronización pudo haberlo borrado mientras esperábamos el lock.
          if (!slot)
            throw slotUnavailable('El profesor cambió su agenda y este horario ya no existe.');
          if (slot.teacher.userId === userId) throw conflict('No podés reservar tu propia clase.');
          if (slot.teacher.status !== 'APPROVED' || slot.teacher.user.status !== 'ACTIVE') {
            throw slotUnavailable('El profesor no está recibiendo reservas.');
          }
          if (!slot.teacher.paymentAlias || !slot.teacher.paymentHolderName) {
            throw slotUnavailable('El profesor todavía no puede recibir reservas.');
          }
          if (slot.status !== 'OPEN') throw slotUnavailable('El horario fue cancelado.');
          const paymentDueAt = paymentDueAtFor(now, slot.startsAt);
          if (!paymentDueAt) {
            throw slotUnavailable(
              'Faltan menos de 2 horas para la clase: ya no se puede reservar.',
            );
          }

          // Vencimiento perezoso: las pendientes vencidas del horario y del alumno ya no cuentan.
          const overdue = await tx.booking.findMany({
            where: { ...overduePendingWhere(now), OR: [{ slotId }, { studentId: userId }] },
            select: { id: true },
          });
          await expireOverdueBookings(
            tx,
            overdue.map((b) => b.id),
            now,
          );

          const already = await tx.booking.findFirst({
            where: {
              slotId,
              studentId: userId,
              status: { in: ['PENDING_PAYMENT', 'PAYMENT_REPORTED', 'CONFIRMED', 'COMPLETED'] },
            },
            select: { id: true },
          });
          if (already) throw conflict('Ya tenés una reserva para este horario.');

          const taken = await tx.booking.count({ where: { slotId, ...activeBookingWhere(now) } });
          if (taken >= slot.maxStudents) throw slotUnavailable('El horario ya no tiene lugar.');

          const overlap = await tx.booking.findFirst({
            where: {
              studentId: userId,
              ...activeBookingWhere(now),
              startsAt: { lt: slot.endsAt },
              endsAt: { gt: slot.startsAt },
            },
            select: { id: true },
          });
          if (overlap)
            throw bookingOverlap('Ya tenés otra clase reservada que se pisa con este horario.');

          const durationMinutes = Math.round(
            (slot.endsAt.getTime() - slot.startsAt.getTime()) / 60_000,
          );
          const booking = await tx.booking.create({
            data: {
              slotId,
              studentId: userId,
              status: 'PENDING_PAYMENT',
              startsAt: slot.startsAt,
              endsAt: slot.endsAt,
              amountCents: classAmountCents(slot.priceCents, durationMinutes),
              paymentDueAt,
            },
            select: { id: true },
          });
          await tx.outboxEvent.create({
            data: {
              routingKey: 'booking.created',
              payload: {
                bookingId: booking.id,
                slotId,
                studentId: userId,
                teacherProfileId: slot.teacherProfileId,
                paymentDueAt: paymentDueAt.toISOString(),
              },
            },
          });
          return booking.id;
        },
        { timeout: 15_000 },
      );
    } catch (error) {
      throw mapConstraintError(error);
    }
    return this.get(userId, bookingId, now);
  }

  async list(
    userId: string,
    query: BookingListQuery,
    now = new Date(),
  ): Promise<Paginated<BookingDto>> {
    let scope: Prisma.BookingWhereInput;
    if (query.role === 'teacher') {
      const profile = await this.prisma.teacherProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!profile) throw notFound('No tenés un perfil de profesor.');
      scope = { slot: { teacherProfileId: profile.id } };
    } else {
      scope = { studentId: userId };
    }
    const overdue = await this.prisma.booking.findMany({
      where: { AND: [scope, overduePendingWhere(now)] },
      select: { id: true },
    });
    await expireOverdueBookings(
      this.prisma,
      overdue.map((b) => b.id),
      now,
    );

    const where: Prisma.BookingWhereInput = {
      AND: [
        scope,
        query.status ? { status: query.status } : {},
        query.when === 'upcoming' ? { endsAt: { gt: now } } : {},
        query.when === 'past' ? { endsAt: { lte: now } } : {},
      ],
    };
    const orderBy: Prisma.BookingOrderByWithRelationInput[] =
      query.when === 'upcoming'
        ? [{ startsAt: 'asc' }, { id: 'asc' }]
        : [{ startsAt: 'desc' }, { id: 'asc' }];

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: bookingSelect,
      }),
    ]);
    const viewer = query.role === 'teacher' ? 'TEACHER' : 'STUDENT';
    return {
      data: rows.map((r) => toBookingDto(r, viewer, this.avatars, now)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  /** Detalle. Solo lo ven el alumno de la reserva y el profesor de la clase (si no, 404). */
  async get(userId: string, bookingId: string, now = new Date()): Promise<BookingDto> {
    await expireOverdueBookings(this.prisma, [bookingId], now);
    const { row, viewer } = await this.loadForViewer(userId, bookingId);
    return toBookingDto(row, viewer, this.avatars, now);
  }

  /** Cancela según BR-13: el alumno o el profesor, antes de que empiece la clase. */
  async cancel(
    userId: string,
    bookingId: string,
    input: CancelBookingInput,
    now = new Date(),
  ): Promise<BookingDto> {
    const current = await this.get(userId, bookingId, now); // también vence la pendiente si corresponde
    const by = current.viewerRole;
    const outcome = cancellationOutcome({
      status: current.status,
      startsAt: new Date(current.startsAt),
      now,
      by,
    });
    if (!outcome.allowed) throw conflict(outcome.reason);
    if (by === 'TEACHER' && !input.reason) {
      throw new ApiProblem(400, 'VALIDATION_ERROR', 'Solicitud inválida', undefined, [
        { field: 'reason', message: 'Contale al alumno por qué cancelás la clase' },
      ]);
    }

    await this.prisma.$transaction(async (tx) => {
      // Solo si nadie la cambió mientras tanto (por ejemplo, el profesor confirmó el pago en BE-08).
      const updated = await tx.booking.updateMany({
        where: { id: bookingId, status: current.status },
        data: {
          status: 'CANCELLED',
          cancelledBy: by,
          cancelledAt: now,
          cancelReason: input.reason ?? null,
          refundDue: outcome.refundDue,
        },
      });
      if (updated.count !== 1)
        throw conflict('La reserva cambió mientras la cancelabas. Volvé a intentarlo.');
      await tx.outboxEvent.create({
        data: {
          routingKey: 'booking.cancelled',
          payload: { bookingId, cancelledBy: by, refundDue: outcome.refundDue },
        },
      });
    });
    // Si el horario ya no está en la agenda y se mantenía solo por esta reserva, la sincronización
    // de BE-02 lo quita ahora (si no, quedaría reservable hasta el job diario).
    const teacherProfileId = current.teacher.id;
    await this.slots.syncTeacher(teacherProfileId);
    return this.get(userId, bookingId, now);
  }

  // ───────────── BE-08: pago por transferencia ─────────────

  /**
   * El alumno avisa "Ya transferí" (BR-06), con comprobante opcional (PDF, JPG o PNG, hasta 5 MB,
   * validado por contenido). Si ya había avisado, el comprobante nuevo reemplaza al anterior.
   */
  async reportPayment(
    userId: string,
    bookingId: string,
    file: Express.Multer.File | undefined,
    now = new Date(),
  ): Promise<BookingDto> {
    const current = await this.get(userId, bookingId, now);
    if (current.viewerRole !== 'STUDENT')
      throw forbidden('Solo el alumno de la reserva avisa el pago.');
    if (!current.canReportPayment) {
      throw conflict(
        current.status === 'EXPIRED'
          ? 'Venció el plazo para avisar el pago y se liberó el lugar. Si ya transferiste, escribile al profesor o a soporte.'
          : 'La reserva ya no espera el pago.',
      );
    }
    if (current.status === 'PAYMENT_REPORTED' && !file) {
      throw conflict('Ya avisaste el pago. Si querés, adjuntá el comprobante.');
    }

    let receipt: { key: string; mimeType: string; sizeBytes: number } | null = null;
    if (file) {
      const invalid = (message: string) =>
        new ApiProblem(400, 'VALIDATION_ERROR', 'Solicitud inválida', undefined, [
          { field: 'file', message },
        ]);
      if (file.size === 0) throw invalid('El archivo está vacío.');
      if (file.size > MAX_PAYMENT_PROOF_BYTES) throw invalid('El archivo supera los 5 MB.');
      const detected = detectFileType(file.buffer);
      if (!detected)
        throw invalid(`Formato no permitido. Subí un ${ALLOWED_DOCUMENT_FORMATS_LABEL}.`);
      receipt = {
        key: `payment-proofs/${bookingId}/${randomUUID()}.${detected.ext}`,
        mimeType: detected.mime,
        sizeBytes: file.size,
      };
      await this.storage.put(receipt.key, file.buffer);
    }

    const previous = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { paymentReceiptKey: true },
    });
    const firstReport = current.status === 'PENDING_PAYMENT';
    try {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.booking.updateMany({
          where: { id: bookingId, status: current.status },
          data: {
            status: 'PAYMENT_REPORTED',
            ...(firstReport ? { paymentReportedAt: now } : {}),
            ...(receipt
              ? {
                  paymentReceiptKey: receipt.key,
                  paymentReceiptMimeType: receipt.mimeType,
                  paymentReceiptSizeBytes: receipt.sizeBytes,
                }
              : {}),
          },
        });
        if (updated.count !== 1)
          throw conflict('La reserva cambió mientras avisabas el pago. Volvé a intentarlo.');
        if (firstReport) {
          await tx.outboxEvent.create({
            data: {
              routingKey: 'booking.payment_reported',
              payload: { bookingId, withProof: !!receipt },
            },
          });
        }
      });
    } catch (error) {
      if (receipt) await this.storage.delete(receipt.key);
      throw error;
    }
    if (receipt && previous?.paymentReceiptKey)
      await this.storage.delete(previous.paymentReceiptKey);
    return this.get(userId, bookingId, now);
  }

  /** Comprobante: solo el profesor de la clase y los admins (ADR 0003 §3.3). */
  async getPaymentProof(
    userId: string,
    isAdmin: boolean,
    bookingId: string,
  ): Promise<StreamableFile> {
    const row = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        paymentReceiptKey: true,
        paymentReceiptMimeType: true,
        paymentReceiptSizeBytes: true,
        slot: { select: { teacher: { select: { userId: true } } } },
      },
    });
    if (!row || (!isAdmin && row.slot.teacher.userId !== userId))
      throw notFound('La reserva no existe.');
    if (!row.paymentReceiptKey) throw notFound('La reserva no tiene comprobante.');
    const stream = await this.storage.getStream(row.paymentReceiptKey);
    const ext = row.paymentReceiptKey.split('.').pop();
    return new StreamableFile(stream, {
      type: row.paymentReceiptMimeType ?? 'application/octet-stream',
      length: row.paymentReceiptSizeBytes ?? undefined,
      disposition: `attachment; filename="comprobante-${bookingId}.${ext}"`,
    });
  }

  /** El profesor confirma que recibió la transferencia (BR-12), con o sin aviso del alumno. */
  async confirm(userId: string, bookingId: string, now = new Date()): Promise<BookingDto> {
    const current = await this.asTeacher(userId, bookingId, now);
    if (!current.canConfirm) throw conflict(this.whyNotDecide(current, now));
    await this.transition(
      bookingId,
      current.status,
      { status: 'CONFIRMED', confirmedAt: now },
      {
        routingKey: 'booking.confirmed',
        payload: { bookingId },
      },
    );
    return this.get(userId, bookingId, now);
  }

  /** El profesor no recibió el pago o no puede dar la clase: `REJECTED` con motivo. Libera el lugar. */
  async reject(
    userId: string,
    bookingId: string,
    input: RejectBookingInput,
    now = new Date(),
  ): Promise<BookingDto> {
    const current = await this.asTeacher(userId, bookingId, now);
    if (!current.canReject) throw conflict(this.whyNotDecide(current, now));
    await this.transition(
      bookingId,
      current.status,
      { status: 'REJECTED', rejectedAt: now, rejectionReason: input.reason },
      { routingKey: 'booking.rejected', payload: { bookingId } },
    );
    // Igual que al cancelar: si el horario ya no está en la agenda, se cierra (BE-02).
    await this.slots.syncTeacher(current.teacher.id);
    return this.get(userId, bookingId, now);
  }

  /** El profesor marca que ya le devolvió el dinero al alumno (BR-13). */
  async markRefundDone(userId: string, bookingId: string, now = new Date()): Promise<BookingDto> {
    const current = await this.asTeacher(userId, bookingId, now);
    if (!current.canMarkRefundDone) {
      throw conflict(
        current.refundDoneAt
          ? 'La devolución ya estaba marcada como hecha.'
          : 'Esta reserva no tiene una devolución pendiente.',
      );
    }
    await this.transition(
      bookingId,
      current.status,
      { refundDoneAt: now },
      {
        routingKey: 'booking.refund_done',
        payload: { bookingId },
      },
    );
    return this.get(userId, bookingId, now);
  }

  private async asTeacher(userId: string, bookingId: string, now: Date): Promise<BookingDto> {
    const current = await this.get(userId, bookingId, now);
    if (current.viewerRole !== 'TEACHER')
      throw forbidden('Solo el profesor de la clase puede hacer esto.');
    return current;
  }

  private whyNotDecide(b: BookingDto, now: Date): string {
    if (b.status === 'EXPIRED')
      return 'La reserva venció porque el alumno no avisó el pago a tiempo.';
    if (new Date(b.startsAt) <= now)
      return 'La clase ya empezó: ya no se puede confirmar ni rechazar.';
    return 'La reserva ya no espera la confirmación del pago.';
  }

  /** Cambia la reserva solo si sigue en `from` (si otro la cambió mientras tanto, 409) y escribe el evento. */
  private async transition(
    bookingId: string,
    from: BookingDto['status'],
    data: Prisma.BookingUpdateManyMutationInput,
    event: { routingKey: string; payload: Prisma.InputJsonValue },
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({ where: { id: bookingId, status: from }, data });
      if (updated.count !== 1)
        throw conflict('La reserva cambió mientras tanto. Volvé a cargarla.');
      await tx.outboxEvent.create({ data: event });
    });
  }

  // ───────────── helpers ─────────────

  private async loadForViewer(
    userId: string,
    bookingId: string,
  ): Promise<{ row: BookingRow; viewer: 'STUDENT' | 'TEACHER' }> {
    const row = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: bookingSelect,
    });
    if (row?.studentId === userId) return { row, viewer: 'STUDENT' };
    if (row?.slot.teacher.userId === userId) return { row, viewer: 'TEACHER' };
    // Una reserva ajena se trata igual que una inexistente: no se filtra que exista.
    throw notFound('La reserva no existe.');
  }
}

/** Si dos pedidos simultáneos pasan los chequeos, las restricciones de la base cortan: 409 en vez de 500. */
function mapConstraintError(error: unknown): unknown {
  if (error instanceof ApiProblem) return error;
  const message = error instanceof Error ? error.message : '';
  if (message.includes('bookings_no_student_overlap')) {
    return bookingOverlap('Ya tenés otra clase reservada que se pisa con este horario.');
  }
  if (
    message.includes('bookings_one_active_per_student_slot') ||
    (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
  ) {
    return conflict('Ya tenés una reserva para este horario.');
  }
  return error;
}
