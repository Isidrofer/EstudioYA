-- BE-05: eventos ya procesados por cada consumer de RabbitMQ (deduplicación por eventId).
CREATE TABLE "processed_events" (
    "consumer" TEXT NOT NULL,
    "eventId" UUID NOT NULL,
    "processedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_events_pkey" PRIMARY KEY ("consumer","eventId")
);

CREATE INDEX "processed_events_processedAt_idx" ON "processed_events"("processedAt");
