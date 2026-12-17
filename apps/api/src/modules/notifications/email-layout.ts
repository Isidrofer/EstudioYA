import { AR_TIME_ZONE } from '../../common/time-zone';

/** Email listo para mandar: asunto, versión de texto y versión HTML. */
export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

/** Un bloque del cuerpo: un párrafo, una lista de datos o un botón. */
export type EmailBlock =
  | { kind: 'p'; text: string }
  | { kind: 'facts'; items: [label: string, value: string][] }
  | { kind: 'button'; label: string; url: string }
  | { kind: 'note'; text: string };

/** Escapa texto para HTML: nombres, motivos y asuntos los escriben los usuarios. */
export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: AR_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const timeFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: AR_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * "jueves 17 de diciembre a las 18:00 (hora de Argentina)". Con `withZone: false`, sin la aclaración
 * del final (para los asuntos, que tienen que ser cortos).
 */
export function formatClassDate(startsAt: Date, { withZone = true } = {}): string {
  const parts = Object.fromEntries(
    dateFormatter.formatToParts(startsAt).map((p) => [p.type, p.value]),
  );
  const day = `${parts.weekday} ${parts.day} de ${parts.month}`;
  const text = `${day} a las ${timeFormatter.format(startsAt)}`;
  return withZone ? `${text} (hora de Argentina)` : text;
}

/** "18:00" en hora de Argentina. */
export const formatTime = (date: Date): string => timeFormatter.format(date);

const FOOTER =
  'Recibís este email porque tenés una cuenta en EstudioYA. Es un aviso automático: si necesitás ayuda, escribinos desde la sección de soporte.';
/** Para quien escribió a soporte, que puede no tener cuenta. */
export const SUPPORT_FOOTER =
  'Recibís este email porque nos escribiste desde el formulario de contacto de EstudioYA.';

/**
 * Arma el email con el formato común: saludo, bloques y pie. El HTML es simple, con estilos en
 * línea (muchos clientes de correo ignoran los `<style>`), y siempre va acompañado de la versión
 * de texto.
 */
export function renderEmail(input: {
  subject: string;
  greetingName: string | null;
  blocks: EmailBlock[];
  /** Pie del email. Por defecto, el de los usuarios con cuenta. */
  footer?: string;
}): RenderedEmail {
  const footer = input.footer ?? FOOTER;
  const greeting = input.greetingName ? `Hola, ${input.greetingName}:` : 'Hola:';

  const textBlocks = input.blocks.map((b) => {
    switch (b.kind) {
      case 'p':
      case 'note':
        return b.text;
      case 'facts':
        return b.items.map(([label, value]) => `- ${label}: ${value}`).join('\n');
      case 'button':
        return `${b.label}: ${b.url}`;
    }
  });
  const text = [greeting, ...textBlocks, '—', 'EstudioYA', footer].join('\n\n');

  const htmlBlocks = input.blocks.map((b) => {
    switch (b.kind) {
      case 'p':
        return `<p style="margin:0 0 16px">${escapeHtml(b.text)}</p>`;
      case 'note':
        return `<p style="margin:0 0 16px;padding:12px;border-radius:8px;background:#fef9c3;color:#713f12">${escapeHtml(b.text)}</p>`;
      case 'facts':
        return `<table role="presentation" style="margin:0 0 16px;border-collapse:collapse">${b.items
          .map(
            ([label, value]) =>
              `<tr><td style="padding:4px 12px 4px 0;color:#64748b;vertical-align:top">${escapeHtml(label)}</td><td style="padding:4px 0;font-weight:600">${escapeHtml(value)}</td></tr>`,
          )
          .join('')}</table>`;
      case 'button':
        return `<p style="margin:24px 0"><a href="${escapeHtml(b.url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#c2410c;color:#ffffff;font-weight:600;text-decoration:none">${escapeHtml(b.label)}</a></p>`;
    }
  });

  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e1b4b;line-height:1.5">
<div style="max-width:560px;margin:0 auto;padding:24px">
<p style="margin:0 0 24px;font-size:20px;font-weight:700">Estudio<span style="color:#c2410c">YA</span></p>
<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">
<p style="margin:0 0 16px">${escapeHtml(greeting)}</p>
${htmlBlocks.join('\n')}
</div>
<p style="margin:16px 0 0;font-size:12px;color:#64748b">${escapeHtml(footer)}</p>
</div>
</body>
</html>`;

  return { subject: input.subject, text, html };
}
