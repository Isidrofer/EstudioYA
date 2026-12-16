import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

/**
 * Vence (`EXPIRED`) las reservas `PENDING_PAYMENT` con el plazo pasado (BR-06) dentro de `ids` y
 * escribe un `booking.expired` por cada una en el outbox. El UPDATE … RETURNING garantiza que dos
 * procesos a la vez no vencen (ni avisan) dos veces la misma. Devuelve las que venció.
 */
export async function expireOverdueBookings(
  db: Db,
  ids: string[],
  now: Date,
): Promise<{ id: string; slotId: string }[]> {
  if (ids.length === 0) return [];
  const expired = await db.$queryRaw<{ id: string; slotId: string }[]>`
    UPDATE bookings SET status = 'EXPIRED', "updatedAt" = ${now}
    WHERE id = ANY(${ids}::uuid[]) AND status = 'PENDING_PAYMENT' AND "paymentDueAt" <= ${now}
    RETURNING id, "slotId"`;
  if (expired.length > 0) {
    await db.outboxEvent.createMany({
      data: expired.map((b) => ({ routingKey: 'booking.expired', payload: { bookingId: b.id } })),
    });
  }
  return expired;
}
