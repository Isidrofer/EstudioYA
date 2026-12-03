# Modelo de datos

Fuente de verdad: [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma). Restricciones adicionales: [`apps/api/prisma/sql/001_constraints.sql`](../apps/api/prisma/sql/001_constraints.sql).

> **Atención (2026-12-02):** el esquema actual todavía refleja el modelo de cobro con comisión del 35 % y split de Mercado Pago. [ADR 0003](adr/0003-pago-directo-y-suscripciones.md) lo reemplaza por transferencia directa al profesor y suscripciones de alumnos. Los cambios están en [Cambios planificados](#cambios-planificados-adr-0003) y se aplican con migraciones nuevas en BE-17, SUB-02 y CNT-01.

## Convenciones

- Tablas en `snake_case` plural; columnas en `camelCase` (por eso el SQL crudo usa comillas dobles).
- IDs UUID. Fechas `timestamptz` en UTC.
- **Dinero: enteros en centavos de ARS.** Nunca `float` ni `decimal` para importes.
- El importe de una reserva (`amountCents`) se **congela** al crearla: un cambio posterior de precio no afecta reservas existentes. (Las columnas de comisión `commissionBps`, `commissionCents` y `teacherNetCents` se eliminan en BE-17.)

## Diagrama

```mermaid
erDiagram
  users ||--o| teacher_profiles : "es"
  users ||--o{ bookings : "reserva (alumno)"
  users ||--o{ refresh_tokens : tiene
  faculties ||--o{ subjects : contiene
  faculties ||--o{ teacher_profiles : "origen"
  teacher_profiles ||--o{ teacher_subjects : dicta
  subjects ||--o{ teacher_subjects : ""
  teacher_profiles ||--o{ availability_slots : publica
  subjects ||--o{ availability_slots : ""
  availability_slots ||--o{ bookings : recibe
  bookings ||--o| payments : "se paga con"
  bookings ||--o| payouts : "genera"
  bookings ||--o| reviews : "origina"
  bookings ||--o| conversations : "origina"
  teacher_profiles ||--o{ reviews : recibe
  teacher_profiles ||--o{ verification_documents : adjunta
  teacher_profiles ||--o{ payouts : cobra
  users ||--o{ conversations : "participa"
  conversations ||--o{ messages : contiene
  messages ||--o{ message_reports : "reportado en"
  users ||--o{ support_tickets : abre
```

Tablas independientes: `faqs`, `platform_settings`, `webhook_events`, `outbox_events`.

## Restricciones críticas (integridad en la base, no solo en el código)

| Regla | Mecanismo |
|---|---|
| Un profesor no puede tener dos slots abiertos solapados | `EXCLUDE USING gist` sobre `(teacherProfileId, tstzrange(startsAt, endsAt))` |
| Un alumno no puede tener dos reservas activas solapadas | `EXCLUDE USING gist` sobre `(studentId, tstzrange(startsAt, endsAt))` para estados `PENDING_PAYMENT`/`CONFIRMED` |
| Un alumno no reserva dos veces el mismo slot | Índice único parcial `(slotId, studentId)` |
| Clase individual ⇒ cupo 1; `max ≥ min ≥ 1` | `CHECK` en `availability_slots` |
| `commissionCents + teacherNetCents = amountCents` | `CHECK` en `bookings` |
| Puntaje entre 1 y 5; una reseña por reserva | `CHECK` + `UNIQUE(bookingId)` |
| Webhook procesado una sola vez | `UNIQUE(provider, eventKey)` en `webhook_events` |

## Control de cupo en clases grupales

La base no puede contar cupos por sí sola. Al reservar se hace, dentro de **una transacción**:

1. `SELECT … FROM availability_slots WHERE id = $1 FOR UPDATE` (bloquea el slot).
2. Contar reservas activas del slot. Si `count >= maxStudents` ⇒ error `SLOT_UNAVAILABLE`.
3. Insertar la reserva en `PENDING_PAYMENT` con `holdExpiresAt = now() + 10 min` (después de BE-17: `paymentDueAt` según BR-06).

Una reserva `PENDING_PAYMENT` vencida pasa a `EXPIRED` por el job `bookings.expire` y libera el cupo. Después de BE-17, `PAYMENT_REPORTED` también cuenta como activa para el cupo.

## Estados

- **Reserva (esquema actual):** `PENDING_PAYMENT → CONFIRMED → COMPLETED`; también `CANCELLED` (desde cualquiera previa) y `EXPIRED` (solo desde `PENDING_PAYMENT`). Cambia en BE-17 (ver [Cambios planificados](#cambios-planificados-adr-0003)).
- **Profesor (solicitud):** `DRAFT → PENDING → APPROVED | REJECTED`. Una solicitud `REJECTED` vuelve a `DRAFT` cuando el aspirante la corrige. `APPROVED ↔ SUSPENDED`.
- **Documentación obligatoria:** estudiante avanzado = `STUDENT_CERTIFICATE` + `APPROVED_SUBJECTS_CERTIFICATE`; graduado = `DEGREE` (regla en `packages/shared/src/teacher-rules.ts`).
- **Mensaje:** `VISIBLE | FLAGGED` (visible pero revisable) `| BLOCKED` (no se entrega).

## Configuración editable (`platform_settings`)

| Clave | Valor (JSON) | Ejemplo |
|---|---|---|
| `pricing.individual` | `{ "minCents": n, "maxCents": n }` | rango por hora, clase individual |
| `pricing.group` | `{ "minCents": n, "maxCents": n }` | rango por hora **por alumno**, clase grupal |
| `booking.paymentWindowMinutes` | `n` | 60 (plazo para transferir y avisar, BR-06) |
| `booking.confirmWindowHours` | `n` | 24 (plazo del profesor para confirmar, BR-12) |
| `subscription.graceDays` | `n` | 3 (días de gracia después de un cobro fallido) |

Los valores concretos del rango de precios y de los plazos **están por definir** (ver ARCHITECTURE §12). Los precios de los planes no van acá: viven en `subscription_plans` (SUB-02).

## Cambios planificados (ADR 0003)

Todavía **no** están en `schema.prisma`. Cada tarea agrega su migración nueva (nunca se edita una ya aplicada) y mueve lo suyo de esta sección al resto del documento.

**BE-17 · Pago de clases por transferencia**

| Tabla | Cambio |
|---|---|
| `bookings` | Quitar `commissionBps`, `commissionCents`, `teacherNetCents` y el `CHECK bookings_amounts` (queda `amountCents >= 0`). `holdExpiresAt` → `paymentDueAt`. Nuevas: `paymentReportedAt`, `confirmedAt`, `rejectedAt`, `rejectionReason`, `refundDue`, `refundDoneAt` y datos del comprobante opcional (clave de almacenamiento, tipo, tamaño) |
| `BookingStatus` | Nuevos valores `PAYMENT_REPORTED` y `REJECTED`. La restricción `bookings_no_student_overlap` y el conteo de cupo pasan a considerar activas `PENDING_PAYMENT`, `PAYMENT_REPORTED` y `CONFIRMED` |
| `teacher_profiles` | Quitar `mpUserId`, `mpAccessTokenEnc`, `mpRefreshTokenEnc`, `mpConnectedAt`. Nuevas: `paymentAlias`, `paymentHolderName` (y en BE-13, `acceptsPostClassQuestions`) |
| `payments`, `payouts` | Se eliminan, junto con los enums `PaymentStatus` y `PayoutStatus` |

**SUB-02 · Suscripciones**

| Tabla | Contenido |
|---|---|
| `subscription_plans` | `code` (`FREE`, `PLUS`, `PRO`), nombre, `priceCents`, intervalo, id del plan en Mercado Pago, `active` |
| `plan_features` | `(planCode, featureKey)` único. Claves en [PLANES §8](PLANES.md#8-beneficios-como-datos-para-el-desarrollo) |
| `subscriptions` | Usuario, plan, estado (`PENDING`, `ACTIVE`, `PAST_DUE`, `CANCELLED`, `EXPIRED`), id de `preapproval` (único), `currentPeriodEnd`, `cancelAtPeriodEnd`, `trialEndsAt`. Índice único parcial: una sola suscripción `PENDING`/`ACTIVE`/`PAST_DUE` por usuario |
| `subscription_payments` | Suscripción, id del pago en Mercado Pago (único), `amountCents`, estado, `paidAt` |

**CNT-01 · Contenido**

| Tabla | Contenido |
|---|---|
| `contents` | Materia, tipo (apunte, resumen, ejercicios, modelo de examen, solución), título, autor, estado (`DRAFT`, `PENDING`, `PUBLISHED`, `REJECTED`, `REMOVED`), clave requerida, páginas de vista previa, archivo en almacenamiento privado |
| `content_reports` | Material reportado, usuario, motivo, estado |

**Estados de la reserva después de BE-17:** `PENDING_PAYMENT → PAYMENT_REPORTED → CONFIRMED → COMPLETED`. El profesor puede confirmar directamente desde `PENDING_PAYMENT`. También `REJECTED` (desde `PENDING_PAYMENT` o `PAYMENT_REPORTED`), `CANCELLED` (desde cualquiera previa a `COMPLETED`) y `EXPIRED` (solo desde `PENDING_PAYMENT`).

## Migraciones

Ver [CONTRIBUTING.md](../CONTRIBUTING.md#migraciones-de-base-de-datos). Procedimiento de la migración inicial en el [README](../README.md#cómo-levantar-el-entorno-local).

| Migración | Fecha | Contenido |
|---|---|---|
| `init` | 2026-11-17 | Todas las tablas del esquema + restricciones de `sql/001_constraints.sql` (EXCLUDE, CHECK, índices parciales) |
| `add_teacher_application_flow` | 2026-11-18 | `TeacherStatus.DRAFT`; `DocumentKind.APPROVED_SUBJECTS_CERTIFICATE`; `teacher_profiles.status` sin valor por defecto; `verification_documents` suma `originalName`, `mimeType` y `sizeBytes` |

**Datos de prueba:** `npm run db:seed` carga facultades y materias de ejemplo (`apps/api/prisma/seed.ts`). Es idempotente (upsert por `slug`). Hay que reemplazar el contenido por el de la universidad real antes de lanzar.

**Verificar que las restricciones quedaron aplicadas:**

```bash
docker exec estudioya-postgres psql -U estudioya -d estudioya -c "\d bookings"
```

Debe listar `bookings_no_student_overlap` (EXCLUDE) y `bookings_amounts` (CHECK).

**Regla importante:** una migración ya aplicada **no se edita**. Si Prisma dice *"The migration was modified after it was applied"*, solo en desarrollo se arregla con `npx dotenv -e ../../.env -- prisma migrate reset` (ejecutado dentro de `apps/api`), que **borra todos los datos** de la base local. Nunca en producción.
