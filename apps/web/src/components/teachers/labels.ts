import type { ClassType, TeacherSort, TeacherType } from "@estudioya/shared";

/** Textos en español de los valores que devuelve la API para profesores. */

export const TEACHER_TYPE_LABEL: Record<TeacherType, string> = {
  ADVANCED_STUDENT: "Estudiante avanzado",
  GRADUATE: "Graduado",
};

export const CLASS_TYPE_LABEL: Record<ClassType, string> = {
  INDIVIDUAL: "Individual",
  GROUP: "Grupal",
};

export const TEACHER_SORT_LABEL: Record<TeacherSort, string> = {
  recommended: "Recomendados",
  price_asc: "Menor precio",
  price_desc: "Mayor precio",
  rating_desc: "Mejor puntaje",
};
