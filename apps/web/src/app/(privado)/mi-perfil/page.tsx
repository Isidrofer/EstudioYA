import type { Metadata } from "next";
import TeacherProfileEditor from "./teacher-profile-editor";

export const metadata: Metadata = {
  title: "Mi perfil de profesor",
  robots: { index: false, follow: false },
};

export default function MiPerfilPage() {
  return <TeacherProfileEditor />;
}
