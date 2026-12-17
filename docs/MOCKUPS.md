# Mockups de las pantallas principales (FE-14, FE-20)

> Propuesta de diseño para **acordar en equipo** antes de programar cada pantalla.
> Última actualización: 2026-12-16 · Relacionado: [BACKLOG](BACKLOG.md) · [ARCHITECTURE §6 "Cliente web"](ARCHITECTURE.md#cliente-web).

## Cómo verlos

Los mockups están hechos **en código** (no en Figma), dentro de la propia web, para que usen la paleta, la tipografía y los componentes reales:

```bash
npm run dev:web     # y abrir http://localhost:3000/mockups
```

- No necesitan la API ni la base: usan datos de ejemplo de `apps/web/src/app/mockups/_data.ts`, con la **misma forma que los DTOs** de `@estudioya/shared` (`TeacherCardDto`, `TeacherProfileDto`, etc.).
- Los botones no hacen nada. Solo son interactivos el asistente "Quiero ser profesor" (pasos y pantalla de estado), la grilla de la agenda y los botones "Copiar" (monto y alias) de la reserva.
- Una franja amarilla arriba indica que es un mockup. Las rutas tienen `noindex` y no hay links a ellas desde el sitio.
- Las **notas punteadas naranjas** dentro de cada pantalla marcan decisiones de diseño o preguntas abiertas.

## Pantallas

> **Actualizadas al nuevo modelo de pagos en FE-20 ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)):** la reserva y "Mis reservas" ya muestran el pago por transferencia directa al profesor, y se sumaron el panel de cobros del profesor, planes, "Mi plan" y biblioteca (filas marcadas *FE-20*).

