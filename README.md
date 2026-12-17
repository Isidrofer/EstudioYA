# EstudioYA

Plataforma de clases particulares **hecha por estudiantes, para estudiantes**. Un estudiante reserva una clase en el calendario de un profesor (estudiante avanzado o graduado), le paga la clase por transferencia directa y después lo puntúa. Con una suscripción mensual opcional (Plus o Pro) accede a material para estudiar, modelos de examen y consultas posclase.

> **Estado del proyecto:** Fase 0 (fundaciones). Ver el [roadmap](#roadmap) y el [CHANGELOG](#changelog).
> Última actualización: 2026-12-15

## Características previstas

- Registro, login y logout (email y Google). Solo mayores de 18 años.
- Búsqueda de profesores por facultad y materia, con filtros de precio, modalidad y puntaje.
- Clases **individuales** (más caras) y **grupales** (precio por alumno más bajo, más ingreso total para el profesor).
- Cobro **por hora**; cada profesor fija su precio dentro del rango que define la plataforma.
- **Pago de clases por transferencia directa al profesor**: al reservar, el alumno ve el alias y el monto, transfiere y el profesor confirma la clase. **EstudioYA no cobra comisión** ([ADR 0003](docs/adr/0003-pago-directo-y-suscripciones.md)).
- **Suscripción mensual para alumnos** (planes Plus y Pro, con Mercado Pago Suscripciones): material por materia, modelos de examen con soluciones, chat posclase y, más adelante, clases grabadas. Reservar clases sigue siendo gratis. Detalle en [docs/PLANES.md](docs/PLANES.md).
- Sin anuncios al lanzar; más adelante, anuncios poco invasivos solo en el plan gratuito.
- Chat privado alumno ↔ profesor con moderación de lenguaje.
- Puntuación de profesores por parte de los alumnos y ranking de recomendados (puntaje + horas dictadas).
- FAQ, formulario de contacto/soporte y alta de profesores con verificación.

## Stack

| Capa | Tecnología |
|---|---|
| Backend | Node.js 22 · TypeScript · NestJS |
| Frontend | Next.js (React) · TypeScript · Tailwind CSS · shadcn/ui · TanStack Query |
| Base de datos | PostgreSQL 16 · Prisma |
| Mensajería | RabbitMQ (local, Docker) |
| Pagos | Clases: transferencia directa al profesor (fuera de la plataforma) · Suscripciones: Mercado Pago Suscripciones |
| Email (dev) | Mailpit |

Detalle completo, puertos, endpoints y reglas de contrato: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.
Modelo de datos: **[docs/DATABASE.md](docs/DATABASE.md)**.

## Estructura del repositorio

```
estudioya/
├── apps/
│   ├── api/                 # Backend NestJS (monolito modular) + esquema Prisma
│   │   ├── prisma/          #   schema.prisma, migrations/, seed.ts y sql/001_constraints.sql
│   │   ├── requests/        #   Pruebas manuales (.http) para la extensión REST Client
│   │   └── src/
│   │       ├── common/      #     Errores RFC 7807, validación Zod, CSRF, utilidades
│   │       ├── prisma/      #     Conexión a la base
│   │       └── modules/     #     auth, catalog, teachers, admin, support (y los que vengan)
│   └── web/                 # Frontend Next.js
│       ├── src/
│       │   ├── app/         #   Páginas, layout y estilos globales (globals.css)
│       │   ├── components/  #   layout/ (header, footer), ui/ (componentes de shadcn, no editar a mano) y providers.tsx
│       │   ├── hooks/       #   Hooks propios, ej. useSession()
│       │   └── lib/         #   Utilidades y cliente de la API (api.ts)
│       └── public/          #   Recursos estáticos: logos/, banners/, favicon (se sirven desde "/")
├── packages/
│   └── shared/              # Constantes, errores y schemas Zod compartidos (API ↔ web)
├── docs/
│   ├── ARCHITECTURE.md      # Arquitectura, puertos, endpoints, contratos
│   ├── DATABASE.md          # Modelo de datos y restricciones
│   ├── MOCKUPS.md           # Mockups de las pantallas principales (FE-14)
│   ├── PLANES.md            # Planes de suscripción (Gratis, Plus y Pro) y sus beneficios
│   └── adr/                 # Decisiones de arquitectura (una por archivo)
├── .github/workflows/       # CI
├── docker-compose.yml       # PostgreSQL, RabbitMQ, Mailpit
└── .env.example
```

## Cómo levantar el entorno local

Requisitos: Node.js 22, Git, Docker Desktop (abierto y corriendo) y VS Code.

> **Windows:** clonar/guardar el proyecto **fuera de OneDrive** (por ejemplo `C:\dev\estudioya`). OneDrive sincroniza `node_modules` y bloquea archivos mientras corren Prisma y Next.js.

```bash
cp .env.example .env          # en Windows: copy .env.example .env. Completar valores (docs/ARCHITECTURE.md §10)
npm install
npm run infra:up              # PostgreSQL, RabbitMQ y Mailpit
npm run db:generate           # genera el cliente Prisma
npm run db:migrate -- --create-only --name init
#   → pegar apps/api/prisma/sql/001_constraints.sql al final de la migración creada
npm run db:migrate            # aplica la migración
npm run db:seed               # carga facultades y materias de ejemplo (se puede repetir sin duplicar)
npm run dev:api               # API en http://localhost:4000/api/v1/health
npm run dev:web               # Web en http://localhost:3000
```

| Servicio | URL |
|---|---|
| Web | http://localhost:3000 |
| API | http://localhost:4000/api/v1 |
| PostgreSQL | 127.0.0.1:5433 |
| RabbitMQ (panel) | http://localhost:15672 |
| Mailpit (emails de prueba) | http://localhost:8025 |

## Solución de problemas

| Síntoma | Causa y solución |
|---|---|
| `P1001: Can't reach database server` | Docker Desktop no está abierto, o el contenedor no está arriba. Ejecutar `npm run infra:up` y verificar con `docker ps` que `estudioya-postgres` esté `healthy`. En Windows, usar `127.0.0.1` y el puerto **5433** en `DATABASE_URL` (ver [ARCHITECTURE §3](docs/ARCHITECTURE.md#3-puertos-y-servicios)). |
| `npm error code 130` al migrar | El comando fue interrumpido (Prisma estaba esperando una respuesta). Ver el mensaje anterior al error: suele ser una pregunta de confirmación. |
| `The migration ... was modified after it was applied` | Solo en desarrollo: `cd apps/api` y `npx dotenv -e ../../.env -- prisma migrate reset` (borra los datos locales). |
| Prisma sigue usando `localhost:5432` | No lee el `.env`. Verificar que se llame exactamente `.env` (no `.env.txt`) y esté junto al `package.json` raíz. |

## Scripts útiles

| Comando | Qué hace |
|---|---|
| `npm run infra:up` / `infra:down` | Levanta / baja la infraestructura Docker |
| `npm run build` | Compila shared, api y web |
| `npm run typecheck` | Verifica tipos en todo el monorepo |
| `npm run lint` | Corre ESLint en todo el monorepo |
| `npm test` | Corre los tests (Vitest) de `packages/shared` y `apps/api`. En modo watch: `npm run test:watch -w @estudioya/api` |
| `npm run format` | Formatea el código con Prettier |
| `npm run format:check` | Verifica el formato sin modificar archivos |
| `npm run db:validate` | Valida `schema.prisma` |
| `npm run db:migrate` | Crea/aplica migraciones de Prisma |
| `npm run db:seed` | Carga datos de prueba (facultades y materias de ejemplo) |

## Primer administrador

Para revisar solicitudes de profesores hace falta un usuario `ADMIN`. En desarrollo, definí en tu `.env` `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` (mínimo 10 caracteres) y ejecutá `npm run db:seed`. Si el usuario ya existe, solo se le asigna el rol y **no** se cambia su contraseña. En producción el admin se crea a mano. Con ese usuario, el panel está en `/admin/solicitudes` (link "Admin" en el header).

## Probar la API a mano

Instalar en VS Code la extensión **REST Client** (`humao.rest-client`), abrir los archivos de [`apps/api/requests/`](apps/api/requests/) (`auth-y-catalogo.http`, `profesores-y-admin.http`, `perfil-profesor.http`, `agenda-semanal.http` y `faq-y-soporte.http`) con la API corriendo y hacer clic en *Send Request* sobre cada bloque. Toda ruta que modifica datos necesita el header `X-Requested-With: estudioya` (ya incluido en los ejemplos).

## Roadmap

- [x] **Fase 0 · Fundaciones**: decisiones de producto y stack, estructura del monorepo, esquema de base, Docker, documentación inicial
- [x] **Fase 0 · Entorno local**: dependencias instaladas, infraestructura Docker levantada, primera migración (`init`) aplicada con sus restricciones
- [ ] **Fase 0 · Pendiente**: repositorio en GitHub con `main` protegida, CI en verde, revisar los mockups (hechos en `/mockups`, ver [docs/MOCKUPS.md](docs/MOCKUPS.md))
- [ ] **Fase 1 · MVP**
  - [x] Backend: conexión a la base, datos de prueba, registro/login/logout/refresh/me, catálogo de facultades y materias
  - [x] Backend: solicitud de alta de profesor (datos, materias con precios, certificados) y revisión manual del admin
  - [x] Backend: FAQ pública y formulario de contacto (tickets de soporte), con su gestión desde el admin
  - [x] Backend: agenda semanal del profesor (BE-01)
  - [x] Backend: generación de horarios reservables a partir de la agenda (BE-02)
  - [x] Backend: perfil público y búsqueda de profesores con filtros
  - [x] Backend: gestión del perfil del profesor aprobado (bio, consultas posclase, materias y precios, datos de cobro y foto) — BE-13
  - [x] Backend: quitar la comisión del 35 % del código y la base, y preparar el esquema para pagos por transferencia (BE-17)
  - [x] Backend: reservas: reservar, mis reservas, detalle y cancelación (BE-04)
  - [x] Backend: aviso y confirmación del pago por transferencia, rechazo y devoluciones (BE-08)
  - [x] Backend: mensajería con RabbitMQ: publicador del outbox, reintentos, dead-letter y base para los consumers (BE-05)
  - [x] Backend: emails transaccionales de profesores, reservas y soporte, con recordatorio de clase (BE-06)
  - [x] Backend: tests automáticos con Vitest en `packages/shared` y `apps/api`, ejecutados en el CI (BE-15)
  - [x] Frontend: base visual (Tailwind CSS, shadcn/ui), layout con header y footer, página de inicio
  - [x] Frontend: cliente de la API con renovación automática de sesión, TanStack Query y `useSession()`
  - [x] Frontend: registro, login, logout y protección de rutas privadas
  - [x] Frontend: mockups navegables de las pantallas principales (`/mockups`), actualizados al pago por transferencia y con planes, "Mi plan" y biblioteca (FE-20)
  - [x] Frontend: catálogo de facultades y materias con buscador (`/explorar`) — FE-04
  - [x] Frontend: asistente "Quiero ser profesor" con pantalla de estado (`/quiero-ser-profesor`) — FE-07
  - [x] Frontend: búsqueda de profesores con filtros y tarjetas (`/buscar`) y perfil base (`/profesores/:teacherId`) — FE-05
  - [x] Frontend: perfil público del profesor con reseñas y horarios disponibles (`/profesores/:teacherId`) — FE-06
  - [x] Frontend: panel de administración para revisar solicitudes de profesores (`/admin/solicitudes`) — FE-08
  - [ ] Frontend: búsqueda de profesores
  - [x] Frontend: reserva con alias y monto, "Ya transferí" con comprobante y "Mis reservas" (`/mis-reservas`) — FE-10
  - [x] Frontend: panel de cobros del profesor para confirmar pagos y devoluciones (`/cobros`) — FE-19
  - [x] Frontend: "Mi perfil de profesor": foto, presentación, consultas posclase, materias y precios (`/mi-perfil`) — FE-21
- [ ] **Fase 2**: suscripciones (planes, cobro recurrente con Mercado Pago, beneficios), contenido inicial y apertura del plan Plus, clases grupales, reseñas y ranking
- [ ] **Fase 3**: chat con moderación, chat posclase y apertura del plan Pro, FAQ, soporte, alta de profesores con verificación, panel admin
- [ ] **Fase 4**: pruebas de carga y seguridad, beta cerrada con una facultad
- [ ] **Futuro**: clases grabadas, anuncios poco invasivos en el plan gratuito

## Decisiones tomadas

- País de lanzamiento: **Argentina** (ARS, Mercado Pago). Solo **mayores de edad**.
- Arquitectura: **monolito modular**, no microservicios ([ADR 0001](docs/adr/0001-arquitectura-y-stack.md)).
- **Pagos (2026-12-02, [ADR 0003](docs/adr/0003-pago-directo-y-suscripciones.md)):** las clases se pagan por transferencia directa al profesor, que confirma la reserva; **sin comisión** (reemplaza la comisión del 35 % con split de Mercado Pago de [ADR 0002](docs/adr/0002-pagos-mercado-pago.md)). La plataforma se financia con la suscripción mensual de alumnos (Plus y Pro). No hay plan pago para profesores. Sin anuncios al lanzar.
- Decisiones aún abiertas: ver [docs/ARCHITECTURE.md §12](docs/ARCHITECTURE.md#12-decisiones-y-riesgos-abiertos).

## Cómo trabajamos

Ver [CONTRIBUTING.md](CONTRIBUTING.md). El trabajo pendiente, con prioridades y dependencias, está en **[docs/BACKLOG.md](docs/BACKLOG.md)**. Resumen: ramas cortas desde `main`, Pull Requests con al menos una revisión, CI en verde antes de mergear, y **actualizar este README y la documentación en el mismo PR** que cambie el comportamiento.

## Changelog

| Fecha | Cambio |
|---|---|
| 2026-12-17 | BE-06 · Emails. Nuevo módulo `notifications` con la dependencia `nodemailer` 10 (tipos incluidos): `EmailNotificationsService` consume la cola `notifications.email` (BE-05), lee el estado actual de la base y manda por SMTP (Mailpit en desarrollo, http://localhost:8025) los emails de profesor aprobado o rechazado, reserva nueva y pago informado (al profe), recordatorio de confirmar el pago, reserva confirmada, rechazada, vencida, cancelada (a la otra parte, o a los dos si canceló el sistema o soporte, con el texto de la devolución cuando corresponde), devolución hecha, recordatorio de la clase y acuse de recibo de soporte. Plantillas propias en texto y HTML (`email-templates.ts`), con escape de lo que escriben los usuarios, fechas en hora de Argentina y sin datos de cobro (BR-20). Cada email se registra en `email_deliveries`, así un reintento no lo repite; no se manda a usuarios inactivos ni por eventos de hace más de 72 h. El job de reservas suma el recordatorio de la clase 24 h antes (`booking.class_reminder`, `bookings.classReminderAt`). Los consumers de RabbitMQ procesan los mensajes de a uno y en orden. Variables nuevas `SMTP_USER`, `SMTP_PASSWORD` y `SMTP_SECURE`. Tests de las plantillas. Migración `email_notifications` |
| 2026-12-17 | BE-05 · Mensajería con RabbitMQ. Nuevo módulo global `src/messaging/` con la dependencia `amqplib` 2.x (tipos incluidos, sin dependencias propias). `RabbitMqService`: conexión con reconexión automática (si el broker no está, la API arranca igual y los eventos esperan en el outbox), declara la topología (`estudioya.events`, `estudioya.retry` con colas de espera de 5 s, 30 s, 2 min, 10 min y 30 min, `estudioya.requeue`, `estudioya.dlx` y `<cola>.dead`), publica con confirmación del broker y monta consumers con `consume(cola, handler)`: hasta 5 reintentos con espera creciente, después a `<cola>.dead` con el último error en un header; los mensajes que no cumplen el contrato van directo a `.dead`; cada evento se procesa una vez por cola (tabla nueva `processed_events`). `OutboxPublisher`: cada segundo publica los eventos pendientes de `outbox_events` en orden (`FOR UPDATE SKIP LOCKED`, sirve con varias instancias), marca `publishedAt` y borra lo publicado y procesado de hace más de 30 días. Cola `notifications.email` declarada con los 11 eventos que hoy escribe la API (el consumer llega con BE-06). `GET /health` suma `messaging` y `outboxPending`. Variable nueva `MESSAGING_ENABLED`. La API cierra la conexión al apagarse (`enableShutdownHooks`). Los jobs de reservas siguen con timers (decisión documentada en ARCHITECTURE §9). Tests de envoltorio, reintentos y topología. Migración `processed_events` |
| 2026-12-17 | FE-21 · "Mi perfil de profesor" en `/mi-perfil` (el link "Dar clases" del header pasa a "Mi perfil de profe" para los profesores, y "Mi cuenta" enlaza acá). Aviso de estado: publicado y con reservas (con link al perfil público), "Te falta…" según `missingForBookings` (materias → sección de materias, datos de cobro → `/cobros`) o suspendido (solo lectura). Resumen con puntuación, horas dictadas y cancelaciones. Foto: subir o cambiar (JPG o PNG, hasta 2 MB, revisado antes de subir) y borrar con confirmación. "Sobre mí": bio (30 a 1000 caracteres, con contador) y "Acepto consultas posclase"; solo se mandan los campos que cambiaron. Materias y precios: cada materia se guarda sola, con rango (BR-03) y grupal menor que el individual (BR-04) validados antes de enviar, aviso al dejar de ofrecer un tipo de clase, agregar desde un buscador del catálogo (de su facultad o de todas) y quitar con confirmación (la API explica si no se puede, por ejemplo por horarios publicados). Datos verificados en solo lectura. Sin perfil de profesor o con la solicitud sin aprobar muestra un aviso (componente compartido con Cobros). La validación de precios pasa a `lib/prices.ts` y la usan la solicitud (FE-07) y el perfil, con los mismos textos. Hooks en `hooks/use-teacher-profile.ts`; cada cambio actualiza también el perfil público y la búsqueda. Sin cambios en la API ni en la base |
| 2026-12-16 | FE-19 · Panel de cobros del profesor en `/cobros` (link "Cobros" en el header para profesores). Datos de cobro: alias y titular con `teacherPaymentInfoSchema`, aviso si faltan (sin ellos no recibe reservas) y nunca visibles en el perfil público. Por confirmar: reservas con pago informado primero y después las que todavía no tienen aviso; "Me llegó, confirmar" con segunda confirmación ("¿Ves $X de <alumno> en tu cuenta?"), "No me llegó" con motivo sugerido editable (`rejectBookingSchema`) y descarga del comprobante. Devoluciones pendientes: canceladas con `refundDue` y "Marcar devolución hecha" con confirmación. Si la reserva cambió mientras tanto (`409`, ej. el alumno canceló), se avisa arriba de la lista y se actualiza. Las listas se actualizan cada minuto y al volver a la pestaña. Sin perfil de profesor o con la solicitud sin aprobar muestra un aviso con link a la solicitud. El detalle de una reserva visto por el profe enlaza a `/cobros`. En `packages/shared`, `paymentHolderNameSchema` tiene mensajes en español (con test). Hooks en `hooks/use-teacher-payments.ts`. Sin cambios en la API ni en la base |
| 2026-12-16 | FE-10 · Reserva de clase en la web. En el perfil del profe cada horario tiene "Reservar": abre una confirmación con el importe, el plazo de 10 minutos y, en las grupales con mínimo, el aviso de BR-13; sin sesión lleva al login y vuelve al perfil. Si el horario se ocupó mientras tanto, se avisa arriba y se actualiza la lista. Nueva pantalla `/mis-reservas/:bookingId`: monto exacto, alias y titular con "Copiar" (el monto se copia sin puntos para pegarlo en el banco), cuenta regresiva del plazo (BR-06) que al vencer muestra "Se liberó el lugar", "Ya transferí" con comprobante opcional (PDF/JPG/PNG de hasta 5 MB, revisado antes de subir), espera de la confirmación (BR-12) con opción de cambiar el comprobante, link "Entrar a la clase" cuando está confirmada, rechazo con motivo, cancelada con "Devolución pendiente" o "Devolución hecha", y "Cancelar reserva" con aviso de si corresponde devolución (BR-13) y motivo opcional. Se actualiza sola cada 30 s mientras espera el pago o la confirmación. Nueva pantalla `/mis-reservas` con pestañas Próximas y Pasadas (en la URL, `?ver=pasadas`), estado de cada reserva y "Ver más". Link "Mis reservas" en el header. Nuevos `hooks/use-bookings.ts`, `hooks/use-now.ts`, `components/bookings/` y `components/ui/copy-button.tsx`; `Badge` suma el tono `yellow`. Sin cambios en la API ni en la base |
| 2026-12-16 | BE-08 · Pago por transferencia. Nuevos endpoints en `bookings`: `POST /bookings/:id/payment-report` ("ya transferí" con comprobante opcional PDF/JPG/PNG de hasta 5 MB, validado por contenido; se puede reemplazar hasta el inicio), `GET /bookings/:id/payment-proof` (profesor de la clase y admins), `POST /bookings/:id/confirm`, `POST /bookings/:id/reject` (motivo de 10 a 500 caracteres; libera el lugar) y `POST /bookings/:id/refund-done`. Cada cambio de estado va condicionado al anterior (`409` si otro llegó primero). `BookingDto` suma `hasPaymentProof`, `paymentProof` (solo el profesor), `canReportPayment`, `canConfirm`, `canReject` y `canMarkRefundDone`. Job de reservas cada minuto (`SCHEDULED_JOBS_ENABLED`): vence pendientes (BR-06), recuerda al profesor a las 24 h, cancela al inicio las no confirmadas con devolución (BR-12) y 24 h antes las grupales que no llegan al mínimo (BR-13), cerrando el horario. Migración `transfer_payment_flow`: `availability_slots.blockRegeneration` (la agenda no reabre un horario cerrado a propósito), `bookings.confirmationReminderAt` e índice para el job. Eventos en el outbox (`booking.payment_reported`, `confirmed`, `rejected`, `refund_done`, `expired`, `confirmation_reminder`, `slot.cancelled`); los emails llegan con BE-05/BE-06. En `packages/shared`: `rejectBookingSchema` y `MAX_PAYMENT_PROOF_BYTES`. Tests de las reglas nuevas. Prueba manual: `apps/api/requests/reservas.http` |
| 2026-12-16 | FE-08 · Panel de administración en `/admin/solicitudes` (solo `ADMIN`; `/admin` redirige ahí). Pestañas Pendientes, Aprobadas y Rechazadas con contador, tabla paginada (solicitante, carrera y facultad, tipo, cantidad de materias y documentos, última actualización) y detalle al costado (en celular reemplaza a la tabla, con "Volver a la lista"); el estado vive en la URL. Detalle con datos del aspirante, presentación, materias con precios, documentos para descargar con su nombre original y aviso de documentos faltantes. Aprobar pide confirmación; rechazar pide el motivo (10 a 500 caracteres, `rejectApplicationSchema`), que ve el aspirante. Si otro admin ya la revisó (`409`) se avisa y se actualizan los datos. Nuevos: `RequireRole` (aviso "No tenés acceso" para quien no es admin), `apiDownload()` en `lib/api.ts` (descarga como blob con renovación de sesión), hooks en `hooks/use-admin-applications.ts`, tono `red` en `Badge`, link "Admin" en el header y tarjeta del panel en `/mi-cuenta` (solo admins). Sin cambios en la API ni en la base |
| 2026-12-16 | FE-06 · Perfil público del profesor en `/profesores/:teacherId`: encabezado con foto, tipo, carrera, facultad y puntaje; estadísticas (horas dictadas, puntaje y cantidad de materias; la tasa de cancelación no se muestra porque sigue abierta en MOCKUPS); bio; tabla de materias con precio individual y grupal; reseñas de la más nueva a la más vieja con estrellas, materia y fecha, de a 10 con "Ver más reseñas"; y horarios disponibles de las próximas 4 semanas agrupados por día en hora de Argentina (BR-16), con importe de la clase (BR-02), tipo, lugares libres en las grupales, filtro por materia y "Ver más días". En escritorio los horarios quedan en una columna fija; en celular van después de las materias. Estados de carga, error y vacío en cada sección. Nunca muestra alias ni datos de cobro (BR-20); reservar llega con FE-10. API: nuevo `GET /teachers/:teacherId/reviews` (paginado, del alumno solo "Nombre I.", `404` si el profesor no está visible). En `packages/shared`: `teacherReviewsQuerySchema`, `TeacherReviewDto`, `reviewAuthorName` y `TEACHER_REVIEWS_PAGE_SIZE`. En la web: `lib/dates.ts` (fechas en hora de Argentina) y hooks `useTeacherReviews()` y `useTeacherAvailability()`. Tests del esquema y del servicio. Sin cambios en la base |
| 2026-12-16 | BE-04 · Reservas. Nuevo módulo `bookings`: `POST /bookings` (queda `PENDING_PAYMENT` con monto de BR-02, `paymentDueAt` de 10 min o hasta 2 h antes del inicio y alias y titular del profesor), `GET /bookings` (como alumno o profesor, próximas o pasadas), `GET /bookings/:id` y `POST /bookings/:id/cancel` (BR-13: devolución si había pago y faltan 24 h o más, o si cancela el profesor, que tiene que dar el motivo). La reserva comparte el lock por profesor con la sincronización de horarios (BE-02) y bloquea la fila del horario; las pendientes vencidas dejan de ocupar lugar al momento; eventos `booking.created` y `booking.cancelled` en el outbox. La consulta pública de horarios ya no cuenta las pendientes vencidas. Prueba manual: `apps/api/requests/reservas.http` |
| 2026-12-16 | BE-02 · Horarios reservables. `SlotGenerationService` parte cada bloque de la agenda en clases para los próximos 28 días (hora de Argentina → UTC), copia el precio vigente y los guarda en `availability_slots` con `fromWeeklyAgenda` (migración `generated_slots`). Se sincroniza al guardar la agenda, al cambiar precios y con un job diario (03:00 y al arrancar la API; `SCHEDULED_JOBS_ENABLED`), con lock por profesor e idempotente: actualiza o quita los horarios sin reservas y nunca toca precio ni cupos de uno con reservas activas. Nueva consulta pública `GET /teachers/:teacherId/availability` (lugares libres, importe de BR-02, corte de 2 h de BR-06). En `packages/shared`: `SLOT_GENERATION_HORIZON_DAYS`, `BOOKING_CUTOFF_HOURS_BEFORE_START`, `classAmountCents` y los DTOs. Tests de zona horaria, del armado de clases y de la sincronización |
| 2026-12-16 | FE-05 · Búsqueda de profesores: página pública `/buscar` con buscador por nombre del profe o materia (con debounce), filtros combinables de facultad, materia, tipo de clase y precio mínimo/máximo, chips de filtros activos, "Limpiar filtros", orden, paginación y estados de carga, error y sin resultados. El estado vive en la URL (precios en pesos). Tarjetas con foto o iniciales, carrera, facultad, materias, precio "desde" individual y grupal, etiqueta "Clases virtuales" (BR-24), bio breve y puntaje. "Ver perfil" abre `/profesores/:teacherId` (versión base; FE-06 suma reseñas y horarios). Las materias de `/explorar` enlazan a la búsqueda. API: `GET /teachers` suma `q` (por palabras, con `%` y `_` escapados). Sin cambios en la base |
| 2026-12-16 | BE-01 · Agenda semanal del profesor. Nueva tabla `weekly_availability` (migración `weekly_availability`) con la semana tipo: cada bloque tiene día, horario en hora de Argentina, una materia, un tipo de clase, la duración de cada clase (60, 90 o 120 min), cupos y link de videollamada (D-03). Solo clases virtuales (BR-24): se quitaron la modalidad presencial y el lugar también de `availability_slots`. Endpoints `GET/PUT/POST /teachers/me/weekly-availability` y `PUT/DELETE /teachers/me/weekly-availability/:blockId`; la base impide bloques solapados el mismo día. Validación compartida en `weeklyAvailabilityBlockSchema` / `weeklyAvailabilitySchema` (`packages/shared`), con tests. Ya no se puede quitar una materia o un precio que use la agenda. Prueba manual: `apps/api/requests/agenda-semanal.http`. Los horarios reservables se generan en BE-02 |
| 2026-12-16 | **Decisiones de producto.** D-03: videollamada por link externo que pega el profesor. D-07: agenda con grilla semanal (se desbloquean BE-01, BE-02 y FE-09). D-09: Plus $15.000 y Pro $30.000 por mes (⚠️ no cumple el principio 4 de PLANES; queda para revisar). D-11, D-12 y D-13: se aprueban las propuestas de PLANES (contenido de equipo + profesores, reglas del chat posclase, Pase Examen y prueba gratis si SUB-01 confirma que son viables). D-14: anuncios con Google AdSense desde la etapa 6, solo plan Gratis y con consentimiento de cookies. En pausa: D-10 (beneficios de los planes) y D-05/D-06 (contador y abogado). Actualizados BACKLOG (también el orden sugerido y la sugerencia de reparto, que habían quedado desactualizados), PLANES, ARCHITECTURE, MOCKUPS y los precios de los mockups |
| 2026-12-15 | PM-02 · Reglas "por confirmar" cerradas (D-02 resuelta): se aprueban BR-04 (el precio grupal por alumno es menor que el individual, ya validado), BR-09 (la reserva pasa a `COMPLETED` al terminar el horario si no hay reclamo abierto) y BR-14 (el chat **no** bloquea teléfonos, emails ni links, porque sin comisión ya no hace falta; se mantienen el filtro de insultos y los reportes). BE-04 y BE-10 ya no dependen de D-02. Mockup `/mockups/chat` actualizado. Sin cambios en la API ni en la base |
| 2026-12-15 | PM-02 · Plazos de la reserva confirmados (D-02): el alumno tiene **10 minutos** para transferir y avisar (BR-06, antes 60 min propuestos; `BOOKING_PAYMENT_WINDOW_MINUTES` = 10) y el profesor **24 h** para confirmar el pago (BR-12, sin cambios). La política de cancelación y devolución (BR-13) se confirma tal como estaba. Siguen abiertas BR-04, BR-09 y BR-14. Mockups `/mockups/reservar` y `/mockups/cobros` actualizados. Sin cambios en la API ni en la base |
| 2026-12-15 | PM-01 · Rango de precios definitivo (D-01): clase **individual $12.500 a $25.000 por hora** (antes $8.000–$25.000) y **grupal $8.000 a $15.000 por hora por alumno** (antes $4.000–$15.000). Cambia `PRICE_RANGE_CENTS` en `packages/shared`, así que lo validan igual la API (`422 PRICE_OUT_OF_RANGE`) y el asistente "Quiero ser profesor". Ejemplos de mockups y de `apps/api/requests/` ajustados a los mínimos nuevos. Los precios ya guardados no se modifican. Sin cambios en la base |
| 2026-12-15 | BE-13 · Perfil del profesor aprobado en `/teachers/me`: ver el perfil completo con `canReceiveBookings` y lo que falta para recibir reservas; `PATCH` de bio y "Acepto consultas posclase" (los datos verificados no se editan); agregar materias o cambiar precios (`PUT /teachers/me/subjects/:subjectId`, mismas reglas de rango y BR-04) y dejar de dictarlas (`DELETE`, mínimo una y sin horarios abiertos); datos de cobro (`GET/PUT /teachers/me/payment-info`); foto de perfil (`POST/DELETE /teachers/me/avatar`, JPG/PNG hasta 2 MB, sin metadatos salvo la orientación) servida en `GET /teachers/:teacherId/avatar`. Migración `teacher_profile_management` (`avatarUrl` → `avatarKey`, `acceptsPostClassQuestions`, `CHECK` del alias). Nueva variable `API_PUBLIC_URL`. Las reglas de precio se movieron a `teacher-prices.ts` (las usan la solicitud y el perfil). Prueba manual: `apps/api/requests/perfil-profesor.http` |
| 2026-12-15 | BE-15 · Tests automáticos con **Vitest** en `packages/shared` y `apps/api` (`npm test`; nuevo paso *Tests* en el CI después del typecheck). Tests de `isPriceInRange`, `missingDocuments`, `paymentAliasSchema`, `detectFileType` y del flujo de auth de `AuthService` (registro, login, refresh con rotación, reuso de token que cierra todas las sesiones, refresh simultáneos, logout) con Prisma simulado en memoria: no necesitan base de datos. Los tests van junto al código como `*.spec.ts` y se excluyen del build con `tsconfig.build.json`. El typecheck de la raíz ahora también revisa `packages/shared`. Sin cambios en la API ni en la base |
| 2026-12-15 | FE-20 · Mockups actualizados al nuevo modelo de pagos ([MOCKUPS](docs/MOCKUPS.md)). `/mockups/reservar` (ahora "Reservar y transferir"): monto, alias y titular del profesor con botón "Copiar" que funciona, plazo de 60 min, "Ya transferí" con comprobante opcional y estado "Pago informado". `/mockups/mis-reservas`: estados falta transferir, pago informado, rechazada con motivo y vencida, "Devolución pendiente" / "Devolución hecha" y reclamo a soporte. Pantallas nuevas: `/mockups/cobros` (profesor: alias y titular, reservas por confirmar, rechazo con motivo, comprobante y devoluciones), `/mockups/planes` (Gratis, Plus y Pro con precios de ejemplo), `/mockups/mi-plan` (renovación, baja e historial de cobros) y `/mockups/biblioteca` (vista previa y candado por clave de beneficio). Sin cambios en la API ni en la base |
| 2026-12-15 | FE-07 · Asistente "Quiero ser profesor": ruta privada `/quiero-ser-profesor` con 4 pasos (tipo de profesor, facultad, carrera, año de egreso y presentación; materias con buscador y precios en pesos validados con `isPriceInRange` y BR-04; subida, reemplazo y borrado de certificados según `missingDocuments`; revisión y envío) y pantalla de estado (en revisión, rechazada con motivo y opción de corregir, aprobada, suspendida). Los datos se guardan con `PUT /teacher-applications/me` al pasar a la documentación o con "Guardar borrador". Link "Dar clases" en el header y acceso desde `/mi-cuenta`. Hooks en `hooks/use-teacher-application.ts`. Sin cambios en la API ni en la base |
| 2026-12-15 | BE-17 · Sin comisión en el código ni en la base. Migración `direct_transfer_payments`: `bookings` pierde las columnas de comisión, `holdExpiresAt` pasa a `paymentDueAt` y suma aviso de pago, comprobante opcional, confirmación, rechazo con motivo y devolución; `BookingStatus` suma `PAYMENT_REPORTED` y `REJECTED` (también cuentan como activas en las restricciones de solapamiento); `teacher_profiles` cambia los campos de Mercado Pago por `paymentAlias` y `paymentHolderName`; se eliminan `payments` y `payouts`. `packages/shared`: fuera `PLATFORM_COMMISSION_BPS`, `splitAmount()` y `BOOKING_HOLD_MINUTES`; nuevos `BOOKING_PAYMENT_WINDOW_MINUTES` (60), `BOOKING_CONFIRM_WINDOW_HOURS` (24), `BOOKING_STATUSES`, `ACTIVE_BOOKING_STATUSES`, `paymentAliasSchema` y `teacherPaymentInfoSchema`. PM-09 cerrada: ADR 0003 y PLANES aprobados. Ver [DATABASE](docs/DATABASE.md#migraciones) |
| 2026-12-02 | **Nuevo modelo de pagos y monetización.** [ADR 0003](docs/adr/0003-pago-directo-y-suscripciones.md): las clases se pagan por transferencia directa al profesor (alias y monto visibles al reservar, aviso "Ya transferí" opcional y confirmación del profesor), sin comisión; suscripción mensual de alumnos con Mercado Pago Suscripciones; sin anuncios al lanzar. Nuevo [docs/PLANES.md](docs/PLANES.md) con los planes Gratis, Plus y Pro, sus beneficios, etapas y decisiones pendientes (D-09 a D-14). ADR 0002 pasa a *Reemplazada*. Reglas BR-01, BR-06, BR-11, BR-12, BR-13 y BR-14 reescritas y nuevas BR-19 a BR-23; endpoints, colas y riesgos actualizados en ARCHITECTURE. Cambios de base planificados en DATABASE. Backlog reorganizado: BE-07 cerrado, BE-04, BE-08 y FE-10 reescritas, nuevas BE-17, FE-16 a FE-20, SUB-01 a SUB-07, CNT-01 a CNT-05, ADS-01, ADS-02, PM-07 a PM-09. Sin cambios en el código ni en la base todavía (BE-17) |
| 2026-11-26 | BE-07 · Prueba de pagos contra el sandbox de Mercado Pago: el split 1:1 con Checkout Pro funciona con tarjeta (pago aprobado, comisión de la plataforma aplicada, firma del webhook válida). [ADR 0002](docs/adr/0002-pagos-mercado-pago.md) actualizado con los resultados (§9.4), los pasos de preparación que funcionaron (§9.2: aplicación creada desde una cuenta de prueba Marketplace con API de Preferences, dominio fijo de ngrok porque Mercado Pago no acepta `localhost`) y los problemas encontrados (§9.5). El CLI del spike imprime `init_point` en vez del link de sandbox y avisa si la preferencia sale con `marketplace: NONE`. Sin cambios en la API ni en la base |
| 2026-11-26 | FE-04 · Catálogo de facultades y materias: página pública `/explorar` con lista de facultades, buscador de materias que ignora mayúsculas y tildes, estados de carga/error/sin resultados, URL compartible (`?facultad=<id o slug>&q=`), hooks `useFaculties()` y `useCatalogSubjects()` en `hooks/use-catalog.ts` y link "Explorar" en el header (escritorio y celular). Sin cambios en la API ni en la base |
| 2026-11-25 | OPS-01 · CI más completo: ESLint 9 (flat config) con typescript-eslint y eslint-config-next, Prettier (sin formateo masivo todavía), servicio PostgreSQL 16 en el workflow de CI, paso de lint en el CI, plantilla de Pull Request en español, `.gitattributes` con `eol=lf` |
| 2026-11-24 | BE-07 · Spike de pagos con Mercado Pago: [ADR 0002](docs/adr/0002-pagos-mercado-pago.md) (estado: Propuesta) con la investigación de Split 1:1, OAuth, reserva/captura, webhooks, riesgo R-01, alternativas e implicancias legales/fiscales. Prueba técnica sin dependencias nuevas en `apps/api/scripts/mp-spike/` (`npm run spike:mp -w @estudioya/api`), con 14 pruebas sin conexión; la ejecución contra el sandbox queda pendiente de credenciales de prueba. Sin cambios en la API ni en la base |
| 2026-11-24 | FE-14 · Mockups de las pantallas principales, hechos en código dentro de la web: índice en `/mockups` y 8 pantallas (buscar profesores, perfil, confirmar y pagar, mis reservas con reseña, asistente "Quiero ser profesor" con pantalla de estado, agenda semanal del profesor, chat y panel de admin). Usan datos de ejemplo con la forma de los DTOs de `@estudioya/shared` (`app/mockups/_data.ts`), no llaman a la API, tienen `noindex` y no están enlazados desde el sitio. Notas de diseño con las preguntas abiertas en cada pantalla. Nuevo `docs/MOCKUPS.md`. Sin cambios en la API ni en la base |
| 2026-11-24 | FE-03 · Registro, login y logout en la web: páginas `/registro` y `/login` validadas con `registerSchema` y `loginSchema` de `@estudioya/shared`, casillas obligatorias de mayoría de edad y términos, errores `errors[]` de la API junto a cada campo y aviso con link al login ante el `409` por email repetido. El header muestra el usuario y "Cerrar sesión" (`POST /auth/logout`). Rutas privadas en el grupo `app/(privado)/` protegidas por `RequireAuth` (redirige a `/login?next=...`); primera ruta privada: `/mi-cuenta`. Se borra la pantalla temporal `/prueba-sesion`. Componentes shadcn `input`, `label` y `checkbox`. Los mensajes de `registerSchema`/`loginSchema` pasan a español (las reglas no cambian). Sin cambios en la API ni en la base |
| 2026-11-20 | BE-03 · Búsqueda y perfil público de profesores: `GET /teachers` (filtros por facultad, materia, tipo de clase, precio y puntaje; orden recomendado / precio / puntaje; paginado) y `GET /teachers/:teacherId`. Solo profesores aprobados con cuenta activa. Schemas y DTOs en `packages/shared/src/schemas/teacher-search.ts`. Sin cambios en la base |
| 2026-11-20 | FE-02 · Cliente de la API y sesión en la web: módulo `apps/web/src/lib/api.ts` (cookies, header CSRF, errores `problem+json` como `ApiError`, reintento único tras `POST /auth/refresh` ante un `401`, con refresh compartido entre requests simultáneas), TanStack Query configurado en `components/providers.tsx` y hook `useSession()` sobre `GET /auth/me`. Pantalla temporal `/prueba-sesion`. Nueva dependencia `@tanstack/react-query`. Sin cambios en la API ni en la base |
| 2026-11-19 | FE-01 · Base visual del frontend: Tailwind CSS v4 y shadcn/ui (Base UI, preset Nova), paleta de la marca (azul marino `#1e1b4b` y naranja `#ea580c`) definida en `globals.css`, layout con header (menú colapsable en celular) y footer, y página de inicio. Los links "Ingresar" y "Registrarse" apuntan a `/login` y `/registro`, que dan 404 hasta FE-03. Sin cambios en la API ni en la base |
| 2026-11-19 | BE-11 · Soporte: módulo `support` con `GET /faq`, formulario de contacto `POST /support/tickets` (público; asocia el usuario si hay sesión; límite 5/min; evento `support.ticket.created` en el outbox) y gestión desde el admin (`/admin/faq` y `/admin/support/tickets`). Nuevo `OptionalAuthGuard`. Schemas en `packages/shared/src/schemas/support.ts`. El seed carga FAQ de ejemplo. Sin cambios en la base |
| 2026-11-02 | Estructura inicial del monorepo, esquema de base de datos, Docker Compose, documentación de arquitectura |
| 2026-11-18 | Se agrega `docs/BACKLOG.md` (trabajo pendiente priorizado). Alta de profesores: `PUT /teacher-applications/me`, subida de certificados (PDF/JPG/PNG, 5 MB), envío a revisión y panel admin (listar, ver, descargar documentos, aprobar, rechazar). Rango de precios provisorio hardcodeado. Migración `add_teacher_application_flow`. El seed puede crear el primer admin (`SEED_ADMIN_*`) |
| 2026-11-18 | Backend base: `PrismaService`, seed de facultades y materias, módulo `auth` (registro, login, logout, refresh con rotación, `me`, guards de sesión y roles), módulo `catalog`, errores `problem+json`, protección CSRF por header, límite de tasa, `.http` de pruebas. Todo usuario nuevo es `STUDENT` |
| 2026-11-17 | Primera migración `init` aplicada. PostgreSQL pasa al puerto 5433 del host y `DATABASE_URL` usa `127.0.0.1` (problema `P1001` en Windows/WSL). Agregada sección de solución de problemas. Recursos gráficos (logos y banners) en `apps/web/public/` |
