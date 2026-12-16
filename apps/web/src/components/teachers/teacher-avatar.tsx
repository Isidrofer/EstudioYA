"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

const SIZES = {
  md: { box: "size-14 text-base", px: 56 },
  lg: { box: "size-20 text-2xl", px: 80 },
  xl: { box: "size-28 text-3xl", px: 112 },
} as const;

/**
 * Foto de perfil del profesor o, si no tiene (o no carga), sus iniciales.
 * La foto la sirve la API (`avatarUrl`, ya sin metadatos); `unoptimized` la muestra tal cual,
 * sin pasar por el optimizador de Next (que exigiría configurar el dominio de la API).
 */
export function TeacherAvatar({
  name,
  url,
  size = "lg",
}: {
  name: string;
  url: string | null;
  size?: keyof typeof SIZES;
}) {
  const [failed, setFailed] = useState(false);
  const { box, px } = SIZES[size];

  if (url && !failed) {
    return (
      <Image
        src={url}
        alt={`Foto de ${name}`}
        width={px}
        height={px}
        unoptimized
        onError={() => setFailed(true)}
        className={cn("shrink-0 rounded-full object-cover", box)}
      />
    );
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase())
    .slice(0, 2)
    .join("");

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-brand-navy font-bold text-white",
        box,
      )}
    >
      {initials}
    </span>
  );
}
