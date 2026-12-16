import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionLoading } from "@/components/auth/session-status";
import ApplicationsPanel from "./applications-panel";

export const metadata: Metadata = {
  title: "Solicitudes de profesores · Admin",
};

/** `Suspense` porque el panel lee la URL con `useSearchParams` (lo exige Next al compilar). */
export default function AdminApplicationsPage() {
  return (
    <Suspense fallback={<SessionLoading label="Cargando solicitudes…" />}>
      <ApplicationsPanel />
    </Suspense>
  );
}
