import type { Metadata } from "next";
import MyBookings from "./my-bookings";

export const metadata: Metadata = {
  title: "Mis reservas",
  robots: { index: false, follow: false },
};

export default function MisReservasPage() {
  return <MyBookings />;
}
