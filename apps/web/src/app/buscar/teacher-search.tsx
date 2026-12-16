"use client";

/**
 * Página /buscar — FE-05. Búsqueda de profesores con filtros combinables y tarjetas.
 *
 * El filtrado lo hace la API (`GET /teachers`); esta pantalla solo arma la consulta. La URL guarda
 * el estado (ver `search-state.ts`). El texto libre y los precios esperan a que el usuario deje de
 * escribir (debounce) y TanStack Query no repite una búsqueda que ya tiene en cache.
 */
import { SearchIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useId, useMemo, useRef, type ReactNode } from "react";
import { TEACHER_SORTS, formatArs, type TeacherSort } from "@estudioya/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CLASS_TYPE_LABEL,
  MODALITY_FILTER_LABEL,
  TEACHER_SORT_LABEL,
} from "@/components/teachers/labels";
import { TeacherCard } from "@/components/teachers/teacher-card";
import { useCatalogSubjects, useFaculties } from "@/hooks/use-catalog";
import { useDebouncedDraft } from "@/hooks/use-debounced-draft";
import { useTeacherSearch } from "@/hooks/use-teachers";
import { isApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { FiltersPanel, selectClass, type PriceDraft } from "./filters-panel";
import {
  countActiveFilters,
  isPriceRangeInvalid,
  parsePesos,
  parseSearchState,
  toApiParams,
  toQueryString,
  type SearchState,
} from "./search-state";

const EMPTY_PRICE: PriceDraft = { min: "", max: "" };
const priceKey = (p: PriceDraft) => `${parsePesos(p.min) ?? ""}|${parsePesos(p.max) ?? ""}`;

/* ── Estados de la lista ─────────────────────────────────────────── */

function ResultsSkeleton() {
  return (
    <ul aria-label="Cargando profesores…" className="space-y-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <li
          key={i}
          aria-hidden="true"
          className="flex gap-4 rounded-xl border border-border bg-white p-5 shadow-sm"
        >
          <div className="size-20 shrink-0 animate-pulse rounded-full bg-muted" />
          <div className="flex-1 space-y-3">
            <div className="h-5 w-1/3 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
            <div className="flex gap-2">
              <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Notice({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border p-8 text-center",
        tone === "error"
          ? "border-destructive/40 bg-destructive/5"
          : "border-border bg-muted/40",
      )}
    >
      {children}
    </div>
  );
}

/* ── Componente principal ────────────────────────────────────────── */

export default function TeacherSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchId = useId();
  const resultsRef = useRef<HTMLElement>(null);

  const state = useMemo(() => parseSearchState(searchParams), [searchParams]);
  const apiParams = useMemo(() => toApiParams(state), [state]);

  /**
   * Cambia parte del estado y lo lleva a la URL. Lee la URL actual en el momento (no la del
   * render): un debounce que se dispara tarde no pisa un filtro elegido mientras tanto.
   * Cualquier cambio de filtro vuelve a la página 1.
   */
  const update = useCallback(
    (patch: Partial<SearchState>) => {
      const current = parseSearchState(new URLSearchParams(window.location.search));
      const next: SearchState = { ...current, page: 1, ...patch };
      const qs = toQueryString(next);
      router.replace(qs ? `/buscar?${qs}` : "/buscar", { scroll: false });
    },
    [router],
  );

  /* Texto libre (nombre o materia) */
  const text = useDebouncedDraft({
    committed: state.q,
    normalize: (v) => v.trim(),
    onCommit: (v) => update({ q: v.trim() }),
  });

  /* Precio mínimo y máximo (en pesos): se aplican juntos, solo si el rango es válido */
  const committedPrice = useMemo<PriceDraft>(
    () => ({ min: state.minPrice?.toString() ?? "", max: state.maxPrice?.toString() ?? "" }),
    [state.minPrice, state.maxPrice],
  );
  const price = useDebouncedDraft({
    committed: committedPrice,
    normalize: priceKey,
    onCommit: (p) => {
      const min = parsePesos(p.min);
      const max = parsePesos(p.max);
      if (!isPriceRangeInvalid(min, max)) update({ minPrice: min, maxPrice: max });
    },
    delay: 500,
  });
  const draftMin = parsePesos(price.draft.min);
  const draftMax = parsePesos(price.draft.max);
  const priceError = isPriceRangeInvalid(draftMin, draftMax)
    ? "El mínimo no puede ser mayor que el máximo."
    : null;

  /* Catálogo para los selectores (se reutilizan los hooks de /explorar, con cache de 5 min) */
  const faculties = useFaculties();
  const subjects = useCatalogSubjects(state.facultyId);

  const facultyName = faculties.data?.find((f) => f.id === state.facultyId)?.name;
  const subjectName = subjects.data?.find((s) => s.id === state.subjectId)?.name;

  const handleFacultyChange = (facultyId: string | undefined) => {
    // La materia elegida se mantiene solo si pertenece a la facultad nueva.
    const subject = subjects.data?.find((s) => s.id === state.subjectId);
    const keepSubject = Boolean(facultyId && subject && subject.facultyId === facultyId);
    update({ facultyId, subjectId: keepSubject ? state.subjectId : undefined });
  };

  const clearText = () => {
    text.reset("");
    update({ q: "" });
  };
  const clearPrice = () => {
    price.reset(EMPTY_PRICE);
    update({ minPrice: undefined, maxPrice: undefined });
  };
  const clearAll = () => {
    text.reset("");
    price.reset(EMPTY_PRICE);
    update({
      q: "",
      facultyId: undefined,
      subjectId: undefined,
      classType: undefined,
      modality: undefined,
      minPrice: undefined,
      maxPrice: undefined,
    });
  };

  const goToPage = (page: number) => {
    update({ page });
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* Búsqueda */
  const search = useTeacherSearch(apiParams);
  const result = search.data;
  const isFirstLoad = search.isPending;
  const isRefreshing = search.isFetching && search.isPlaceholderData;

  const activeCount = countActiveFilters(state);
  const hasCriteria = activeCount > 0 || Boolean(state.q);

  /* Filtros activos como chips que se pueden quitar de a uno */
  const chips: { key: string; label: string; onRemove: () => void }[] = [];
  if (state.q) chips.push({ key: "q", label: `“${state.q}”`, onRemove: clearText });
  if (state.facultyId)
    chips.push({
      key: "faculty",
      label: facultyName ?? "Facultad",
      onRemove: () => update({ facultyId: undefined }),
    });
  if (state.subjectId)
    chips.push({
      key: "subject",
      label: subjectName ?? "Materia",
      onRemove: () => update({ subjectId: undefined }),
    });
  if (state.classType)
    chips.push({
      key: "classType",
      label: `Clase ${CLASS_TYPE_LABEL[state.classType].toLowerCase()}`,
      onRemove: () => update({ classType: undefined }),
    });
  if (state.modality)
    chips.push({
      key: "modality",
      label:
        state.modality === "BOTH"
          ? "Virtual y presencial"
          : MODALITY_FILTER_LABEL[state.modality],
      onRemove: () => update({ modality: undefined }),
    });
  if (state.minPrice !== undefined || state.maxPrice !== undefined) {
    const min = state.minPrice !== undefined ? formatArs(state.minPrice * 100) : null;
    const max = state.maxPrice !== undefined ? formatArs(state.maxPrice * 100) : null;
    chips.push({
      key: "price",
      label: min && max ? `${min} a ${max}` : min ? `Desde ${min}` : `Hasta ${max}`,
      onRemove: clearPrice,
    });
  }

  const filtersPanel = (
    <FiltersPanel
      state={state}
      faculties={faculties.data}
      facultiesLoading={faculties.isLoading}
      subjects={subjects.data}
      subjectsLoading={subjects.isLoading}
      price={price.draft}
      priceError={priceError}
      activeCount={activeCount}
      onFacultyChange={handleFacultyChange}
      onSubjectChange={(subjectId) => update({ subjectId })}
      onClassTypeChange={(classType) => update({ classType })}
      onModalityChange={(modality) => update({ modality })}
      onPriceChange={price.change}
      onClear={clearAll}
    />
  );

  const total = result?.meta.total ?? 0;
  const totalPages = result?.meta.totalPages ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold text-brand-navy">Encontrá tu profe</h1>
        <p className="mt-2 text-muted-foreground">
          Estudiantes avanzados y graduados, verificados por EstudioYA.
        </p>
      </header>

      {/* Buscador principal: nombre del profe o materia */}
      <div role="search" className="relative mb-6">
        <label htmlFor={searchId} className="sr-only">
          Buscar por nombre del profesor o materia
        </label>
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={searchId}
          type="search"
          value={text.draft}
          onChange={(e) => text.change(e.target.value)}
          placeholder="Buscá por profe o materia. Ej: Análisis Matemático I"
          autoComplete="off"
          maxLength={80}
          className="h-12 bg-white pr-10 pl-10 text-base md:text-base"
        />
        {text.draft && (
          <button
            type="button"
            onClick={clearText}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label="Borrar búsqueda"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
        {/* Filtros: panel lateral en escritorio, desplegable en celular */}
        <aside aria-label="Filtros">
          <details className="rounded-xl border border-border bg-white p-4 shadow-sm lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 font-medium text-brand-navy">
              <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
              Filtros
              {activeCount > 0 && (
                <Badge tone="navy">
                  {activeCount} {activeCount === 1 ? "activo" : "activos"}
                </Badge>
              )}
            </summary>
            <div className="mt-4">{filtersPanel}</div>
          </details>
          <div className="hidden rounded-xl border border-border bg-white p-5 shadow-sm lg:sticky lg:top-20 lg:block">
            <h2 className="mb-4 flex items-center justify-between font-semibold text-brand-navy">
              Filtros
              {activeCount > 0 && (
                <Badge tone="navy">
                  {activeCount} {activeCount === 1 ? "activo" : "activos"}
                </Badge>
              )}
            </h2>
            {filtersPanel}
          </div>
        </aside>

        <section ref={resultsRef} aria-label="Resultados" className="min-w-0 scroll-mt-24">
          {/* Filtros activos */}
          {chips.length > 0 && (
            <ul className="mb-4 flex flex-wrap items-center gap-2" aria-label="Filtros activos">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1 rounded-full border border-brand-navy/20 bg-white py-1 pr-2 pl-3 text-xs font-medium text-brand-navy transition-colors hover:bg-muted"
                  >
                    {chip.label}
                    <XIcon className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">: quitar filtro</span>
                  </button>
                </li>
              ))}
              {chips.length > 1 && (
                <li>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-xs font-medium text-brand-orange-strong hover:underline"
                  >
                    Limpiar todo
                  </button>
                </li>
              )}
            </ul>
          )}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p aria-live="polite" aria-atomic="true" className="text-sm text-muted-foreground">
              {result &&
                (total === 0 ? (
                  "Sin resultados"
                ) : (
                  <>
                    <span className="font-semibold text-foreground">
                      {total} {total === 1 ? "profesor" : "profesores"}
                    </span>{" "}
                    {total === 1 ? "encontrado" : "encontrados"}
                  </>
                ))}
              {isRefreshing && <span className="ml-2">· Actualizando…</span>}
            </p>
            <label className="flex items-center gap-2 text-sm whitespace-nowrap">
              Ordenar por
              <select
                className={cn(selectClass, "w-auto")}
                value={state.sort}
                onChange={(e) => update({ sort: e.target.value as TeacherSort })}
              >
                {TEACHER_SORTS.map((sort) => (
                  <option key={sort} value={sort}>
                    {TEACHER_SORT_LABEL[sort]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {isFirstLoad && <ResultsSkeleton />}

          {search.isError && (
            <Notice tone="error">
              <p className="font-medium text-destructive">
                {isApiError(search.error) && search.error.status === 400
                  ? "Algún filtro no es válido."
                  : "No pudimos cargar los profesores."}
              </p>
              <p className="text-sm text-muted-foreground">
                {isApiError(search.error) && search.error.status === 400
                  ? "Revisá los filtros o limpialos para volver a empezar."
                  : isApiError(search.error) && search.error.detail
                    ? search.error.detail
                    : "Revisá tu conexión e intentá de nuevo."}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => search.refetch()}>
                  Reintentar
                </Button>
                {hasCriteria && (
                  <Button variant="ghost" size="sm" onClick={clearAll}>
                    Limpiar filtros
                  </Button>
                )}
              </div>
            </Notice>
          )}

          {result && !search.isError && total === 0 && (
            <Notice>
              <p className="font-medium text-brand-navy">
                {hasCriteria
                  ? "No encontramos profes con esos filtros."
                  : "Todavía no hay profesores disponibles."}
              </p>
              <p className="text-sm text-muted-foreground">
                {state.modality
                  ? "La modalidad sale de los horarios que publicó cada profe: probá con “Todas”."
                  : hasCriteria
                    ? "Probá con menos filtros o con otra materia."
                    : "Estamos sumando profes: volvé a pasar pronto."}
              </p>
              {hasCriteria && (
                <Button variant="outline" size="sm" onClick={clearAll}>
                  Limpiar filtros
                </Button>
              )}
            </Notice>
          )}

          {result && !search.isError && result.data.length === 0 && total > 0 && (
            <Notice>
              <p className="text-sm text-muted-foreground">Esta página no tiene resultados.</p>
              <Button variant="outline" size="sm" onClick={() => goToPage(1)}>
                Ir a la primera página
              </Button>
            </Notice>
          )}

          {result && !search.isError && result.data.length > 0 && (
            <>
              <ul
                className={cn("space-y-4 transition-opacity", isRefreshing && "opacity-60")}
                aria-busy={isRefreshing}
              >
                {result.data.map((teacher) => (
                  <li key={teacher.id}>
                    <TeacherCard
                      teacher={teacher}
                      focus={{ subjectId: state.subjectId, facultyId: state.facultyId }}
                    />
                  </li>
                ))}
              </ul>

              {totalPages > 1 && (
                <nav
                  aria-label="Paginación"
                  className="mt-6 flex items-center justify-center gap-2 text-sm"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={state.page <= 1 || isRefreshing}
                    onClick={() => goToPage(state.page - 1)}
                  >
                    Anterior
                  </Button>
                  <span className="px-2 text-muted-foreground">
                    Página {state.page} de {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={state.page >= totalPages || isRefreshing}
                    onClick={() => goToPage(state.page + 1)}
                  >
                    Siguiente
                  </Button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
