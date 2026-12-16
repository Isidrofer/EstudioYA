"use client";

/**
 * Panel de solicitudes de profesores (FE-08). Pestañas por estado, tabla y, al elegir una fila,
 * el detalle con documentos y las acciones de aprobar y rechazar.
 *
 * Todo el estado vive en la URL (`?estado=pendientes&pagina=2&solicitud=<id>`): se puede recargar,
 * volver atrás o pasar el link a otro admin. En escritorio la tabla y el detalle van lado a lado;
 * en celular, el detalle reemplaza a la tabla y tiene "Volver a la lista".
 */
import { ArrowLeftIcon, InboxIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { TEACHER_TYPE_LABEL } from "@/components/teachers/labels";
import {
  useAdminApplicationCounts,
  useAdminApplications,
  type ReviewTab,
} from "@/hooks/use-admin-applications";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ApplicationDetail } from "./application-detail";
import { paramFromTab, TABS, tabFromParam } from "./labels";

function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const status = tabFromParam(params.get("estado"));
  const page = Math.max(1, Number(params.get("pagina")) || 1);
  const selectedId = params.get("solicitud");

  const update = useCallback(
    (next: { status?: ReviewTab; page?: number; selectedId?: string | null }) => {
      const query = new URLSearchParams(params.toString());
      if (next.status !== undefined) {
        query.set("estado", paramFromTab(next.status));
        query.delete("pagina");
        query.delete("solicitud");
      }
      if (next.page !== undefined) {
        if (next.page > 1) query.set("pagina", String(next.page));
        else query.delete("pagina");
      }
      if (next.selectedId !== undefined) {
        if (next.selectedId) query.set("solicitud", next.selectedId);
        else query.delete("solicitud");
      }
      const qs = query.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  return { status, page, selectedId, update };
}

function Tabs({ status, onChange }: { status: ReviewTab; onChange: (s: ReviewTab) => void }) {
  const counts = useAdminApplicationCounts();
  return (
    <div
      role="group"
      aria-label="Estado de las solicitudes"
      className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-muted p-1 text-sm sm:inline-flex"
    >
      {TABS.map((tab) => {
        const active = tab.status === status;
        const count = counts[tab.status];
        return (
          <button
            key={tab.status}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.status)}
            className={cn(
              "shrink-0 rounded-md px-4 py-1.5 transition-colors",
              active ? "bg-white font-semibold shadow-sm" : "hover:bg-white/60",
            )}
          >
            {tab.label}
            {count !== undefined && ` (${count})`}
          </button>
        );
      })}
    </div>
  );
}

function ApplicationsTable({
  status,
  page,
  selectedId,
  onSelect,
  onPage,
}: {
  status: ReviewTab;
  page: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPage: (page: number) => void;
}) {
  const list = useAdminApplications(status, page);

  if (list.isPending) {
    return (
      <div aria-busy="true" aria-label="Cargando solicitudes…" className="space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }

  if (list.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/40 p-8 text-center"
      >
        <p className="text-sm text-muted-foreground">No pudimos cargar las solicitudes.</p>
        <Button variant="outline" size="sm" onClick={() => list.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const { data, meta } = list.data;
  if (data.length === 0) {
    const empty: Record<ReviewTab, string> = {
      PENDING: "No hay solicitudes esperando revisión. ¡Todo al día!",
      APPROVED: "Todavía no se aprobó ninguna solicitud.",
      REJECTED: "No hay solicitudes rechazadas.",
    };
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-muted/40 p-10 text-center">
        <InboxIcon className="size-7 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">{empty[status]}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "overflow-x-auto rounded-xl border border-border bg-white shadow-sm transition-opacity",
          list.isPlaceholderData && "opacity-60",
        )}
      >
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>
              <th scope="col" className="p-3 font-medium">
                Solicitante
              </th>
              <th scope="col" className="p-3 font-medium">
                Tipo
              </th>
              <th scope="col" className="p-3 font-medium">
                Materias
              </th>
              <th scope="col" className="p-3 font-medium">
                Documentos
              </th>
              <th scope="col" className="p-3 font-medium">
                Actualizada
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((a) => {
              const selected = a.id === selectedId;
              const name = `${a.applicant.firstName} ${a.applicant.lastName}`;
              return (
                <tr
                  key={a.id}
                  onClick={() => onSelect(a.id)}
                  className={cn(
                    "cursor-pointer border-t border-border hover:bg-muted/60",
                    selected && "bg-accent/50 hover:bg-accent/50",
                  )}
                >
                  <td className="p-3">
                    {/* El botón hace la fila accesible con teclado y lector de pantalla. */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(a.id);
                      }}
                      aria-current={selected ? "true" : undefined}
                      className="block text-left font-medium hover:underline"
                    >
                      {name}
                      <span className="sr-only">, ver solicitud</span>
                    </button>
                    <span className="block text-xs text-muted-foreground">
                      {[a.careerName, a.facultyName].filter(Boolean).join(" · ") ||
                        a.applicant.email}
                    </span>
                  </td>
                  <td className="p-3">{TEACHER_TYPE_LABEL[a.type]}</td>
                  <td className="p-3">{a.subjectsCount}</td>
                  <td className="p-3">{a.documentsCount}</td>
                  <td className="p-3 whitespace-nowrap text-muted-foreground">
                    {formatDate(a.updatedAt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Anterior
          </Button>
          <span className="text-muted-foreground">
            Página {meta.page} de {meta.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= meta.totalPages}
            onClick={() => onPage(page + 1)}
          >
            Siguiente
          </Button>
        </nav>
      )}
    </div>
  );
}

export default function ApplicationsPanel() {
  const { status, page, selectedId, update } = useUrlState();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold text-brand-navy md:text-3xl">Solicitudes de profesores</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Revisá los datos y la documentación, y aprobá o rechazá cada solicitud.
      </p>

      <Tabs status={status} onChange={(s) => update({ status: s })} />

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className={cn(selectedId && "max-lg:hidden")}>
          <ApplicationsTable
            status={status}
            page={page}
            selectedId={selectedId}
            onSelect={(id) => update({ selectedId: id })}
            onPage={(p) => update({ page: p })}
          />
        </div>

        <div className={cn("lg:sticky lg:top-20 lg:self-start", !selectedId && "max-lg:hidden")}>
          {selectedId ? (
            <>
              <button
                type="button"
                onClick={() => update({ selectedId: null })}
                className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden"
              >
                <ArrowLeftIcon className="size-4" aria-hidden="true" />
                Volver a la lista
              </button>
              <ApplicationDetail key={selectedId} applicationId={selectedId} />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Elegí una solicitud de la lista para ver el detalle y los documentos.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
