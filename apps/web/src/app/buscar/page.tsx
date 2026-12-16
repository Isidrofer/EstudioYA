import type { Metadata } from "next";
import { Suspense } from "react";
import TeacherSearch from "./teacher-search";

export const metadata: Metadata = {
  title: "Buscar profesores",
  description:
    "Encontrá profesores particulares por materia, facultad, precio y modalidad: estudiantes avanzados y graduados.",
};

/** `useSearchParams()` exige un límite de Suspense para poder prerenderizar la página. */
export default function BuscarPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10" aria-busy="true">
          <div className="mb-6 h-9 w-64 animate-pulse rounded-lg bg-muted" />
          <div className="mb-6 h-12 animate-pulse rounded-lg bg-muted" />
          <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
            <div className="h-96 animate-pulse rounded-xl bg-muted" />
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          </div>
        </div>
      }
    >
      <TeacherSearch />
    </Suspense>
  );
}
