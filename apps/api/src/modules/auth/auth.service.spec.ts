import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type RefreshToken, type User } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { RegisterInput } from '@estudioya/shared';
import { ApiProblem } from '../../common/api-problem';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';
import type { JwtPayload } from './auth.types';

/**
 * Prisma en memoria con solo lo que usa AuthService. Cada método es async para que las
 * llamadas concurrentes se intercalen como contra la base real.
 */
class FakePrisma {
  users = new Map<string, User>();
  tokens = new Map<string, RefreshToken>();
  /** Si es true, `user.create` falla como un índice único violado (registro simultáneo). */
  failNextCreateWithUniqueViolation = false;

  user = {
    findUnique: async ({ where }: { where: { id?: string; email?: string } }) =>
      [...this.users.values()].find(
        (u) => (where.id !== undefined && u.id === where.id) || u.email === where.email,
      ) ?? null,

    create: async ({
      data,
    }: {
      data: Omit<
        User,
        'id' | 'status' | 'googleId' | 'emailVerifiedAt' | 'createdAt' | 'updatedAt'
      >;
    }) => {
      if (this.failNextCreateWithUniqueViolation) {
        this.failNextCreateWithUniqueViolation = false;
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        });
      }
      const now = new Date();
      const user: User = {
        id: randomUUID(),
        status: 'ACTIVE',
        googleId: null,
        emailVerifiedAt: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      this.users.set(user.id, user);
      return user;
    },
  };

  refreshToken = {
    findUnique: async ({ where }: { where: { tokenHash: string } }) => {
      const token = [...this.tokens.values()].find((t) => t.tokenHash === where.tokenHash);
      return token ? { ...token, user: this.users.get(token.userId)! } : null;
    },

    create: async ({
      data,
    }: {
      data: Pick<RefreshToken, 'userId' | 'tokenHash' | 'expiresAt'>;
    }) => {
      const token: RefreshToken = {
        id: randomUUID(),
        revokedAt: null,
        createdAt: new Date(),
        ...data,
      };
      this.tokens.set(token.id, token);
      return token;
    },

    updateMany: async ({
      where,
      data,
    }: {
      where: { id?: string; userId?: string; tokenHash?: string; revokedAt: null };
      data: { revokedAt: Date };
    }) => {
      let count = 0;
      for (const t of this.tokens.values()) {
        if (where.id !== undefined && t.id !== where.id) continue;
        if (where.userId !== undefined && t.userId !== where.userId) continue;
        if (where.tokenHash !== undefined && t.tokenHash !== where.tokenHash) continue;
        if (t.revokedAt !== null) continue;
        t.revokedAt = data.revokedAt;
        count++;
      }
      return { count };
    },
  };

  activeTokensOf(userId: string) {
    return [...this.tokens.values()].filter((t) => t.userId === userId && t.revokedAt === null);
  }

  tokenByRaw(raw: string) {
    const hash = createHash('sha256').update(raw).digest('hex');
    return [...this.tokens.values()].find((t) => t.tokenHash === hash);
  }
}

const JWT_SECRET = 'secreto-solo-para-tests';

const validRegistration: RegisterInput = {
  email: 'ana@example.com',
  password: 'una-contraseña-larga',
  firstName: 'Ana',
  lastName: 'García',
  isAdultDeclaration: true,
  acceptTerms: true,
};

