"use client";

/**
 * Reseñas del perfil público (FE-06), de la más nueva a la más vieja y de a 10.
 * Solo opinan alumnos con una clase completada (BR-08); el formulario llega con FE-12.
 * Del alumno se ve solo "Nombre I." (lo arma la API).
 */
import { Button } from "@/components/ui/button";
import { Rating, Stars } from "@/components/teachers/rating";
import { useTeacherReviews } from "@/hooks/use-teachers";
import { formatDate } from "@/lib/dates";

export function TeacherReviews({
  teacherId,
  ratingAvg,
  ratingCount,
}: {
  teacherId: string;
  ratingAvg: number;
  ratingCount: number;
}) {
  const reviews = useTeacherReviews(teacherId);
  const items = reviews.data?.pages.flatMap((p) => p.data) ?? [];
  const total = reviews.data?.pages[0]?.meta.total ?? 0;

  return (
    <section
      aria-labelledby="reviews-title"
      className="rounded-xl border border-border bg-white p-6 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="reviews-title" className="text-lg font-semibold text-brand-navy">
          Reseñas de alumnos
        </h2>
        {ratingCount > 0 && <Rating avg={ratingAvg} count={ratingCount} />}
      </div>

      {reviews.isPending ? (
        <ul aria-busy="true" aria-label="Cargando reseñas…" className="space-y-4">
          {[0, 1, 2].map((i) => (
            <li key={i} className="space-y-2">
              <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
              <div className="h-4 w-full animate-pulse rounded bg-muted" />
            </li>
          ))}
        </ul>
      ) : reviews.isError && items.length === 0 ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-muted-foreground">No pudimos cargar las reseñas.</p>
          <Button variant="outline" size="sm" onClick={() => reviews.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Todavía no tiene reseñas. Solo pueden opinar los alumnos que ya tomaron una clase con este
          profe.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {items.map((r) => (
              <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{r.authorName}</span>
                  <Stars rating={r.rating} />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.subjectName} · <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
                </p>
                {r.comment && (
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{r.comment}</p>
                )}
              </li>
            ))}
          </ul>
          {reviews.hasNextPage && (
            <div className="mt-4 flex flex-col items-center gap-2">
              {reviews.isFetchNextPageError && (
                <p role="alert" className="text-sm text-muted-foreground">
                  No pudimos cargar más reseñas.
                </p>
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={reviews.isFetchingNextPage}
                onClick={() => reviews.fetchNextPage()}
              >
                {reviews.isFetchingNextPage
                  ? "Cargando…"
                  : `Ver más reseñas (${total - items.length})`}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
