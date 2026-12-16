# Planes de suscripción (EstudioYA Plus y Pro)

> Propuesta de producto para **acordar en equipo**. Define qué incluye cada plan, en qué orden se construye y qué falta decidir.
> Última actualización: 2026-12-16 · Decisión de base: [ADR 0003](adr/0003-pago-directo-y-suscripciones.md) · Trabajo: [BACKLOG §8 y §9](BACKLOG.md#8-suscripciones-y-contenido-premium).

## 1. Principios

1. **Reservar clases es y seguirá siendo gratis.** El alumno le paga la clase directamente al profesor por transferencia y EstudioYA no cobra comisión (BR-01). El precio de la clase lo fija el profesor dentro del rango de la plataforma (BR-03).
2. **La suscripción es solo para alumnos.** No hay plan pago para profesores: el profesor gana con lo que le transfieren sus alumnos.
3. **Se cobra por ayudar a estudiar, no por usar la plataforma.** Ninguna función necesaria para buscar, reservar, pagar o reseñar una clase queda detrás de un plan pago.
4. **Cada plan tiene que valer menos que una clase.** Si la suscripción cuesta más que una hora de clase, el alumno prefiere pagar la clase. ⚠️ *Con los precios de D-09 no se cumple (ver §3).*
5. **Sin anuncios al lanzar.** Más adelante habrá anuncios poco invasivos **solo en el plan Gratis** (§6); los planes pagos nunca los ven.
6. **Se lanza chico y se agrega valor de a poco.** Ningún beneficio se anuncia antes de que exista.

## 2. Los tres planes

| | **Gratis** | **Plus** | **Pro** |
|---|---|---|---|
| Para quién | Todo alumno registrado | El que quiere material para estudiar solo | El que se prepara para un parcial o final |
| Buscar profesores, ver perfiles y reseñas | ✅ | ✅ | ✅ |
| Reservar clases y pagarlas por transferencia al profesor | ✅ | ✅ | ✅ |
| Mis reservas, recordatorios por email y reseñas | ✅ | ✅ | ✅ |
| Chat con el profesor para coordinar una reserva (BR-14) | ✅ | ✅ | ✅ |
| **Material por materia** (apuntes, resúmenes, guías de ejercicios) | Vista previa (primeras páginas de cada material) | ✅ Completo | ✅ Completo |
| **Modelos de examen** (parciales, finales y simulacros) | — | ✅ Enunciados | ✅ Enunciados **y soluciones explicadas** |
| **Chat posclase** con el profesor (§4) | — | — | ✅ Con límites |
| **Clases grabadas** (§5) | — | — | ✅ Cuando exista (etapa 5) |
| Anuncios (cuando existan, §6) | Sí, poco invasivos | No | No |

**Por qué esta separación:**
- **Plus** resuelve "estudiar solo". Es barato de sostener porque el contenido se produce una vez y lo usan muchos.
- **Pro** suma lo que más valor tiene antes de un examen (soluciones explicadas, consultas al profesor) y lo que más cuesta (tiempo del profesor, almacenamiento de video).
- La **vista previa** del plan Gratis muestra qué se pierde el alumno sin regalar el contenido.

## 3. Cómo se compra

| Modalidad | Descripción | Etapa |
|---|---|---|
| **Mensual con renovación automática** | Plus o Pro. Se cobra con **Mercado Pago Suscripciones** (ADR 0003 §4). Se puede dar de baja en cualquier momento desde "Mi plan": el beneficio sigue hasta el fin del período pago. | Etapa 2 |
| **Pase Examen** (D-13: sí, si SUB-01 confirma que es viable) | Pro por **30 días con un pago único**, sin renovación. Pensado para la época de parciales y finales, cuando el alumno no quiere atarse a una suscripción. Se cobra con Checkout Pro. | A decidir |
| **Prueba gratis** (D-13: sí, si SUB-01 confirma que es viable) | 7 días de Plus para alumnos que reservaron al menos una clase. Mercado Pago permite configurar una prueba gratuita en el plan (`free_trial`, a validar en SUB-01). | A decidir |

**Precios (D-09, decididos el 2026-12-16):**
- **Plus:** **$15.000 por mes**.
- **Pro:** **$30.000 por mes**.
- ⚠️ La hipótesis inicial era que Plus costara menos que media hora de clase individual al precio mínimo ($12.500 por hora, D-01) y Pro menos que una hora. Con estos precios **no se cumple el principio 4** (§1): Pro cuesta más que una hora de clase al precio máximo ($25.000). Revisar el principio o los precios; la encuesta de PM-07 puede ayudar.
- El precio se guarda en la base (tabla de planes, SUB-02) para poder ajustarlo sin desplegar código. **Un cambio de precio no afecta las suscripciones vigentes hasta su renovación** (a validar cómo lo maneja Mercado Pago, SUB-01).

## 4. Chat posclase (Pro)

Permite hacer consultas al profesor después de una clase sin reservar otra. Como el profesor **no cobra** por esas consultas, el beneficio tiene que cuidar su tiempo.

Reglas (D-12, aprobadas el 2026-12-16):
1. **El profesor elige si participa** con un interruptor en su perfil ("Acepto consultas posclase"). Los que participan llevan una insignia visible en su perfil y en la búsqueda.
2. Solo con un profesor con el que el alumno tuvo una clase `COMPLETED`.
3. **Ventana de 7 días** desde el fin de la clase.
4. **Hasta 3 consultas por clase.** Una consulta es un mensaje del alumno; las respuestas del profesor no cuentan.
5. El profesor puede cerrar la conversación antes de tiempo. Sin tiempo de respuesta obligatorio; la interfaz lo aclara.
6. Usa el mismo chat, moderación y reportes que BR-14.

## 5. Clases grabadas (Pro, etapa 5)

Se dejan para el final porque tienen más riesgos que valor inicial:
- **Consentimiento:** hace falta la autorización explícita del profesor y de **todos** los alumnos de la clase (en grupales es difícil).
- **Privacidad (Ley 25.326):** la grabación tiene imagen y voz. Hay que definir quién la ve, cuánto tiempo se guarda y cómo se borra (consulta al abogado, PM-03).
- **Costo:** el video ocupa mucho espacio.
- **Primer paso barato (propuesta):** que el profesor pegue un link a una grabación propia (por ejemplo, un video no listado), visible solo para los alumnos de esa clase con plan Pro. Así se valida el interés sin almacenar video.

## 6. Anuncios (futuro)

**No se lanza con anuncios.** Cuando se agreguen (etapa 6, D-14 decidida el 2026-12-16):
- **Solo plan Gratis.** Los planes pagos nunca ven anuncios (beneficio `ads.hidden`).
- **Lugares permitidos:** columnas laterales en escritorio y, en celular, un bloque entre resultados de búsqueda (no más de uno cada 8 tarjetas). Siempre con la etiqueta "Publicidad".
- **Lugares prohibidos:** reserva, datos de transferencia y confirmación de pago; chat; formularios; páginas de cuenta y de alta de profesor.
- Nada de ventanas emergentes, video con sonido automático ni anuncios que tapen contenido.
- **Proveedor: Google** (AdSense). Usa cookies de terceros, así que hace falta un **banner de consentimiento** antes de mostrar anuncios, y revisar la política de privacidad (consulta al abogado, D-06). Las posiciones y prohibiciones de arriba se configuran en AdSense y en el componente `AdSlot` (ADS-02).
- *(Descartado por ahora: acuerdos directos con comercios cercanos a las facultades.)*
- **Hoy:** el diseño ya deja espacio para estas posiciones (no hace falta código hasta la etapa 6).

## 7. Contenido: de dónde sale

El mayor riesgo de Plus y Pro es **no tener contenido suficiente al lanzar**. Opciones (D-11, decidida: ver la propuesta debajo de la tabla):

| Fuente | A favor | En contra |
|---|---|---|
| **Equipo de EstudioYA** (apuntes propios, modelos de examen publicados por las cátedras) | Control de calidad y de derechos | Lento; poco volumen |
| **Profesores de la plataforma** que aportan material voluntariamente | Volumen y calidad; el material los promociona | Sin pago, la motivación es la visibilidad (insignia "Autor", link a su perfil desde el material) |
| **Alumnos** que comparten sus apuntes | Mucho volumen | Calidad despareja; derechos difíciles de verificar |

**Decisión (D-11):** lanzar con equipo + profesores (insignia "Autor" y link a su perfil en cada material). Todo material pasa por **revisión del admin** antes de publicarse.

**Reglas de derechos (obligatorias):**
- Solo se publica material propio del autor o de libre publicación (por ejemplo, modelos de examen que la cátedra publicó). Nada escaneado de libros ni material de cátedra sin permiso.
- El autor acepta una licencia de uso para EstudioYA al subirlo y puede pedir que se baje.
- Botón "Reportar material" en cada contenido.

## 8. Beneficios como datos (para el desarrollo)

Cada beneficio es una **clave** (*feature*). El código pregunta "¿este usuario tiene la clave X?" y **nunca** "¿es Pro?". Así se puede mover un beneficio de plan sin cambiar código.

| Clave | Gratis | Plus | Pro |
|---|---|---|---|
| `content.preview` | ✅ | ✅ | ✅ |
| `content.full` | | ✅ | ✅ |
| `exams.statements` | | ✅ | ✅ |
| `exams.solutions` | | | ✅ |
| `chat.post_class` | | | ✅ |
| `recordings.view` | | | ✅ |
| `ads.hidden` | | ✅ | ✅ |

- La API decide el acceso (`EntitlementsService`, SUB-04). El frontend solo oculta o muestra botones según lo que devuelve la API.
- **Premium se activa solo con un estado verificado del pago en el backend** (webhook firmado + consulta a Mercado Pago), nunca por la redirección del navegador.

## 9. Etapas

| Etapa | Qué se lanza | Tareas |
|---|---|---|
| 1 | Reservas con transferencia directa y confirmación del profesor | BE-17, BE-04, BE-08, FE-10, FE-19 |
| 2 | Planes y cobro recurrente (Plus y Pro **sin** venderlos todavía: se habilitan cuando haya contenido) | SUB-01 a SUB-06, FE-16, FE-17 |
| 3 | Contenido inicial: material por materia y modelos de examen. **Se abre la venta de Plus** | CNT-01 a CNT-04, FE-18 |
| 4 | Chat posclase. **Se abre la venta de Pro** | BE-10, SUB-07, FE-11 |
| 5 | Clases grabadas | CNT-05 |
| 6 | Anuncios en el plan Gratis | ADS-01, ADS-02 |

## 10. Cómo sabemos si funciona

Métricas a mirar desde la beta (PM-07):
- **Conversión:** % de alumnos activos que pasan a Plus o Pro.
- **Retención:** % que renueva el segundo y el tercer mes; bajas después de época de exámenes.
- **Uso:** materiales abiertos por suscriptor y por semana; consultas posclase por clase.
- **Oferta:** materiales publicados por materia; profesores con consultas posclase activadas.

Si la conversión a Plus es baja, revisar primero el contenido disponible en las materias con más reservas antes de bajar el precio.

## 11. Decisiones

| ID | Decisión | Estado (2026-12-16) |
|---|---|---|
| D-09 | Precio de Plus y Pro | ✅ Plus $15.000 y Pro $30.000 por mes (§3). ⚠️ Revisar el principio 4 |
| D-10 | Beneficios exactos de cada plan al lanzar | ⏸️ **En pausa.** Referencia: tabla de §2 |
| D-11 | De dónde sale el contenido y reglas de derechos | ✅ Equipo + profesores con revisión del admin (§7) |
| D-12 | Reglas del chat posclase | ✅ Las de §4 |
| D-13 | Pase Examen y prueba gratis | ✅ Ambas, si SUB-01 confirma que son viables |
| D-14 | Anuncios: cuándo, con quién y dónde | ✅ §6: no antes de la etapa 6, solo plan Gratis, con Google AdSense |
