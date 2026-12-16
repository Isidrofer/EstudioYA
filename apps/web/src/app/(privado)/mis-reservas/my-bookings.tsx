"use client";

/**
 * "Mis reservas" del alumno (FE-10, diseño de `/mockups/mis-reservas`). Dos pestañas:
 * próximas (las que todavía no terminaron) y pasadas, con `GET /bookings?role=student&when=…`.
 * Cada reserva muestra su estado y qué hay que hacer; el detalle (transferir, avisar el pago,
 * cancelar) está en `/mis-reservas/:bookingId`. La pestaña elegida queda en la URL (`?ver=pasadas`).
 */
import { formatArs, type BookingDto } from "@estudioya/shared";
import { CalendarIcon, ChevronRightIcon, RotateCcwIcon, VideoIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useId, type KeyboardEvent } from "react";
import { BOOKING_STATUS, CANCELLED_BY_LABEL } from "@/components/bookings/booking-helpers";
import { CLASS_TYPE_LABEL } from "@/components/teachers/labels";
import { TeacherAvatar } from "@/components/teachers/teacher-avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useMyBookings, type BookingsTab } from "@/hooks/use-bookings";
import { formatDay, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

const TABS: { id: BookingsTab; label: string; param: string | null }[] = [
  { id: "upcoming", label: "Próximas", param: null },
  { id: "past", label: "Pasadas", param: "pasadas" },
];

/** Una línea con lo que pasa ahora y quién tiene que hacer algo. */
function StatusLine({ b }: { b: BookingDto }) {
  const teacher = b.teacher.firstName;
  switch (b.status) {
    case "PENDING_PAYMENT":
      return b.paymentDueAt ? (
        <p className="text-sm text-yellow-900">
          Transferí {formatArs(b.amountCents)} y avisá antes de las{" "}
          <strong>{formatTime(b.paymentDueAt)}</strong> o se libera el lugar.
        </p>
      ) : null;
    case "PAYMENT_REPORTED":
      return (
        <p className="text-sm text-muted-foreground">
          Esperando que {teacher} confirme tu pago. Tu lugar sigue guardado.
        </p>
      );
    case "REJECTED":
      return (
        <p className="text-sm text-red-900">
          <strong>Rechazada:</strong> {b.rejectionReason}
        </p>
      );
    case "CANCELLED":
      return (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {b.cancelledBy && <span>{CANCELLED_BY_LABEL[b.cancelledBy]}.</span>}
          {b.refundDue && !b.refundDoneAt && (
            <>
              <Badge tone="yellow">
                <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución pendiente
              </Badge>
              <span>
                {teacher} tiene que devolverte {formatArs(b.amountCents)}.
              </span>
            </>
          )}
          {b.refundDue && b.refundDoneAt && (
            <Badge tone="green">
              <RotateCcwIcon className="size-3" aria-hidden="true" /> Devolución hecha
            </Badge>
          )}
        </div>
      );
    case "EXPIRED":
      return (
        <p className="text-sm text-muted-foreground">
          No se avisó el pago a tiempo y se liberó el lugar.
        </p>
      );
    default:
      return null;
  }
}

function BookingItem({ b }: { b: BookingDto }) {
  const status = BOOKING_STATUS[b.status];
  const teacherName = `${b.teacher.firstName} ${b.teacher.lastName}`;
  const needsAction = b.status === "PENDING_PAYMENT" && b.canReportPayment;

  return (
    <li className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <TeacherAvatar name={teacherName} url={b.teacher.avatarUrl} size="md" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-brand-navy">{b.subject.name}</h2>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            con {teacherName} · {CLASS_TYPE_LABEL[b.classType]} · {b.durationMinutes} min ·{" "}
            {formatArs(b.amountCents)}
          </p>
          <p className="flex items-center gap-1 text-sm">
            <CalendarIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            {formatDay(b.startsAt)}, {formatTime(b.startsAt)}
          </p>
          <StatusLine b={b} />
        </div>

        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
          {b.status === "CONFIRMED" && b.meetingUrl && (
            <a
              href={b.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants(),
                "bg-brand-navy font-semibold text-white hover:bg-brand-navy/90",
              )}
            >
              <VideoIcon aria-hidden="true" /> Entrar a la clase
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          )}
          <Link
            href={`/mis-reservas/${b.id}`}
            className={
              needsAction
                ? cn(
                    buttonVariants(),
                    "bg-brand-orange-strong font-semibold text-white hover:opacity-90",
                  )
                : buttonVariants({ variant: "outline" })
            }
          >
            {needsAction ? "Ver datos para transferir" : "Ver detalle"}
            <ChevronRightIcon aria-hidden="true" />
            <span className="sr-only">
              {" "}
              de {b.subject.name} del {formatDay(b.startsAt).toLowerCase()}
            </span>
          </Link>
        </div>
      </div>
    </li>
  );
}

