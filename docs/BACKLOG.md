# Backlog de EstudioYA

> Lista de trabajo para el equipo. Cualquiera puede tomar tareas **sin esperar** a que otra persona esté conectada.
> Última actualización: 2026-12-16 · Antes de empezar leer: [README](../README.md) → [ARCHITECTURE](ARCHITECTURE.md) → [DATABASE](DATABASE.md) → [PLANES](PLANES.md).

## 1. Estado actual

> **Cambio de modelo (2026-12-02, [ADR 0003](adr/0003-pago-directo-y-suscripciones.md)).** Las clases se pagan por **transferencia directa al profesor**, que confirma el pago; EstudioYA **no cobra comisión**. La plataforma se financia con una **suscripción mensual de alumnos** (planes Plus y Pro, ver [PLANES](PLANES.md)). Sin anuncios al lanzar. Se descarta el split de Mercado Pago (ADR 0002) y todas las tareas de pagos se reescribieron.

**Ya está hecho y probado (en `main`):**
- Monorepo, Docker (PostgreSQL, RabbitMQ, Mailpit), CI con lint, base de datos con restricciones.
- Auth: registro, login, logout, refresh, `GET /auth/me`, guards de sesión y roles.
- Catálogo: facultades y materias (con datos de ejemplo).
- Alta de profesores: solicitud con materias y precios, subida de certificados y revisión del admin (aprobar/rechazar).
- Agenda semanal del profesor (BE-01) y horarios reservables generados a partir de ella (BE-02): `/teachers/me/weekly-availability`, job diario y consulta pública `GET /teachers/:teacherId/availability`.
- Reservas (BE-04): reservar, ver mis reservas (como alumno o profesor), detalle y cancelación según BR-13 en `/bookings`.
- Pago por transferencia (BE-08): "ya transferí" con comprobante, confirmar, rechazar y marcar devolución hecha en `/bookings/:id/…`, y un job cada minuto que vence reservas, recuerda al profesor, cancela las no confirmadas al inicio (BR-12) y las grupales sin mínimo (BR-13). Los emails llegan con BE-06.
- Mensajería (BE-05): conexión con RabbitMQ con reconexión automática, publicador del outbox (todos los eventos que escribe la API llegan al broker), reintentos con espera creciente, colas `.dead` y deduplicación de eventos para los consumers. La cola `notifications.email` ya junta los eventos para los emails de BE-06.
- Emails (BE-06): aprobación o rechazo de profesor, reserva nueva y pago informado (al profe), recordatorio de confirmar, confirmada, rechazada, cancelada (a quien corresponda, con la devolución si hay), vencida, devolución hecha, recordatorio de la clase 24 h antes y acuse de las consultas de soporte. En desarrollo llegan a Mailpit (http://localhost:8025).
- Búsqueda de profesores (BE-03): `GET /teachers` con filtros, orden y paginación, y perfil público `GET /teachers/:teacherId`.
- Soporte (BE-11): FAQ pública, formulario de contacto y su gestión desde el admin.
- Frontend (FE-01, FE-02): base visual, layout y página de inicio; cliente de la API (`apps/web/src/lib/api.ts`), TanStack Query y hook `useSession()`.
- Frontend (FE-03): registro, login, logout, header según la sesión y rutas privadas (`app/(privado)/`, ej. `/mi-cuenta`).
- Frontend (FE-04): catálogo de facultades y materias con buscador en `/explorar`.
- Frontend (FE-05): búsqueda de profesores en `/buscar` (texto libre, facultad, materia, tipo de clase y precio, combinables), tarjetas de profesor y perfil base en `/profesores/:teacherId`. La API suma `q` a `GET /teachers`. Sin filtro de modalidad: todas las clases son virtuales (BR-24).
- Frontend (FE-06): perfil público completo en `/profesores/:teacherId` (datos, estadísticas, bio, materias y precios, reseñas paginadas y horarios disponibles por día), sin alias ni datos de cobro (BR-20). La API suma `GET /teachers/:teacherId/reviews`.
- Frontend (FE-08): panel de administración en `/admin/solicitudes` (solo `ADMIN`): solicitudes por estado, detalle, descarga de documentos, aprobar y rechazar con motivo.
- Frontend (FE-10): reservar desde los horarios del perfil del profe, pantalla de la reserva en `/mis-reservas/:bookingId` (monto, alias y titular con "Copiar", cuenta regresiva del plazo, "Ya transferí" con comprobante opcional, estado y cancelación con aviso de devolución) y "Mis reservas" en `/mis-reservas` (próximas y pasadas).
- Frontend (FE-19): panel de cobros del profesor en `/cobros`: datos de cobro (alias y titular), pagos por confirmar (confirmar con doble chequeo, rechazar con motivo, bajar comprobante) y devoluciones pendientes ("Marcar devolución hecha").
- Frontend (FE-21): "Mi perfil de profesor" en `/mi-perfil`: aviso "Te falta…" según `missingForBookings`, foto (subir, cambiar y borrar), bio y "Acepto consultas posclase", materias y precios (agregar, cambiar y quitar) y datos verificados en solo lectura.
- Frontend (FE-07): asistente "Quiero ser profesor" en `/quiero-ser-profesor`, con pantalla de estado de la solicitud.
- Frontend (FE-14): mockups navegables de las pantallas principales en `/mockups` (ver [MOCKUPS](MOCKUPS.md)). Actualizados al pago por transferencia en FE-20.
- Spike de pagos (BE-07): cerrado. Su decisión fue reemplazada por ADR 0003; lo aprendido sobre webhooks y firma se reutiliza en SUB-01.
- Nuevo modelo de pagos y planes aprobado (PM-09): ADR 0003 y PLANES mergeados.
- Frontend (FE-20): mockups actualizados al pago por transferencia (reserva, "Mis reservas") y nuevas pantallas de cobros del profesor, planes, "Mi plan" y biblioteca (ver [MOCKUPS](MOCKUPS.md)).
- Tests automáticos con Vitest en `packages/shared` y `apps/api`, ejecutados en el CI (BE-15).
- Rango de precios definitivo y reglas confirmadas (PM-01, PM-02).
- Decisiones de producto (2026-12-16): videollamada por link externo (D-03), agenda con grilla semanal (D-07), precios de Plus y Pro (D-09), contenido (D-11), chat posclase (D-12), Pase Examen y prueba gratis (D-13) y anuncios con Google (D-14). En pausa: D-10, D-05 y D-06.
- Perfil del profesor aprobado (BE-13): `GET/PATCH /teachers/me` (bio y consultas posclase), materias y precios, datos de cobro (alias y titular) y foto de perfil pública sin metadatos. Ver `apps/api/requests/perfil-profesor.http`.
- Base preparada para pagos por transferencia (BE-17): sin comisión en el código ni en la base, estados `PAYMENT_REPORTED` y `REJECTED`, alias y titular del profesor, `paymentAliasSchema` y `BOOKING_STATUSES` en `packages/shared`.

**Todavía no existe:** emails de suscripción (SUB-05), verificación de email y recuperar contraseña (BE-14), suscripciones, contenido premium, chat y reseñas.

## 2. Cómo trabajar con este backlog

1. **Tomá una tarea** y anotá tu nombre en ella (editá este archivo en tu rama, o avisá en el grupo). Una persona por tarea.
2. **Rama:** `feat/<ID>-nombre-corto` (ej: `feat/FE-03-login-registro`). Partí siempre de `main` actualizada.
3. **Pull Request** a `main` con descripción (qué incluye, cómo probarlo, qué queda pendiente). Necesita 1 aprobación y el CI en verde.
4. **Definición de "hecho"** (todas deben cumplirse):
   - [ ] Funciona y fue probado a mano (backend: con un archivo `.http` en `apps/api/requests/`).
   - [ ] Si cambia comportamiento: README (roadmap + changelog) y `docs/ARCHITECTURE.md` actualizados **en el mismo PR**.
   - [ ] Si cambia el modelo de datos: migración nueva (nunca editar una ya mergeada) + `docs/DATABASE.md`.
   - [ ] Sin secretos en el repo; variables nuevas agregadas a `.env.example`.
   - [ ] Marcar la tarea como hecha en este archivo.
5. **Si te trabás** más de una hora, dejá un comentario en el PR (o en el grupo) con el mensaje de error completo. No te quedes bloqueado.
6. **Si una tarea depende de una decisión pendiente** (marcada ⛔), no la inventes: avisá y pasá a otra.

**Leyenda:** Prioridad **P0** = hacer ya · **P1** = siguiente · **P2** = más adelante · **P3** = futuro (después del lanzamiento). Tamaño **S** ≤ medio día · **M** 1–2 días · **L** 3–5 días. Estado: `[ ]` por hacer · `[~]` en curso · `[x]` hecho.

## 3. Cosas que hay que saber (evitan los errores más comunes)

- **Frontend → API:** URL base `NEXT_PUBLIC_API_URL` (`http://localhost:4000/api/v1`). Todos los `fetch` deben llevar `credentials: 'include'` (la sesión va en cookies `httpOnly`) y, en las rutas que modifican datos (`POST/PUT/PATCH/DELETE`), el header `X-Requested-With: estudioya`. Sin eso la API responde `403`.
- **Errores:** la API siempre responde `application/problem+json` con `code` y, en validaciones, `errors: [{ field, message }]`. Decidir la lógica por `code`, nunca por el texto. Tipos en `packages/shared`.
- **Contratos compartidos:** los schemas Zod y tipos (`registerSchema`, `teacherApplicationSchema`, `isPriceInRange`, `AuthUser`, etc.) están en `packages/shared`. **Usarlos en el frontend** para validar formularios; no duplicarlos.
- **Dinero:** siempre enteros en **centavos de ARS** (`1200000` = $12.000). Formatear con `formatArs()` de `packages/shared`.
- **Pago de clases:** transferencia directa al profesor, **sin comisión** (BR-01). La plataforma solo registra estados; nunca mueve ese dinero. El alias del profesor **no es público** (BR-20).
- **Beneficios de los planes:** el código pregunta por una **clave** (`exams.solutions`, `chat.post_class`…) y nunca por el nombre del plan. La API decide el acceso; el frontend solo muestra u oculta ([PLANES §8](PLANES.md#8-beneficios-como-datos-para-el-desarrollo)).
- **Fechas:** UTC en la API y la base; mostrar en `America/Argentina/Buenos_Aires`.
- **Sesión:** el access token dura 15 min. Si una llamada responde `401`, el cliente debe llamar una vez a `POST /auth/refresh` y reintentar; si vuelve a fallar, ir a login.
- **Probar la API:** extensión *REST Client* de VS Code con los archivos de `apps/api/requests/`.
- **Rango de precios:** hoy es provisorio y está hardcodeado en `packages/shared/src/teacher-rules.ts`.
- **Windows:** el proyecto va fuera de OneDrive; PostgreSQL usa el puerto **5433** en tu máquina. Ver "Solución de problemas" en el README.

## 4. Decisiones del equipo

> Actualizado el 2026-12-16: quedan **en pausa** D-10 (beneficios de los planes) y D-05/D-06 (contador y abogado). El resto está resuelto.

| ID | Decisión | Propuesta actual | Bloquea |
|---|---|---|---|
| D-01 | ✅ Rango de precios por hora definitivo | **Resuelta:** individual $12.500–$25.000; grupal $8.000–$15.000 por alumno | BE-12 |
| D-02 | ✅ Reglas "por confirmar" de `ARCHITECTURE.md` §5, **todas resueltas:** plazo para transferir (BR-06, **10 min**), plazo del profesor para confirmar (BR-12, **24 h**), cancelación y devolución (BR-13, se mantiene), grupal menor que individual (BR-04, se mantiene), paso a `COMPLETED` (BR-09, se mantiene) y chat sin bloqueo de datos de contacto (BR-14) | Las del documento y [ADR 0003 §3](adr/0003-pago-directo-y-suscripciones.md#3-flujo-de-reserva-y-pago-de-una-clase) | BE-04, BE-08, BE-10 |
| D-03 | ✅ Videollamada | **Resuelta (2026-12-16):** por ahora, link externo que pega el profesor (Meet, Zoom, Jitsi, etc.) | — |
| D-07 | ✅ **Agenda del profesor** | **Resuelta (2026-12-16):** grilla semanal que genera los horarios de las próximas 4 semanas | — |
| D-09 | ✅ Precio de Plus y Pro | **Resuelta (2026-12-16):** Plus **$15.000** y Pro **$30.000** por mes. ⚠️ Con estos precios no se cumple el principio 4 de [PLANES](PLANES.md#1-principios) ("cada plan vale menos que una clase"): revisarlo | — |
| D-10 | ⏸️ Beneficios exactos de cada plan al lanzar | **En pausa (2026-12-16):** todavía no está claro qué beneficios poner. Referencia: tabla de [PLANES §2](PLANES.md#2-los-tres-planes) | SUB-02, FE-16 |
| D-11 | ✅ De dónde sale el contenido y reglas de derechos | **Resuelta (2026-12-16):** equipo + profesores, con revisión del admin ([PLANES §7](PLANES.md#7-contenido-de-dónde-sale)) | — |
| D-12 | ✅ Reglas del chat posclase | **Resuelta (2026-12-16):** opt-in del profesor, 7 días, 3 consultas por clase ([PLANES §4](PLANES.md#4-chat-posclase-pro)) | — |
| D-13 | ✅ Pase Examen (30 días, pago único) y prueba gratis de 7 días | **Resuelta (2026-12-16):** ambas, si SUB-01 confirma que son viables con Mercado Pago | SUB-01 (confirmar viabilidad) |
| D-14 | ✅ Anuncios: cuándo, con quién y dónde | **Resuelta (2026-12-16):** no antes de la etapa 6, solo plan Gratis y en las posiciones de [PLANES §6](PLANES.md#6-anuncios-futuro). Proveedor: **Google** (AdSense); exige consentimiento de cookies (PM-03) | — |
| D-05 / D-06 | ⏸️ Fiscal (contador) y legal (abogado): facturación de suscripciones, términos, privacidad, botones de baja y de arrepentimiento, consentimiento de cookies para los anuncios | **En pausa (2026-12-16).** Siguen siendo necesarias antes de lanzar ([ADR 0003 §7](adr/0003-pago-directo-y-suscripciones.md#7-implicancias-legales-y-fiscales-para-pm-03)) | Lanzamiento, venta de planes, anuncios |
| ~~D-08~~ | ~~Neto del profesor con split~~ | **Obsoleta:** no hay comisión (ADR 0003) | — |

---

## 5. Listo para tomar ahora (P0)

Todas las tareas P0 están hechas. Con D-03 y D-07 resueltas se desbloquea la **Etapa 1** (§11). Sugerencia de reparto: una persona en la agenda (BE-01 → BE-02), otra en mensajería y emails (BE-05 → BE-06), y la tercera en frontend (FE-05, FE-06, FE-21).

### ✅ FE-01 · Base visual del frontend · P0 · M
- [x] Configurar Tailwind CSS y una librería de componentes (propuesta: shadcn/ui), tipografía y paleta de colores.
- [x] Layout general (header con logo, navegación, footer) usando los logos de `apps/web/public/logos/`.
- [x] Página de inicio con el banner de `apps/web/public/banners/`.
- **Criterio:** se ve bien en celular y escritorio; el idioma de la página es `es-AR`.

### ✅ FE-02 · Cliente de la API y manejo de sesión · P0 · M
- [x] Módulo `api` con `fetch` que agrega `credentials: 'include'` y `X-Requested-With`, interpreta `problem+json` y reintenta una vez tras `POST /auth/refresh` ante un `401`.
- [x] Configurar TanStack Query y un contexto/hook `useSession()` basado en `GET /auth/me`.
- **Criterio:** una pantalla de prueba muestra el usuario logueado y se recupera sola cuando vence el access token.
- **Depende de:** nada (la API ya existe).

### ✅ FE-03 · Registro, login y logout · P0 · M
- [x] Formularios con validación usando `registerSchema` y `loginSchema` de `@estudioya/shared`.
- [x] Casillas obligatorias: "soy mayor de 18 años" y "acepto los términos".
- [x] Mostrar los errores de campo que devuelve la API (`errors[]`), incluido el `409` por email repetido.
- [x] Botón de cerrar sesión; rutas que exigen sesión redirigen a login (grupo `app/(privado)/` con `RequireAuth`).
- Pendiente fuera de alcance: los textos de "términos y condiciones" no tienen página todavía (FE-13).
- **Depende de:** FE-02.

### ✅ BE-03 · Perfil público y búsqueda de profesores · P0 · L
- [x] `GET /teachers` con filtros `facultyId`, `subjectId`, `minPrice`, `maxPrice`, `classType`, orden `recommended | price_asc | price_desc | rating_desc`, y paginación (ver `ARCHITECTURE.md` §6 y §7).
- [x] `GET /teachers/:teacherId` con bio, materias, precios y estadísticas.
- [x] Solo aparecen profesores `APPROVED` (BR-11).
- [x] Orden "recomendado" usando `rankingScore` (hoy vale 0 para todos: dejar el orden por fecha de aprobación como desempate).
- **Criterio:** archivo `.http` con ejemplos; `ARCHITECTURE.md` actualizado.

### ✅ FE-14 · Mockups de las pantallas principales · P0 · M
- [x] Mockups en código (no Figma) dentro de la web, en `/mockups`, con la paleta y componentes reales y datos de ejemplo con la forma de los DTOs de `@estudioya/shared`.
- [x] Pantallas: buscar profesores, perfil, confirmar y pagar, mis reservas (con reseña), asistente "Quiero ser profesor" (con pantalla de estado), agenda del profesor, chat y panel de admin.
- [x] Versión celular y escritorio; notas de diseño con las preguntas abiertas en cada pantalla.
- [x] Documentado en [`docs/MOCKUPS.md`](MOCKUPS.md) (qué tarea implementa cada pantalla y qué falta acordar).
- Pendiente: que el equipo revise y apruebe el diseño (comentarios en el PR). La agenda sigue la grilla semanal (D-07, resuelta).

### ✅ BE-07 · Spike: pagos con Mercado Pago · P0 · M
Investigación terminada. Resultado: [`docs/adr/0002-pagos-mercado-pago.md`](adr/0002-pagos-mercado-pago.md) y la prueba técnica en `apps/api/scripts/mp-spike/`.
- [x] Credenciales de prueba, cuentas de prueba y aplicación (ADR 0002 §9.2).
- [x] R-01: el split 1:1 **no** permite retener el dinero hasta que se dicte la clase (ADR 0002 §5.3 y §11).
- [x] Pago de prueba con `marketplace_fee`, OAuth de vendedores y firma de webhooks contra el sandbox (2026-11-26).
- [x] Alternativas e implicancias legales y fiscales (ADR 0002 §12–§14).
- [x] **Cerrado sin implementar el split:** el equipo eligió transferencia directa + suscripciones ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)). Webhooks, firma y preparación del sandbox se reutilizan en SUB-01.

### ✅ OPS-01 · CI más completo · P0 · S
- [x] Agregar ESLint + Prettier y un paso de lint en `.github/workflows/ci.yml`.
- [x] Agregar un servicio PostgreSQL al workflow (hará falta para los tests de la API).
- [x] Plantilla de Pull Request (`.github/pull_request_template.md`) con la definición de "hecho".

### ✅ PM-09 · Aprobar el nuevo modelo de pagos y los planes · P0 · S
- [x] Revisar en equipo [ADR 0003](adr/0003-pago-directo-y-suscripciones.md) y [PLANES](PLANES.md) y aprobar el PR que los agrega (PR #14).
- [x] Resolver o fechar D-02 (plazos de pago y confirmación) y D-09/D-10 (precios y beneficios de lanzamiento).
- **Criterio:** ADR 0003 mergeado; decisiones anotadas en la tabla de §4.

### ✅ BE-17 · Quitar la comisión y preparar la base para pagos por transferencia · P0 · M
- [x] Migración nueva `20261215120000_direct_transfer_payments` (por ejemplo `direct_transfer_payments`), sin editar las ya aplicadas:
  - `bookings`: quitar `commissionBps`, `commissionCents` y `teacherNetCents`, y reemplazar el `CHECK bookings_amounts` por `amountCents >= 0`. Renombrar `holdExpiresAt` → `paymentDueAt`. Agregar `paymentReportedAt`, `confirmedAt`, `rejectedAt`, `rejectionReason`, `refundDue`, `refundDoneAt` y los datos del comprobante opcional (clave de almacenamiento, tipo y tamaño).
  - `BookingStatus`: agregar `PAYMENT_REPORTED` y `REJECTED`. Actualizar la restricción `bookings_no_student_overlap` y el conteo de cupo para que `PAYMENT_REPORTED` también cuente como activa.
  - `teacher_profiles`: quitar `mpUserId`, `mpAccessTokenEnc`, `mpRefreshTokenEnc` y `mpConnectedAt`; agregar `paymentAlias` y `paymentHolderName`.
  - Borrar `payouts`, `payments` y los enums `PayoutStatus` y `PaymentStatus` (los cobros de suscripciones tendrán sus tablas en SUB-02).
  - Extra: `CHECK` para que un rechazo tenga motivo, que el comprobante tenga sus tres datos (máx. 5 MB) y que "Devolución hecha" exija `refundDue`.
- [x] `packages/shared`: quitar `PLATFORM_COMMISSION_BPS` y `splitAmount()`; reemplazar `BOOKING_HOLD_MINUTES` por `BOOKING_PAYMENT_WINDOW_MINUTES` (60) y `BOOKING_CONFIRM_WINDOW_HOURS` (24); agregar `paymentAliasSchema` (6 a 20 caracteres: letras, números, punto y guion) y `BOOKING_STATUSES`. Extra: `ACTIVE_BOOKING_STATUSES`, `PAYMENT_INFO_VISIBLE_STATUSES`, `isActiveBookingStatus()` y `teacherPaymentInfoSchema` (alias + titular, para BE-13), en `schemas/booking.ts`.
- [x] Quitar el uso de `splitAmount` en `apps/web/src/app/mockups/reservar/page.tsx` (cambio mínimo: plazo de 60 min y nota sin comisión; el rediseño sigue en FE-20). El spike de Mercado Pago (`apps/api/scripts/mp-spike/`) conserva una copia local de `splitAmount` como referencia histórica.
- [x] `docs/DATABASE.md`: pasar la sección "Cambios planificados" al modelo vigente.
- **Criterio:** `npm run db:validate`, `typecheck` y `lint` en verde; la migración se aplica sobre una base limpia y sobre una con datos del seed.
- **Depende de:** PM-09 (hecha).

### ✅ FE-20 · Actualizar los mockups al nuevo modelo · P0 · M
- [x] `/mockups/reservar`: sin contador de 10 min ni botón a Mercado Pago. Muestra monto, alias y titular con botón "Copiar", plazo para transferir, botón "Ya transferí" con comprobante opcional y aviso "El profesor confirma tu pago".
- [x] `/mockups/mis-reservas`: estados nuevos (pendiente de pago, pago informado, confirmada, rechazada) y "Devolución pendiente".
- [x] Nueva pantalla del profesor (`/mockups/cobros`): reservas por confirmar (confirmar, rechazar con motivo, ver comprobante), carga del alias y devoluciones pendientes.
- [x] Nuevas pantallas: `/mockups/planes` (comparación Gratis, Plus y Pro), `/mockups/mi-plan` y `/mockups/biblioteca` (material con vista previa y bloqueo por plan).
- [x] Actualizar [MOCKUPS.md](MOCKUPS.md).
- Pendiente: que el equipo revise el diseño en el PR. Quedó una pregunta abierta para BR-13: a qué cuenta devuelve el profesor (la base no guarda el alias del alumno).
- **Depende de:** nada.

### ✅ BE-15 · Tests automáticos · P0 · M
- [x] Elegir e instalar el framework (propuesta: Vitest o Jest) para `apps/api` y `packages/shared`. Elegido **Vitest 5**: TypeScript sin configuración extra y rápido. `npm test` en la raíz.
- [x] Tests de: `isPriceInRange`, `missingDocuments`, `detectFileType`, `paymentAliasSchema` y del flujo de auth (registro, login, refresh con reuso de token). Auth se prueba sobre `AuthService` real (argon2 y JWT de verdad) con Prisma simulado en memoria.
- [ ] Cuando existan: transiciones de estado de la reserva (BE-04/BE-08) y `EntitlementsService` (SUB-04). Queda abierto: lo suma quien haga esas tareas.
- [x] Ejecutarlos en el CI (paso *Tests* en `ci.yml`).
- **Depende de:** OPS-01 (hecha).

---

## 6. Frontend

| ID | Tarea | Prioridad | Tamaño | Depende de |
|---|---|---|---|---|
| FE-04 | ✅ Explorar catálogo: lista de facultades → materias, con buscador (`/faculties`, `/subjects`) | P0 | S | FE-01, FE-02 |
| FE-05 | ✅ Búsqueda de profesores con filtros (facultad, materia, precio, tipo de clase, texto libre) y tarjetas de profesor | P1 | L | BE-03, FE-04 |
| FE-06 | ✅ Perfil público de un profesor (materias, precios, reseñas, horarios disponibles). **Sin alias ni datos de cobro** (BR-20). Suma `GET /teachers/:teacherId/reviews` en la API (la lectura; escribir reseñas sigue en BE-09) | P1 | M | BE-03 |
| FE-07 | ✅ **Asistente "Quiero ser profesor"**: datos, materias con precios (validar con `isPriceInRange`), subida de certificados con los documentos que faltan (`missingDocuments`), envío y pantalla de estado (borrador / en revisión / rechazada con motivo / aprobada). El alias se carga después de aprobado (FE-19) | P0 | L | FE-03 |
| FE-08 | ✅ **Panel de administración:** solicitudes pendientes, detalle, descarga de documentos, aprobar y rechazar con motivo (solo `ADMIN`) | P1 | M | FE-03 |
| FE-09 | Pantalla del profesor para armar su agenda (días, horarios, materias) | P1 | L | BE-01 |
| FE-10 | ✅ **Reserva de clase:** elegir horario, ver monto, alias y titular (botón "Copiar"), plazo para transferir, "Ya transferí" con comprobante opcional, estado de la reserva y "Mis reservas" (cancelar, devolución pendiente). Rutas: `/mis-reservas` y `/mis-reservas/:bookingId`; se reserva desde los horarios de `/profesores/:teacherId` | P1 | L | BE-04, BE-08, FE-20 |
| FE-11 | Chat privado en tiempo real (incluye el chat posclase con su contador de consultas) | P2 | L | BE-10, SUB-07 |
| FE-12 | Reseñas: formulario post-clase y listado en el perfil | P2 | M | BE-09 |
| FE-13 | Páginas de FAQ, contacto, términos/privacidad y **términos de la suscripción** (renovación, baja, arrepentimiento) | P1 | M | BE-11, PM-06 |
| FE-14 | ✅ Mockups de las pantallas principales en `/mockups` para acordar el diseño (ver [MOCKUPS](MOCKUPS.md)) | P0 | M | — |
| FE-15 | Accesibilidad y responsive: revisión final, estados de carga y error | P2 | M | resto |
| FE-16 | **Planes y precios** (`/planes`): comparación Gratis / Plus / Pro con los datos de la API y botón "Suscribirme" | P2 | M | SUB-02, FE-20 |
| FE-17 | **Suscribirse y "Mi plan"**: ir al checkout, volver y esperar la activación (el estado lo da la API, no la redirección), ver plan, próxima renovación, dar de baja e historial de cobros | P2 | M | SUB-03, SUB-05 |
| FE-18 | **Biblioteca** por materia: listado, vista previa para todos y material completo o soluciones según las claves del usuario, con invitación a suscribirse | P2 | L | CNT-03, SUB-04 |
| FE-19 | ✅ **Panel de cobros del profesor:** cargar alias y titular; reservas por confirmar (confirmar, rechazar con motivo, ver comprobante); marcar "Devolución hecha". Ruta: `/cobros` | P1 | M | BE-08, FE-20 |
| FE-20 | ✅ Actualizar los mockups al nuevo modelo (ver §5) | P0 | M | — |
| FE-21 | ✅ **Mi perfil de profesor** (web): editar bio, foto (subir, ver y borrar), "Acepto consultas posclase", materias y precios (validar con `isPriceInRange` y BR-04), y aviso "Te falta…" según `missingForBookings`. El alias y el titular se cargan en FE-19. Ruta: `/mi-perfil` | P1 | M | BE-13 |

## 7. Backend

| ID | Tarea | Prioridad | Tamaño | Depende de |
|---|---|---|---|---|
| BE-01 | ✅ **Agenda semanal del profesor:** tabla `weekly_availability` (día, horario, materia, tipo de clase, duración de cada clase, cupos y link de videollamada; solo clases virtuales, BR-24) y endpoints `GET/PUT/POST /teachers/me/weekly-availability` y `PUT/DELETE …/:blockId`. Una materia, un tipo de clase y una duración por bloque (decidido el 2026-12-16). Prueba manual: `apps/api/requests/agenda-semanal.http` | P1 | L | — |
| BE-02 | ✅ **Generación de horarios reservables:** `SlotGenerationService` crea y sincroniza los `availability_slots` de los próximos 28 días a partir de la agenda semanal: al guardar la agenda, al cambiar precios y con un job diario (03:00 y al arrancar). Nunca toca precio ni cupos de un horario con reservas activas ni lo borra. Consulta pública `GET /teachers/:teacherId/availability` (para FE-06). Prueba manual: `apps/api/requests/agenda-semanal.http` | P1 | M | BE-01 |
| BE-04 | ✅ **Reservas:** `POST /bookings` (lock del profesor + bloqueo del horario) devuelve monto, `paymentDueAt` y alias y titular del profesor; `GET /bookings` (como alumno o profesor, próximas o pasadas), `GET /bookings/:id` y `POST /bookings/:id/cancel` según BR-13 (marca `refundDue`). Las pendientes vencidas dejan de ocupar lugar al momento. Prueba manual: `apps/api/requests/reservas.http` | P1 | L | BE-02, BE-17 |
| BE-05 | ✅ **Mensajería:** módulo RabbitMQ (exchange, colas, reintentos y dead-letter) y publicador del patrón *outbox*. Hecho en `apps/api/src/messaging/`: topología, `OutboxPublisher`, `RabbitMqService.consume()` con deduplicación (`processed_events`) y estado en `/health`. Los jobs de reservas siguen con timers | P1 | L | — |
| BE-06 | ✅ **Emails** (Mailpit en desarrollo): aprobación/rechazo de profesor; reserva creada (al profesor), pago informado, confirmada, rechazada, cancelada y recordatorio de clase. Hecho en `src/modules/notifications/` (consumer de `notifications.email`, plantillas en texto y HTML, SMTP con nodemailer); también vencida, recordatorio de confirmar, devolución hecha y acuse de soporte. Los avisos de suscripción se suman con SUB-05 | P1 | M | BE-05 |
| BE-08 | ✅ **Datos de cobro y confirmación de pagos por transferencia:** `GET/PUT /teachers/me/payment-info` (ya estaba con BE-13); `POST /bookings/:id/payment-report` (comprobante opcional, `multipart/form-data`); `GET /bookings/:id/payment-proof` (profesor de la reserva y admin); `POST /bookings/:id/confirm`, `POST /bookings/:id/reject` y `POST /bookings/:id/refund-done`; job cada minuto con vencimiento (`PENDING_PAYMENT` → `EXPIRED`), recordatorio al profesor a las 24 h, cancelación al inicio si no confirmó (BR-12) y cancelación de grupales sin mínimo (BR-13); eventos en el outbox (los emails los manda BE-06). Prueba manual: `apps/api/requests/reservas.http` | P1 | L | BE-04, BE-05 |
| BE-09 | **Reseñas y ranking:** `POST /bookings/:id/review` (solo clases completadas), recálculo de puntaje, horas, tasa de cancelación y **tasa de pagos rechazados o sin confirmar** según BR-10 | P2 | M | BE-04, BE-05 |
| BE-10 | **Chat:** conversaciones, mensajes, WebSocket, filtro de insultos, reportes de mensajes. No se bloquean datos de contacto (BR-14) | P2 | L | BE-04 |
| BE-11 | ✅ **Soporte:** `GET /faq`, `POST /support/tickets`, gestión en admin (`/admin/faq`, `/admin/support/tickets`) | P1 | M | — |
| BE-12 | **Administración:** pasar el rango de precios y los plazos de reserva a `platform_settings` (editable), suspender/reactivar profesores (por ejemplo, por devoluciones no hechas), ver reservas en disputa, cola de mensajes reportados | P2 | M | — |
| BE-13 | ✅ **Gestión del perfil del profesor:** `PATCH /teachers/me`, editar materias y precios después de aprobado, foto de perfil, opción "Acepto consultas posclase" (y datos de cobro `GET/PUT /teachers/me/payment-info`) | P1 | M | — |
| BE-14 | **Auth completa:** verificación de email, recuperar contraseña, login con Google | P1 | L | BE-06 |
| BE-16 | **Deuda técnica:** limpieza periódica de refresh tokens vencidos; implementación S3/R2 del `StorageService`; unificar la respuesta del registro con email repetido (hoy permite saber si un email existe) | P2 | M | — |
| BE-17 | ✅ Quitar la comisión y preparar la base para pagos por transferencia (ver §5) | P0 | M | PM-09 |

## 8. Suscripciones y contenido premium

Detalle de producto en [PLANES](PLANES.md); decisión técnica en [ADR 0003 §4](adr/0003-pago-directo-y-suscripciones.md#4-suscripciones-con-mercado-pago).

| ID | Tarea | Prioridad | Tamaño | Depende de |
|---|---|---|---|---|
| SUB-01 | **Spike: Mercado Pago Suscripciones.** Aplicación común (sin Marketplace) y cuentas de prueba; crear un plan (`/preapproval_plan`), suscribirse con un comprador de prueba, recibir webhooks y validar tópicos y firma (plantilla de ADR 0002 §8.2), prueba gratis (`free_trial`), baja, cambio de precio, reintentos y medios de pago; Pase Examen con Checkout Pro. Limpiar `apps/api/scripts/mp-spike/` (quitar OAuth y `marketplace_fee`) y `.env.example` (`MP_OAUTH_REDIRECT_URL`, `TOKEN_ENCRYPTION_KEY`). Resultados en ADR 0003 §4 | P1 | M | PM-09 |
| SUB-02 | **Modelo de datos de planes:** `subscription_plans` (código, nombre, precio, intervalo, id del plan en Mercado Pago, activo), `plan_features` (plan + clave), `subscriptions` (usuario, plan, estado, id de `preapproval`, `currentPeriodEnd`, `cancelAtPeriodEnd`, `trialEndsAt`) y `subscription_payments` (id de pago único, importe, estado, fecha). Una sola suscripción activa por usuario. Seed con Gratis, Plus y Pro y las claves de PLANES §8 | P1 | M | SUB-01, ⛔ D-10 (en pausa) |
| SUB-03 | **Checkout y webhooks:** `POST /subscriptions/checkout { planCode }` (con `Idempotency-Key`) devuelve `checkoutUrl`; `POST /subscriptions/webhooks/mercadopago` (firma, `webhook_events`, outbox, `200` rápido); consumer que consulta `/preapproval/:id` y los pagos autorizados y actualiza la suscripción en una transacción | P1 | L | SUB-02, BE-05 |
| SUB-04 | **Beneficios (entitlements):** `EntitlementsService.has(userId, clave)`, guard `@RequiresFeature()` (responde `403` con el código nuevo `FEATURE_REQUIRED` en `packages/shared/src/errors.ts`) y `GET /me/entitlements` (plan actual y claves). Sin suscripción, el usuario tiene las claves del plan Gratis | P1 | M | SUB-02 |
| SUB-05 | **Gestión de la suscripción:** `GET /subscriptions/me`, `POST /subscriptions/me/cancel` (baja en Mercado Pago; beneficios hasta fin de período), job `PAST_DUE` → `EXPIRED` después del período de gracia, emails (bienvenida, cobro fallido, baja, próxima renovación) | P1 | M | SUB-03, BE-06 |
| SUB-06 | **Admin de suscripciones:** listado y búsqueda, métricas (activas, altas, bajas, conversión) y edición del precio de un plan | P2 | M | SUB-03 |
| SUB-07 | **Chat posclase (Pro):** clave `chat.post_class`, solo con profesores con clase `COMPLETED` que aceptan consultas, ventana de 7 días, hasta 3 consultas por clase, cierre por el profesor | P2 | M | BE-10, SUB-04 |
| CNT-01 | **Modelo de contenido:** materiales por materia (tipo: apunte, resumen, ejercicios, modelo de examen, solución), autor, estado (`DRAFT`, `PENDING`, `PUBLISHED`, `REJECTED`, `REMOVED`), clave requerida, páginas de vista previa, archivo en almacenamiento privado; reportes de material | P2 | M | — |
| CNT-02 | **Subida y revisión:** admin y profesores habilitados suben PDF (validado por contenido) aceptando la licencia de uso; el admin aprueba o rechaza; botón "Reportar material" | P2 | L | CNT-01 |
| CNT-03 | **Lectura del contenido:** listado por materia, vista previa para todos y material completo según la clave del usuario, servido por la API con URL firmada de corta duración (nunca como archivo estático) | P2 | M | CNT-01, SUB-04 |
| CNT-04 | **Contenido inicial:** material y modelos de examen en las materias con más reservas de la beta, antes de abrir la venta de Plus | P2 | L | CNT-02, PM-08 |
| CNT-05 | **Clases grabadas (etapa 5):** primer paso con link del profesor visible solo para alumnos Pro de esa clase; consentimiento de todos los participantes | P3 | M | SUB-04, PM-03 |

## 9. Anuncios (futuro)

**Sin anuncios al lanzar.** Reglas en [PLANES §6](PLANES.md#6-anuncios-futuro).

| ID | Tarea | Prioridad | Tamaño | Depende de |
|---|---|---|---|---|
| ADS-01 | Integrar Google AdSense (D-14): cuenta, posiciones permitidas de [PLANES §6](PLANES.md#6-anuncios-futuro) y banner de consentimiento de cookies | P3 | S | PM-03 |
| ADS-02 | Componente `AdSlot` que solo se muestra en las posiciones permitidas y nunca a usuarios con `ads.hidden` | P3 | M | ADS-01, SUB-04 |

## 10. Infraestructura, calidad y producto

| ID | Tarea | Prioridad | Tamaño | Depende de |
|---|---|---|---|---|
| OPS-02 | Entorno de *staging* desplegado (propuesta: Render, Railway o Fly), variables de entorno y backups de la base. Necesita URL pública HTTPS para los webhooks de suscripciones | P1 | L | — |
| OPS-03 | Observabilidad: logs estructurados (pino) y Sentry | P1 | S | — |
| OPS-04 | Decidir dónde corre RabbitMQ en producción (hoy es local con Docker) | P1 | S | — |
| OPS-05 | Dependabot o revisión periódica de dependencias; `npm audit` en el CI | P2 | S | OPS-01 |
| OPS-07 | Formatear todo el repo con Prettier y agregar `format:check` al CI (en un PR aparte para no romper ramas) | P1 | S | OPS-01 |
| OPS-06 | Tests end-to-end del flujo principal con Playwright (registro → reserva → pago informado → confirmación) | P2 | L | FE-10, FE-19 |
| ✅ PM-01 | Definir el rango de precios definitivo (D-01): individual $12.500–$25.000, grupal $8.000–$15.000 por alumno, aplicados en `PRICE_RANGE_CENTS` | P0 | S | — |
| PM-02 | Resolver las reglas "por confirmar" (D-02). ✅ BR-06 (10 min, `BOOKING_PAYMENT_WINDOW_MINUTES`), BR-12 (24 h), BR-13, BR-04 y BR-09 (sin cambios) y BR-14 (sin bloqueo de datos de contacto) | P0 | S | — |
| PM-03 | Consultar contador (facturación de suscripciones; facturación de las clases por los profesores) y abogado (términos de la suscripción, botones de baja y de arrepentimiento, disputas de pago, licencia del contenido, grabaciones, privacidad). Preguntas en ADR 0003 §7 | P1 | M | — |
| PM-04 | Cargar el catálogo **real** de facultades y materias de la universidad (reemplaza los datos de ejemplo del seed) | P1 | S | — |
| PM-05 | Captar profesores para una beta cerrada en 1–2 facultades | P1 | M | BE-03, FE-07 |
| PM-06 | Redactar el contenido de la FAQ y los textos legales (incluye cómo funciona el pago por transferencia y los términos de la suscripción) | P1 | M | — |
| PM-07 | Validar con una encuesta a alumnos de la beta los precios de Plus y Pro (D-09: $15.000 y $30.000) y ayudar a definir los beneficios (D-10, en pausa); definir las métricas de [PLANES §10](PLANES.md#10-cómo-sabemos-si-funciona) | P1 | S | PM-05 |
| PM-08 | Conseguir autores y el contenido inicial (D-11) | P2 | L | PM-05 |
| PM-09 | ✅ Aprobar el nuevo modelo de pagos y los planes (ver §5) | P0 | S | — |

---

## 11. Orden sugerido

1. **Hecho:** PM-01, PM-02, PM-09, BE-01, BE-02, BE-04, BE-05, BE-06, BE-08, BE-13, BE-15 (salvo los tests de beneficios, que se suman con SUB-04), BE-17, FE-05, FE-06, FE-07, FE-08, FE-10, FE-19, FE-20 y FE-21. Decisiones D-01 a D-14 resueltas, salvo D-10, D-05 y D-06 (en pausa).
2. **Etapa 1 · Reservas con transferencia:** ~~BE-01, BE-02 → BE-04 → BE-08 → FE-10 → FE-19~~. En paralelo: ~~FE-05, FE-06, FE-08, FE-21, BE-05, BE-06~~. **La Etapa 1 está completa.**
3. **Etapa 2 · Suscripciones** (sin vender todavía): SUB-01 → SUB-02 → SUB-03, SUB-04, SUB-05 → FE-16, FE-17.
4. **Etapa 3 · Contenido:** CNT-01 → CNT-02, CNT-03 → FE-18; PM-08 y CNT-04 → **se abre la venta de Plus**.
5. **Etapa 4 · Comunidad:** BE-09, FE-12 (reseñas y ranking) → BE-10, FE-11 (chat) → SUB-07 → **se abre la venta de Pro**.
6. **Antes de lanzar:** BE-14 (email y recuperar contraseña), OPS-02, PM-03, PM-04, PM-05 (beta cerrada), PM-06, PM-07.
7. **Futuro:** CNT-05 (clases grabadas), ADS-01 y ADS-02 (anuncios).

> Mantener este archivo al día: cada PR que completa una tarea la marca `[x]` y, si descubre trabajo nuevo, lo agrega acá.
