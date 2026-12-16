import type { Metadata } from "next";
import PaymentsPanel from "./payments-panel";

export const metadata: Metadata = {
  title: "Cobros",
  robots: { index: false, follow: false },
};

export default function CobrosPage() {
  return <PaymentsPanel />;
}