function BookingsList({
  when,
  panelId,
  tabId,
}: {
  when: BookingsTab;
  panelId: string;
  tabId: string;
}) {
  const query = useMyBookings(when);
  const bookings = query.data?.pages.flatMap((p) => p.data) ?? [];
  const total = query.data?.pages[0]?.meta.total ?? 0;

  return (
    <div role="tabpanel" id={panelId} aria-labelledby={tabId}>
      {query.isPending ? (
        <div aria-busy="true" aria-label="Cargando reservas…" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 text-sm">
          <p className="text-muted-foreground">No pudimos cargar tus reservas.</p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-muted/40 px-4 py-10 text-center">
          <CalendarIcon className="size-7 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            {when === "upcoming" ? "No tenés clases reservadas." : "Todavía no tenés clases pasadas."}
          </p>
          {when === "upcoming" && (
            <Link href="/buscar" className={buttonVariants()}>
              Buscar profes
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {total} {total === 1 ? "reserva" : "reservas"}
          </p>
          <ul className="space-y-3">
            {bookings.map((b) => (
              <BookingItem key={b.id} b={b} />
            ))}
          </ul>
          {query.hasNextPage && (
            <Button
              variant="outline"
              className="mt-4 w-full"
              disabled={query.isFetchingNextPage}
              onClick={() => query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? "Cargando…" : `Ver más (${total - bookings.length})`}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function MyBookingsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const baseId = useId();
  const active: BookingsTab = params.get("ver") === "pasadas" ? "past" : "upcoming";

  const select = (tab: BookingsTab) => {
    const param = TABS.find((t) => t.id === tab)?.param;
    router.replace(param ? `${pathname}?ver=${param}` : pathname, { scroll: false });
  };

  // Flechas izquierda/derecha cambian de pestaña (patrón de tabs de WAI-ARIA).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = active === "upcoming" ? "past" : "upcoming";
    select(next);
    document.getElementById(`${baseId}-tab-${next}`)?.focus();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-5 text-2xl font-bold text-brand-navy">Mis reservas</h1>

      <div
        role="tablist"
        aria-label="Filtrar reservas"
        onKeyDown={onKeyDown}
        className="mb-6 inline-flex rounded-lg bg-muted p-1 text-sm"
      >
        {TABS.map((t) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              id={`${baseId}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(t.id)}
              className={cn(
                "rounded-md px-4 py-1.5",
                selected ? "bg-white font-semibold shadow-sm" : "text-muted-foreground",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <BookingsList
        key={active}
        when={active}
        panelId={`${baseId}-panel`}
        tabId={`${baseId}-tab-${active}`}
      />
    </div>
  );
}

/** `useSearchParams` necesita un `Suspense` arriba para que Next pueda prerenderizar la página. */
export default function MyBookings() {
  return (
    <Suspense>
      <MyBookingsContent />
    </Suspense>
  );
}
