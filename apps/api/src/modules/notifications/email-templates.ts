/**
 * Plantillas de los emails transaccionales (BE-06). Funciones puras: reciben los datos ya leídos de
 * la base y devuelven asunto, texto y HTML. Los textos siguen el tono de la web (voseo, frases cortas)
 * y nunca incluyen el alias ni el titular de la cuenta del profesor (BR-20): para pagar, el alumno
 * entra a la reserva.
 */
import { formatArs } from '@estudioya/shared';
import {
  SUPPORT_FOOTER,
  formatClassDate,
  formatTime,
  renderEmail,
  type RenderedEmail,
} from './email-layout';

/** Datos de una reserva para los emails. */
export interface BookingEmailData {
  bookingId: string;
  student: { firstName: string; lastName: string };
  teacher: { firstName: string; lastName: string };
  subjectName: string;
  classType: 'INDIVIDUAL' | 'GROUP';
  startsAt: Date;
  amountCents: number;
  paymentDueAt: Date | null;
  hasPaymentProof: boolean;
  rejectionReason: string | null;
  cancelledBy: 'STUDENT' | 'TEACHER' | 'SYSTEM' | 'ADMIN' | null;
  cancelReason: string | null;
  refundDue: boolean;
}

/** URLs de la web que usan los emails. */
export interface EmailLinks {
  web: string;
}

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
const classTypeLabel = (t: BookingEmailData['classType']) =>
  t === 'GROUP' ? 'Grupal' : 'Individual';

function classFacts(b: BookingEmailData, withWho: 'student' | 'teacher'): [string, string][] {
  return [
    ['Materia', b.subjectName],
    ['Cuándo', formatClassDate(b.startsAt)],
    ['Clase', `${classTypeLabel(b.classType)} · por videollamada`],
    withWho === 'student' ? ['Alumno', fullName(b.student)] : ['Profe', fullName(b.teacher)],
    ['Monto', formatArs(b.amountCents)],
  ];
}

const bookingUrl = (links: EmailLinks, b: BookingEmailData) =>
  `${links.web}/mis-reservas/${b.bookingId}`;
const paymentsUrl = (links: EmailLinks) => `${links.web}/cobros`;

// ───────────── Profesores ─────────────

export function teacherApprovedEmail(to: { firstName: string }, links: EmailLinks): RenderedEmail {
  return renderEmail({
    subject: '¡Aprobamos tu solicitud de profesor!',
    greetingName: to.firstName,
    blocks: [
      { kind: 'p', text: 'Revisamos tu documentación y ya sos profe en EstudioYA.' },
      {
        kind: 'p',
        text: 'Para empezar a recibir reservas, completá tu perfil (foto, presentación, materias y precios), cargá tu alias y el titular de tu cuenta en Cobros, y armá tu agenda semanal.',
      },
      { kind: 'button', label: 'Completar mi perfil', url: `${links.web}/mi-perfil` },
      {
        kind: 'p',
        text: 'Recordá que los alumnos te transfieren directo a vos: EstudioYA no cobra comisión.',
      },
    ],
  });
}

export function teacherRejectedEmail(
  to: { firstName: string },
  reason: string | null,
  links: EmailLinks,
): RenderedEmail {
  return renderEmail({
    subject: 'Revisamos tu solicitud de profesor',
    greetingName: to.firstName,
    blocks: [
      { kind: 'p', text: 'Revisamos tu solicitud y por ahora no la pudimos aprobar.' },
      ...(reason
        ? [{ kind: 'facts' as const, items: [['Motivo', reason] as [string, string]] }]
        : []),
      {
        kind: 'p',
        text: 'Podés corregir lo que haga falta y volver a enviarla cuando quieras.',
      },
      { kind: 'button', label: 'Ver mi solicitud', url: `${links.web}/quiero-ser-profesor` },
    ],
  });
}

// ───────────── Reservas: al profesor ─────────────

export function bookingCreatedTeacherEmail(b: BookingEmailData, links: EmailLinks): RenderedEmail {
  return renderEmail({
    subject: `Nueva reserva de ${fullName(b.student)} · ${b.subjectName}`,
    greetingName: b.teacher.firstName,
    blocks: [
      {
        kind: 'p',
        text: `${fullName(b.student)} reservó una clase con vos. Ahora te tiene que transferir y avisar el pago${b.paymentDueAt ? ` antes de las ${formatTime(b.paymentDueAt)}` : ''}; si no, la reserva vence sola.`,
      },
      { kind: 'facts', items: classFacts(b, 'student') },
      {
        kind: 'p',
        text: 'Cuando te avise, confirmá el pago apenas lo veas en tu cuenta: recién ahí la clase queda confirmada.',
      },
      { kind: 'button', label: 'Ver mis cobros', url: paymentsUrl(links) },
    ],
  });
}

