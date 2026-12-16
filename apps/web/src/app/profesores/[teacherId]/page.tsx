import type { Metadata } from "next";
import TeacherProfile from "./teacher-profile";

export const metadata: Metadata = {
  title: "Perfil del profesor",
};

/** En Next 15 `params` es una promesa. Los datos se piden en el cliente (ver `lib/api.ts`). */
export default async function TeacherProfilePage({
  params,
}: {
  params: Promise<{ teacherId: string }>;
}) {
  const { teacherId } = await params;
  return <TeacherProfile teacherId={teacherId} />;
}
