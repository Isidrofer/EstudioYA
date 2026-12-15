import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { posix } from 'node:path';

/**
 * Arma la URL pública de la foto de perfil a partir de su clave de almacenamiento.
 * La URL lleva `?v=<id del archivo>`: cambia cada vez que el profesor sube otra foto, así el
 * navegador nunca muestra una vieja aunque la respuesta se guarde en caché.
 */
@Injectable()
export class AvatarUrls {
  private readonly base: string;

  constructor(config: ConfigService) {
    const port = config.get<string>('API_PORT') ?? '4000';
    this.base = (config.get<string>('API_PUBLIC_URL') ?? `http://localhost:${port}/api/v1`).replace(
      /\/+$/,
      '',
    );
  }

  urlFor(teacherProfileId: string, avatarKey: string | null): string | null {
    if (!avatarKey) return null;
    const version = posix.basename(avatarKey).split('.')[0];
    return `${this.base}/teachers/${teacherProfileId}/avatar?v=${version}`;
  }
}
