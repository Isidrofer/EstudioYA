"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Copia un valor al portapapeles (alias, monto). Si el navegador no da permiso, el valor sigue
 * visible al lado para copiarlo a mano. Mismo diseño que el de los mockups (FE-20).
 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Sin permiso para el portapapeles: el valor queda visible para copiarlo a mano.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-brand-navy hover:bg-muted"
    >
      {copied ? (
        <CheckIcon className="size-3.5 text-green-700" aria-hidden="true" />
      ) : (
        <CopyIcon className="size-3.5" aria-hidden="true" />
      )}
      <span>{copied ? "Copiado" : "Copiar"}</span>
      <span className="sr-only">{label}</span>
      <span aria-live="polite" className="sr-only">
        {copied ? `${label} copiado` : ""}
      </span>
    </button>
  );
}
