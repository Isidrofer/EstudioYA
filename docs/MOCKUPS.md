# Mockups de las pantallas principales (FE-14)

> Propuesta de diseño para **acordar en equipo** antes de programar cada pantalla.
> Última actualización: 2026-12-02 · Relacionado: [BACKLOG](BACKLOG.md) · [ARCHITECTURE §6 "Cliente web"](ARCHITECTURE.md#cliente-web).

## Cómo verlos

Los mockups están hechos **en código** (no en Figma), dentro de la propia web, para que usen la paleta, la tipografía y los componentes reales:

```bash
npm run dev:web     # y abrir http://localhost:3000/mockups
```

- No necesitan la API ni la base: usan datos de ejemplo de `apps/web/src/app/mockups/_data.ts`, con la **misma forma que los DTOs** de `@estudioya/shared` (`TeacherCardDto`, `TeacherProfileDto`, etc.).
- Los botones no hacen nada. Solo son interactivos el asistente "Quiero ser profesor" (pasos y pantalla de estado) y la grilla de la agenda.
- Una franja amarilla arriba indica que es un mockup. Las rutas tienen `noindex` y no hay links a ellas desde el sitio.
- Las **notas punteadas naranjas** dentro de cada pantalla marcan decisiones de diseño o preguntas abiertas.

## Pantallas

> **Desactualizadas por el nuevo modelo de pagos ([ADR 0003](adr/0003-pago-directo-y-suscripciones.md)):** `/mockups/reservar` y `/mockups/mis-reservas` todavía muestran el pago con Mercado Pago y el cupo retenido 10 minutos. Se rehacen en **FE-20**, que además agrega las pantallas de planes, "Mi plan", biblioteca y el panel de cobros del profesor (tabla de abajo, filas marcadas *FE-20*).

| Ruta | Pantalla | Implementa | Quién la usa | Puntos a acordar |
|---|---|---|---|---|
| `/mockups/buscar` | Buscar profesores: buscador por materia, filtros (facultad, materia, tipo de clase, precio, puntaje), orden, tarjetas y paginación | FE-04, FE-05 | Alumno (público) | ¿El "desde $X/h" de la tarjeta muestra el precio más bajo (suele ser el grupal) o el individual de la materia filtrada? |
| `/mockups/profesor` | Perfil público: datos, verificación, estadísticas (horas, puntaje, cancelaciones), bio, tabla de materias y precios, reseñas y horarios disponibles agrupados por día | FE-06 | Alumno (público) | ¿Mostramos la tasa de cancelación al público? |
| `/mockups/reservar` | Confirmar y pagar: resumen, total (BR-02) y política de cancelación. **Hoy:** contador de 10 min y botón a Mercado Pago. **Con FE-20:** monto, alias y titular con "Copiar", plazo para transferir, "Ya transferí" con comprobante opcional y aviso de que el profesor confirma | FE-10 | Alumno | Depende de BR-06, BR-12 y BR-13 (por confirmar, D-02) |
| `/mockups/mis-reservas` | Mis reservas: próximas y pasadas, estados, pagar, entrar a la clase, cancelar y reseña post-clase. **Con FE-20:** estados pago informado y rechazada, y "Devolución pendiente" | FE-10, FE-12 | Alumno (y profesor con `role=teacher`) | Confirmación de cancelación con aviso de devolución (la hace el profesor, BR-13) |
| `/mockups/quiero-ser-profesor` | (Implementada en `/quiero-ser-profesor`, FE-07.) Asistente en 4 pasos (datos, materias y precios validados con `isPriceInRange`, documentación con `missingDocuments`, revisión) y pantalla de estado (en revisión / rechazada / aprobada) | FE-07 | Alumno → profesor | ¿Se guarda el borrador al cambiar de paso o con un botón? |
| `/mockups/agenda` | Grilla semanal de disponibilidad + opciones (materias, tipo de clase, cupos, link de videollamada) | FE-09 | Profesor | **⛔ D-07** (grilla semanal vs. carga manual) y D-03 (videollamada). Falta definir cómo bloquear días puntuales |
| `/mockups/chat` | Conversaciones, mensajes, mensaje bloqueado por datos de contacto y botón de reportar | FE-11 | Alumno y profesor | Depende de BR-14 (por confirmar) |
| `/mockups/admin` | Solicitudes de profesor: pestañas por estado, tabla, detalle con documentos, aprobar y rechazar con motivo | FE-08 | Admin | Más adelante suma soporte, FAQ, mensajes reportados, reservas en disputa y suscripciones |
| `/mockups/cobros` *(FE-20)* | Panel de cobros del profesor: alias y titular, reservas por confirmar (confirmar, rechazar con motivo, ver comprobante), devoluciones pendientes | FE-19 | Profesor | ¿Avisos por email además de la pantalla? (BE-06) |
| `/mockups/planes` *(FE-20)* | Comparación Gratis / Plus / Pro ([PLANES §2](PLANES.md#2-los-tres-planes)) y botón "Suscribirme" | FE-16 | Alumno (público) | Precios ⛔ D-09; Pase Examen ⛔ D-13 |
| `/mockups/mi-plan` *(FE-20)* | Plan actual, próxima renovación, dar de baja e historial de cobros | FE-17 | Alumno | Texto de la baja según el abogado (PM-03) |
| `/mockups/biblioteca` *(FE-20)* | Material por materia con vista previa, bloqueo por plan e invitación a suscribirse | FE-18 | Alumno | Origen del contenido ⛔ D-11 |

## Criterios de diseño comunes

- **Colores:** azul marino (`brand-navy`) para estructura y textos; naranja (`brand-orange-strong`) **solo para la acción principal** de cada pantalla. Verde = aprobado/confirmado, amarillo = pendiente, rojo = rechazado/cancelado/bloqueado.
- **Precios:** siempre por hora con `formatArs()` (sin decimales). El precio grupal dice "por alumno". No hay comisión: el monto que ve el alumno es el que transfiere al profesor.
- **Fechas:** la API manda UTC; se muestran en hora de Argentina y en formato 24 h ("Jue 26 nov, 18:00").
- **Celular primero:** una columna, filtros en panel desplegable, columna de reserva debajo del perfil, chat en dos pantallas (lista → conversación).
- **Sin reseñas:** el profesor muestra la etiqueta "Nuevo" en vez de 0 estrellas.
- **Sin foto:** avatar con iniciales hasta que exista la foto de perfil (BE-13).
- **Anuncios:** no hay al lanzar. El diseño deja lugar para columnas laterales en escritorio (futuro, solo plan Gratis, [PLANES §6](PLANES.md#6-anuncios-futuro)).
- **Accesibilidad:** etiquetas en todos los campos, estados con texto (no solo color), estrellas y pestañas con roles ARIA.

## Cómo se usan al implementar

1. Al tomar FE-05, FE-06, etc., partir del mockup correspondiente y reemplazar las constantes de `_data.ts` por la llamada a la API con TanStack Query.
2. Los componentes que se reutilicen (`TeacherCard`, `Avatar`, `Rating`, `Badge`, formateo de fechas) se mueven de `app/mockups/_components/` a `components/`.
3. Si al programar cambia el diseño acordado, actualizar el mockup o esta tabla en el mismo PR.
4. Cuando todas las pantallas reales existan (FE-15), se borra la carpeta `app/mockups/`.
