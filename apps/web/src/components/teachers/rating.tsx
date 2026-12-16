import { StarIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** Puntaje con estrella. Sin reseñas se muestra "Nuevo" en vez de 0 (no castigar a quien recién empieza). */
export function Rating({ avg, count }: { avg: number; count: number }) {
  if (count === 0) return <Badge tone="orange">Nuevo</Badge>;
  const value = avg.toFixed(1).replace(".", ",");
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <StarIcon className="size-4 fill-brand-orange text-brand-orange" aria-hidden="true" />
      <span className="font-semibold" aria-hidden="true">
        {value}
      </span>
      <span className="text-muted-foreground" aria-hidden="true">
        ({count} {count === 1 ? "reseña" : "reseñas"})
      </span>
      <span className="sr-only">
        Puntaje {value} de 5, {count} {count === 1 ? "reseña" : "reseñas"}
      </span>
    </span>
  );
}

/** Puntaje de una reseña (entero de 1 a 5) como cinco estrellas. */
export function Stars({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${rating} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon
          key={n}
          className={
            n <= rating ? "size-4 fill-brand-orange text-brand-orange" : "size-4 text-border"
          }
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
