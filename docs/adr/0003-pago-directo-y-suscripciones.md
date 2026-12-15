# ADR 0003: Pago directo al profesor y suscripción mensual del alumno

- **Estado:** Aceptada por el equipo de producto el 2026-12-02. Se formaliza al aprobar el PR que agrega este documento.
- **Fecha:** 2026-12-02
- **Reemplaza:** la decisión de cobro de [ADR 0002](0002-pagos-mercado-pago.md) (Split 1:1 con comisión del 35 %). Lo investigado en ADR 0002 sobre credenciales, webhooks y firma (§5.5, §8.2, §9) **sigue vigente** y se reutiliza para cobrar suscripciones.
- **Modifica:** [ADR 0001](0001-arquitectura-y-stack.md) punto 5 (Mercado Pago se usa solo para suscripciones).
- **Relacionado:** [PLANES](../PLANES.md), [ARCHITECTURE §5, §7, §9, §12](../ARCHITECTURE.md), [DATABASE](../DATABASE.md), [BACKLOG](../BACKLOG.md).

## 1. Contexto

El spike BE-07 ([ADR 0002](0002-pagos-mercado-pago.md)) confirmó que el cobro con comisión es posible, pero dejó problemas sin solución simple:

- **R-01:** con Split 1:1 la plataforma no puede retener el dinero hasta que se dicte la clase.
- Cada profesor necesita una cuenta de vendedor de Mercado Pago con **KYC 6** y vincularla por OAuth: una barrera alta para estudiantes.
- El profesor recibe **65 % menos la comisión de Mercado Pago**, que depende de su plazo de liberación (D-08).
- Reembolsos limitados por el saldo del profesor, tokens cifrados que renovar cada 180 días, API de Preferences anunciada como "será descontinuada pronto".
- Una comisión del 35 % es un incentivo fuerte para arreglar las clases por fuera de la app (R-02).

En paralelo, el equipo presentó una propuesta ("Propuesta de evolución del modelo de pagos y monetización", diciembre 2026) para simplificar el pago de las clases y generar ingresos recurrentes con una suscripción con beneficios educativos.

## 2. Decisión

