-- BE-02 · Horarios reservables generados desde la agenda semanal. Ver docs/DATABASE.md.

-- Marca los horarios que genera la sincronización con la agenda (solo esos se actualizan o se quitan solos).
ALTER TABLE "availability_slots" ADD COLUMN "fromWeeklyAgenda" BOOLEAN NOT NULL DEFAULT false;

-- Búsqueda de horarios abiertos a futuro de un profesor (sincronización y consulta pública).
CREATE INDEX "availability_slots_teacherProfileId_status_startsAt_idx"
  ON "availability_slots" ("teacherProfileId", "status", "startsAt");
