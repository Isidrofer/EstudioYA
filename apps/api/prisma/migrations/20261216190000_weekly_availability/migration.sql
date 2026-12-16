-- BE-01 · Agenda semanal del profesor (D-07: grilla semanal). Ver docs/DATABASE.md.
-- Además: todas las clases son virtuales (BR-24), así que se quita la modalidad presencial
-- del esquema inicial (al final de este archivo).

-- CreateTable
CREATE TABLE "weekly_availability" (
    "id" UUID NOT NULL,
    "teacherProfileId" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "subjectId" UUID NOT NULL,
    "classType" "ClassType" NOT NULL,
    "classDurationMinutes" INTEGER NOT NULL,
    "minStudents" INTEGER NOT NULL DEFAULT 1,
    "maxStudents" INTEGER NOT NULL DEFAULT 1,
    "meetingUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "weekly_availability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weekly_availability_teacherProfileId_weekday_startMinute_idx" ON "weekly_availability"("teacherProfileId", "weekday", "startMinute");

-- CreateIndex
CREATE INDEX "weekly_availability_subjectId_idx" ON "weekly_availability"("subjectId");

-- AddForeignKey
ALTER TABLE "weekly_availability" ADD CONSTRAINT "weekly_availability_teacherProfileId_fkey" FOREIGN KEY ("teacherProfileId") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_availability" ADD CONSTRAINT "weekly_availability_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────────── Restricciones que Prisma no expresa (mismas reglas que weeklyAvailabilityBlockSchema) ─────────────

ALTER TABLE "weekly_availability"
  ADD CONSTRAINT weekly_availability_weekday CHECK ("weekday" BETWEEN 1 AND 7),
  -- Horas en múltiplos de 30 minutos, dentro del día (24:00 = 1440 como fin).
  ADD CONSTRAINT weekly_availability_time_range CHECK (
    "startMinute" >= 0 AND "endMinute" <= 1440 AND "endMinute" > "startMinute"
    AND "startMinute" % 30 = 0 AND "endMinute" % 30 = 0
  ),
  -- El bloque se parte en clases enteras: su largo es múltiplo de la duración de la clase.
  ADD CONSTRAINT weekly_availability_duration CHECK (
    "classDurationMinutes" IN (60, 90, 120)
    AND ("endMinute" - "startMinute") % "classDurationMinutes" = 0
  ),
  -- Mismas reglas de cupo que availability_slots (BR-05).
  ADD CONSTRAINT weekly_availability_capacity CHECK (
    "minStudents" >= 1 AND "maxStudents" >= "minStudents"
    AND ("classType" <> 'INDIVIDUAL' OR "maxStudents" = 1)
  ),
  -- Link de videollamada https (D-03, BR-24).
  ADD CONSTRAINT weekly_availability_meeting_url CHECK ("meetingUrl" LIKE 'https://%');

-- Un profesor no puede tener dos bloques que se solapen el mismo día (btree_gist ya está instalada).
ALTER TABLE "weekly_availability"
  ADD CONSTRAINT weekly_availability_no_overlap
  EXCLUDE USING gist (
    "teacherProfileId" WITH =,
    "weekday" WITH =,
    int4range("startMinute", "endMinute") WITH &&
  );

-- ───────────── Solo clases virtuales (BR-24) ─────────────
-- availability_slots todavía no tiene datos (los genera BE-02): se quitan la modalidad y el lugar.
ALTER TABLE "availability_slots" DROP COLUMN "modality", DROP COLUMN "location";
DROP TYPE "Modality";
