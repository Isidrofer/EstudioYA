-- BE-06: recordatorio de clase y registro de emails enviados.
ALTER TABLE "bookings" ADD COLUMN "classReminderAt" TIMESTAMPTZ(3);

CREATE TABLE "email_deliveries" (
    "eventId" UUID NOT NULL,
    "template" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "sentAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_deliveries_pkey" PRIMARY KEY ("eventId","template")
);

CREATE INDEX "email_deliveries_sentAt_idx" ON "email_deliveries"("sentAt");

-- Recordatorios pendientes: confirmadas sin recordatorio, por fecha de inicio.
CREATE INDEX "bookings_status_classReminderAt_startsAt_idx" ON "bookings"("status", "classReminderAt", "startsAt");
