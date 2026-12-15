-- BE-17 · Pago de clases por transferencia directa al profesor, sin comisión (ADR 0003).
-- Ver docs/DATABASE.md. Escrita a mano porque toca restricciones que Prisma no maneja
-- (EXCLUDE, CHECK e índices parciales sobre "bookings").
--
-- Las reservas existentes conservan su estado y su importe. Se PIERDEN los datos de las
-- columnas de comisión, de la cuenta de Mercado Pago del profesor y de las tablas
-- "payments" y "payouts" (no hay datos reales: el cobro con Mercado Pago nunca se implementó).

-- ───────────── 1) Sacar las restricciones que dependen del estado y de la comisión ─────────────
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_no_student_overlap";
DROP INDEX "bookings_one_active_per_student_slot";
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_amounts";

-- ───────────── 2) Pagos y liquidaciones del modelo con split: se eliminan ─────────────
DROP TABLE "payouts";
DROP TABLE "payments";
DROP TYPE "PayoutStatus";
DROP TYPE "PaymentStatus";

-- ───────────── 3) BookingStatus: nuevos valores PAYMENT_REPORTED y REJECTED ─────────────
-- Se recrea el tipo en lugar de usar ALTER TYPE ... ADD VALUE: PostgreSQL no permite usar un
-- valor de enum recién agregado dentro de la misma transacción, y la restricción del paso 6 lo usa.
CREATE TYPE "BookingStatus_new" AS ENUM (
  'PENDING_PAYMENT',
  'PAYMENT_REPORTED',
  'CONFIRMED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED'
);
ALTER TABLE "bookings" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "bookings"
  ALTER COLUMN "status" TYPE "BookingStatus_new" USING ("status"::text::"BookingStatus_new");
DROP TYPE "BookingStatus";
ALTER TYPE "BookingStatus_new" RENAME TO "BookingStatus";
ALTER TABLE "bookings" ALTER COLUMN "status" SET DEFAULT 'PENDING_PAYMENT';

-- ───────────── 4) bookings: sin comisión, con datos del pago por transferencia ─────────────
ALTER TABLE "bookings"
  DROP COLUMN "commissionBps",
  DROP COLUMN "commissionCents",
  DROP COLUMN "teacherNetCents";

ALTER TABLE "bookings" RENAME COLUMN "holdExpiresAt" TO "paymentDueAt";
ALTER INDEX "bookings_status_holdExpiresAt_idx" RENAME TO "bookings_status_paymentDueAt_idx";

ALTER TABLE "bookings"
  ADD COLUMN "paymentReportedAt" TIMESTAMPTZ(3),
  ADD COLUMN "paymentReceiptKey" TEXT,
  ADD COLUMN "paymentReceiptMimeType" TEXT,
  ADD COLUMN "paymentReceiptSizeBytes" INTEGER,
  ADD COLUMN "confirmedAt" TIMESTAMPTZ(3),
  ADD COLUMN "rejectedAt" TIMESTAMPTZ(3),
  ADD COLUMN "rejectionReason" TEXT,
  ADD COLUMN "refundDue" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "refundDoneAt" TIMESTAMPTZ(3);

-- ───────────── 5) teacher_profiles: alias y titular en lugar de la cuenta de Mercado Pago ─────────────
ALTER TABLE "teacher_profiles"
  DROP COLUMN "mpUserId",
  DROP COLUMN "mpAccessTokenEnc",
  DROP COLUMN "mpRefreshTokenEnc",
  DROP COLUMN "mpConnectedAt",
  ADD COLUMN "paymentAlias" TEXT,
  ADD COLUMN "paymentHolderName" TEXT;

-- ───────────── 6) Restricciones nuevas ─────────────
-- Reservas activas (ocupan cupo y bloquean solapamientos): PENDING_PAYMENT, PAYMENT_REPORTED y
-- CONFIRMED. Misma lista que ACTIVE_BOOKING_STATUSES en packages/shared.

-- Un alumno no puede tener dos reservas activas que se solapen en el tiempo.
ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_student_overlap
  EXCLUDE USING gist (
    "studentId" WITH =,
    tstzrange("startsAt", "endsAt") WITH &&
  ) WHERE ("status" IN ('PENDING_PAYMENT', 'PAYMENT_REPORTED', 'CONFIRMED'));

-- Un alumno no puede reservar dos veces el mismo slot (mientras la reserva esté activa o completada).
CREATE UNIQUE INDEX bookings_one_active_per_student_slot
  ON bookings ("slotId", "studentId")
  WHERE "status" IN ('PENDING_PAYMENT', 'PAYMENT_REPORTED', 'CONFIRMED', 'COMPLETED');

ALTER TABLE bookings
  -- Sin comisión: el importe es lo que se transfiere al profesor.
  ADD CONSTRAINT bookings_amount_non_negative CHECK ("amountCents" >= 0),
  -- El rechazo siempre lleva motivo.
  ADD CONSTRAINT bookings_rejection_has_reason CHECK (
    "status" <> 'REJECTED' OR ("rejectedAt" IS NOT NULL AND "rejectionReason" IS NOT NULL)
  ),
  -- Comprobante: o están los tres datos o no está ninguno; tamaño entre 1 byte y 5 MB.
  ADD CONSTRAINT bookings_receipt_complete CHECK (
    ("paymentReceiptKey" IS NULL AND "paymentReceiptMimeType" IS NULL AND "paymentReceiptSizeBytes" IS NULL)
    OR ("paymentReceiptKey" IS NOT NULL AND "paymentReceiptMimeType" IS NOT NULL
        AND "paymentReceiptSizeBytes" BETWEEN 1 AND 5242880)
  ),
  -- Solo se marca "Devolución hecha" si correspondía devolver.
  ADD CONSTRAINT bookings_refund_done_requires_due CHECK ("refundDoneAt" IS NULL OR "refundDue");