export function paymentReportedTeacherEmail(b: BookingEmailData, links: EmailLinks): RenderedEmail {
  return renderEmail({
    subject: `${fullName(b.student)} avisó que te transfirió ${formatArs(b.amountCents)}`,
    greetingName: b.teacher.firstName,
    blocks: [
      {
        kind: 'p',
        text: `${fullName(b.student)} avisó que ya te transfirió ${formatArs(b.amountCents)}${b.hasPaymentProof ? ' y adjuntó el comprobante' : ''}. Fijate en tu cuenta y confirmá el pago.`,
      },
      { kind: 'facts', items: classFacts(b, 'student') },
      {
        kind: 'note',
        text: 'Tenés tiempo hasta que empieza la clase. Si no confirmás antes, la reserva se cancela, le tenés que devolver la plata y cuenta como cancelación tuya.',
      },
      { kind: 'button', label: 'Confirmar el pago', url: paymentsUrl(links) },
    ],
  });
}

export function confirmationReminderTeacherEmail(
  b: BookingEmailData,
  links: EmailLinks,
): RenderedEmail {
  return renderEmail({
    subject: `Recordatorio: confirmá el pago de ${fullName(b.student)}`,
    greetingName: b.teacher.firstName,
    blocks: [
      {
        kind: 'p',
        text: `Hace más de 24 h que ${fullName(b.student)} avisó que te transfirió ${formatArs(b.amountCents)} y todavía no confirmaste el pago.`,
      },
      { kind: 'facts', items: classFacts(b, 'student') },
      {
        kind: 'note',
        text: 'Si no lo confirmás antes de que empiece la clase, la reserva se cancela, le tenés que devolver la plata y cuenta como cancelación tuya. Si no te llegó, rechazala desde Cobros.',
      },
      { kind: 'button', label: 'Ir a Cobros', url: paymentsUrl(links) },
    ],
  });
}

// ───────────── Reservas: al alumno ─────────────

export function bookingConfirmedStudentEmail(
  b: BookingEmailData,
  links: EmailLinks,
): RenderedEmail {
  return renderEmail({
    subject: `Clase confirmada: ${b.subjectName}, ${formatClassDate(b.startsAt, { withZone: false })}`,
    greetingName: b.student.firstName,
    blocks: [
      {
        kind: 'p',
        text: `${fullName(b.teacher)} confirmó tu pago. ¡Tu clase está confirmada!`,
      },
      { kind: 'facts', items: classFacts(b, 'teacher') },
      {
        kind: 'p',
        text: 'El link de la videollamada está en tu reserva. Podés cancelar con devolución total hasta 24 h antes de la clase.',
      },
      { kind: 'button', label: 'Ver mi reserva', url: bookingUrl(links, b) },
    ],
  });
}

export function bookingRejectedStudentEmail(b: BookingEmailData, links: EmailLinks): RenderedEmail {
  return renderEmail({
    subject: `${fullName(b.teacher)} rechazó tu reserva de ${b.subjectName}`,
    greetingName: b.student.firstName,
    blocks: [
      { kind: 'p', text: `${fullName(b.teacher)} rechazó tu reserva.` },
      {
        kind: 'facts',
        items: [
          ...classFacts(b, 'teacher'),
          ...(b.rejectionReason ? [['Motivo', b.rejectionReason] as [string, string]] : []),
        ],
      },
      {
        kind: 'p',
        text: 'Si le transferiste, escribinos a soporte con el comprobante y lo revisamos.',
      },
      { kind: 'button', label: 'Ver mi reserva', url: bookingUrl(links, b) },
    ],
  });
}

export function bookingExpiredStudentEmail(
  b: BookingEmailData,
  teacherProfileId: string,
  links: EmailLinks,
): RenderedEmail {
  return renderEmail({
    subject: `Se venció tu reserva de ${b.subjectName}`,
    greetingName: b.student.firstName,
    blocks: [
      {
        kind: 'p',
        text: 'No recibimos el aviso de pago a tiempo, así que la reserva venció y el lugar quedó libre.',
      },
      { kind: 'facts', items: classFacts(b, 'teacher') },
      {
        kind: 'p',
        text: `Si todavía querés la clase, fijate si el horario sigue libre en el perfil de ${b.teacher.firstName}. Si le transferiste igual, escribinos a soporte con el comprobante.`,
      },
      {
        kind: 'button',
        label: `Ver horarios de ${b.teacher.firstName}`,
        url: `${links.web}/profesores/${teacherProfileId}`,
      },
    ],
  });
}

