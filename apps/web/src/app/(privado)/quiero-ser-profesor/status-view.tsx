"use client";

import {
  CheckCircle2Icon,
  HourglassIcon,
  PauseCircleIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { TeacherApplicationDto } from "@estudioya/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

function StatusCard({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("rounded-xl p-6", tone)} role="status">
      <Icon className="mb-3 size-9" aria-hidden="true" />
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 flex flex-col gap-3 text-sm">{children}</div>
    </div>
  );
}

/**
 * Pantalla de estado de una solicitud que ya no está en borrador:
 * en revisión, rechazada (con motivo y opción de corregir), aprobada o suspendida.
 */
export default function StatusView({
  application,
  onEdit,
}: {
  application: TeacherApplicationDto;
  onEdit: () => void;
}) {
  const updated = dateFormat.format(new Date(application.updatedAt));

  switch (application.status) {
    case "PENDING":
      return (
        <StatusCard icon={HourglassIcon} tone="bg-yellow-50 text-yellow-950" title="Tu solicitud está en revisión">
          <p>
            La enviaste el {updated}. Una persona del equipo revisa tus datos y certificados a mano.
            Mientras tanto no podés editarla.
          </p>
          <p>Volvé a esta página para ver novedades.</p>
        </StatusCard>
      );
    case "REJECTED":
      return (
        <StatusCard icon={XCircleIcon} tone="bg-red-50 text-red-950" title="Tu solicitud fue rechazada">
          {application.rejectionReason && (
            <p>
              <span className="font-semibold">Motivo:</span> «{application.rejectionReason}»
            </p>
          )}
          <p>Podés corregir lo que haga falta y volver a enviarla.</p>
          <div>
            <Button
              type="button"
              size="lg"
              onClick={onEdit}
              className="bg-brand-orange-strong font-semibold text-white hover:opacity-90"
            >
              Corregir y volver a enviar
            </Button>
          </div>
        </StatusCard>
      );
    case "APPROVED":
      return (
        <StatusCard icon={CheckCircle2Icon} tone="bg-green-50 text-green-950" title="¡Ya sos profesor en EstudioYA!">
          <p>
            Tu solicitud fue aprobada. Muy pronto vas a poder armar tu agenda y cargar tus datos de
            cobro para empezar a recibir reservas.
          </p>
          <div>
            <Link href="/mi-cuenta" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Ir a mi cuenta
            </Link>
          </div>
        </StatusCard>
      );
    case "SUSPENDED":
      return (
        <StatusCard icon={PauseCircleIcon} tone="bg-muted text-foreground" title="Tu perfil de profesor está suspendido">
          <p>
            Por ahora no aparecés en las búsquedas. Si creés que es un error, escribinos desde el
            formulario de contacto.
          </p>
        </StatusCard>
      );
    default:
      return null;
  }
}
