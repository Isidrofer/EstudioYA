import type { Metadata } from "next";
import BookingDetail from "./booking-detail";

export const metadata: Metadata = {
  title: "Tu reserva",
  robots: { index: false, follow: false },
};

/** En Next 15 `params` es una promesa. Los datos se piden en el cliente (ver `lib/api.ts`). */
export default async function BookingPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <BookingDetail bookingId={bookingId} />;
}
