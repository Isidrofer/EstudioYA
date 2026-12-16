"use client";

/**
 * Horarios disponibles del perfil público (FE-06), agrupados por día en hora de Argentina (BR-16).
 * Usa `GET /teachers/:teacherId/availability`: próximas 4 semanas, solo horarios con lugar y que
 * todavía no pasaron el corte de 2 h (BR-06).
 *
 * Reservar (FE-10): "Reservar" abre una confirmación debajo del horario; al confirmar se crea la
 * reserva (`POST /bookings`) y se va a `/mis-reservas/:bookingId` con los datos para transferir.
 * Sin sesión, "Reservar" lleva al login y vuelve a este perfil.
 *
 * Sin alias ni datos de cobro (BR-20): la API no los manda y acá tampoco se piden. Un profe sin
 * alias cargado simplemente no tiene horarios: no se le dice al alumno por qué.
 */
import {
  BOOKING_PAYMENT_WINDOW_MINUTES,
  formatArs,
  type AvailableSlotDto,
} from "@estudioya/shared";
import { CalendarIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { CLASS_TYPE_LABEL } from "@/components/teachers/labels";
import { useCreateBooking } from "@/hooks/use-bookings";
import { useSession } from "@/hooks/use-session";
import { useTeacherAvailability } from "@/hooks/use-teachers";
import { isApiError } from "@/lib/api";
import { dayKey, formatDay, formatTime } from "@/lib/dates";
import { withNext } from "@/lib/redirect";
import { cn } from "@/lib/utils";

/** Días que se muestran de entrada; "Ver más días" suma otros tantos. */
const DAYS_PER_STEP = 5;

interface DayGroup {
  key: string;
  label: string;
  slots: AvailableSlotDto[];
}

/** La API ya los manda ordenados por inicio, así que alcanza con cortar por día. */
function groupByDay(slots: AvailableSlotDto[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const slot of slots) {
    const key = dayKey(slot.startsAt);
    const last = groups.at(-1);
    if (last?.key === key) last.slots.push(slot);
    else groups.push({ key, label: formatDay(slot.startsAt), slots: [slot] });
  }
  return groups;
}

/** Confirmación de la reserva, debajo del horario elegido. */
function ConfirmBooking({
  slot,
  onClose,
  onUnavailable,
}: {
  slot: AvailableSlotDto;
  onClose: () => void;
  /** El horario se ocupó o pasó el corte: el aviso se muestra arriba, porque este horario desaparece. */
  onUnavailable: (message: string) => void;
}) {
  const router = useRouter();
  const create = useCreateBooking();
  const titleId = useId();
  const apiError = isApiError(create.error) ? create.error : null;

  const confirm = () =>
    create.mutate(slot.id, {
      onSuccess: (booking) => router.push(`/mis-reservas/${booking.id}`),
      onError: (error) => {
        if (isApiError(error) && error.code === "SLOT_UNAVAILABLE") {
          onUnavailable(error.detail ?? "Ese horario ya no está disponible.");
        }
      },
    });

  return (
    <section
      aria-labelledby={titleId}
      className="mt-2 space-y-2 rounded-lg bg-muted/60 p-3 text-sm"
    >
      <h4 id={titleId} className="font-semibold text-brand-navy">
        Reservar {slot.subjectName}, {formatDay(slot.startsAt).toLowerCase()} a las{" "}
        {formatTime(slot.startsAt)}
      </h4>
      <p className="text-muted-foreground">
        Pagás {formatArs(slot.amountCents)} por transferencia directa al profe. Al reservar se
        guarda tu lugar y tenés {BOOKING_PAYMENT_WINDOW_MINUTES} minutos para transferir y avisar.
      </p>
      {slot.classType === "GROUP" && slot.minStudents > 1 && (
        <p className="text-muted-foreground">
          Clase grupal: se dicta si se anotan al menos {slot.minStudents} alumnos. Si 24 h antes no
          se llega, se cancela y el profe te devuelve lo que pagaste.
        </p>
      )}
      {apiError && (
        <p role="alert" className="text-destructive">
          {apiError.detail ?? apiError.title}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={confirm}
          disabled={create.isPending || create.isSuccess}
          className="bg-brand-orange-strong font-semibold text-white hover:bg-brand-orange-strong/90"
        >
          {create.isPending || create.isSuccess ? "Reservando…" : "Confirmar reserva"}
        </Button>
        <Button variant="outline" onClick={onClose} disabled={create.isPending}>
          Volver
        </Button>
      </div>
    </section>
  );
}

function SlotItem({
  slot,
  teacherId,
  selected,
  onSelect,
  onUnavailable,
}: {
  slot: AvailableSlotDto;
  teacherId: string;
  selected: boolean;
  onSelect: (id: string | null) => void;
  onUnavailable: (message: string) => void;
}) {
  const isGroup = slot.classType === "GROUP";
  const { user, status } = useSession();
  const when = `${formatDay(slot.startsAt).toLowerCase()} a las ${formatTime(slot.startsAt)}`;
  const label = `Reservar ${slot.subjectName}, ${when}`;
  return (
    <li className="rounded-lg border border-border px-3 py-2 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {formatTime(slot.startsAt)} – {formatTime(slot.endsAt)}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {slot.subjectName} · {slot.durationMinutes} min
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-semibold text-brand-navy">{formatArs(slot.amountCents)}</span>
          <Badge tone={isGroup ? "orange" : "neutral"}>
            {isGroup && <UsersIcon className="size-3" aria-hidden="true" />}
            {CLASS_TYPE_LABEL[slot.classType]}
            {isGroup &&
              ` · ${slot.seatsLeft} ${slot.seatsLeft === 1 ? "lugar libre" : "lugares libres"}`}
          </Badge>
          {!selected &&
            (user ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onSelect(slot.id)}
                aria-label={label}
              >
                Reservar
              </Button>
            ) : (
              <Link
                href={withNext("/login", `/profesores/${teacherId}`)}
                aria-label={`${label} (primero tenés que ingresar)`}
                aria-disabled={status === "loading" || undefined}
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                Reservar
              </Link>
            ))}
        </div>
      </div>
      {selected && (
        <ConfirmBooking
          slot={slot}
          onClose={() => onSelect(null)}
          onUnavailable={onUnavailable}
        />
      )}
    </li>
  );
}

export function AvailableSlots({ teacherId }: { teacherId: string }) {
  const availability = useTeacherAvailability(teacherId);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [visibleDays, setVisibleDays] = useState(DAYS_PER_STEP);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [unavailableNotice, setUnavailableNotice] = useState<string | null>(null);

  const selectSlot = (id: string | null) => {
    setSelectedSlot(id);
    if (id) setUnavailableNotice(null);
  };

  /** Alguien reservó antes o pasó el corte de 2 h: se avisa y se actualiza la lista. */
  const handleUnavailable = (message: string) => {
    setSelectedSlot(null);
    setUnavailableNotice(`${message} Elegí otro horario.`);
    void availability.refetch();
  };

  const slots = useMemo(() => availability.data?.slots ?? [], [availability.data]);

  /** Materias que tienen al menos un horario, para filtrar. */
  const subjects = useMemo(() => {
    const byId = new Map<string, string>();
    for (const s of slots) byId.set(s.subjectId, s.subjectName);
    return [...byId]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [slots]);

  // Si la materia elegida se quedó sin horarios (p. ej. al refrescar), se vuelve a "Todas".
  const activeSubject = subjects.some((s) => s.id === subjectId) ? subjectId : null;
  const days = useMemo(
    () => groupByDay(activeSubject ? slots.filter((s) => s.subjectId === activeSubject) : slots),
    [slots, activeSubject],
  );

  const chooseSubject = (id: string | null) => {
    setSubjectId(id);
    setVisibleDays(DAYS_PER_STEP);
  };

  return (
    <section
      aria-labelledby="slots-title"
      className="rounded-xl border border-border bg-white p-6 shadow-sm"
    >
      <h2 id="slots-title" className="text-lg font-semibold text-brand-navy">
        Horarios disponibles
      </h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Próximas 4 semanas · hora de Argentina · el precio es lo que pagás por la clase
      </p>

      {unavailableNotice && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
          {unavailableNotice}
        </p>
      )}

      <div className="mt-4">
        {availability.isPending ? (
          <div aria-busy="true" aria-label="Cargando horarios…" className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : availability.isError ? (
          <div role="alert" className="flex flex-col items-start gap-3 text-sm">
            <p className="text-muted-foreground">No pudimos cargar los horarios.</p>
            <Button variant="outline" size="sm" onClick={() => availability.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : slots.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/40 px-4 py-6 text-center">
            <CalendarIcon className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              No tiene horarios disponibles en las próximas 4 semanas.
            </p>
          </div>
        ) : (
          <>
            {subjects.length > 1 && (
              <div
                role="group"
                aria-label="Filtrar por materia"
                className="mb-4 flex flex-wrap gap-2"
              >
                {[{ id: null, name: "Todas" }, ...subjects].map((s) => {
                  const active = s.id === activeSubject;
                  return (
                    <button
                      key={s.id ?? "all"}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseSubject(s.id)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-brand-navy bg-brand-navy text-white"
                          : "border-border hover:bg-muted",
                      )}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-4">
              {days.slice(0, visibleDays).map((day) => (
                <div key={day.key}>
                  <h3 className="mb-2 text-sm font-medium text-muted-foreground">{day.label}</h3>
                  <ul className="space-y-2">
                    {day.slots.map((slot) => (
                      <SlotItem
                        key={slot.id}
                        slot={slot}
                        teacherId={teacherId}
                        selected={slot.id === selectedSlot}
                        onSelect={selectSlot}
                        onUnavailable={handleUnavailable}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {days.length > visibleDays && (
              <Button
                variant="outline"
                size="sm"
                className="mt-4 w-full"
                onClick={() => setVisibleDays((n) => n + DAYS_PER_STEP)}
              >
                Ver más días ({days.length - visibleDays})
              </Button>
            )}

            <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
              La clase se paga por transferencia directa al profe: los datos para transferir
              aparecen recién cuando reservás.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
