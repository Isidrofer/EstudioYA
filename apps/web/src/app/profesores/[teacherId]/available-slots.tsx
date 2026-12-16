"use client";

/**
 * Horarios disponibles del perfil público (FE-06), agrupados por día en hora de Argentina (BR-16).
 * Usa `GET /teachers/:teacherId/availability`: próximas 4 semanas, solo horarios con lugar y que
 * todavía no pasaron el corte de 2 h (BR-06). La reserva desde acá llega con FE-10.
 *
 * Sin alias ni datos de cobro (BR-20): la API no los manda y acá tampoco se piden. Un profe sin
 * alias cargado simplemente no tiene horarios: no se le dice al alumno por qué.
 */
import { formatArs, type AvailableSlotDto } from "@estudioya/shared";
import { CalendarIcon, UsersIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CLASS_TYPE_LABEL } from "@/components/teachers/labels";
import { useTeacherAvailability } from "@/hooks/use-teachers";
import { dayKey, formatDay, formatTime } from "@/lib/dates";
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

function SlotItem({ slot }: { slot: AvailableSlotDto }) {
  const isGroup = slot.classType === "GROUP";
  return (
    <li className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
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
      </div>
    </li>
  );
}

export function AvailableSlots({ teacherId }: { teacherId: string }) {
  const availability = useTeacherAvailability(teacherId);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [visibleDays, setVisibleDays] = useState(DAYS_PER_STEP);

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
                      <SlotItem key={slot.id} slot={slot} />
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
              Muy pronto vas a poder reservar desde acá. La clase se paga por transferencia directa
              al profe: los datos para transferir aparecen recién cuando reservás.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
