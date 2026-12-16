-- BE-08 · Aviso y confirmación del pago por transferencia y jobs de reservas. Ver docs/DATABASE.md.

-- Horarios cerrados a propósito (grupal que no llegó al mínimo, BR-13): la sincronización de la
-- agenda (BE-02) no vuelve a generar una clase en ese horario.
ALTER TABLE "availability_slots" ADD COLUMN "blockRegeneration" BOOLEAN NOT NULL DEFAULT false;

-- Recordatorio al profesor para confirmar un pago informado (BR-12): se manda una sola vez.
ALTER TABLE "bookings" ADD COLUMN "confirmationReminderAt" TIMESTAMPTZ(3);

-- Para el job que vence reservas y recuerda o cancela las que esperan confirmación.
CREATE INDEX "bookings_status_paymentReportedAt_idx" ON "bookings" ("status", "paymentReportedAt");
