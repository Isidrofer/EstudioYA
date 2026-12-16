import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  bookingListQuerySchema,
  cancelBookingSchema,
  createBookingSchema,
  MAX_PAYMENT_PROOF_BYTES,
  rejectBookingSchema,
  type RejectBookingInput,
  type BookingDto,
  type BookingListQuery,
  type CancelBookingInput,
  type CreateBookingInput,
  type Paginated,
} from '@estudioya/shared';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AuthGuard } from '../auth/auth.guard';
import type { SessionUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/roles';
import { BookingsService } from './bookings.service';

/** Reservas del usuario autenticado, como alumno o como profesor (BE-04) y su pago por transferencia (BE-08). */
@Controller('bookings')
@UseGuards(AuthGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  /** Reserva un horario: queda `PENDING_PAYMENT` con el monto, el plazo y el alias del profesor (BR-06, BR-20). */
  @Post()
  @HttpCode(201)
  async create(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(createBookingSchema)) body: CreateBookingInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<BookingDto> {
    const booking = await this.bookings.create(user.id, body.slotId);
    res.location(`bookings/${booking.id}`);
    return booking;
  }

  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodValidationPipe(bookingListQuerySchema)) query: BookingListQuery,
  ): Promise<Paginated<BookingDto>> {
    return this.bookings.list(user.id, query);
  }

  @Get(':bookingId')
  get(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ): Promise<BookingDto> {
    return this.bookings.get(user.id, bookingId);
  }

  /** Cancela según BR-13. El profesor tiene que mandar `{ reason }`. */
  @Post(':bookingId/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body(new ZodValidationPipe(cancelBookingSchema)) body: CancelBookingInput,
  ): Promise<BookingDto> {
    return this.bookings.cancel(user.id, bookingId, body);
  }

  // ───────────── BE-08 ─────────────

  /** "Ya transferí", con comprobante opcional (`multipart/form-data`, campo `file`). */
  @Post(':bookingId/payment-report')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_PAYMENT_PROOF_BYTES, files: 1 } }),
  )
  reportPayment(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<BookingDto> {
    return this.bookings.reportPayment(user.id, bookingId, file);
  }

  /** Descarga el comprobante: el profesor de la clase y los admins. */
  @Get(':bookingId/payment-proof')
  getPaymentProof(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ): Promise<StreamableFile> {
    return this.bookings.getPaymentProof(user.id, user.role === 'ADMIN', bookingId);
  }

  @Post(':bookingId/confirm')
  @HttpCode(200)
  confirm(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ): Promise<BookingDto> {
    return this.bookings.confirm(user.id, bookingId);
  }

  @Post(':bookingId/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body(new ZodValidationPipe(rejectBookingSchema)) body: RejectBookingInput,
  ): Promise<BookingDto> {
    return this.bookings.reject(user.id, bookingId, body);
  }

  @Post(':bookingId/refund-done')
  @HttpCode(200)
  markRefundDone(
    @CurrentUser() user: SessionUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ): Promise<BookingDto> {
    return this.bookings.markRefundDone(user.id, bookingId);
  }
}
