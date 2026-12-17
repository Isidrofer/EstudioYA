# Modelo de datos

Fuente de verdad: [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma). Restricciones adicionales: [`apps/api/prisma/sql/001_constraints.sql`](../apps/api/prisma/sql/001_constraints.sql) (migración inicial) y, para `bookings`, la migración [`direct_transfer_payments`](../apps/api/prisma/migrations/20261215120000_direct_transfer_payments/migration.sql) (BE-17).

> **Pagos (2026-12-15, BE-17):** el esquema ya refleja [ADR 0003](adr/0003-pago-directo-y-suscripciones.md): las clases se pagan por transferencia directa al profesor, **sin comisión**. Quedan pendientes las tablas de suscripciones (SUB-02) y de contenido (CNT-01), en [Cambios planificados](#cambios-planificados-adr-0003).

## Convenciones

- Tablas en `snake_case` plural; columnas en `camelCase` (por eso el SQL crudo usa comillas dobles).
- IDs UUID. Fechas `timestamptz` en UTC.
- **Dinero: enteros en centavos de ARS.** Nunca `float` ni `decimal` para importes.
- El importe de una reserva (`amountCents`) se **congela** al crearla: un cambio posterior de precio no afecta reservas existentes. Es lo que el alumno le transfiere al profesor: no hay comisión (BR-01).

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
  teacher_profiles ||--o{ weekly_availability : "agenda semanal"
  subjects ||--o{ weekly_availability : ""
  teacher_profiles ||--o{ availability_slots : publica
  subjects ||--o{ availability_slots : ""
  availability_slots ||--o{ bookings : recibe
  bookings ||--o| reviews : "origina"
  bookings ||--o| conversations : "origina"
  teacher_profiles ||--o{ reviews : recibe
  teacher_profiles ||--o{ verification_documents : adjunta
  users ||--o{ conversations : "participa"
  conversations ||--o{ messages : contiene
  messages ||--o{ message_reports : "reportado en"
  users ||--o{ support_tickets : abre
```

Tablas independientes: `faqs`, `platform_settings`, `webhook_events`, `outbox_events`, `processed_events`, `email_deliveries`.

## Restricciones críticas (integridad en la base, no solo en el código)

| Regla | Mecanismo |
|---|---|
| Un profesor no puede tener dos slots abiertos solapados | `EXCLUDE USING gist` sobre `(teacherProfileId, tstzrange(startsAt, endsAt))` |
| Un alumno no puede tener dos reservas activas solapadas | `EXCLUDE USING gist` sobre `(studentId, tstzrange(startsAt, endsAt))` para estados `PENDING_PAYMENT`/`PAYMENT_REPORTED`/`CONFIRMED` |
| Un alumno no reserva dos veces el mismo slot | Índice único parcial `(slotId, studentId)` para estados activos y `COMPLETED` |
| Clase individual ⇒ cupo 1; `max ≥ min ≥ 1` | `CHECK` en `availability_slots` y en `weekly_availability` |
| Un profesor no puede tener dos bloques de su agenda semanal que se solapen el mismo día | `EXCLUDE USING gist` sobre `(teacherProfileId, weekday, int4range(startMinute, endMinute))` (`weekly_availability_no_overlap`) |
| Bloque de agenda: día 1–7; horas en múltiplos de 30 min dentro del día; largo múltiplo de la duración de la clase (60, 90 o 120); link de videollamada `https://` obligatorio (todas las clases son virtuales, BR-24) | `CHECK` `weekly_availability_weekday`, `_time_range`, `_duration` y `_meeting_url` |
| Importe de la reserva `>= 0` | `CHECK bookings_amount_non_negative` |
| Una reserva `REJECTED` tiene `rejectedAt` y `rejectionReason` | `CHECK bookings_rejection_has_reason` |
| Comprobante: clave, tipo y tamaño juntos o ninguno; tamaño de 1 byte a 5 MB | `CHECK bookings_receipt_complete` |
| "Devolución hecha" (`refundDoneAt`) solo si `refundDue` | `CHECK bookings_refund_done_requires_due` |
| Alias del profesor: 6 a 20 caracteres (letras, números, punto y guion) | `CHECK teacher_profiles_payment_alias_format` |
| Alias y titular van juntos o no va ninguno | `CHECK teacher_profiles_payment_info_complete` |
| Puntaje entre 1 y 5; una reseña por reserva | `CHECK` + `UNIQUE(bookingId)` |
| Webhook procesado una sola vez | `UNIQUE(provider, eventKey)` en `webhook_events` |

## Control de cupo en clases grupales

La base no puede contar cupos por sí sola. Al reservar se hace, dentro de **una transacción**:

1. `pg_advisory_xact_lock` con la clave del profesor (la misma que usa la sincronización de horarios de BE-02) y `SELECT … FROM availability_slots WHERE id = $1 FOR UPDATE` (bloquea el slot).
2. Contar reservas activas del slot: `PAYMENT_REPORTED`, `CONFIRMED` y `PENDING_PAYMENT` con el plazo vigente (`activeBookingWhere` en `apps/api/src/common/active-bookings.ts`). Si `count >= maxStudents` ⇒ error `SLOT_UNAVAILABLE`.
3. Insertar la reserva en `PENDING_PAYMENT` con `paymentDueAt` según BR-06 (`BOOKING_PAYMENT_WINDOW_MINUTES` = 10 min, nunca después de 2 h antes del inicio).

Una reserva `PENDING_PAYMENT` vencida deja de ocupar el cupo en el momento y pasa a `EXPIRED` cuando una operación la toca (BE-04) o cuando corre el job de reservas (BE-08, cada minuto). `PAYMENT_REPORTED` no vence: espera la confirmación del profesor; si llega el inicio sin confirmar, el job la cancela con devolución (BR-12).

Una grupal con `minStudents > 1` que 24 h antes del inicio no llega al mínimo se cancela entera (BR-13): sus reservas activas pasan a `CANCELLED` (`cancelledBy = SYSTEM`, con devolución a quien ya había pagado) y el horario a `CANCELLED` con `blockRegeneration = true`, para que la sincronización con la agenda no lo vuelva a abrir.

## Agenda semanal (BE-01)

`weekly_availability` guarda la **semana tipo** del profesor (D-07): cada fila es un bloque con día (`weekday`, 1 = lunes … 7 = domingo), inicio y fin en **minutos desde las 00:00 en hora de Argentina** (`startMinute`, `endMinute`; 18:00 = 1080, fin hasta 1440 = 24:00), una materia, un tipo de clase, la duración de cada clase (`classDurationMinutes`), los cupos y el link de videollamada (`meetingUrl`, obligatorio: todas las clases son virtuales, BR-24). No guarda precio: al generar los horarios, BE-02 copia el precio vigente de `teacher_subjects` en cada `availability_slots.priceCents`. BE-02 parte cada bloque en clases seguidas (ej. 18:00–21:00 con clases de 90 min → 18:00–19:30 y 19:30–21:00) y convierte las horas a UTC (BR-16).

### Horarios generados (BE-02)

`SlotGenerationService` convierte la agenda en `availability_slots` para los próximos **28 días** (`SLOT_GENERATION_HORIZON_DAYS`) y los marca con `fromWeeklyAgenda = true`. Solo toca esos horarios, abiertos y a futuro; los cargados a mano (si alguna vez existen) quedan como están.

| Horario existente | Sigue en la agenda | Ya no está en la agenda |
|---|---|---|
| Sin reservas | Se actualizan precio, cupos y link si cambiaron | Se **borra** |
| Solo con reservas inactivas (vencidas, canceladas, rechazadas) | Igual que sin reservas | Pasa a `CANCELLED` (no se puede borrar: lo referencian las reservas) |
| Con reservas activas (`PENDING_PAYMENT`, `PAYMENT_REPORTED`, `CONFIRMED`) | Solo se actualiza el link | **Se deja.** El profesor decide si lo cancela (BE-04, con devolución según BR-13). Una clase nueva de la agenda que se pisaría con él no se crea |
| Cerrado a propósito (`blockRegeneration = true`, ej. grupal cancelada por BR-13) | No se vuelve a crear ni a abrir | Se deja |

"Misma clase" = mismo inicio, fin, materia y tipo de clase. Se sincroniza al guardar la agenda, al cambiar los precios de una materia y con el job diario (ARCHITECTURE, *Jobs programados*). Es idempotente.

## Estados

- **Reserva:** `PENDING_PAYMENT → PAYMENT_REPORTED → CONFIRMED → COMPLETED`. El profesor puede confirmar directamente desde `PENDING_PAYMENT`. También `REJECTED` (desde `PENDING_PAYMENT` o `PAYMENT_REPORTED`, con motivo), `CANCELLED` (desde cualquiera previa a `COMPLETED`; `refundDue` indica si corresponde devolver) y `EXPIRED` (solo desde `PENDING_PAYMENT`). Detalle en [ADR 0003 §3.1](adr/0003-pago-directo-y-suscripciones.md#31-estados-de-la-reserva).
- **Perfil del profesor:** `teacher_profiles.avatarKey` es la clave de la foto en el almacenamiento (los DTOs devuelven `avatarUrl`, armada por la API). `acceptsPostClassQuestions` es el opt-in del chat posclase (BR-22). Tipo, facultad, carrera y año de egreso quedan fijos después de la aprobación (se cambian por soporte).
- **Datos de cobro del profesor:** `teacher_profiles.paymentAlias` y `paymentHolderName` (validados con `paymentAliasSchema` / `teacherPaymentInfoSchema`). No son públicos: solo los ve el alumno de una reserva en `PENDING_PAYMENT` o `PAYMENT_REPORTED` (BR-20).
- **Profesor (solicitud):** `DRAFT → PENDING → APPROVED | REJECTED`. Una solicitud `REJECTED` vuelve a `DRAFT` cuando el aspirante la corrige. `APPROVED ↔ SUSPENDED`.
- **Documentación obligatoria:** estudiante avanzado = `STUDENT_CERTIFICATE` + `APPROVED_SUBJECTS_CERTIFICATE`; graduado = `DEGREE` (regla en `packages/shared/src/teacher-rules.ts`).
- **Mensaje:** `VISIBLE | FLAGGED` (visible pero revisable) `| BLOCKED` (no se entrega).

## Configuración editable (`platform_settings`)

| Clave | Valor (JSON) | Ejemplo |
|---|---|---|
| `pricing.individual` | `{ "minCents": n, "maxCents": n }` | rango por hora, clase individual (hoy $12.500–$25.000, BR-03) |
| `pricing.group` | `{ "minCents": n, "maxCents": n }` | rango por hora **por alumno**, clase grupal (hoy $8.000–$15.000, BR-03) |
| `booking.paymentWindowMinutes` | `n` | 10 (plazo para transferir y avisar, BR-06) |
| `booking.confirmWindowHours` | `n` | 24 (plazo del profesor para confirmar, BR-12) |
| `subscription.graceDays` | `n` | 3 (días de gracia después de un cobro fallido) |

Los valores concretos del rango de precios y de los plazos **están por definir** (ver ARCHITECTURE §12). Los precios de los planes no van acá: viven en `subscription_plans` (SUB-02).

## Cambios planificados (ADR 0003)

Todavía **no** están en `schema.prisma`. Cada tarea agrega su migración nueva (nunca se edita una ya aplicada) y mueve lo suyo de esta sección al resto del documento. (Lo de BE-17 ya está aplicado.)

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

## Migraciones

Ver [CONTRIBUTING.md](../CONTRIBUTING.md#migraciones-de-base-de-datos). Procedimiento de la migración inicial en el [README](../README.md#cómo-levantar-el-entorno-local).

| Migración | Fecha | Contenido |
|---|---|---|
| `init` | 2026-11-17 | Todas las tablas del esquema + restricciones de `sql/001_constraints.sql` (EXCLUDE, CHECK, índices parciales) |
| `add_teacher_application_flow` | 2026-11-18 | `TeacherStatus.DRAFT`; `DocumentKind.APPROVED_SUBJECTS_CERTIFICATE`; `teacher_profiles.status` sin valor por defecto; `verification_documents` suma `originalName`, `mimeType` y `sizeBytes` |
| `direct_transfer_payments` | 2026-12-15 | BE-17 ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)). `bookings`: sin `commissionBps`, `commissionCents` ni `teacherNetCents`; `holdExpiresAt` → `paymentDueAt`; nuevas `paymentReportedAt`, `paymentReceiptKey`/`MimeType`/`SizeBytes`, `confirmedAt`, `rejectedAt`, `rejectionReason`, `refundDue`, `refundDoneAt`. `BookingStatus` suma `PAYMENT_REPORTED` y `REJECTED` (el tipo se recrea). `teacher_profiles`: sin campos de Mercado Pago, nuevas `paymentAlias` y `paymentHolderName`. Se eliminan `payments`, `payouts`, `PaymentStatus` y `PayoutStatus`. Restricciones de `bookings` recreadas (ver tabla de arriba). Escrita a mano: los datos de comisión y de Mercado Pago se pierden (no había datos reales) |
| `teacher_profile_management` | 2026-12-15 | BE-13. `teacher_profiles`: `avatarUrl` → `avatarKey` (clave en el almacenamiento; nunca tuvo datos), nueva `acceptsPostClassQuestions` (`false` por defecto) y `CHECK` de formato del alias y de alias + titular juntos |
| `weekly_availability` | 2026-12-16 | BE-01. Tabla `weekly_availability` (agenda semanal del profesor) con sus `CHECK` y la restricción `EXCLUDE` contra bloques solapados del mismo día. Solo clases virtuales (BR-24): se quitan `modality` y `location` de `availability_slots` y el enum `Modality` |
| `generated_slots` | 2026-12-16 | BE-02. `availability_slots.fromWeeklyAgenda` (los genera la agenda) e índice `(teacherProfileId, status, startsAt)` |
| `transfer_payment_flow` | 2026-12-16 | BE-08. `availability_slots.blockRegeneration` (horario cerrado a propósito que la agenda no regenera), `bookings.confirmationReminderAt` (recordatorio de BR-12 ya enviado) e índice `(status, paymentReportedAt)` para el job de reservas |
| `processed_events` | 2026-12-17 | BE-05. Tabla `processed_events` (`consumer`, `eventId`, `processedAt`; clave `consumer + eventId`): eventos que ya procesó cada consumer de RabbitMQ, para descartar los repetidos. Se borran a los 30 días |
| `email_notifications` | 2026-12-17 | BE-06. `bookings.classReminderAt` (recordatorio de la clase ya enviado al alumno) con índice `(status, classReminderAt, startsAt)`, y tabla `email_deliveries` (`eventId`, `template`, `recipient`, `sentAt`; clave `eventId + template`): emails ya enviados por cada evento, para no repetirlos si el evento se reintenta. Se borran a los 90 días |

**Datos de prueba:** `npm run db:seed` carga facultades y materias de ejemplo (`apps/api/prisma/seed.ts`). Es idempotente (upsert por `slug`). Hay que reemplazar el contenido por el de la universidad real antes de lanzar.

**Verificar que las restricciones quedaron aplicadas:**

```bash
docker exec estudioya-postgres psql -U estudioya -d estudioya -c "\d bookings"
```

Debe listar `bookings_no_student_overlap` (EXCLUDE), `bookings_one_active_per_student_slot` (índice único parcial) y los `CHECK` `bookings_amount_non_negative`, `bookings_rejection_has_reason`, `bookings_receipt_complete` y `bookings_refund_done_requires_due`.

**Regla importante:** una migración ya aplicada **no se edita**. Si Prisma dice *"The migration was modified after it was applied"*, solo en desarrollo se arregla con `npx dotenv -e ../../.env -- prisma migrate reset` (ejecutado dentro de `apps/api`), que **borra todos los datos** de la base local. Nunca en producción.
