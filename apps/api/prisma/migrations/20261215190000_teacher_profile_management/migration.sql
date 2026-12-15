-- BE-13 · Gestión del perfil del profesor. Ver docs/DATABASE.md.

-- La foto de perfil se guarda en el almacenamiento: la columna guarda su clave, no una URL.
-- (avatarUrl nunca se usó: siempre fue null.)
ALTER TABLE "teacher_profiles" RENAME COLUMN "avatarUrl" TO "avatarKey";

-- "Acepto consultas posclase" (BR-22, PLANES §4): opt-in, apagado por defecto.
ALTER TABLE "teacher_profiles" ADD COLUMN "acceptsPostClassQuestions" BOOLEAN NOT NULL DEFAULT false;

-- Datos de cobro (BR-20): alias de 6 a 20 caracteres (letras, números, punto y guion), igual que
-- paymentAliasSchema; alias y titular van juntos o no va ninguno.
ALTER TABLE "teacher_profiles"
  ADD CONSTRAINT teacher_profiles_payment_alias_format CHECK (
    "paymentAlias" IS NULL OR "paymentAlias" ~ '^[A-Za-z0-9.-]{6,20}$'
  ),
  ADD CONSTRAINT teacher_profiles_payment_info_complete CHECK (
    ("paymentAlias" IS NULL) = ("paymentHolderName" IS NULL)
  );
