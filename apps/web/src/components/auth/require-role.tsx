"use client";

import { ShieldAlertIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Role } from "@estudioya/shared";
import { buttonVariants } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";

/**
 * Muestra `children` solo si el usuario tiene el rol pedido. Va DENTRO de `RequireAuth` (el layout
 * de `(privado)`), así que acá la sesión ya existe. Si el rol no alcanza muestra un aviso en vez
 * de redirigir. La API sigue siendo la que protege los datos (`403`); esto solo evita una pantalla
 * rota para quien entra por un link.
 */
export default function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useSession();
  if (user?.role === role) return <>{children}</>;

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <ShieldAlertIcon className="size-9 text-brand-orange" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-brand-navy">No tenés acceso a esta sección</h1>
      <p className="text-sm text-muted-foreground">
        Es solo para administradores de EstudioYA. Si creés que es un error, escribinos desde el
        formulario de ayuda.
      </p>
      <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Volver al inicio
      </Link>
    </div>
  );
}
