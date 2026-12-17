"use client";

/**
 * Materias y precios (FE-21). Cada materia se guarda sola con `PUT /teachers/me/subjects/:id`, que
 * reemplaza sus precios: dejar un precio vacío es dejar de ofrecer ese tipo de clase. Se valida
 * antes con el rango (BR-03) y grupal < individual (BR-04), con los mismos textos que la solicitud
 * (`lib/prices.ts`). Quitar una materia es `DELETE`; la API no deja quitar la única ni una que tenga
 * horarios publicados o bloques en la agenda semanal (`409`, se muestra el motivo).
 */
import type { SubjectDto, TeacherOwnProfileDto, TeacherSubjectPricesInput } from "@estudioya/shared";
import { PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCatalogSubjects } from "@/hooks/use-catalog";
import { useRemoveSubject, useSaveSubjectPrices } from "@/hooks/use-teacher-profile";
import { isApiError } from "@/lib/api";
import {
  GROUP_PRICE_HINT,
  INDIVIDUAL_PRICE_HINT,
  centsToPesosText,
  offerPriceErrors,
  pesosToCents,
} from "@/lib/prices";
import { FieldMessage, Panel, describedBy } from "../quiero-ser-profesor/fields";

const MAX_RESULTS = 8;

/** Minúsculas y sin tildes, para que "algebra" encuentre "Álgebra". */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

interface Offer {
  subjectId: string;
  subjectName: string;
  individualPriceCents: number | null;
  groupPriceCents: number | null;
}

