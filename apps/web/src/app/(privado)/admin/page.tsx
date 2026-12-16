import { redirect } from "next/navigation";

/** Por ahora la única sección del panel son las solicitudes; después se suman soporte, FAQ, etc. */
export default function AdminHome() {
  redirect("/admin/solicitudes");
}