| Ruta | Pantalla | Implementa | Quién la usa | Puntos a acordar |
|---|---|---|---|---|
| `/mockups/buscar` | Buscar profesores: buscador por materia, filtros (facultad, materia, tipo de clase, precio, puntaje), orden, tarjetas y paginación | FE-04, FE-05 | Alumno (público) | ¿El "desde $X/h" de la tarjeta muestra el precio más bajo (suele ser el grupal) o el individual de la materia filtrada? |
| `/mockups/profesor` | Perfil público: datos, verificación, estadísticas (horas, puntaje, cancelaciones), bio, tabla de materias y precios, reseñas y horarios disponibles agrupados por día | FE-06 | Alumno (público) | ¿Mostramos la tasa de cancelación al público? |
| `/mockups/reservar` *(FE-20)* | (Implementada en `/mis-reservas/:bookingId`, FE-10.) Reservar y transferir: resumen, monto exacto, alias y titular del profesor con "Copiar", plazo para transferir (10 min), pasos, "Ya transferí" con comprobante opcional (PDF/JPG/PNG, 5 MB), aviso de que el profesor confirma, política de cancelación y vista del estado "Pago informado" | FE-10 | Alumno | Plazos de BR-06 y BR-12 y devoluciones de BR-13 (confirmados, D-02) |
| `/mockups/mis-reservas` *(FE-20)* | (Implementada en `/mis-reservas`, FE-10; la reseña llega con FE-12.) Mis reservas: próximas (falta transferir, pago informado, confirmada) y pasadas (completada, rechazada con motivo, cancelada, vencida), "Devolución pendiente"/"Devolución hecha", entrar a la clase, cancelar, reclamar a soporte y reseña post-clase | FE-10, FE-12 | Alumno (y profesor con `role=teacher`) | Confirmación de cancelación con aviso de devolución (la hace el profesor, BR-13) |
| `/mockups/quiero-ser-profesor` | (Implementada en `/quiero-ser-profesor`, FE-07.) Asistente en 4 pasos (datos, materias y precios validados con `isPriceInRange`, documentación con `missingDocuments`, revisión) y pantalla de estado (en revisión / rechazada / aprobada) | FE-07 | Alumno → profesor | ¿Se guarda el borrador al cambiar de paso o con un botón? |
| `/mockups/agenda` | Grilla semanal de disponibilidad + opciones (materias, tipo de clase, cupos, link de videollamada) | FE-09 | Profesor | Grilla semanal (D-07) y link externo de videollamada (D-03), ya decididos. Falta definir cómo bloquear días puntuales |
| `/mockups/chat` | Conversaciones, mensajes, mensaje bloqueado por insultos y botón de reportar | FE-11 | Alumno y profesor | — (BR-14 confirmada, D-02) |
| `/mockups/admin` | (Implementada en `/admin/solicitudes`, FE-08.) Solicitudes de profesor: pestañas por estado, tabla, detalle con documentos, aprobar y rechazar con motivo | FE-08 | Admin | Más adelante suma soporte, FAQ, mensajes reportados, reservas en disputa y suscripciones |
| `/mockups/cobros` *(FE-20)* | (Implementada en `/cobros`, FE-19: la devolución se hace a la cuenta desde la que pagó el alumno; es una pantalla aparte.) Panel de cobros del profesor: alias y titular, reservas por confirmar con y sin aviso del alumno (confirmar, rechazar con motivo, ver comprobante), devoluciones pendientes con "Marcar devolución hecha" | FE-19 | Profesor | **¿A qué cuenta devuelve el profesor?** (la base no guarda el alias del alumno, BR-13). ¿Es una pantalla aparte o una pestaña de la agenda? |
| `/mockups/planes` *(FE-20)* | Comparación Gratis / Plus / Pro ([PLANES §2](PLANES.md#2-los-tres-planes)) con los precios decididos (Plus $15.000 y Pro $30.000 por mes, D-09), botón "Suscribirme" y preguntas frecuentes | FE-16 | Alumno (público) | Beneficios en pausa (D-10). Pase Examen y prueba gratis aprobados si SUB-01 confirma que son viables (D-13) |
| `/mockups/mi-plan` *(FE-20)* | Plan actual (Plus de ejemplo), próxima renovación, cambiar a Pro, dar de baja con confirmación e historial de cobros | FE-17 | Alumno | Texto de la baja según el abogado (PM-03); aviso de cobro fallido (`PAST_DUE`) |
| `/mockups/biblioteca` *(FE-20)* | Material por materia (apuntes, resúmenes, guías, modelos de examen y soluciones) con vista previa, candado con el plan más barato que lo incluye (por clave de beneficio), insignia "Autor" y "Reportar". Simula un alumno con plan Gratis | FE-18 | Alumno | Origen del contenido decidido (D-11): equipo + profesores con revisión del admin. ¿Vista previa de las soluciones? |

## Criterios de diseño comunes

- **Colores:** azul marino (`brand-navy`) para estructura y textos; naranja (`brand-orange-strong`) **solo para la acción principal** de cada pantalla. Verde = aprobado/confirmado, amarillo = pendiente, rojo = rechazado/cancelado/bloqueado.
- **Precios:** siempre por hora con `formatArs()` (sin decimales). El precio grupal dice "por alumno". No hay comisión: el monto que ve el alumno es el que transfiere al profesor.
- **Fechas:** la API manda UTC; se muestran en hora de Argentina y en formato 24 h ("Jue 26 nov, 18:00").
- **Celular primero:** una columna, filtros en panel desplegable, columna de reserva debajo del perfil, chat en dos pantallas (lista → conversación).
- **Sin reseñas:** el profesor muestra la etiqueta "Nuevo" en vez de 0 estrellas.
- **Sin foto:** avatar con iniciales cuando el profesor no subió foto (`avatarUrl` es `null`). La API de la foto ya existe (BE-13).
- **Datos de transferencia:** el alias y el titular del profesor solo aparecen en la reserva y en "Mis reservas" mientras la reserva está pendiente de pago o con pago informado (BR-20). Nunca hay anuncios cerca (BR-23).
- **Planes:** el código pregunta por la clave de beneficio, nunca por el nombre del plan (BR-21). Reservar nunca queda detrás de un plan pago.
- **Anuncios:** no hay al lanzar. El diseño deja lugar para columnas laterales en escritorio (futuro, solo plan Gratis, [PLANES §6](PLANES.md#6-anuncios-futuro)).
- **Accesibilidad:** etiquetas en todos los campos, estados con texto (no solo color), estrellas y pestañas con roles ARIA.

## Cómo se usan al implementar

1. Al tomar FE-05, FE-06, etc., partir del mockup correspondiente y reemplazar las constantes de `_data.ts` por la llamada a la API con TanStack Query.
2. Los componentes que se reutilicen (`TeacherCard`, `Avatar`, `Rating`, `Badge`, formateo de fechas) se mueven de `app/mockups/_components/` a `components/`.
3. Si al programar cambia el diseño acordado, actualizar el mockup o esta tabla en el mismo PR.
4. Cuando todas las pantallas reales existan (FE-15), se borra la carpeta `app/mockups/`.
