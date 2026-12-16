import type { Prisma } from '@prisma/client';
import {
  PAYMENT_INFO_VISIBLE_STATUSES,
  type BookingDto,
  type BookingStatus,
} from '@estudioya/shared';
import type { AvatarUrls } from '../teachers/avatar-urls';
import {
  canDecidePayment,
  canMarkRefundDone,
  canReportPayment,
  cancellationOutcome,
  freeCancellationUntil,
} from './booking-rules';

/** Lo que se carga de una reserva para armar el DTO. */
export const bookingSelect = {
  id: true,
  status: true,
  studentId: true,
  startsAt: true,
  endsAt: true,
  amountCents: true,
  paymentDueAt: true,
  paymentReportedAt: true,
  confirmedAt: true,
  rejectedAt: true,
  rejectionReason: true,
  cancelledAt: true,
  cancelledBy: true,
  cancelReason: true,
  refundDue: true,
  refundDoneAt: true,
  paymentReceiptKey: true,
  paymentReceiptMimeType: true,
  paymentReceiptSizeBytes: true,
  completedAt: true,
  createdAt: true,
  student: { select: { id: true, firstName: true, lastName: true } },
  slot: {
    select: {
      classType: true,
      meetingUrl: true,
      subject: { select: { id: true, name: true } },
      teacher: {
        select: {
          id: true,
          userId: true,
          avatarKey: true,
          paymentAlias: true,
          paymentHolderName: true,
          user: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
} satisfies Prisma.BookingSelect;

export type BookingRow = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Arma el DTO según quién mira: el alumno ve el alias mientras paga; el link, con la reserva confirmada. */
export function toBookingDto(
  row: BookingRow,
  viewer: 'STUDENT' | 'TEACHER',
  avatars: AvatarUrls,
  now: Date,
): BookingDto {
  const { slot } = row;
  const status = row.status as BookingStatus;
  const showPaymentInfo =
    viewer === 'STUDENT' &&
    (PAYMENT_INFO_VISIBLE_STATUSES as readonly BookingStatus[]).includes(status) &&
    !!slot.teacher.paymentAlias &&
    !!slot.teacher.paymentHolderName;

  return {
    id: row.id,
    status,
    viewerRole: viewer,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    durationMinutes: Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60_000),
    classType: slot.classType,
    subject: slot.subject,
    teacher: {
      id: slot.teacher.id,
      firstName: slot.teacher.user.firstName,
      lastName: slot.teacher.user.lastName,
      avatarUrl: avatars.urlFor(slot.teacher.id, slot.teacher.avatarKey),
    },
    student: row.student,
    amountCents: row.amountCents,
    paymentDueAt: iso(row.paymentDueAt),
    paymentInfo: showPaymentInfo
      ? {
          paymentAlias: slot.teacher.paymentAlias!,
          paymentHolderName: slot.teacher.paymentHolderName!,
        }
      : null,
    meetingUrl: viewer === 'TEACHER' || status === 'CONFIRMED' ? slot.meetingUrl : null,
    paymentReportedAt: iso(row.paymentReportedAt),
    confirmedAt: iso(row.confirmedAt),
    rejectedAt: iso(row.rejectedAt),
    rejectionReason: row.rejectionReason,
    cancelledAt: iso(row.cancelledAt),
    cancelledBy: row.cancelledBy,
    cancelReason: row.cancelReason,
    refundDue: row.refundDue,
    refundDoneAt: iso(row.refundDoneAt),
    completedAt: iso(row.completedAt),
    createdAt: row.createdAt.toISOString(),
    hasPaymentProof: !!row.paymentReceiptKey,
    paymentProof:
      viewer === 'TEACHER' && row.paymentReceiptKey
        ? { mimeType: row.paymentReceiptMimeType!, sizeBytes: row.paymentReceiptSizeBytes! }
        : null,
    canCancel: cancellationOutcome({ status, startsAt: row.startsAt, now, by: viewer }).allowed,
    canReportPayment:
      viewer === 'STUDENT' &&
      canReportPayment({ status, paymentDueAt: row.paymentDueAt, startsAt: row.startsAt, now }),
    canConfirm: viewer === 'TEACHER' && canDecidePayment({ status, startsAt: row.startsAt, now }),
    canReject: viewer === 'TEACHER' && canDecidePayment({ status, startsAt: row.startsAt, now }),
    canMarkRefundDone:
      viewer === 'TEACHER' &&
      canMarkRefundDone({ status, refundDue: row.refundDue, refundDoneAt: row.refundDoneAt }),
    freeCancellationUntil: freeCancellationUntil(row.startsAt).toISOString(),
  };
}