export function refundDoneStudentEmail(b: BookingEmailData, links: EmailLinks): RenderedEmail {
  return renderEmail({
    subject: `${fullName(b.teacher)} te devolvió ${formatArs(b.amountCents)}`,
    greetingName: b.student.firstName,
    blocks: [
      {
        kind: 'p',
        text: `${fullName(b.teacher)} marcó como hecha la devolución de ${formatArs(b.amountCents)} por la clase cancelada.`,
      },
      { kind: 'facts', items: classFacts(b, 'teacher') },
      {
        kind: 'p',
        text: 'Si en unos días no la ves en tu cuenta, escribinos a soporte y lo resolvemos.',
      },
      { kind: 'button', label: 'Ver mi reserva', url: bookingUrl(links, b) },
    ],
  });
}

export function classReminderStudentEmail(b: BookingEmailData, links: EmailLinks): RenderedEmail {
  return renderEmail({
    subject: `Recordatorio: tu clase de ${b.subjectName} es el ${formatClassDate(b.startsAt, { withZone: false })}`,
    greetingName: b.student.firstName,
    blocks: [
      { kind: 'p', text: `Te recordamos tu clase con ${fullName(b.teacher)}.` },
      { kind: 'facts', items: classFacts(b, 'teacher') },
      {
        kind: 'p',
        text: 'El link de la videollamada está en tu reserva. Tené a mano lo que quieras repasar.',
      },
      { kind: 'button', label: 'Ver mi reserva', url: bookingUrl(links, b) },
    ],
  });
}

// ───────────── Cancelaciones (BR-12, BR-13) ─────────────

/** A quiénes se avisa de una cancelación según quién la hizo. */
export function cancellationRecipients(
  cancelledBy: BookingEmailData['cancelledBy'],
): ('student' | 'teacher')[] {
  switch (cancelledBy) {
    case 'STUDENT':
      return ['teacher'];
    case 'TEACHER':
      return ['student'];
    default:
      // El sistema (BR-12, BR-13) o soporte: les avisa a los dos.
      return ['student', 'teacher'];
  }
}

function cancelledByText(b: BookingEmailData, to: 'student' | 'teacher'): string {
  switch (b.cancelledBy) {
    case 'STUDENT':
      return `${fullName(b.student)} canceló la clase.`;
    case 'TEACHER':
      return `${fullName(b.teacher)} canceló la clase.`;
    case 'ADMIN':
      return 'El equipo de soporte canceló la clase.';
    default:
      return to === 'teacher' ? 'La clase se canceló automáticamente.' : 'Tu clase se canceló.';
  }
}

export function bookingCancelledEmail(
  b: BookingEmailData,
  to: 'student' | 'teacher',
  links: EmailLinks,
): RenderedEmail {
  const amount = formatArs(b.amountCents);
  const refundBlock =
    b.refundDue && to === 'student'
      ? `Te corresponde la devolución de ${amount}: ${b.teacher.firstName} te la transfiere a la cuenta desde la que pagaste. Te avisamos cuando la marque como hecha.`
      : b.refundDue && to === 'teacher'
        ? `${b.student.firstName} ya te había pagado: tenés que devolverle ${amount} a la cuenta desde la que te transfirió y después marcarlo en Cobros.`
        : null;
  const reason = b.cancelReason ? [['Motivo', b.cancelReason] as [string, string]] : [];
  const counterpart = to === 'student' ? fullName(b.teacher) : fullName(b.student);
  return renderEmail({
    subject: `Clase cancelada: ${b.subjectName} con ${counterpart}`,
    greetingName: to === 'student' ? b.student.firstName : b.teacher.firstName,
    blocks: [
      { kind: 'p', text: cancelledByText(b, to) },
      {
        kind: 'facts',
        items: [...classFacts(b, to === 'student' ? 'teacher' : 'student'), ...reason],
      },
      ...(refundBlock ? [{ kind: 'note' as const, text: refundBlock }] : []),
      to === 'student'
        ? { kind: 'button' as const, label: 'Ver mi reserva', url: bookingUrl(links, b) }
        : { kind: 'button' as const, label: 'Ir a Cobros', url: paymentsUrl(links) },
    ],
  });
}

// ───────────── Soporte ─────────────

export function supportTicketReceivedEmail(ticket: {
  id: string;
  subject: string;
  name: string | null;
}): RenderedEmail {
  return renderEmail({
    subject: `Recibimos tu consulta: ${ticket.subject}`,
    greetingName: ticket.name,
    footer: SUPPORT_FOOTER,
    blocks: [
      {
        kind: 'p',
        text: 'Recibimos tu consulta y te vamos a responder a este email lo antes posible.',
      },
      {
        kind: 'facts',
        items: [
          ['Número de consulta', ticket.id.slice(0, 8).toUpperCase()],
          ['Asunto', ticket.subject],
        ],
      },
    ],
  });
}
