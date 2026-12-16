import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "navy" | "orange" | "green" | "red" | "yellow";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  navy: "bg-brand-navy text-white",
  orange: "bg-accent text-brand-orange-strong",
  green: "bg-green-100 text-green-800",
  red: "bg-red-100 text-red-800",
  yellow: "bg-yellow-100 text-yellow-900",
};

/** Etiqueta chica redondeada (materias, modalidad, "Nuevo"…). Mismo diseño que los mockups (FE-14). */
export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
