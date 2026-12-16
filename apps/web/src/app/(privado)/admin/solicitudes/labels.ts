import type { TeacherStatus } from "@estudioya/shared";
import type { BadgeTone } from "@/components/ui/badge";
import type { ReviewTab } from "@/hooks/use-admin-applications";

/** Estado de una solicitud tal como lo ve el admin. */
export const STATUS_BADGE: Record<TeacherStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Borrador", tone: "neutral" },
  PENDING: { label: "En revisión", tone: "orange" },
  APPROVED: { label: "Aprobada", tone: "green" },
  REJECTED: { label: "Rechazada", tone: "red" },
  SUSPENDED: { label: "Suspendida", tone: "neutral" },
};

/** Pestañas del panel y su valor en la URL (`?estado=`). */
export const TABS: { status: ReviewTab; label: string; param: string }[] = [
  { status: "PENDING", label: "Pendientes", param: "pendientes" },
  { status: "APPROVED", label: "Aprobadas", param: "aprobadas" },
  { status: "REJECTED", label: "Rechazadas", param: "rechazadas" },
];

export const tabFromParam = (param: string | null): ReviewTab =>
  TABS.find((t) => t.param === param)?.status ?? "PENDING";

export const paramFromTab = (status: ReviewTab): string =>
  TABS.find((t) => t.status === status)?.param ?? "pendientes";
