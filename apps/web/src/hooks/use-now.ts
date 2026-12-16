"use client";

import { useEffect, useState } from "react";

/** Hora actual que se actualiza cada `intervalMs` (para cuentas regresivas). `enabled=false` la congela. */
export function useNow(intervalMs = 1000, enabled = true): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, enabled]);
  return now;
}