1. **Las clases se pagan por transferencia directa al profesor.** Al reservar, el alumno ve el **alias** y el **titular** de la cuenta del profesor y el **monto**. Transfiere por fuera de EstudioYA, avisa en la app ("Ya transferí") y el **profesor confirma** que recibió el dinero. Recién ahí la reserva queda confirmada.
2. **EstudioYA no cobra comisión por las clases** ni procesa, retiene ni distribuye ese dinero. El profesor recibe el 100 % de lo que le transfieren.
3. **Ingresos de la plataforma: suscripción mensual del alumno** con dos planes pagos, **Plus** y **Pro** (detalle en [PLANES](../PLANES.md)). Se cobra con **Mercado Pago Suscripciones** en la cuenta de EstudioYA.
4. **No hay plan pago para profesores.**
5. **Sin anuncios al lanzar.** Más adelante, anuncios poco invasivos solo en el plan Gratis ([PLANES §6](../PLANES.md#6-anuncios-futuro)).

## 3. Flujo de reserva y pago de una clase

```mermaid
sequenceDiagram
  participant AL as Alumno
  participant API as API EstudioYA
  participant PR as Profesor
  AL->>API: POST /bookings {slotId}
  API-->>AL: 201 PENDING_PAYMENT + monto + alias y titular del profesor<br/>(cupo retenido hasta paymentDueAt)
  AL-->>PR: Transferencia (por fuera de EstudioYA)
  AL->>API: POST /bookings/:id/payment-report {comprobante opcional}
  API-->>PR: Email "Un alumno informó un pago"
  alt Recibió el dinero
    PR->>API: POST /bookings/:id/confirm
    API-->>AL: CONFIRMED (email de confirmación)
  else No lo recibió
    PR->>API: POST /bookings/:id/reject {reason}
    API-->>AL: REJECTED (libera el cupo)
  end
```

### 3.1 Estados de la reserva

| Estado | Significado | Siguiente |
|---|---|---|
| `PENDING_PAYMENT` | El alumno reservó. Ve el alias y el monto. Cupo retenido hasta `paymentDueAt` | `PAYMENT_REPORTED`, `CONFIRMED`, `EXPIRED`, `CANCELLED` |
| `PAYMENT_REPORTED` *(nuevo)* | El alumno avisó que transfirió (puede adjuntar comprobante). Espera al profesor | `CONFIRMED`, `REJECTED`, `CANCELLED` |
| `CONFIRMED` | El profesor confirmó que recibió el dinero | `COMPLETED`, `CANCELLED` |
| `COMPLETED` | Terminó la clase (BR-09) | — |
| `REJECTED` *(nuevo)* | El profesor dice que no recibió el pago o rechaza la reserva, con motivo | — |
| `CANCELLED` | Canceló el alumno, el profesor, el sistema o un admin (`cancelledBy`) | — |
| `EXPIRED` | El alumno no avisó el pago a tiempo | — |

- El profesor puede confirmar directamente desde `PENDING_PAYMENT` si ve la transferencia antes de que el alumno avise ("Ya transferí" es **opcional**, como pedía la propuesta).
- `PENDING_PAYMENT` y `PAYMENT_REPORTED` **ocupan cupo** y cuentan para impedir solapamientos del alumno.
- **Alternativa descartada por ahora:** se evaluó que el profesor acepte primero y el alumno pague después, pero agrega un paso y demora la reserva. Queda como alternativa si hay muchos rechazos después de pagar (revisar con datos de la beta).

### 3.2 Plazos (confirmados en D-02; valores en `platform_settings`)

| Plazo | Valor | Qué pasa al vencer |
|---|---|---|
| Para transferir y avisar (`booking.paymentWindowMinutes`) | **10 min** desde la reserva, y nunca después de 2 h antes del inicio (la propuesta original era 60 min) | `EXPIRED`, libera el cupo |
| Para que el profesor confirme (`booking.confirmWindowHours`) | **24 h** desde el aviso, y nunca después del inicio de la clase | Recordatorios al profesor. Si llega el inicio sin confirmar: `CANCELLED` con `cancelledBy = SYSTEM` y motivo "el profesor no confirmó el pago". Cuenta como cancelación del profesor (BR-10) y el alumno puede reclamar la devolución por soporte |

### 3.3 Reglas que acompañan el cambio

- **Datos de cobro del profesor:** alias (6 a 20 caracteres: letras, números, punto y guion) y nombre del titular, obligatorios para recibir reservas (reemplaza "cuenta de Mercado Pago vinculada" en BR-11). Sirve cualquier alias de banco o billetera.
- **Privacidad del alias:** **no** aparece en el perfil público ni en la búsqueda. Solo lo ve el alumno de una reserva en `PENDING_PAYMENT` o `PAYMENT_REPORTED`, y deja de verse cuando la reserva termina.
- **Comprobante:** archivo opcional (PDF, JPG o PNG, máx. 5 MB, validado por contenido como los documentos de verificación). Es un dato auxiliar: **la confirmación la da siempre el profesor**. Solo lo ven el profesor de esa reserva y los admins.
- **Cancelaciones y devoluciones (BR-13):** la plataforma registra quién canceló y si corresponde devolución, pero **la devolución la hace el profesor** por transferencia. El profesor marca "Devolución hecha"; si no lo hace, el alumno reclama por soporte y el admin puede suspender al profesor.
- **Reputación:** se agregan al ranking y al perfil la tasa de rechazos de pago y la de reservas sin confirmar.

## 4. Suscripciones con Mercado Pago

> Misma convención que ADR 0002: **[Doc]** lo dice la documentación oficial · **[A validar]** hay que probarlo en el spike SUB-01 antes de implementar.

- **[Doc]** La API de Suscripciones crea cobros recurrentes automáticos: se define frecuencia y monto y Mercado Pago hace los cobros y los reintentos si un pago se rechaza. Endpoints: `POST /preapproval_plan` (plan) y `POST /preapproval` (suscripción de un pagador, con o sin plan), `GET /preapproval/{id}`, `PUT /preapproval/{id}` (por ejemplo, para cancelar) y `GET /preapproval/search`.
- **[Doc]** El plan admite prueba gratuita (`free_trial`) y devuelve un `init_point` para que el alumno se suscriba en el checkout de Mercado Pago.
- **[Doc]** La suscripción admite `external_reference`: se usa el `id` de la suscripción en EstudioYA.
- **[A validar]** Tópicos de webhook (`subscription_preapproval`, `subscription_authorized_payment`) y que la firma `x-signature` se verifique con la misma plantilla de ADR 0002 §8.2.
- **[A validar]** Qué pasa con las suscripciones vigentes cuando cambia el monto del plan, cuántos reintentos hace ante un pago rechazado y qué medios de pago admite (tarjeta de crédito, débito, dinero en cuenta).
- **[A validar]** Si el "Pase Examen" (pago único) conviene hacerlo con Checkout Pro común (preferencia sin `marketplace_fee`).

**Arquitectura** (módulo nuevo `subscriptions`, reemplaza a `payments`):

```mermaid
flowchart LR
  W[Web] -->|POST /subscriptions/checkout<br/>Idempotency-Key| S[subscriptions]
  S -->|token de EstudioYA| MP[(Mercado Pago<br/>/preapproval)]
  MP -->|webhook firmado| H[WebhookController]
  H -->|webhook_events + outbox| DB[(PostgreSQL)]
  DB -->|subscription.webhook.received| Q[[RabbitMQ]]
  Q --> C[Consumer<br/>GET /preapproval/:id]
  C -->|estado del plan| DB
  E[EntitlementsService] -->|¿tiene la clave X?| DB
```

- **Premium se activa solo con un estado verificado:** webhook firmado → consulta a la API de Mercado Pago → transacción en la base. Nunca por la redirección del navegador ni por un dato del frontend.
- **Estados de la suscripción:** `PENDING` (inició el checkout) → `ACTIVE` → `PAST_DUE` (falló un cobro; período de gracia de 3 días, por confirmar) → `CANCELLED` (dio de baja: beneficios hasta `currentPeriodEnd`) o `EXPIRED`.
- **Beneficios por clave** (`content.full`, `exams.solutions`, `chat.post_class`, …; tabla en [PLANES §8](../PLANES.md#8-beneficios-como-datos-para-el-desarrollo)). La API los verifica con un guard (`@RequiresFeature('exams.solutions')`). El frontend los recibe en `GET /me/entitlements`.
- Se reutilizan: `webhook_events` (idempotencia), el patrón outbox, la verificación de firma y la preparación del sandbox de ADR 0002 §9.2, salvo lo específico de Marketplace (no hace falta una cuenta de perfil Marketplace ni OAuth de vendedores).

## 5. Qué se elimina

| Elemento | Dónde | Tarea |
|---|---|---|
| Comisión del 35 % (`PLATFORM_COMMISSION_BPS`, `splitAmount()`) | `packages/shared/src/constants.ts`, mockup de reserva | BE-17 |
| `commissionBps`, `commissionCents`, `teacherNetCents` y el `CHECK bookings_amounts` | `bookings` | BE-17 |
| Tabla `payouts`, enum `PayoutStatus`, cola `payouts.release`, `GET /teachers/me/payouts` | Base, RabbitMQ, API | BE-17 |
| OAuth de vendedores y tokens cifrados (`mpUserId`, `mpAccessTokenEnc`, `mpRefreshTokenEnc`, `mpConnectedAt`) | `teacher_profiles`, `.env.example` (`MP_OAUTH_REDIRECT_URL`, `TOKEN_ENCRYPTION_KEY`) | BE-17 |
| `POST /bookings/:id/checkout` (preferencia por clase) | API | BE-17 |
| Spike `apps/api/scripts/mp-spike/` | Se conserva la verificación de firma y la consulta de pagos; se borra lo de OAuth y `marketplace_fee` | SUB-01 |
| Decisión D-08 (neto del profesor) | ARCHITECTURE §12 | Obsoleta |

## 6. Consecuencias

**A favor**
- Desaparece R-01: la plataforma nunca toca el dinero de las clases. Menos riesgo regulatorio (no hay fondos de terceros) y fiscal (no se factura una comisión por cada clase).
- Alta de profesor más simple: alcanza con un alias. Sin KYC 6 ni OAuth.
- Menos código: sin split, sin liquidaciones, sin tokens de vendedores que renovar.
- Sin comisión, desaparece el incentivo principal para arreglar clases por fuera.

**En contra y cómo se mitiga**
- **Disputas de pago** (el alumno dice que pagó y el profesor no confirma, o falta una devolución): la plataforma no puede devolver dinero. Mitigación: comprobante opcional, plazos con vencimiento, soporte, tasa de rechazos visible y suspensión de profesores (BR-11).
- **Ingresos solo por suscripción:** cada clase deja $0 a la plataforma. El modelo depende de que haya contenido y suscriptores ([PLANES §10](../PLANES.md#10-cómo-sabemos-si-funciona)). Mitigación: lanzar Plus recién con contenido suficiente y medir conversión desde la beta.
- **Experiencia de pago menos automática:** el alumno sale de la app para transferir y espera la confirmación. Mitigación: copiar alias y monto con un toque, recordatorios y avisos por email.
- **Clases fuera de la app:** ya no cuestan comisión, pero sí reseñas, ranking y beneficios Pro (chat posclase). Por eso el chat ya no bloquea datos de contacto (BR-14, D-02).

## 7. Implicancias legales y fiscales (para PM-03)

> No es asesoramiento legal ni contable. Son preguntas para el contador y el abogado.

- **Contador:** EstudioYA factura **suscripciones** a consumidores finales (IVA, Ingresos Brutos, régimen conveniente). Los profesores facturan sus clases por su cuenta: aclararlo en los términos.
- **Abogado:** términos de la suscripción (renovación automática, **botón de baja** y **botón de arrepentimiento** de Defensa del Consumidor), responsabilidad de la plataforma en disputas de pago entre alumno y profesor, licencia del contenido que suben los autores, consentimiento para clases grabadas y, a futuro, cookies de anuncios (Ley 25.326).
