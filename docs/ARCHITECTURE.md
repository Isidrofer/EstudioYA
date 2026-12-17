# Arquitectura de EstudioYA

> Documento vivo. Se actualiza en el mismo PR que cambia endpoints, puertos, contratos o reglas.
> Última actualización: 2026-12-16 · Leyenda de estado: ⬜ planificado · 🟨 en desarrollo · ✅ implementado

## Índice

1. [Visión general](#1-visión-general)
2. [Tecnologías](#2-tecnologías)
3. [Puertos y servicios](#3-puertos-y-servicios)
4. [Módulos del backend](#4-módulos-del-backend)
5. [Reglas de negocio](#5-reglas-de-negocio)
6. [Reglas de contrato de la API](#6-reglas-de-contrato-de-la-api)
7. [Endpoints REST](#7-endpoints-rest)
8. [Chat en tiempo real (WebSocket)](#8-chat-en-tiempo-real-websocket)
9. [Mensajería con RabbitMQ](#9-mensajería-con-rabbitmq)
10. [Variables de entorno](#10-variables-de-entorno)
11. [Seguridad](#11-seguridad)
12. [Decisiones y riesgos abiertos](#12-decisiones-y-riesgos-abiertos)

---

## 1. Visión general

Monolito modular ([ADR 0001](adr/0001-arquitectura-y-stack.md)): una web Next.js, una API NestJS y una base PostgreSQL, más RabbitMQ para trabajo asíncrono.

```mermaid
flowchart LR
  U[Navegador<br/>alumno / profesor / admin] -->|HTTPS| W[Web<br/>Next.js :3000]
  W -->|REST /api/v1| A[API NestJS :4000]
  U -->|WebSocket /chat| A
  A --> DB[(PostgreSQL<br/>host :5433)]
  A -->|publica eventos<br/>outbox| MQ[[RabbitMQ :5672]]
  MQ -->|consume| A
  A -->|suscripciones| MP[Mercado Pago]
  MP -->|webhooks| A
  A -->|SMTP| M[Email<br/>Mailpit en dev]
  A -->|archivos| S3[(Almacenamiento S3<br/>documentos, comprobantes y material)]
```

**Un solo proceso, varios roles:** la API también corre los *consumers* de RabbitMQ y el publicador del outbox. Si el volumen lo exige, se pueden separar en un proceso `worker` con el mismo código.

## 2. Tecnologías

| Capa | Tecnología | Versión | Notas |
|---|---|---|---|
| Runtime | Node.js | 22 LTS | `.nvmrc` |
| Backend | NestJS + TypeScript | Nest 11 | Módulos, DI, guards, WebSocket gateway |
| ORM | Prisma | 6 | Migraciones + SQL crudo para restricciones |
| Validación | Zod | 3 | Schemas compartidos en `packages/shared` |
| Auth | `@nestjs/jwt` + argon2 | — | JWT en cookies httpOnly; refresh rotativo |
| Seguridad HTTP | helmet, cookie-parser, `@nestjs/throttler` | — | Cabeceras, cookies y límite de tasa |
| Frontend | Next.js + React + TypeScript | Next 15 / React 19 | SSR para páginas públicas (SEO de profesores) |
| Datos en el cliente | TanStack Query | 5 | Cache de datos de la API y sesión (`useSession()`); ver §6 "Cliente web" |
| Base de datos | PostgreSQL | 16 | Extensión `btree_gist` |
| Mensajería | RabbitMQ | 3.13 | Local en Docker |
| Pagos | Mercado Pago Suscripciones | — | Solo para cobrar los planes de los alumnos ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)). Las clases se pagan por transferencia directa al profesor, fuera de la plataforma |
| Email | SMTP (Mailpit en dev; Resend o SES en prod) | — | |
| Archivos | Disco local en desarrollo (`StorageService`); S3-compatible (Cloudflare R2) previsto para producción | — | Almacenamiento **privado**; el código no cambia al migrar |
| Tiempo real | Socket.IO sobre el gateway de NestJS | — | |
| CI | GitHub Actions | — | `.github/workflows/ci.yml` |
| Tests | Vitest | 5 | `packages/shared` y `apps/api`. Archivos `*.spec.ts` junto al código; se corren con `npm test` y en el CI |

Pendientes de elegir cuando haga falta (no bloquean el MVP): tests end-to-end de la web (Playwright), logger (pino) y Sentry.

## 3. Puertos y servicios

| Servicio | Puerto | Protocolo | Entorno | Notas |
|---|---|---|---|---|
| Web (Next.js) | **3000** | HTTP | local | `npm run dev:web` |
| API (NestJS) | **4000** | HTTP + WebSocket | local | Prefijo `/api/v1`; chat en namespace `/chat` |
| PostgreSQL | **5433** (host) → 5432 (contenedor) | TCP | Docker | usuario/clave en `.env`; el puerto del host se cambia con `POSTGRES_PORT` |
| RabbitMQ (AMQP) | **5672** | AMQP | Docker | |
| RabbitMQ (panel) | **15672** | HTTP | Docker | http://localhost:15672 |
| Mailpit (SMTP) | **1025** | SMTP | Docker | |
| Mailpit (UI) | **8025** | HTTP | Docker | bandeja de emails de prueba |

Si un puerto está ocupado, cambiarlo en `.env` y en `docker-compose.yml`, y **actualizar esta tabla**.

> **Por qué PostgreSQL usa 5433 en el host:** en Windows con Docker Desktop (WSL), el proceso `wslrelay.exe` puede retener el 5432 sin reenviarlo al contenedor, y Prisma falla con `P1001: Can't reach database server`. Usar 5433 y `127.0.0.1` (en vez de `localhost`) lo evita. Ver [solución de problemas](../README.md#solución-de-problemas).

## 4. Módulos del backend

Cada módulo vive en `apps/api/src/modules/<nombre>/` con su controller, service, DTOs y tests.

| Módulo | Responsabilidad | Estado |
|---|---|---|
| `health` | Chequeo de salud | ✅ |
| `prisma` | Conexión global a la base (`PrismaService`) | ✅ |
| `auth` | Registro, login, logout, refresh, `me`, guards y roles (Google: pendiente) | ✅ |
| `users` | Perfil del usuario | ⬜ |
| `catalog` | Facultades y materias | ✅ |
| `teachers` | Solicitud de alta de profesor (datos, materias y precios, certificados). Búsqueda y perfil público (`TeachersController`). Perfil del profesor aprobado (`TeacherProfileController`, `teachers/me`): bio, consultas posclase, materias y precios, datos de cobro y foto. Pendiente: ranking real (`rankingScore`) | ✅ |
| `storage` | Almacenamiento privado de archivos (disco local en desarrollo) | ✅ |
| `availability` | Agenda semanal del profesor (`WeeklyAvailabilityController`, BE-01) y horarios reservables (BE-02): `SlotGenerationService` los genera desde la agenda para los próximos 28 días y los sincroniza al guardar la agenda, al cambiar precios y con un job diario (`SlotGenerationScheduler`); `AvailableSlotsController` los muestra al público | ✅ |
| `bookings` | Reservas (BE-04): crear con lock del profesor y bloqueo del horario, listar como alumno o profesor, detalle y cancelación según BR-13 (`BookingsController`). Pago por transferencia (BE-08): aviso con comprobante, confirmación, rechazo y devolución hecha, más los jobs de vencimiento, recordatorio, cancelación al inicio sin confirmar (BR-12) y grupales sin mínimo (BR-13) (`BookingJobsService`). Pendiente: pasar a `COMPLETED` (BE-09) | 🟨 |
| `subscriptions` | Planes, checkout y webhooks de Mercado Pago Suscripciones, estado de cada suscripción y beneficios por clave (`EntitlementsService`) | ⬜ |
| `content` | Material por materia y modelos de examen: subida, revisión del admin y acceso según los beneficios del usuario | ⬜ |
| `chat` | Conversaciones, mensajes, moderación, reportes | ⬜ |
| `reviews` | Reseñas y recálculo de puntaje | ⬜ |
| `support` | FAQ y tickets de contacto, incluida su gestión desde el admin (`/admin/faq`, `/admin/support/tickets`) | 🟨 |
| `admin` | Revisión manual de solicitudes de profesores. Pendiente: configuración y moderación (la gestión de soporte y FAQ vive en `support`) | ✅ |
| `notifications` | Emails transaccionales (BE-06): `EmailNotificationsService` consume `notifications.email`, lee el estado actual de la base, arma el email con plantillas propias (`email-templates.ts`, texto y HTML) y lo manda por SMTP con `MailerService` (nodemailer). Ver §9, *Emails* | ✅ |
| `messaging` | Conexión con RabbitMQ, topología, publicador del outbox y base para los consumers (reintentos, dead-letter y deduplicación) — BE-05. Vive en `src/messaging/` (transversal, global) | ✅ |

**Regla de dependencias:** un módulo usa a otro solo a través de su `Service` exportado o de eventos. Nunca consulta directamente las tablas de otro módulo.

## 5. Reglas de negocio

Las marcadas **(por confirmar)** son una propuesta inicial que el equipo debe validar.

| ID | Regla | Estado |
|---|---|---|
| BR-01 | **Sin comisión por las clases.** El alumno paga la clase por **transferencia directa al profesor**, que recibe el 100 %. EstudioYA no procesa, retiene ni distribuye ese dinero: solo registra el estado de la reserva ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)). El importe (`amountCents`) se congela al reservar. La comisión se quitó del código y de la base en BE-17. | Confirmada |
| BR-02 | Se cobra **por hora**. Importe de la reserva = `round(priceCents × duraciónEnMinutos / 60)`, donde `priceCents` es el precio por hora **por alumno** del slot. | Confirmada |
| BR-03 | El profesor fija su precio por materia y tipo de clase dentro de un rango (`PRICE_RANGE_CENTS` en `packages/shared/src/teacher-rules.ts`, hardcodeado): **individual $12.500–$25.000 por hora; grupal $8.000–$15.000 por hora por alumno** (definitivos, D-01). Antes de producción se mueve a `platform_settings` (editable por el admin, BE-12). Los precios guardados antes del cambio que quedan fuera del rango no se tocan, pero el profesor tiene que ajustarlos la próxima vez que edite esa materia. Se valida al guardar la solicitud (`422 PRICE_OUT_OF_RANGE`) y se validará al crear slots. Un cambio de rango no afecta slots ni reservas existentes. | Confirmada |
| BR-04 | El precio grupal por alumno debe ser **menor** que el precio individual de la misma materia y profesor. Se valida al guardar la solicitud y al editar los precios del perfil (`422 PRICE_OUT_OF_RANGE`, `teacher-prices.ts`) y en el navegador. | Confirmada (D-02) |
| BR-05 | Clase individual: cupo 1. Clase grupal: `minStudents` y `maxStudents` los define el profesor al crear el slot. | Confirmada |
| BR-06 | Al reservar se retiene el cupo y la reserva queda `PENDING_PAYMENT`: el alumno ve el monto, el alias y el titular del profesor y tiene **10 minutos** (nunca más allá de 2 h antes del inicio) para transferir y avisar ("Ya transferí", opcional). Si vence sin aviso ni confirmación, pasa a `EXPIRED` y libera el cupo. `PENDING_PAYMENT` y `PAYMENT_REPORTED` ocupan cupo. Plazos en `platform_settings` (`booking.paymentWindowMinutes`); valor por defecto `BOOKING_PAYMENT_WINDOW_MINUTES`. | Confirmada (D-02) |
| BR-07 | No se permiten solapamientos: ni dos slots abiertos de un profesor, ni dos reservas activas de un alumno. Lo garantiza la base de datos. | Confirmada |
| BR-08 | Solo se puede reseñar una reserva `COMPLETED`, por el alumno que la hizo, una sola vez, con puntaje entero de 1 a 5. Sin edición en el MVP. | Confirmada |
| BR-09 | Una reserva pasa a `COMPLETED` cuando termina el horario del slot y no hay reclamo abierto. Lo hace un job; solo pasan las reservas `CONFIRMED`. | Confirmada (D-02) |
| BR-10 | **Ranking de recomendados:** `score = bayes × (1 + w·min(1, horas90d / H)) × (1 − cancelRate)`, con `bayes = (v/(v+m))·R + (m/(v+m))·C` (R = promedio del profesor, v = reseñas, C = promedio global, m = mínimo de reseñas). Parámetros iniciales: `m = 5`, `w = 0.2`, `H = 20 h`. Se recalcula en el job `ratings.recalculate` y se guarda en `teacher_profiles.rankingScore`. | (parámetros por ajustar) |
| BR-11 | Un profesor solo aparece en búsquedas si está `APPROVED`. Para recibir reservas debe tener cargados su alias y el titular de la cuenta (BR-20). | Confirmada |
| BR-18 | **Alta de profesores.** Flujo: el usuario se registra (alumno) → completa su solicitud (`DRAFT`: tipo, facultad, carrera, bio, materias con precios) → sube la documentación → la envía (`PENDING`) → un admin la revisa **manualmente** → `APPROVED` (el usuario pasa a `TEACHER`) o `REJECTED` con motivo (puede corregir y reenviar). Documentación obligatoria: *estudiante avanzado* = certificado de alumno regular **y** certificado de materias aprobadas; *graduado* = título. Archivos PDF, JPG o PNG, máx. 5 MB, validados por contenido (no por extensión). Solo el admin puede descargarlos. | Confirmada |
| BR-12 | **El profesor confirma el pago.** La reserva pasa a `CONFIRMED` solo cuando el profesor confirma que recibió la transferencia (con o sin aviso previo del alumno). El comprobante es opcional y auxiliar. El profesor tiene **24 h** desde el aviso, y nunca más allá del inicio de la clase (`booking.confirmWindowHours`); si llega el inicio sin confirmar, la reserva pasa a `CANCELLED` con `cancelledBy = SYSTEM` y cuenta como cancelación del profesor. Si no recibió el pago, la rechaza con motivo (`REJECTED`) y se libera el cupo. | Confirmada (D-02) |
| BR-13 | Política de cancelación: el alumno cancela sin costo hasta **24 h antes** (devolución total); después, sin devolución. Si cancela el profesor, devolución total al alumno. Si una grupal no llega a `minStudents` a las 24 h previas, se cancela con devolución. **La devolución la hace el profesor por transferencia:** la reserva queda con `refundDue` y el profesor marca "Devolución hecha". Si no lo hace, el alumno reclama por soporte y el admin puede suspenderlo. | Confirmada (D-02) |
| BR-14 | Chat: solo entre alumno y profesor, habilitado al existir una reserva entre ambos. Insultos: el mensaje se bloquea. Todo mensaje bloqueado o marcado queda registrado. **No se bloquean teléfonos, emails, links ni otros canales de contacto:** ese bloqueo protegía la comisión y, sin comisión (ADR 0003), ya no hace falta. Se mantienen el filtro de insultos y los reportes de mensajes. | Confirmada (D-02) |
| BR-15 | Registro solo para mayores de 18 años: se exige declaración explícita y aceptación de términos; se guarda fecha y versión (`adultDeclaredAt`, `termsAcceptedAt`, `termsVersion`). La versión vigente es `CURRENT_TERMS_VERSION` (`packages/shared`), hoy `0.1-borrador` hasta que un abogado revise los textos. | Confirmada |
| BR-17 | Todo usuario nuevo es `STUDENT`. El rol `TEACHER` solo se asigna al aprobar una solicitud de profesor (BR-11); `ADMIN` se asigna manualmente en la base. | Confirmada |
| BR-16 | Todas las fechas se almacenan y transmiten en UTC; la interfaz las muestra en `America/Argentina/Buenos_Aires`. | Confirmada |
| BR-19 | **Suscripción del alumno:** planes Gratis, Plus y Pro ([PLANES](PLANES.md)). Solo para alumnos; no hay plan pago para profesores. Cobro mensual con Mercado Pago Suscripciones. Los beneficios se activan solo con un estado verificado en el backend (webhook firmado + consulta a Mercado Pago), nunca por la redirección del navegador. Baja en cualquier momento: los beneficios siguen hasta `currentPeriodEnd`. Precios: Plus $15.000 y Pro $30.000 por mes (D-09). Beneficios exactos de cada plan: en pausa (D-10) | Confirmada (beneficios en pausa, D-10) |
| BR-20 | **Datos de cobro del profesor:** alias (6 a 20 caracteres: letras, números, punto y guion) y titular de la cuenta. No se muestran en el perfil público ni en la búsqueda: solo los ve el alumno de una reserva `PENDING_PAYMENT` o `PAYMENT_REPORTED`. | Confirmada |
| BR-21 | **Beneficios por clave:** cada beneficio es una clave (`content.full`, `exams.solutions`, `chat.post_class`, `ads.hidden`…) asignada a los planes en la base. El código pregunta por la clave, nunca por el nombre del plan. Ninguna función necesaria para buscar, reservar, pagar o reseñar una clase requiere un plan pago. | Confirmada |
| BR-22 | **Chat posclase (Pro):** solo con profesores que aceptan consultas y con los que el alumno tuvo una clase `COMPLETED`; ventana de 7 días y hasta 3 consultas por clase; el profesor puede cerrarlo ([PLANES §4](PLANES.md#4-chat-posclase-pro)). | Confirmada (D-12) |
| BR-23 | **Sin anuncios al lanzar.** Cuando existan, solo en el plan Gratis y nunca en reserva, datos de transferencia, chat, formularios ni páginas de cuenta ([PLANES §6](PLANES.md#6-anuncios-futuro)). Proveedor: Google (AdSense), con consentimiento de cookies. | Confirmada (D-14; no antes de la etapa 6) |
| BR-24 | **Solo clases virtuales.** No hay clases presenciales: toda clase es por videollamada, con el link externo que pega el profesor (D-03). Por eso no existe la modalidad ni el lugar en la agenda ni en los horarios. | Confirmada (2026-12-16) |

## 6. Reglas de contrato de la API

Reglas obligatorias para todos los endpoints. Los schemas de entrada/salida se definen con Zod en `packages/shared` y los usan tanto la API como la web.

### Generales

1. **Base URL:** `/api/v1`. Los cambios incompatibles requieren `/api/v2`; los compatibles (campos opcionales nuevos) no cambian la versión.
2. **Formato:** JSON UTF-8 (`Content-Type: application/json`). Propiedades en **camelCase**.
3. **Fechas:** ISO 8601 en UTC con sufijo `Z` (`2026-11-02T14:30:00.000Z`).
4. **Dinero:** siempre un **entero en centavos** más la moneda. Ejemplo: `{ "amountCents": 850000, "currency": "ARS" }` equivale a $8.500,00. Prohibido usar decimales o strings formateados.
5. **IDs:** UUID v4 como string.
6. **Enums:** strings en MAYÚSCULAS con guion bajo (`PENDING_PAYMENT`). Agregar valores nuevos es compatible; el cliente debe tolerar valores desconocidos.
7. **Campos nulos:** un campo ausente significa "no enviado"; `null` significa "sin valor". Los `PATCH` solo modifican los campos enviados.
8. **Prohibido** devolver datos sensibles: `passwordHash`, tokens de Mercado Pago, claves de almacenamiento de documentos y comprobantes, y el alias del profesor fuera de los casos de BR-20.

### Autenticación y autorización

9. **Access token** (JWT, 15 min) y **refresh token** (opaco, 30 días, rotativo) viajan en cookies `httpOnly`, `Secure` (en producción), `SameSite=Lax`. No se exponen a JavaScript.
10. Rutas mutantes (`POST/PUT/PATCH/DELETE`) exigen además el header `X-Requested-With: estudioya` como defensa CSRF básica; el CORS solo permite `WEB_URL`.
11. Roles: `STUDENT`, `TEACHER`, `ADMIN`. Cada endpoint declara el rol requerido (columna *Acceso* en §7). Un usuario solo accede a sus propios recursos (reservas, chats, comprobantes, suscripciones) salvo `ADMIN`.
12. Respuestas: `401` si no hay sesión válida, `403` si hay sesión pero sin permiso, `404` también cuando el recurso existe pero pertenece a otro usuario (no revelar existencia).

### Cliente web

La web llama a la API **solo** con el módulo [`apps/web/src/lib/api.ts`](../apps/web/src/lib/api.ts) (`api.get/post/put/patch/delete` o `apiFetch`), nunca con `fetch` directo:

- Envía siempre `credentials: 'include'` y `X-Requested-With: estudioya`. Si el `body` es un objeto lo manda como JSON; si es `FormData`, como multipart.
- Las respuestas con error se convierten en `ApiError` (`status`, `code`, `title`, `detail`, `fieldErrors`). Si la API no responde, `code` es `NETWORK_ERROR` y `status` es `0`.
- Ante un `401` llama a `POST /auth/refresh` y repite la request **una vez**. El refresh es "de un solo vuelo": si varias requests reciben `401` a la vez, comparten la misma llamada, porque reusar un refresh token ya rotado revoca todas las sesiones (regla 9). No se intenta en `/auth/login`, `/auth/register`, `/auth/refresh` ni `/auth/logout`.
- La sesión vive en la cache de TanStack Query con la clave `['auth','me']`. El hook `useSession()` devuelve `{ user, status }` (`loading` · `authenticated` · `unauthenticated`); sin sesión, `user` es `null` y no hay error. Tras login o logout se actualiza con `queryClient.setQueryData(SESSION_QUERY_KEY, ...)`. Si el refresh falla, la sesión pasa a `null` en toda la app.
- Solo se usa en Client Components (`"use client"`): en el servidor de Next no están las cookies del usuario.
- `NEXT_PUBLIC_API_URL` se lee de `apps/web/.env.local` (Next no carga el `.env` de la raíz); si no está, se usa `http://localhost:4000/api/v1`.
- **Formularios:** se validan en el navegador con el mismo schema de `packages/shared` que usa la API (`schema.safeParse`); los mensajes de los schemas están en español porque los muestran ambos lados. Los `errors[]` de un `400` se muestran junto a su campo con `apiErrorToFormErrors()` (`apps/web/src/lib/form-errors.ts`); el resto (`401`, `429`, red, `5xx`) como mensaje general. El registro trata el `409` (email repetido) con un aviso y un link al login.
- **Login y registro** (`/login`, `/registro`): al responder bien, guardan el `AuthUser` con `setQueryData(SESSION_QUERY_KEY, user)` y `useRedirectWhenAuthenticated()` lleva a `?next=` (solo rutas internas, nunca de vuelta a `/login` o `/registro`; ver `apps/web/src/lib/redirect.ts`) o al inicio. Con sesión ya iniciada, esas páginas redirigen solas.
- **Logout:** `useLogout()` llama a `POST /auth/logout` y hace una navegación completa a `/`, que descarta de memoria todos los datos del usuario anterior.
- **Rutas privadas:** van dentro del grupo `apps/web/src/app/(privado)/` (el nombre no aparece en la URL), cuyo layout usa `RequireAuth`. Mientras la sesión carga muestra una espera; sin sesión redirige a `/login?next=<ruta>`; si la API falló (no un `401`) ofrece reintentar en vez de redirigir. Se hace en el cliente y no con middleware de Next porque las cookies pertenecen al dominio de la API (en producción el servidor de la web no las ve). La API sigue siendo la que protege los datos. Rutas privadas actuales: `/mi-cuenta`, `/quiero-ser-profesor`, `/mis-reservas`, `/cobros`, `/mi-perfil` y `/admin`.
- **Quiero ser profesor (FE-07):** `/quiero-ser-profesor` muestra el asistente de 4 pasos (datos, materias y precios, documentación, revisar y enviar) mientras la solicitud no existe o está en `DRAFT`, y una pantalla de estado si está `PENDING`, `APPROVED`, `SUSPENDED` o `REJECTED` (con el motivo y la opción de corregirla). Los pasos 1 y 2 se guardan juntos con `PUT /teacher-applications/me` al pasar al paso 3, porque la API exige la solicitud completa con al menos una materia; los certificados se suben de a uno y `missingDocuments` decide qué falta. Los precios se escriben en pesos y se mandan en centavos; se validan en el navegador con `teacherApplicationSchema`, `isPriceInRange` y la regla BR-04, y los `errors[]` de la API (`subjects.0.individualPriceCents`, etc.) vuelven a su campo y a su paso. Hooks en `apps/web/src/hooks/use-teacher-application.ts`.
- **Panel de administración (FE-08):** `/admin` (redirige a `/admin/solicitudes`) vive en `app/(privado)/admin/`, cuyo layout agrega `RequireRole role="ADMIN"` (`components/auth/require-role.tsx`) dentro de `RequireAuth`: un usuario sin el rol ve "No tenés acceso" en vez de la pantalla (los datos igual los protege la API con `403`). Pestañas Pendientes / Aprobadas / Rechazadas con contador, tabla paginada y detalle al costado; el estado vive en la URL (`?estado=&pagina=&solicitud=`). Aprobar pide confirmación; rechazar exige el motivo de `rejectApplicationSchema`. Un `409` (otro admin ya la revisó) se informa y se vuelven a pedir los datos. Los documentos se bajan con `apiDownload()` de `lib/api.ts` (blob con cookies, CSRF y renovación de sesión; un `<a href>` directo a la API no renovaría el access token). Hooks en `hooks/use-admin-applications.ts`. El link "Admin" del header y la tarjeta de `/mi-cuenta` solo aparecen para `ADMIN`.
- **Reservas (FE-10):** se reserva desde los horarios del perfil (`app/profesores/[teacherId]/available-slots.tsx`): "Reservar" abre una confirmación debajo del horario y `POST /bookings` lleva a `/mis-reservas/:bookingId`. Sin sesión, "Reservar" va a `/login?next=<perfil>`. Un `409 SLOT_UNAVAILABLE` se muestra arriba de la lista (el horario desaparece al actualizarla). `/mis-reservas/:bookingId` muestra lo que corresponde a cada estado; usa los permisos que manda la API (`canReportPayment`, `canCancel`) en vez de repetir las reglas, y solo explica de antemano la devolución de BR-13 al cancelar (`components/bookings/booking-helpers.ts`). Mientras la reserva espera el pago o la confirmación se vuelve a pedir cada 30 s y al volver a la pestaña; la cuenta regresiva del plazo (`hooks/use-now.ts`) vuelve a pedirla al llegar a cero. El comprobante se revisa en el navegador (tipo y 5 MB) y se manda como `FormData`. `/mis-reservas` lista con `GET /bookings?role=student&when=upcoming|past` (por fecha: una clase cancelada que todavía no pasó sigue en Próximas), de a 10, con la pestaña en la URL (`?ver=pasadas`). Hooks en `hooks/use-bookings.ts`; cada cambio actualiza el detalle, las listas y los horarios del profe.
- **Mi perfil de profesor (FE-21):** `/mi-perfil` (`app/(privado)/mi-perfil/`) usa `GET /teachers/me`: `404` o `409` muestran `NotATeacher` (`components/teachers/not-a-teacher.tsx`, también en Cobros) y un perfil `SUSPENDED` se muestra sin poder editarse. El aviso de estado sale de `canReceiveBookings` y `missingForBookings`. Cada parte guarda por separado: foto (`POST`/`DELETE /teachers/me/avatar`), "Sobre mí" (`PATCH /teachers/me` con solo lo que cambió) y cada materia (`PUT`/`DELETE /teachers/me/subjects/:id`). Los precios se validan antes con `lib/prices.ts` (rango de BR-03 y BR-04), el mismo módulo que usa la solicitud de FE-07; los errores de la API (`422 PRICE_OUT_OF_RANGE` por campo, `409` al quitar una materia) se muestran en la fila. Cada respuesta trae el perfil completo y reemplaza el de la cache; además se invalidan la búsqueda, el perfil público y los horarios del profe. Hooks en `hooks/use-teacher-profile.ts`.
- **Cobros del profesor (FE-19):** `/cobros` (`app/(privado)/cobros/`) decide el acceso con `GET /teachers/me/payment-info`: `404` (sin perfil de profesor) o `409` (solicitud sin aprobar) muestran un aviso con link a `/quiero-ser-profesor`; el link "Cobros" del header solo aparece con rol `TEACHER`. Las listas salen de `GET /bookings?role=teacher&status=…` (`PAYMENT_REPORTED` y `PENDING_PAYMENT` con `when=upcoming`; `CANCELLED` sin `when`, filtrando `canMarkRefundDone` en el navegador), de a 50, y se vuelven a pedir cada minuto y al volver a la pestaña. Los botones salen de `canConfirm`, `canReject` y `canMarkRefundDone`. Confirmar y marcar la devolución piden una segunda confirmación; rechazar sugiere un motivo editable. Un `409` (la reserva cambió mientras tanto) se muestra arriba de la sección, porque la tarjeta desaparece al actualizar. El comprobante se baja con `apiDownload()`, como los documentos de FE-08. Hooks en `hooks/use-teacher-payments.ts`.
- **Búsqueda de profesores (FE-05):** `/buscar` es pública. El filtrado lo hace la API (`GET /teachers`); la web solo arma la consulta. El estado vive en la URL (`?q=&facultyId=&subjectId=&classType=&minPrice=&maxPrice=&sort=&page=`, con los precios en **pesos** para que sea legible; se pasan a centavos al llamar a la API) y lo inválido se ignora (`app/buscar/search-state.ts`). El texto y los precios usan debounce (`hooks/use-debounced-draft.ts`) y la lista mantiene los resultados anteriores mientras llega la búsqueda nueva. Las tarjetas (`components/teachers/teacher-card.tsx`) muestran el precio "desde" individual y grupal de la materia o facultad filtrada y la etiqueta "Clases virtuales" (BR-24: no hay filtro de modalidad). "Ver perfil" lleva a `/profesores/:teacherId`, una versión base del perfil (datos, bio, materias y precios) que completa FE-06. Las materias de `/explorar` enlazan a `/buscar?subjectId=`. Hooks en `apps/web/src/hooks/use-teachers.ts`.
- **Mockups (FE-14, FE-20):** `apps/web/src/app/mockups/` contiene pantallas estáticas para acordar el diseño (ver [MOCKUPS.md](MOCKUPS.md)). No llaman a la API: sus datos de ejemplo (`_data.ts`) tienen la forma de los DTOs de `packages/shared`. Tienen `noindex`, no se enlazan desde el sitio y se borran cuando existan las pantallas reales. Las carpetas con `_` (`_components`, `_data.ts`) no generan rutas en Next.

### Errores

13. Todos los errores usan `application/problem+json` (RFC 7807) con el tipo `ProblemDetails` de `packages/shared`:

```json
{
  "type": "urn:estudioya:error:slot-unavailable",
  "title": "El horario ya no está disponible",
  "status": 409,
  "code": "SLOT_UNAVAILABLE",
  "detail": "El cupo se completó mientras reservabas.",
  "traceId": "0b6f3c9e-…"
}
```

Validación (`400`): igual, con `code: "VALIDATION_ERROR"` y `errors: [{ "field": "email", "message": "…" }]`.

14. **Códigos de estado:** `200` lectura/actualización · `201` creación (con `Location`) · `204` sin contenido (logout, borrados) · `400` validación · `401` · `403` · `404` · `409` conflicto de estado (cupo, solapamiento) · `422` regla de negocio incumplida (precio fuera de rango) · `429` límite de tasa · `5xx` error del servidor.
15. Los **códigos de error** (`code`) son un contrato estable; el cliente decide su lógica por `code`, nunca por el texto. Lista en `packages/shared/src/errors.ts`.

### Listados

16. **Paginación por página:** `?page=1&pageSize=20` (máx. 50). Respuesta:

```json
{ "data": [ … ], "meta": { "page": 1, "pageSize": 20, "total": 134, "totalPages": 7 } }
```

17. **Orden:** `?sort=recommended` (por defecto en profesores), `price_asc`, `price_desc`, `rating_desc`. Valores no soportados devuelven `400`.
18. Los endpoints de un solo recurso devuelven el objeto directamente, sin envoltorio `data`.

### Idempotencia y concurrencia

19. `POST /subscriptions/checkout` exige el header `Idempotency-Key` (UUID). Repetir la misma clave devuelve la respuesta original; no crea otra suscripción.
20. Los **webhooks de Mercado Pago** (suscripciones) se procesan de forma idempotente (`webhook_events` con clave única `provider + eventKey`) y deben responder `200` rápido; el trabajo pesado va a RabbitMQ.
21. La reserva se resuelve en una transacción con bloqueo del slot (ver [DATABASE.md](DATABASE.md#control-de-cupo-en-clases-grupales)). Ante conflicto, `409 SLOT_UNAVAILABLE` o `409 BOOKING_OVERLAP`.

### Límites

22. Límite de tasa por IP y usuario: login y registro 10/min; formulario de contacto (`POST /support/tickets`) 5/min; resto 120/min; mensajes de chat 30/min. Exceso ⇒ `429` con `Retry-After`.
23. Tamaño máximo de body JSON: 100 KB. Documentos de verificación y comprobantes de pago: PDF/JPG/PNG, máx. 5 MB, subidos como `multipart/form-data` a la API (que valida el contenido y los guarda en el almacenamiento privado). Excederlo devuelve `413`.

## 7. Endpoints REST

> **🟨 = código escrito, pendiente de verificar en local.** Pasa a ✅ cuando se probó con los archivos `.http` de `apps/api/requests/`.
> Ejemplos listos para ejecutar: [`auth-y-catalogo.http`](../apps/api/requests/auth-y-catalogo.http), [`profesores-y-admin.http`](../apps/api/requests/profesores-y-admin.http) y [`faq-y-soporte.http`](../apps/api/requests/faq-y-soporte.http) (extensión *REST Client* de VS Code).

Prefijo `/api/v1`. *Acceso:* **P** público · **S** estudiante · **T** profesor aprobado · **A** admin · **U** cualquier usuario autenticado.

### Salud

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/health` | P | Estado del servicio, de la mensajería (`messaging`) y eventos sin publicar (`outboxPending`) | ✅ |

### Autenticación

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| POST | `/auth/register` | P | Alta de usuario. **Siempre como `STUDENT`**; para ser profesor se usa `/teacher-applications`. Devuelve `201` con el usuario y deja la sesión iniciada (`registerSchema`). Email repetido: `409 CONFLICT`. Límite: 10/min | ✅ |
| POST | `/auth/login` | P | Inicia sesión y setea cookies (`loginSchema`). Credenciales inválidas: `401` genérico. Límite: 10/min | ✅ |
| POST | `/auth/logout` | P | Revoca el refresh token y limpia cookies (`204`). Funciona aunque la sesión haya vencido | ✅ |
| POST | `/auth/refresh` | P (cookie) | Rota el refresh token (`204` + cookies nuevas). Si se reusa un token ya rotado se revocan todas las sesiones del usuario | ✅ |
| GET | `/auth/google` · `/auth/google/callback` | P | Login con Google | ⬜ |
| GET | `/auth/me` | U | Usuario autenticado | ✅ |

### Catálogo

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/faculties` | P | Lista de facultades (`FacultyDto[]`, sin paginar: catálogo corto) | ✅ |
| GET | `/faculties/:facultyId/subjects` | P | Materias de una facultad (`SubjectDto[]`). Facultad inexistente: `404` | ✅ |
| GET | `/subjects?q=&facultyId=&page=&pageSize=` | P | Búsqueda de materias por nombre, paginada (`Paginated<SubjectDto>`) | ✅ |

### Profesores

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/teachers` | P | Búsqueda de profesores `APPROVED` con cuenta activa (`Paginated<TeacherCardDto>`). Filtros: `q` (texto libre, 1 a 80 caracteres: cada palabra debe aparecer en el nombre, el apellido o una materia que dicta; sin distinguir mayúsculas, sí tildes), `facultyId` (facultad de la materia), `subjectId`, `classType`, `minPrice` y `maxPrice` (centavos por hora), `minRating`, `sort` (`recommended` por defecto, `price_asc`, `price_desc`, `rating_desc`), `page`, `pageSize`. Los filtros de materia, tipo de clase y precio se evalúan sobre la **misma** materia del profesor. Sin filtro de modalidad: todas las clases son virtuales (BR-24). Ver nota abajo | ✅ |
| GET | `/teachers/:teacherId` | P | Perfil público (`TeacherProfileDto`): bio, materias con precios y estadísticas. Profesor inexistente o no aprobado: `404` | ✅ |
| GET | `/teachers/:teacherId/avatar` | P | Foto de perfil (JPG o PNG) de un profesor visible; `404` si no tiene. La URL de los DTOs (`avatarUrl`) lleva `?v=` y cambia con cada foto. Responde con `Cache-Control: public, max-age=86400` y `Cross-Origin-Resource-Policy: cross-origin` (para mostrarla desde la web) | ✅ |
| GET | `/teachers/:teacherId/reviews?page=&pageSize=` | P | Reseñas del perfil público (`Paginated<TeacherReviewDto>`), de la más nueva a la más vieja, de a 10 por defecto (máximo 50). Del alumno solo va "Nombre I." (`reviewAuthorName`), nunca su id ni su email; cada reseña trae la materia de la clase. Profesor no visible: `404` | ✅ |
| GET | `/teachers/:teacherId/availability?from=&to=&subjectId=` | P | Horarios reservables (`TeacherAvailabilityDto`): abiertos, con lugar libre (`seatsLeft` = cupo − reservas activas) y que empiezan después del corte de 2 h de BR-06 (`BOOKING_CUTOFF_HOURS_BEFORE_START`). Incluye `amountCents` de BR-02 y **no** el link de videollamada. Por defecto, desde ahora hasta 28 días; rango máximo 31 días. Profesor no visible: `404`; sin alias y titular cargados (BR-20): lista vacía | ✅ |
| GET | `/teachers/me` | T | Perfil propio completo (`TeacherOwnProfileDto`): datos, materias, datos de cobro y `canReceiveBookings` / `missingForBookings` (`APPROVAL`, `SUBJECTS`, `PAYMENT_INFO`). Se puede leer también estando `SUSPENDED` | ✅ |
| PATCH | `/teachers/me` | T | Edita `bio` y `acceptsPostClassQuestions` (`teacherProfileUpdateSchema`). Tipo, facultad, carrera y año de egreso están verificados con la documentación y no se editan (`400`; se cambian por soporte) | ✅ |
| PUT | `/teachers/me/subjects/:subjectId` | T | Agrega la materia o **reemplaza** sus precios (`teacherSubjectPricesSchema`): el precio que no se manda deja de ofrecerse. Rango y BR-04: `422 PRICE_OUT_OF_RANGE`. Los horarios generados sin reservas pasan al precio nuevo al momento (BE-02); las reservas conservan su importe | ✅ |
| DELETE | `/teachers/me/subjects/:subjectId` | T | Deja de dictar la materia. `409` si es la única, si tiene horarios abiertos a futuro o si la usa algún bloque de la agenda semanal | ✅ |
| POST | `/teachers/me/avatar` | T | Sube o reemplaza la foto (`multipart/form-data`, campo `file`, JPG o PNG, máx. 2 MB). Se valida por contenido y se le quitan los metadatos (EXIF/GPS, textos) salvo la orientación | ✅ |
| DELETE | `/teachers/me/avatar` | T | Borra la foto (`204`) | ✅ |
| POST | `/teachers/me/availability` | T | Crea slot (`subjectId`, `classType`, `startsAt`, `endsAt`, cupos, link) | ⬜ |
| DELETE | `/teachers/me/availability/:slotId` | T | Cancela slot (cancela sus reservas; las ya pagadas quedan con devolución pendiente, BR-13) | ⬜ |
| GET | `/teachers/me/weekly-availability` | T | Agenda semanal (`WeeklyAvailabilityDto`): bloques ordenados por día y hora, con `classesPerWeek`. Horas `HH:MM` en hora de Argentina; `weekday` 1 = lunes … 7 = domingo. Se puede leer también estando `SUSPENDED` | ✅ |
| PUT | `/teachers/me/weekly-availability` | T | Reemplaza la agenda completa en una transacción (`weeklyAvailabilitySchema`, hasta 50 bloques; `{ blocks: [] }` la vacía). Bloques que se pisan el mismo día: `400` en el bloque que se pisa | ✅ |
| POST | `/teachers/me/weekly-availability` | T | Agrega un bloque (`weeklyAvailabilityBlockSchema`): día, `startTime`/`endTime` en punto o y media (fin hasta `24:00`), materia, `classType`, `modality`, `classDurationMinutes` (60, 90 o 120; el bloque tiene que partirse en clases enteras), cupos (grupal: 2 a 20) y `meetingUrl` https, obligatorio (D-03; todas las clases son virtuales, BR-24). La materia tiene que estar en su perfil con precio para ese tipo de clase (`400`). Si se pisa con otro bloque del mismo día: `409` | ✅ |
| PUT | `/teachers/me/weekly-availability/:blockId` | T | Reemplaza un bloque (mismas reglas). `404` si no es suyo | ✅ |
| DELETE | `/teachers/me/weekly-availability/:blockId` | T | Borra un bloque (`204`) | ✅ |
| GET · PUT | `/teachers/me/payment-info` | T | Lee / guarda alias y titular juntos (`teacherPaymentInfoSchema`). Obligatorios para recibir reservas (BR-20) | ✅ |

> **Nota sobre la búsqueda:** el orden `recommended` usa `rankingScore` (hoy 0 para todos) y desempata por fecha de aprobación. Los órdenes por precio se calculan en memoria sobre filas livianas (id + precios) de los profesores que cumplen los filtros, y recién después se cargan los datos completos de la página pedida. Es suficiente para la beta; si el volumen crece, mover ese paso a SQL. `rankingScore`, el estado y los datos de cobro nunca se exponen. En `q`, los comodines de LIKE (`%`, `_`) se escapan a mano: `contains` de Prisma no lo hace.

### Alta de profesores

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| PUT | `/teacher-applications/me` | U | Crea o reemplaza la solicitud (`teacherApplicationSchema`): tipo, facultad, carrera, bio y materias con precios. Solo en `DRAFT` o `REJECTED` (si no, `409`). Precio fuera de rango: `422 PRICE_OUT_OF_RANGE` | ✅ |
| GET | `/teacher-applications/me` | U | Estado de la solicitud, documentos subidos y `missingDocuments`. `404` si no inició una | ✅ |
| POST | `/teacher-applications/me/documents` | U | Sube un archivo (`multipart/form-data`: `kind` + `file`). Un archivo por tipo: el nuevo reemplaza al anterior. Devuelve `201` | ✅ |
| DELETE | `/teacher-applications/me/documents/:documentId` | U | Borra un documento (`204`) | ✅ |
| POST | `/teacher-applications/me/submit` | U | Envía a revisión (`PENDING`). Si falta documentación: `422` con el detalle | ✅ |

### Reservas y pagos por transferencia

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| POST | `/bookings` | S | Reserva un horario `{ slotId }` (`createBookingSchema`): queda `PENDING_PAYMENT` y devuelve `BookingDto` con `amountCents` (BR-02), `paymentDueAt` (10 min, nunca después de 2 h antes del inicio, BR-06) y alias y titular del profesor (BR-20). `201` con `Location`. Errores: horario lleno, cancelado, a menos de 2 h o profesor que no recibe reservas → `409 SLOT_UNAVAILABLE`; otra clase activa que se pisa → `409 BOOKING_OVERLAP`; ya reservado por el mismo alumno o clase propia → `409 CONFLICT`; un admin → `403` | ✅ |
| GET | `/bookings?role=&when=&status=&page=&pageSize=` | S, T | Mis reservas (`Paginated<BookingDto>`): `role=student` (por defecto) o `role=teacher` (las de mis clases; `404` si no tengo perfil de profesor). `when=upcoming` (no terminadas, de la más próxima) o `when=past` (terminadas, de la más reciente) | ✅ |
| GET | `/bookings/:bookingId` | S, T | Detalle (`BookingDto`). Solo para el alumno de la reserva y el profesor de la clase (si no, `404`). El alumno ve el alias mientras la reserva espera el pago y el link con la reserva `CONFIRMED`; el profesor ve el link siempre. Trae `canCancel` y `freeCancellationUntil` | ✅ |
| POST | `/bookings/:bookingId/payment-report` | S | "Ya transferí", con comprobante opcional (`multipart/form-data`, campo `file`, PDF/JPG/PNG, 5 MB; se valida por contenido). Desde `PENDING_PAYMENT` dentro del plazo pasa a `PAYMENT_REPORTED`; desde `PAYMENT_REPORTED` y antes del inicio reemplaza el comprobante (`canReportPayment`). Solo el alumno de la reserva (`403` si es el profesor, `404` otro); estado o plazo que no corresponde → `409`; formato inválido → `400`; más de 5 MB → `413` | ✅ |
| GET | `/bookings/:bookingId/payment-proof` | T, A | Descarga el comprobante (solo el profesor de la clase y admins; si no, `404`). Sin comprobante → `404`. El profesor ve en el `BookingDto` `paymentProof: { mimeType, sizeBytes }` | ✅ |
| POST | `/bookings/:bookingId/confirm` | T | El profesor confirma que recibió el pago: `CONFIRMED` (BR-12) y el alumno pasa a ver el link. Desde `PENDING_PAYMENT` o `PAYMENT_REPORTED` y antes del inicio (`canConfirm`); si no, `409`. Solo el profesor de la clase (`403`) | ✅ |
| POST | `/bookings/:bookingId/reject` | T | El profesor no recibió el pago o rechaza la reserva `{ reason }` (`rejectBookingSchema`, 10 a 500 caracteres): `REJECTED` con `rejectionReason`, libera el lugar. Mismos estados que confirmar (`canReject`) | ✅ |
| POST | `/bookings/:bookingId/cancel` | S, T | Cancela según BR-13 (`cancelBookingSchema`): antes del inicio y con la reserva activa (si no, `409`). Alumno: devolución (`refundDue`) si ya había transferido y faltan 24 h o más. Profesor: motivo obligatorio y siempre devolución si había pago. Libera el lugar | ✅ |
| POST | `/bookings/:bookingId/refund-done` | T | El profesor marca la devolución como hecha (`refundDoneAt`). Solo con `CANCELLED`, `refundDue` y sin marcar (`canMarkRefundDone`); si no, `409` | ✅ |

> **Nota sobre las reservas (BE-04):** la reserva toma el mismo lock por profesor que la sincronización de horarios (BE-02, `teacherSlotsLockKey`) y después bloquea la fila del horario; así el profesor no puede cambiar ni borrar un horario mientras alguien lo reserva. Una `PENDING_PAYMENT` con el plazo vencido **no ocupa lugar** desde ese momento (`activeBookingWhere`), y se marca `EXPIRED` cuando una operación la toca (reservar, listar, ver o cancelar) o cuando corre el job de reservas (BE-08), lo que pase primero. Cancelar una reserva sincroniza los horarios del profesor, así un horario que había quedado fuera de la agenda se cierra apenas pierde su última reserva. Cada reserva creada o cancelada escribe `booking.created` o `booking.cancelled` en el outbox.

> **Nota sobre el pago (BE-08):** cada cambio de estado se hace con un `UPDATE` condicionado al estado anterior, así dos pedidos a la vez (confirmar y cancelar, o el job y el profesor) no pisan el resultado: el segundo recibe `409`. El comprobante se guarda en `payment-proofs/{bookingId}/` con `StorageService` y se reemplaza si el alumno sube otro. Eventos del outbox: `booking.payment_reported` (solo el primer aviso), `booking.confirmed`, `booking.rejected`, `booking.refund_done`, `booking.expired`, `booking.confirmation_reminder` y `slot.cancelled`. Los emails los manda BE-06 a partir de esos eventos.

### Suscripciones y beneficios

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/plans` | P | Planes activos con precio y beneficios (para `/planes`) | ⬜ |
| POST | `/subscriptions/checkout` | S | `{ planCode }`. Requiere `Idempotency-Key`. Crea la suscripción en Mercado Pago y devuelve `checkoutUrl` | ⬜ |
| GET | `/subscriptions/me` | S | Plan actual, estado, próxima renovación e historial de cobros | ⬜ |
| POST | `/subscriptions/me/cancel` | S | Da de baja la renovación; los beneficios siguen hasta `currentPeriodEnd` | ⬜ |
| GET | `/me/entitlements` | U | Plan actual y claves de beneficios del usuario (BR-21) | ⬜ |
| POST | `/subscriptions/webhooks/mercadopago` | P (firma) | Webhook de Mercado Pago Suscripciones; valida la firma `x-signature` | ⬜ |

### Contenido

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/subjects/:subjectId/contents` | P | Materiales publicados de una materia (sin archivo) | ⬜ |
| GET | `/contents/:contentId/preview` | P | Vista previa (`content.preview`) | ⬜ |
| GET | `/contents/:contentId/file` | U | Material completo o solución según la clave requerida; `403 FEATURE_REQUIRED` si el plan no la incluye | ⬜ |
| POST | `/contents/:contentId/report` | U | Reporta un material | ⬜ |

### Reseñas

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| POST | `/bookings/:bookingId/review` | S | `{ rating: 1..5, comment? }` (BR-08) | ⬜ |

### Chat (REST; el tiempo real va por WebSocket, §8)

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/conversations` | S, T | Mis conversaciones | ⬜ |
| GET | `/conversations/:conversationId/messages?before=&limit=` | S, T | Historial (paginado por cursor `before`) | ⬜ |
| POST | `/conversations/:conversationId/messages` | S, T | Envía mensaje (pasa por el filtro de insultos, BR-14) | ⬜ |
| POST | `/messages/:messageId/report` | S, T | Reporta un mensaje | ⬜ |

### Soporte

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/faq` | P | Preguntas frecuentes publicadas (`FaqDto[]`, sin paginar), ordenadas por `position` | 🟨 |
| POST | `/support/tickets` | P | Formulario de contacto (`createTicketSchema`: `category`, `subject`, `message`, `email`). Devuelve `201` con `{ id, status, createdAt }`. Si hay sesión válida, el ticket queda asociado al usuario; si no, se crea igual (anónimo). Registra el evento `support.ticket.created` en el outbox. Límite: 5/min | 🟨 |

### Administración

| Método | Ruta | Acceso | Descripción | Estado |
|---|---|---|---|---|
| GET | `/admin/teacher-applications?status=&page=&pageSize=` | A | Solicitudes por estado (por defecto `PENDING`), las más antiguas primero | ✅ |
| GET | `/admin/teacher-applications/:applicationId` | A | Detalle: datos del aspirante, materias y documentos | ✅ |
| GET | `/admin/teacher-applications/:applicationId/documents/:documentId` | A | Descarga un documento | ✅ |
| POST | `/admin/teacher-applications/:applicationId/approve` | A | Aprueba (solo desde `PENDING`): el usuario pasa a `TEACHER` y se registra el evento `teacher.approved` en el outbox | ✅ |
| POST | `/admin/teacher-applications/:applicationId/reject` | A | Rechaza con `{ reason }` (solo desde `PENDING`) | ✅ |
| GET · PUT | `/admin/settings` | A | Lee / edita `platform_settings` (rangos de precio) | ⬜ |
| GET | `/admin/support/tickets?status=&category=&page=&pageSize=` | A | Tickets por estado (por defecto `OPEN`) y categoría opcional, los más antiguos primero (`Paginated<SupportTicketDto>`) | 🟨 |
| GET | `/admin/support/tickets/:ticketId` | A | Detalle del ticket, con el usuario si lo envió con sesión | 🟨 |
| PATCH | `/admin/support/tickets/:ticketId` | A | Cambia el estado `{ status: OPEN \| IN_PROGRESS \| RESOLVED }`. Se permite reabrir | 🟨 |
| GET | `/admin/reported-messages` | A | Mensajes reportados o marcados | ⬜ |
| GET | `/admin/faq` | A | Todas las FAQ, incluidas las no publicadas (`AdminFaqDto[]`) | 🟨 |
| GET | `/admin/faq/:faqId` | A | Una FAQ | 🟨 |
| POST | `/admin/faq` | A | Crea una FAQ (`faqSchema`: `question`, `answer`, `position` = 0, `published` = true). `201` | 🟨 |
| PUT | `/admin/faq/:faqId` | A | Reemplaza la FAQ completa (`faqSchema`) | 🟨 |
| DELETE | `/admin/faq/:faqId` | A | Borra la FAQ (`204`) | 🟨 |

## 8. Chat en tiempo real (WebSocket)

- **Conexión:** Socket.IO en `ws://localhost:4000`, namespace `/chat`. Autenticación con la misma cookie de sesión; sin sesión válida, se rechaza la conexión.
- **Rooms:** al conectarse, el servidor une al usuario a `conversation:<id>` de cada conversación en la que participa.
- Los mensajes se **persisten siempre** antes de emitirse. Si el cliente se desconecta, recupera lo perdido por REST (`before` / `after`).

| Evento | Dirección | Payload | Notas |
|---|---|---|---|
| `message:send` | cliente → servidor | `{ conversationId, body }` | `body` 1–2000 caracteres. Ack con el mensaje creado o error `MESSAGE_BLOCKED` |
| `message:new` | servidor → cliente | `{ id, conversationId, senderId, body, createdAt }` | Se emite a la room; **no** se emite si el mensaje fue bloqueado |
| `message:read` | cliente → servidor | `{ conversationId, upToMessageId }` | (reservado, fase posterior) |
| `error` | servidor → cliente | `ProblemDetails` | |

## 9. Mensajería con RabbitMQ

Broker local en Docker. Se usa solo para trabajo asíncrono que no debe bloquear la request ni perderse.

Implementada en `apps/api/src/messaging/` (BE-05): `RabbitMqService` (conexión con reconexión automática de amqplib, topología, publicación con confirmación y consumers) y `OutboxPublisher`. Si el broker no está, la API arranca y responde igual; los eventos esperan en el outbox. `GET /health` muestra `messaging` (`connected`, `disconnected`, `connecting` o `disabled`) y `outboxPending`. Se apaga con `MESSAGING_ENABLED=false` o sin `RABBITMQ_URL`.

**Topología** (todo durable; la declara la API al conectar, en `topology.ts`)

| Elemento | Valor |
|---|---|
| Exchange principal | `estudioya.events` (`topic`): el outbox publica acá con la routing key del evento |
| Reintentos | Exchange `estudioya.retry` (`topic`) y colas de espera `estudioya.retry.5s`, `.30s`, `.2m`, `.10m` y `.30m`, cada una con su TTL. Al vencer, el mensaje vuelve por `estudioya.requeue` (`topic`) con la routing key `<espera>.<cola>`, y cada cola escucha `*.<cola>`: vuelve solo a la cola que falló |
| Errores | Exchange `estudioya.dlx` (`topic`) y una cola `<cola>.dead` por cola, para revisión manual. Llegan los mensajes que fallaron 5 reintentos (con el último error en el header `x-estudioya-error`) y los que no cumplen el contrato |
| Colas de la aplicación | Durables, con `x-dead-letter-exchange = estudioya.dlx` y `x-dead-letter-routing-key = <cola>` |
| Reintentos por mensaje | Hasta 5 (5 s, 30 s, 2 min, 10 min, 30 min), contados en el header `x-estudioya-attempt`; después, a `<cola>.dead` |
| Consumers | `RabbitMqService.consume(cola, handler)`, un canal por consumer, `prefetch` 10. Los mensajes de una cola se procesan de a uno y en el orden en que llegan. Cada evento se procesa una vez por cola aunque llegue repetido (`processed_events`) |

| Cola | Routing key(s) | Productor | Consumidor / acción | Estado |
|---|---|---|---|---|
| `notifications.email` | `teacher.approved`, `teacher.rejected`, `booking.created`, `booking.payment_reported`, `booking.confirmed`, `booking.rejected`, `booking.cancelled`, `booking.expired`, `booking.confirmation_reminder`, `booking.refund_done`, `booking.class_reminder`, `support.ticket.created` | `admin`, `bookings`, `support` | `EmailNotificationsService` (BE-06) manda el email correspondiente (ver *Emails*) | Activa (si hay `SMTP_HOST`) |
| `subscriptions.webhook` | `subscription.webhook.received` | `subscriptions` (controller del webhook) | Consulta la suscripción y sus pagos en Mercado Pago y actualiza `subscriptions` y `subscription_payments` | Con SUB-03 |
| `ratings.recalculate` | `review.created`, `booking.completed`, `booking.cancelled` | `reviews`, `bookings` | Recalcula estadísticas y `rankingScore` del profesor | Con BE-09 |
| `chat.moderation` | `message.created` | `chat` | Revisión asíncrona de mensajes (patrones que el filtro síncrono no detecta) | Con BE-10 |

> El vencimiento de reservas, el recordatorio al profesor y las cancelaciones de BR-12 y BR-13 **no** usan una cola con TTL (la cola `bookings.expire` del diseño original): los hace el job `BookingJobsScheduler` (ver *Jobs programados*), que es idempotente y no depende de que RabbitMQ esté arriba. Los eventos que escribe sí pasan por la mensajería.

**Emails** (BE-06, `src/modules/notifications/`)

| Evento | Email a | Asunto (ejemplo) |
|---|---|---|
| `teacher.approved` | Profesor | ¡Aprobamos tu solicitud de profesor! |
| `teacher.rejected` | Profesor, con el motivo | Revisamos tu solicitud de profesor |
| `booking.created` | Profesor | Nueva reserva de Ana García · Contabilidad I |
| `booking.payment_reported` | Profesor (solo el primer aviso) | Ana García avisó que te transfirió $ 15.000 |
| `booking.confirmation_reminder` | Profesor, si todavía no confirmó (BR-12) | Recordatorio: confirmá el pago de Ana García |
| `booking.confirmed` | Alumno | Clase confirmada: Contabilidad I, jueves 17 de diciembre a las 18:00 |
| `booking.rejected` | Alumno, con el motivo | Lucía Pérez rechazó tu reserva de Contabilidad I |
| `booking.cancelled` | La otra parte; si canceló el sistema (BR-12, BR-13) o soporte, los dos. Con devolución: al alumno le dice que se la transfieren y al profe que la tiene que hacer | Clase cancelada: Contabilidad I con Lucía Pérez |
| `booking.expired` | Alumno | Se venció tu reserva de Contabilidad I |
| `booking.refund_done` | Alumno | Lucía Pérez te devolvió $ 15.000 |
| `booking.class_reminder` | Alumno, 24 h antes, si la clase sigue confirmada | Recordatorio: tu clase de Contabilidad I es el jueves 17 de diciembre a las 18:00 |
| `support.ticket.created` | Quien escribió (acuse de recibo) | Recibimos tu consulta: … |

- Cada email se registra en `email_deliveries` (evento + plantilla): si un evento se reintenta porque falló un segundo email, el primero no se repite. Se guarda 90 días.
- No se manda a usuarios suspendidos o borrados, ni por eventos de hace más de 72 h (ej. una cola que se juntó mientras no había SMTP).
- Los emails nunca incluyen el alias ni el titular de la cuenta del profesor (BR-20): para pagar, el alumno entra a su reserva. Lo que escriben los usuarios (nombres, motivos, asuntos) se escapa en el HTML.
- La cola se procesa de a un mensaje, en orden (ej. "clase cancelada" antes que "te devolvieron la plata").

**Contrato de los mensajes** (envoltorio común, JSON):

```json
{
  "eventId": "uuid",
  "type": "booking.confirmed",
  "version": 1,
  "occurredAt": "2026-11-02T14:30:00.000Z",
  "payload": { "bookingId": "uuid" }
}
```

**Reglas**

1. **Outbox:** el evento se inserta en `outbox_events` en la misma transacción del cambio de negocio; `OutboxPublisher` lo envía a RabbitMQ (cada segundo, de a 100, en orden de creación, esperando la confirmación del broker) y marca `publishedAt`. Toma las filas con `FOR UPDATE SKIP LOCKED`, así que puede correr en varias instancias. Si una publicación falla suma `attempts` y corta la vuelta, para no adelantar eventos posteriores. Garantiza *al menos una vez*. Los eventos publicados y los de `processed_events` se borran a los 30 días.
2. **Los consumers deben ser idempotentes** (pueden recibir el mismo `eventId` dos veces). `RabbitMqService` ya descarta los repetidos con `processed_events`, pero si el handler falla después de hacer su trabajo, el evento se reintenta.
3. Los payloads llevan **IDs, no copias de datos**; el consumer lee el estado actual de la base.
4. Un cambio incompatible en un payload sube `version`; el consumer soporta la versión anterior hasta vaciar la cola.
5. Nunca incluir datos personales sensibles en los mensajes.

### Jobs programados

Los trabajos periódicos corren dentro de la API con timers, sin depender de RabbitMQ (se decidió mantenerlos así con BE-05: son idempotentes y siguen andando aunque el broker esté caído). Se apagan con `SCHEDULED_JOBS_ENABLED=false`.

| Job | Cuándo | Qué hace |
|---|---|---|
| Generación de horarios (`SlotGenerationScheduler`, BE-02) | Al arrancar la API (10 s después) y todos los días a las 03:00 (Argentina) | `SlotGenerationService.syncAll()`: para cada profesor aprobado con agenda, crea los horarios que faltan hasta 28 días adelante, actualiza precio, cupos y link de los que no tienen reservas, y quita los que ya no están en la agenda. Nunca borra ni cambia el precio de un horario con reservas activas, ni vuelve a abrir uno cerrado a propósito (`blockRegeneration`). Idempotente y con un lock por profesor (`pg_advisory_xact_lock`), así que puede correr en varias instancias a la vez |
| Reservas (`BookingJobsScheduler`, BE-08) | Cada minuto | `BookingJobsService.runAll()`: (1) pasa a `EXPIRED` las `PENDING_PAYMENT` con el plazo vencido (BR-06) y sincroniza a sus profesores; (2) a las 24 h de un aviso de pago sin confirmar, escribe `booking.confirmation_reminder` una sola vez (`confirmationReminderAt`, BR-12); (3) al inicio de la clase cancela las `PAYMENT_REPORTED` sin confirmar (`cancelledBy = SYSTEM`, con devolución; cuenta como cancelación del profesor, BR-12); (4) 24 h antes cancela las grupales con `minStudents > 1` que no llegan al mínimo, con devolución a quien había pagado, y cierra el horario con `blockRegeneration` (BR-13); (5) 24 h antes escribe `booking.class_reminder` para las confirmadas, una sola vez (`classReminderAt`), salvo que se hayan confirmado ya dentro de esas 24 h (el email de confirmación hace de recordatorio) — BE-06. Cada cambio va condicionado al estado anterior, así que es idempotente |

## 10. Variables de entorno

Plantilla completa en [`.env.example`](../.env.example). Nunca se sube `.env`.

| Variable | Uso |
|---|---|
| `API_PORT`, `WEB_PORT`, `WEB_URL`, `NEXT_PUBLIC_API_URL` | Puertos y URLs entre web y API (`NEXT_PUBLIC_API_URL` la lee la web desde `apps/web/.env.local`) |
| `API_PUBLIC_URL` | URL pública de la API para links que abre el navegador, como la foto de perfil (por defecto `http://localhost:${API_PORT}/api/v1`) |
| `SCHEDULED_JOBS_ENABLED` | `false` apaga los jobs programados de la API (por defecto prendidos) |
| `POSTGRES_*`, `DATABASE_URL` | Base de datos |
| `RABBITMQ_*`, `RABBITMQ_URL` | Broker |
| `MESSAGING_ENABLED` | `false` apaga la mensajería (publicador del outbox y consumers); también se apaga si `RABBITMQ_URL` está vacío. Los eventos quedan en el outbox |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL` | Sesiones |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Login con Google |
| `MP_PLATFORM_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | Mercado Pago Suscripciones (cuenta de EstudioYA) |
| `MP_APP_ID`, `MP_CLIENT_SECRET` | Datos de la aplicación de Mercado Pago. SUB-01 confirma si las suscripciones los necesitan |
| `MP_OAUTH_REDIRECT_URL`, `TOKEN_ENCRYPTION_KEY` | Solo los usa el spike de ADR 0002 (OAuth de vendedores). Se quitan en SUB-01 |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Email (Mailpit en desarrollo). Sin `SMTP_HOST` no se mandan emails y los eventos esperan en la cola |
| `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` | Credenciales del proveedor de email en producción; `SMTP_SECURE=true` para TLS directo (puerto 465) |

## 11. Seguridad

- Contraseñas con **argon2id**. Mínimo 10 caracteres.
- Sesión: access token JWT (15 min) en cookie `access_token` (`path=/`) y refresh token opaco (30 días) en cookie `refresh_token` (`path=/api/v1/auth`), ambas `httpOnly` y `SameSite=Lax` (`Secure` en producción). En la base solo se guarda el **hash SHA-256** del refresh token.
- Refresh **rotativo con detección de reuso**: cada renovación revoca el token usado; si alguien presenta uno ya revocado, se revocan todas las sesiones del usuario.
- Login: el tiempo de respuesta y el mensaje de error son iguales exista o no el email (evita enumerar usuarios). *Excepción conocida:* el registro con un email ya existente devuelve `409`.
- CSRF: toda ruta que modifica datos exige `X-Requested-With: estudioya` (middleware global; los webhooks de pago están exceptuados y se validan por firma). Ver `apps/api/src/common/csrf-header.middleware.ts`.
- Errores en formato `application/problem+json` mediante un filtro global (`ProblemDetailsFilter`); los errores no controlados se registran con un `traceId` y no exponen detalles.
- Pendientes de seguridad: verificación de email (`emailVerifiedAt` hoy queda en `null`), recuperación de contraseña, limpieza periódica de refresh tokens vencidos.
- No se guardan tokens de Mercado Pago de los profesores (ADR 0003). El alias del profesor solo se expone según BR-20. Los **comprobantes de pago** van al almacenamiento privado, se validan por contenido y solo los descargan el profesor de la reserva y los admins.
- Webhooks: validar firma `x-signature` y consultar la suscripción o el pago a la API de Mercado Pago antes de confiar en el payload. Los beneficios pagos se habilitan solo desde el backend (BR-19).
- Documentos de verificación en almacenamiento privado: nunca se sirven como archivos estáticos; solo los descarga un `ADMIN` autenticado a través de la API. El tipo se valida por el **contenido** del archivo (firma PDF/PNG/JPG), el nombre original se sanea y la ruta de guardado la genera el servidor (el usuario no la controla).
- Al aprobar a un profesor, su access token sigue diciendo `STUDENT` hasta que se renueve (máx. 15 min); `GET /auth/me` y el refresh ya devuelven el rol actualizado. Por eso `/teachers/me` decide el acceso con el estado del perfil en la base (`APPROVED`; lectura también `SUSPENDED`) y no con el rol del token.
- Fotos de perfil: son lo único público del almacenamiento. Se validan por contenido (solo JPG/PNG, máx. 2 MB), se les quitan los metadatos (`common/image-metadata.ts`: EXIF con GPS, XMP, IPTC, comentarios y textos de PNG; solo se conserva la orientación) y la clave la genera el servidor. Pendiente: redimensionar (cuando se pueda sumar `sharp`).
- Cabeceras de seguridad (helmet), CORS restringido, límite de tasa (§6.22), validación de toda entrada con Zod.
- Logs sin datos sensibles (sin contraseñas, tokens ni contenido de documentos).
- Auditoría: registrar acciones de admin (aprobaciones, cambios de configuración).

## 12. Decisiones y riesgos abiertos

### Decisiones pendientes de producto

| # | Tema | Propuesta actual | Quién decide |
|---|---|---|---|
| D-01 | Rango de precios por hora (individual y grupal) | ✅ **Resuelta (2026-12-15):** individual $12.500–$25.000; grupal $8.000–$15.000 por alumno (BR-03). Falta pasarlo a `platform_settings` antes de producción (BE-12) | Equipo |
| D-02 | Reglas marcadas *(por confirmar)*. ✅ **Resuelta (2026-12-15):** BR-06 (10 min para transferir), BR-12 (24 h para que el profesor confirme), BR-13 (cancelación y devolución, sin cambios), BR-04 (grupal menor que individual, se mantiene), BR-09 (`COMPLETED` al terminar el horario sin reclamo abierto) y BR-14 (sin bloqueo de datos de contacto; quedan el filtro de insultos y los reportes) | Las del texto y [ADR 0003 §3](adr/0003-pago-directo-y-suscripciones.md#3-flujo-de-reserva-y-pago-de-una-clase) | Equipo |
| D-03 | Videollamada | ✅ **Resuelta (2026-12-16):** por ahora, link externo (Meet, Zoom, Jitsi, etc.) que pega el profesor | Equipo |
| D-04 | Verificación de profesores | **Resuelta:** revisión manual del admin (BR-18). Definir plazo de respuesta y criterios de rechazo | Equipo |
| D-05 | Facturación de las suscripciones (plataforma) y de las clases (cada profesor) | ⏸️ **En pausa (2026-12-16).** Consultar con un contador (ARCA, monotributo). Preguntas en [ADR 0003 §7](adr/0003-pago-directo-y-suscripciones.md#7-implicancias-legales-y-fiscales-para-pm-03) | Contador |
| D-06 | Términos y condiciones, términos de la suscripción, privacidad (Ley 25.326), Defensa del Consumidor (botones de baja y de arrepentimiento), disputas de pago, licencia del contenido, consentimiento de cookies para los anuncios de Google | ⏸️ **En pausa (2026-12-16).** Consultar con un abogado | Abogado |
| D-07 | Agenda del profesor: grilla semanal vs. carga manual | ✅ **Resuelta (2026-12-16):** grilla semanal que genera los horarios de las próximas 4 semanas | Equipo |
| ~~D-08~~ | ~~Neto del profesor con split~~ | **Obsoleta:** no hay comisión ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)) | — |
| D-09 a D-14 | Precios y beneficios de Plus y Pro, origen del contenido, chat posclase, Pase Examen y prueba gratis, anuncios | ✅ Resueltas el 2026-12-16 salvo **D-10 (beneficios, en pausa)**. Ver [PLANES §11](PLANES.md#11-decisiones) | Equipo |

### Riesgos técnicos

| # | Riesgo | Mitigación |
|---|---|---|
| R-01 | ~~Retención del pago hasta completar la clase~~ | **Cerrado por [ADR 0003](adr/0003-pago-directo-y-suscripciones.md):** la plataforma no maneja el dinero de las clases. Historial en [ADR 0002](adr/0002-pagos-mercado-pago.md) |
| R-02 | Clases acordadas fuera de la app: ya no se pierde comisión, pero sí reseñas, ranking y suscriptores | Que reservar en la app convenga: agenda, recordatorios, reseñas, ranking y beneficios Pro (chat posclase) |
| R-07 | **Disputas de pago:** el alumno dice que transfirió y el profesor no confirma, o falta una devolución. La plataforma no puede devolver dinero | Comprobante opcional, plazos con vencimiento (BR-06, BR-12), soporte, tasa de rechazos en el perfil y el ranking, suspensión del profesor (BR-11) |
| R-08 | **Ingresos solo por suscripciones:** cada clase deja $0 y Plus y Pro dependen de tener contenido | Abrir la venta recién con contenido suficiente, medir conversión desde la beta ([PLANES §10](PLANES.md#10-cómo-sabemos-si-funciona)) |
| R-03 | Doble reserva por concurrencia | Restricciones `EXCLUDE` + transacción con bloqueo (DATABASE.md) |
| R-04 | Webhooks duplicados o fuera de orden | Idempotencia por `eventKey` y consulta del estado real del pago |
| R-05 | Pérdida de eventos entre la base y RabbitMQ | Patrón outbox |
| R-06 | Arranque en frío: pocos profesores | Beta cerrada con 1–2 facultades antes de abrir |