function PriceInput({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint: string;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
          $
        </span>
        <Input
          id={id}
          inputMode="numeric"
          placeholder="No ofrezco"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          disabled={disabled}
          className="h-10 bg-white pl-6"
        />
      </div>
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

/** Una materia: precios editables, "Guardar" y "Quitar" (o "Cancelar" si todavía no se guardó). */
function SubjectRow({
  offer,
  isNew,
  canRemove,
  disabled,
  onLeaveNew,
}: {
  offer: Offer;
  isNew: boolean;
  canRemove: boolean;
  disabled: boolean;
  /** Una materia nueva deja de serlo: se canceló o ya se guardó (pasa a la lista del perfil). */
  onLeaveNew: () => void;
}) {
  const save = useSaveSubjectPrices();
  const remove = useRemoveSubject();
  const [individual, setIndividual] = useState(centsToPesosText(offer.individualPriceCents));
  const [group, setGroup] = useState(centsToPesosText(offer.groupPriceCents));
  const [errors, setErrors] = useState<{ individual?: string; group?: string }>({});
  const [rowError, setRowError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const busy = save.isPending || remove.isPending;
  const base = `materia-${offer.subjectId}`;

  const dirty =
    isNew ||
    pesosToCents(individual) !== (offer.individualPriceCents ?? undefined) ||
    pesosToCents(group) !== (offer.groupPriceCents ?? undefined);
  const drops = [
    !isNew && offer.individualPriceCents !== null && individual.trim() === "" ? "individuales" : null,
    !isNew && offer.groupPriceCents !== null && group.trim() === "" ? "grupales" : null,
  ].filter(Boolean);

  function submit(e: FormEvent) {
    e.preventDefault();
    setRowError(null);
    const found = offerPriceErrors(individual, group);
    setErrors(found);
    if (found.individual || found.group) {
      document.getElementById(found.individual ? `${base}-individual` : `${base}-group`)?.focus();
      return;
    }
    const input: TeacherSubjectPricesInput = {};
    const ind = pesosToCents(individual);
    const grp = pesosToCents(group);
    if (ind !== undefined) input.individualPriceCents = ind;
    if (grp !== undefined) input.groupPriceCents = grp;
    save.mutate(
      { subjectId: offer.subjectId, input },
      {
        onSuccess: () => {
          if (isNew) onLeaveNew();
        },
        onError: (error) => {
          if (!isApiError(error)) {
            setRowError("Ocurrió un error inesperado. Probá de nuevo.");
            return;
          }
          const fields = {
            individual: error.fieldError("individualPriceCents") ?? undefined,
            group: error.fieldError("groupPriceCents") ?? undefined,
          };
          setErrors(fields);
          if (!fields.individual && !fields.group) setRowError(error.detail ?? error.title);
        },
      },
    );
  }

  function removeSubject() {
    setRowError(null);
    remove.mutate(offer.subjectId, {
      onError: (error) => {
        setConfirmRemove(false);
        setRowError(
          isApiError(error)
            ? (error.detail ?? error.title)
            : "Ocurrió un error inesperado. Probá de nuevo.",
        );
      },
    });
  }

  return (
    <li className="rounded-lg border border-border bg-white p-4">
      <form onSubmit={submit} noValidate aria-label={`Precios de ${offer.subjectName}`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{offer.subjectName}</h3>
          {isNew && <Badge tone="orange">Sin guardar</Badge>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <PriceInput
            id={`${base}-individual`}
            label="Individual (por hora)"
            value={individual}
            onChange={(v) => {
              setIndividual(v);
              setErrors((prev) => ({ ...prev, individual: undefined }));
            }}
            error={errors.individual}
            hint={INDIVIDUAL_PRICE_HINT}
            disabled={disabled || busy}
          />
          <PriceInput
            id={`${base}-group`}
            label="Grupal (por hora, por alumno)"
            value={group}
            onChange={(v) => {
              setGroup(v);
              setErrors((prev) => ({ ...prev, group: undefined }));
            }}
            error={errors.group}
            hint={GROUP_PRICE_HINT}
            disabled={disabled || busy}
          />
        </div>

        {drops.length > 0 && (
          <p className="mt-3 rounded-lg bg-yellow-100 px-3 py-2 text-xs text-yellow-900">
            Al guardar vas a dejar de ofrecer clases {drops.join(" y ")} de esta materia.
          </p>
        )}
        {rowError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {rowError}
          </p>
        )}

        {confirmRemove ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3 text-sm">
            <span>¿Dejar de dar {offer.subjectName}? Desaparece de tu perfil y de las búsquedas.</span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={removeSubject}
              disabled={busy}
            >
              {remove.isPending ? "Quitando…" : "Sí, quitar"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmRemove(false)}
              disabled={busy}
            >
              Volver
            </Button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={disabled || busy || !dirty}
              className="bg-brand-navy font-semibold text-white hover:bg-brand-navy/90"
            >
              {save.isPending ? "Guardando…" : isNew ? "Agregar materia" : "Guardar precios"}
            </Button>
            {isNew ? (
              <Button type="button" variant="outline" onClick={onLeaveNew} disabled={busy}>
                Cancelar
              </Button>
            ) : (
              canRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmRemove(true)}
                  disabled={disabled || busy}
                  className="text-destructive hover:bg-red-50 hover:text-destructive"
                >
                  <Trash2Icon aria-hidden="true" /> Quitar
                  <span className="sr-only"> {offer.subjectName}</span>
                </Button>
              )
            )}
          </div>
        )}
      </form>
    </li>
  );
}

/** Buscador de materias del catálogo para agregar (por defecto, de su facultad). */
function AddSubject({
  facultyId,
  taken,
  disabled,
  onPick,
}: {
  facultyId: string | null;
  taken: Set<string>;
  disabled: boolean;
  onPick: (subject: SubjectDto) => void;
}) {
  const [search, setSearch] = useState("");
  const [allFaculties, setAllFaculties] = useState(!facultyId);
  const catalog = useCatalogSubjects(allFaculties ? undefined : (facultyId ?? undefined));

  const results = useMemo(() => {
    const q = normalize(search);
    return (catalog.data ?? [])
      .filter((s) => !taken.has(s.id))
      .filter((s) => q === "" || normalize(s.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [catalog.data, search, taken]);

  return (
    <div className="rounded-lg border-2 border-dashed border-border p-4">
      <Label htmlFor="agregar-materia" className="mb-2">
        Agregar otra materia
      </Label>
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id="agregar-materia"
          type="search"
          placeholder="Buscar materia…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={disabled}
          aria-controls="materias-encontradas"
          className="h-10 bg-white pl-8"
        />
      </div>
      {facultyId && (
        <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={allFaculties}
            onChange={(e) => setAllFaculties(e.target.checked)}
            disabled={disabled}
          />
          Buscar también en otras facultades
        </label>
      )}

      {search.trim() !== "" && (
        <div id="materias-encontradas" aria-live="polite" className="mt-3">
          {catalog.isPending ? (
            <p className="text-sm text-muted-foreground">Cargando materias…</p>
          ) : catalog.isError ? (
            <p role="alert" className="text-sm text-destructive">
              No pudimos cargar las materias.
            </p>
          ) : results.length === 0 ? (
            <p className="text-sm text-muted-foreground">No encontramos materias con ese nombre.</p>
          ) : (
            <ul className="flex flex-col gap-1" aria-label="Materias encontradas">
              {results.slice(0, MAX_RESULTS).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(s);
                      setSearch("");
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    <span>{s.name}</span>
                    <PlusIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span className="sr-only">Agregar</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function SubjectsSection({
  profile,
  disabled,
}: {
  profile: TeacherOwnProfileDto;
  disabled: boolean;
}) {
  /** Materias elegidas en el buscador que todavía no se guardaron. */
  const [pending, setPending] = useState<Offer[]>([]);
  const saved = profile.subjects;
  const savedIds = new Set(saved.map((s) => s.subjectId));
  // Por las dudas (ej. se agregó desde otra pestaña), una materia que ya está en el perfil no se repite.
  const stillPending = pending.filter((p) => !savedIds.has(p.subjectId));
  const taken = new Set([...savedIds, ...stillPending.map((p) => p.subjectId)]);

  return (
    <Panel>
      <section aria-labelledby="materias" className="space-y-4">
        <div>
          <h2 id="materias" className="font-semibold text-brand-navy">
            Materias y precios
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Precios por hora, en pesos. Dejá vacío el tipo de clase que no ofrecés. En las grupales
            el precio es por alumno y tiene que ser menor que el individual. Los horarios que ya
            tienen reservas mantienen el precio con el que se reservaron.
          </p>
        </div>

        {saved.length === 0 && stillPending.length === 0 && (
          <p className="rounded-lg bg-yellow-100 px-3 py-2 text-sm text-yellow-900">
            Todavía no tenés materias: agregá al menos una para recibir reservas.
          </p>
        )}

        <ul className="flex flex-col gap-3" aria-label="Tus materias">
          {saved.map((s) => (
            <SubjectRow
              // Al guardar cambian los precios y la fila se vuelve a armar con los valores nuevos.
              key={`${s.subjectId}:${s.individualPriceCents}:${s.groupPriceCents}`}
              offer={s}
              isNew={false}
              canRemove={saved.length > 1}
              disabled={disabled}
              onLeaveNew={() => {}}
            />
          ))}
          {stillPending.map((p) => (
            <SubjectRow
              key={`nueva:${p.subjectId}`}
              offer={p}
              isNew
              canRemove={false}
              disabled={disabled}
              onLeaveNew={() =>
                setPending((list) => list.filter((x) => x.subjectId !== p.subjectId))
              }
            />
          ))}
        </ul>

        {!disabled && (
          <AddSubject
            facultyId={profile.faculty?.id ?? null}
            taken={taken}
            disabled={disabled}
            onPick={(s) =>
              setPending((list) => [
                ...list,
                {
                  subjectId: s.id,
                  subjectName: s.name,
                  individualPriceCents: null,
                  groupPriceCents: null,
                },
              ])
            }
          />
        )}
      </section>
    </Panel>
  );
}
