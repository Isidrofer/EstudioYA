import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Pantallas solo para profesores (Cobros, Mi perfil de profesor) cuando la API dice que el usuario
 * no lo es: `404` (no tiene perfil de profesor) o `409` (la solicitud todavía no fue aprobada).
 */
export function NotATeacher({
  title,
  underReview,
  underReviewText,
}: {
  title: string;
  underReview: boolean;
  /** Qué va a poder hacer cuando lo aprueben. */
  underReviewText: string;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-2xl font-bold text-brand-navy">{title}</h1>
      <p className="mt-3 text-muted-foreground">
        {underReview
          ? underReviewText
          : "Esta sección es para profesores. Si querés dar clases, completá tu solicitud."}
      </p>
      <Link
        href="/quiero-ser-profesor"
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-6 bg-brand-orange-strong px-4 font-semibold text-white hover:opacity-90",
        )}
      >
        {underReview ? "Ver mi solicitud" : "Quiero ser profesor"}
      </Link>
    </div>
  );
}