/** Espera que la promesa falle con un ApiProblem del status y código dados. */
async function expectProblem(promise: Promise<unknown>, status: number, code: string) {
  const error = await promise.then(
    () => {
      throw new Error(`Se esperaba un error ${status} y la llamada terminó bien`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiProblem);
  expect((error as ApiProblem).getStatus()).toBe(status);
  expect((error as ApiProblem).code).toBe(code);
  return error as ApiProblem;
}

describe('AuthService', () => {
  let prisma: FakePrisma;
  let jwt: JwtService;
  let auth: AuthService;

  beforeEach(() => {
    prisma = new FakePrisma();
    jwt = new JwtService({ secret: JWT_SECRET });
    const config = new ConfigService({ ACCESS_TOKEN_TTL: '15m', REFRESH_TOKEN_TTL: '30d' });
    auth = new AuthService(prisma as unknown as PrismaService, jwt, config);
  });

  describe('register', () => {
    it('crea un STUDENT activo, con la contraseña hasheada y los términos registrados', async () => {
      const { user } = await auth.register(validRegistration);

      expect(user).toEqual({
        id: expect.any(String),
        email: 'ana@example.com',
        firstName: 'Ana',
        lastName: 'García',
        role: 'STUDENT',
      });
      expect(user).not.toHaveProperty('passwordHash');

      const stored = prisma.users.get(user.id)!;
      expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
      expect(stored.passwordHash).not.toContain(validRegistration.password);
      expect(stored.adultDeclaredAt).toBeInstanceOf(Date);
      expect(stored.termsAcceptedAt).toBeInstanceOf(Date);
      expect(stored.termsVersion).toBeTruthy();
    });

    it('abre una sesión: access token firmado y refresh token guardado solo como hash', async () => {
      const { user, tokens } = await auth.register(validRegistration);

      const payload = await jwt.verifyAsync<JwtPayload & { exp: number; iat: number }>(
        tokens.accessToken,
        { secret: JWT_SECRET },
      );
      expect(payload).toMatchObject({ sub: user.id, role: 'STUDENT' });
      expect(payload.exp - payload.iat).toBe(15 * 60);

      const stored = prisma.tokenByRaw(tokens.refreshToken)!;
      expect(stored).toBeDefined();
      expect(stored.tokenHash).not.toBe(tokens.refreshToken);
      expect(stored.userId).toBe(user.id);
      const ttlDays = (stored.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(ttlDays).toBeGreaterThan(29.9);
      expect(ttlDays).toBeLessThanOrEqual(30);
    });

    it('responde 409 si el email ya está registrado', async () => {
      await auth.register(validRegistration);
      await expectProblem(auth.register(validRegistration), 409, 'CONFLICT');
      expect(prisma.users.size).toBe(1);
    });

    it('responde 409 si otro registro simultáneo gana la carrera (P2002)', async () => {
      prisma.failNextCreateWithUniqueViolation = true;
      await expectProblem(auth.register(validRegistration), 409, 'CONFLICT');
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await auth.register(validRegistration);
    });

    it('con email y contraseña correctos devuelve el usuario y una sesión nueva', async () => {
      const { user, tokens } = await auth.login({
        email: validRegistration.email,
        password: validRegistration.password,
      });
      expect(user.email).toBe(validRegistration.email);
      expect(prisma.tokenByRaw(tokens.refreshToken)?.revokedAt).toBeNull();
      // El registro abrió una sesión y el login otra: conviven (dos dispositivos).
      expect(prisma.activeTokensOf(user.id)).toHaveLength(2);
    });

    it('con contraseña incorrecta responde 401', async () => {
      await expectProblem(
        auth.login({ email: validRegistration.email, password: 'otra-contraseña' }),
        401,
        'UNAUTHENTICATED',
      );
    });

    it('con un email inexistente responde 401 con el mismo mensaje (no revela si existe)', async () => {
      const wrongPassword = await expectProblem(
        auth.login({ email: validRegistration.email, password: 'otra-contraseña' }),
        401,
        'UNAUTHENTICATED',
      );
      const unknownEmail = await expectProblem(
        auth.login({ email: 'nadie@example.com', password: 'lo-que-sea-123' }),
        401,
        'UNAUTHENTICATED',
      );
      expect(unknownEmail.detail).toBe(wrongPassword.detail);
    });

    it.each(['SUSPENDED', 'DELETED'] as const)(
      'un usuario %s no puede iniciar sesión',
      async (status) => {
        const user = await prisma.user.findUnique({ where: { email: validRegistration.email } });
        user!.status = status;
        await expectProblem(
          auth.login({ email: validRegistration.email, password: validRegistration.password }),
          401,
          'UNAUTHENTICATED',
        );
      },
    );

    it('un usuario sin contraseña (registrado con Google) no puede iniciar sesión con contraseña', async () => {
      const user = await prisma.user.findUnique({ where: { email: validRegistration.email } });
      user!.passwordHash = null;
      await expectProblem(
        auth.login({ email: validRegistration.email, password: validRegistration.password }),
        401,
        'UNAUTHENTICATED',
      );
    });
  });

  describe('refresh', () => {
    let userId: string;
    let refreshToken: string;

    beforeEach(async () => {
      const session = await auth.register(validRegistration);
      userId = session.user.id;
      refreshToken = session.tokens.refreshToken;
    });

    it('rota el token: entrega uno nuevo y revoca el usado', async () => {
      const next = await auth.refresh(refreshToken);

      expect(next.refreshToken).not.toBe(refreshToken);
      expect(prisma.tokenByRaw(refreshToken)?.revokedAt).toBeInstanceOf(Date);
      expect(prisma.tokenByRaw(next.refreshToken)?.revokedAt).toBeNull();
      await expect(
        jwt.verifyAsync(next.accessToken, { secret: JWT_SECRET }),
      ).resolves.toMatchObject({
        sub: userId,
      });
    });

    it('permite encadenar rotaciones', async () => {
      const second = await auth.refresh(refreshToken);
      const third = await auth.refresh(second.refreshToken);
      expect(prisma.activeTokensOf(userId).map((t) => t.tokenHash)).toEqual([
        prisma.tokenByRaw(third.refreshToken)!.tokenHash,
      ]);
    });

    it('sin cookie responde 401', async () => {
      await expectProblem(auth.refresh(undefined), 401, 'UNAUTHENTICATED');
    });

    it('con un token desconocido responde 401', async () => {
      await expectProblem(auth.refresh('token-inventado'), 401, 'UNAUTHENTICATED');
    });

    it('reuso de un token ya usado (posible robo): 401 y se cierran TODAS las sesiones del usuario', async () => {
      // Otro dispositivo con su propia sesión.
      const otherDevice = await auth.login({
        email: validRegistration.email,
        password: validRegistration.password,
      });
      // El usuario legítimo rota su token...
      const rotated = await auth.refresh(refreshToken);
      expect(prisma.activeTokensOf(userId)).toHaveLength(2);

      // ...y alguien presenta el token viejo.
      await expectProblem(auth.refresh(refreshToken), 401, 'UNAUTHENTICATED');

      expect(prisma.activeTokensOf(userId)).toHaveLength(0);
      // Ni el token rotado ni el del otro dispositivo sirven ya.
      await expectProblem(auth.refresh(rotated.refreshToken), 401, 'UNAUTHENTICATED');
      await expectProblem(auth.refresh(otherDevice.tokens.refreshToken), 401, 'UNAUTHENTICATED');
    });

    it('el reuso no afecta las sesiones de otros usuarios', async () => {
      const other = await auth.register({ ...validRegistration, email: 'beto@example.com' });
      await auth.refresh(refreshToken);
      await expectProblem(auth.refresh(refreshToken), 401, 'UNAUTHENTICATED');

      expect(prisma.activeTokensOf(other.user.id)).toHaveLength(1);
      await expect(auth.refresh(other.tokens.refreshToken)).resolves.toBeDefined();
    });

    it('dos refresh simultáneos con el mismo token: solo uno lo gasta', async () => {
      const results = await Promise.allSettled([
        auth.refresh(refreshToken),
        auth.refresh(refreshToken),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ApiProblem);
      expect(prisma.activeTokensOf(userId)).toHaveLength(1);
    });

    it('con un token vencido responde 401', async () => {
      prisma.tokenByRaw(refreshToken)!.expiresAt = new Date(Date.now() - 1_000);
      const error = await expectProblem(auth.refresh(refreshToken), 401, 'UNAUTHENTICATED');
      expect(error.detail).toBe('Sesión vencida.');
    });

    it('si el usuario fue suspendido responde 401 aunque el token sea válido', async () => {
      prisma.users.get(userId)!.status = 'SUSPENDED';
      await expectProblem(auth.refresh(refreshToken), 401, 'UNAUTHENTICATED');
    });
  });

  describe('logout', () => {
    it('revoca el refresh token de la sesión y deja las demás activas', async () => {
      const first = await auth.register(validRegistration);
      const second = await auth.login({
        email: validRegistration.email,
        password: validRegistration.password,
      });

      await auth.logout(first.tokens.refreshToken);

      expect(prisma.tokenByRaw(first.tokens.refreshToken)?.revokedAt).toBeInstanceOf(Date);
      expect(prisma.activeTokensOf(first.user.id)).toHaveLength(1);
      await expect(auth.refresh(second.tokens.refreshToken)).resolves.toBeDefined();
    });

    it('presentar después un token cerrado con logout cuenta como reuso: cierra todas las sesiones', async () => {
      const first = await auth.register(validRegistration);
      await auth.login({ email: validRegistration.email, password: validRegistration.password });

      await auth.logout(first.tokens.refreshToken);
      await expectProblem(auth.refresh(first.tokens.refreshToken), 401, 'UNAUTHENTICATED');

      expect(prisma.activeTokensOf(first.user.id)).toHaveLength(0);
    });

    it('sin cookie no hace nada', async () => {
      await expect(auth.logout(undefined)).resolves.toBeUndefined();
    });
  });
});
