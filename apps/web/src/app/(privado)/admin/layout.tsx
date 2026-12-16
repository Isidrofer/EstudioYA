import type { ReactNode } from "react";
import RequireRole from "@/components/auth/require-role";

/** Panel de administración (FE-08): todo lo que está bajo `/admin` es solo para `ADMIN`. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <RequireRole role="ADMIN">{children}</RequireRole>;
}
