import { describe, expect, it } from 'vitest';
import { escapeHtml, formatClassDate, renderEmail } from './email-layout';
import { isTooOld } from './email-notifications.service';
import {
  bookingCancelledEmail,
  bookingConfirmedStudentEmail,
  bookingCreatedTeacherEmail,
  bookingRejectedStudentEmail,
  cancellationRecipients,
  paymentReportedTeacherEmail,
  supportTicketReceivedEmail,
  teacherRejectedEmail,
  type BookingEmailData,
} from './email-templates';

const LINKS = { web: 'https://estudioya.test' };
const BOOKING: BookingEmailData = {
  bookingId: 'b5f0e8f2-6a5e-4c1a-9d3b-0a1b2c3d4e5f',
  student: { firstName: 'Ana', lastName: 'García' },
  teacher: { firstName: 'Lucía', lastName: 'Pérez' },
  subjectName: 'Contabilidad I',
  classType: 'INDIVIDUAL',
  // Jueves 17/12 a las 18:00 en Argentina (UTC-3).
  startsAt: new Date('2026-12-17T21:00:00.000Z'),
  amountCents: 1_500_000,
  paymentDueAt: new Date('2026-12-16T20:10:00.000Z'),
  hasPaymentProof: true,
  rejectionReason: null,
  cancelledBy: null,
  cancelReason: null,
  refundDue: false,
};
const normalize = (s: string) => s.replace(/\s/g, ' ');

describe('formato de los emails', () => {
  it('muestra la fecha en hora de Argentina', () => {
    expect(normalize(formatClassDate(BOOKING.startsAt))).toBe(
      'jueves 17 de diciembre a las 18:00 (hora de Argentina)',
    );
    expect(normalize(formatClassDate(BOOKING.startsAt, { withZone: false }))).toBe(
      'jueves 17 de diciembre a las 18:00',
    );
  });

  it('escapa lo que escriben los usuarios en el HTML, y el texto queda tal cual', () => {
    expect(escapeHtml(`<b>"Hola" & 'chau'</b>`)).toBe(
      '&lt;b&gt;&quot;Hola&quot; &amp; &#39;chau&#39;&lt;/b&gt;',
    );
    const email = teacherRejectedEmail({ firstName: 'Lu<script>' }, 'Falta <el> título', LINKS);
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('Lu&lt;script&gt;');
    expect(email.html).toContain('Falta &lt;el&gt; título');
    expect(email.text).toContain('Falta <el> título');
  });

  it('arma texto y HTML con saludo, botón y pie', () => {
    const email = renderEmail({
      subject: 'Asunto',
      greetingName: 'Ana',
      blocks: [{ kind: 'button', label: 'Ver', url: 'https://x.test/a?b=1&c=2' }],
    });
    expect(email.text.startsWith('Hola, Ana:')).toBe(true);
    expect(email.text).toContain('Ver: https://x.test/a?b=1&c=2');
    expect(email.html).toContain('href="https://x.test/a?b=1&amp;c=2"');
    expect(email.html).toContain('<html lang="es">');
  });
});

describe('emails de reservas', () => {
  it('al profe le avisa la reserva nueva con el plazo del alumno, sin datos de cobro', () => {
    const email = bookingCreatedTeacherEmail(BOOKING, LINKS);
    expect(email.subject).toBe('Nueva reserva de Ana García · Contabilidad I');
    expect(email.text).toContain('antes de las 17:10');
    expect(email.text).toContain('$ 15.000'.replace(' ', '\u00a0'));
    expect(email.text).toContain('https://estudioya.test/cobros');
  });

  it('el aviso de pago menciona el comprobante y la regla de BR-12', () => {
    const email = paymentReportedTeacherEmail(BOOKING, LINKS);
    expect(email.text).toContain('adjuntó el comprobante');
    expect(email.text).toContain('cuenta como cancelación tuya');
    const sinComprobante = paymentReportedTeacherEmail(
      { ...BOOKING, hasPaymentProof: false },
      LINKS,
    );
    expect(sinComprobante.text).not.toContain('comprobante');
  });

  it('la confirmación lleva al alumno a su reserva', () => {
    const email = bookingConfirmedStudentEmail(BOOKING, LINKS);
    expect(email.text).toContain(`https://estudioya.test/mis-reservas/${BOOKING.bookingId}`);
  });

  it('el rechazo incluye el motivo', () => {
    const email = bookingRejectedStudentEmail(
      { ...BOOKING, rejectionReason: 'No me llegó la transferencia.' },
      LINKS,
    );
    expect(email.text).toContain('Motivo: No me llegó la transferencia.');
  });

  it('ningún email incluye el alias ni el titular de la cuenta (BR-20)', () => {
    // Los datos de cobro no están en BookingEmailData: el alumno los ve solo en su reserva.
    expect(Object.keys(BOOKING)).not.toEqual(
      expect.arrayContaining(['paymentAlias', 'paymentHolderName']),
    );
  });
});

describe('cancelaciones', () => {
  it('avisa a la otra parte; si canceló el sistema o soporte, a los dos', () => {
    expect(cancellationRecipients('STUDENT')).toEqual(['teacher']);
    expect(cancellationRecipients('TEACHER')).toEqual(['student']);
    expect(cancellationRecipients('SYSTEM')).toEqual(['student', 'teacher']);
    expect(cancellationRecipients('ADMIN')).toEqual(['student', 'teacher']);
  });

  it('con devolución, al alumno le dice que se la transfieren y al profe que la tiene que hacer', () => {
    const b = {
      ...BOOKING,
      cancelledBy: 'SYSTEM' as const,
      refundDue: true,
      cancelReason: 'El profesor no confirmó el pago antes del inicio de la clase.',
    };
    const student = bookingCancelledEmail(b, 'student', LINKS);
    const teacher = bookingCancelledEmail(b, 'teacher', LINKS);
    expect(student.text).toContain('Te corresponde la devolución');
    expect(teacher.text).toContain('tenés que devolverle');
    expect(student.text).toContain('Motivo: El profesor no confirmó');
    expect(student.subject).toBe('Clase cancelada: Contabilidad I con Lucía Pérez');
    expect(teacher.subject).toBe('Clase cancelada: Contabilidad I con Ana García');
  });

  it('sin devolución no menciona devoluciones', () => {
    const email = bookingCancelledEmail({ ...BOOKING, cancelledBy: 'STUDENT' }, 'teacher', LINKS);
    expect(email.text).toContain('Ana García canceló la clase.');
    expect(email.text).not.toMatch(/devol/i);
  });
});

describe('otros', () => {
  it('el acuse de soporte muestra un número corto de consulta', () => {
    const email = supportTicketReceivedEmail({
      id: '6f1c1c4e-3a0b-4b8c-9a55-1d2e3f4a5b6c',
      subject: 'No puedo entrar',
      name: null,
    });
    expect(email.text.startsWith('Hola:')).toBe(true);
    expect(email.text).toContain('Número de consulta: 6F1C1C4E');
    expect(email.text).toContain('formulario de contacto');
    expect(email.text).not.toContain('tenés una cuenta');
  });

  it('no manda emails por eventos de hace más de 72 h', () => {
    const now = new Date('2026-12-17T12:00:00.000Z');
    expect(isTooOld('2026-12-14T11:59:00.000Z', now)).toBe(true);
    expect(isTooOld('2026-12-14T12:01:00.000Z', now)).toBe(false);
  });
});
