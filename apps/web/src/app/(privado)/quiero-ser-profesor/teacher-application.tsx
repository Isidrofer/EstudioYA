"use client";

import { useState } from "react";
import { SessionLoading } from "@/components/auth/session-status";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { useMyTeacherApplication } from "@/hooks/use-teacher-application";
import { Panel } from "./fields";
import StatusView from "./status-view";
import TeacherWizard from "./wizard";

/**
 * Página "Quiero ser profesor" (FE-07). Según el estado de la solicitud muestra:
 *  - sin solicitud o en borrador → el asistente;
 *  - rechazada → el motivo y, si quiere corregirla, el asistente con los datos cargados;
 *  - en revisión, aprobada o suspendida → la pantalla de estado.
 */
export default function TeacherApplication() {
  const { user } = useSession();
  const isAdmin = user?.role === "ADMIN";
  const application = useMyTeacherApplication({ enabled: !!user && !isAdmin });
  const [editingRejected, setEditingRejected] = useState(false);

  let content;
  if (isAdmin) {
    content = (
      <Panel>
        <p className="text-sm">
          Estás usando una cuenta de administrador, que no puede ser profesor. Para dar clases,
          registrate con otro email.
        </p>
      </Panel>
    );
  } else if (application.isPending) {
    content = <SessionLoading label="Cargando tu solicitud…" />;
  } else if (application.isError) {
    content = (
      <Panel className="flex flex-col items-start gap-3">
        <p className="text-sm" role="alert">
          No pudimos cargar tu solicitud. Puede ser un problema de conexión o del servidor.
        </p>
        <Button variant="outline" size="lg" onClick={() => void application.refetch()}>
          Reintentar
        </Button>
      </Panel>
    );
  } else {
    const data = application.data;
    const showWizard =
      data === null || data.status === "DRAFT" || (data.status === "REJECTED" && editingRejected);
    content = showWizard ? (
      <TeacherWizard application={data} />
    ) : (
      <StatusView application={data} onEdit={() => setEditingRejected(true)} />
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-10 md:py-14">
      <h1 className="text-2xl font-bold text-brand-navy md:text-3xl">Quiero ser profesor</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Completá tu solicitud en 4 pasos. Revisamos cada solicitud a mano antes de publicar tu
        perfil.
      </p>
      {content}
    </section>
  );
}
