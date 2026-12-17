import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { RenderedEmail } from './email-layout';

/**
 * Envío de emails por SMTP (BE-06). En desarrollo va a Mailpit (http://localhost:8025); en
 * producción, al SMTP del proveedor (Resend o SES) con `SMTP_USER`/`SMTP_PASSWORD` y `SMTP_SECURE`.
 * Sin `SMTP_HOST` no hay envío: el consumer de emails no se registra y los eventos esperan en la cola.
 */
@Injectable()
export class MailerService implements OnModuleDestroy {
  private readonly logger = new Logger(MailerService.name);
  private transporter: Transporter | undefined;

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return !!this.config.get<string>('SMTP_HOST');
  }

  private get from(): string {
    return this.config.get<string>('SMTP_FROM') || 'EstudioYA <no-reply@estudioya.local>';
  }

  private transport(): Transporter {
    if (!this.transporter) {
      const user = this.config.get<string>('SMTP_USER');
      this.transporter = createTransport({
        host: this.config.get<string>('SMTP_HOST'),
        port: Number(this.config.get<string>('SMTP_PORT') ?? 1025),
        // `true` para el puerto 465 (TLS directo); con `false` usa STARTTLS si el servidor lo ofrece.
        secure: this.config.get<string>('SMTP_SECURE') === 'true',
        auth: user ? { user, pass: this.config.get<string>('SMTP_PASSWORD') ?? '' } : undefined,
        // Reutiliza la conexión entre envíos.
        pool: true,
        maxConnections: 3,
      });
    }
    return this.transporter;
  }

  /** Manda un email. Rechaza si el servidor SMTP no lo acepta (el evento se reintenta). */
  async send(to: string, email: RenderedEmail): Promise<void> {
    const info = await this.transport().sendMail({
      from: this.from,
      to,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    this.logger.log(`Email "${email.subject}" enviado (${info.messageId})`);
  }

  onModuleDestroy(): void {
    this.transporter?.close();
  }
}
