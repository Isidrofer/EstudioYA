"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Borrador local de un valor que vive en la URL (buscador, precios), con debounce.
 *
 * - Mientras el usuario escribe, solo cambia el borrador (no se rompen las teclas muertas como
 *   ´ + a = á, y no se hace una request por tecla).
 * - `delay` ms después de la última tecla se llama a `onCommit` con el borrador.
 * - Si el valor de la URL cambia por otro motivo (Atrás/Adelante, "Limpiar filtros", un link),
 *   el borrador se reemplaza por ese valor y se descarta lo pendiente.
 *
 * `normalize` convierte un valor en su forma comparable (ej. sin espacios en los bordes): evita
 * que la URL "pise" el borrador cuando solo difieren en eso.
 */
export function useDebouncedDraft<T>({
  committed,
  normalize,
  onCommit,
  delay = 350,
}: {
  committed: T;
  normalize: (value: T) => string;
  onCommit: (value: T) => void;
  delay?: number;
}) {
  const [draft, setDraft] = useState(committed);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastCommittedKey = useRef(normalize(committed));
  const onCommitRef = useRef(onCommit);
  const normalizeRef = useRef(normalize);

  useEffect(() => {
    onCommitRef.current = onCommit;
    normalizeRef.current = normalize;
  });

  const committedKey = normalize(committed);
  useEffect(() => {
    if (committedKey === lastCommittedKey.current) return;
    lastCommittedKey.current = committedKey;
    clearTimeout(timer.current);
    setDraft(committed);
    // `committed` cambia de identidad en cada render; lo que importa es su forma normalizada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committedKey]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const change = useCallback(
    (next: T) => {
      setDraft(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        lastCommittedKey.current = normalizeRef.current(next);
        onCommitRef.current(next);
      }, delay);
    },
    [delay],
  );

  /** Reemplaza el borrador ya mismo y cancela lo pendiente (no llama a `onCommit`). */
  const reset = useCallback((value: T) => {
    clearTimeout(timer.current);
    lastCommittedKey.current = normalizeRef.current(value);
    setDraft(value);
  }, []);

  return { draft, change, reset };
}
