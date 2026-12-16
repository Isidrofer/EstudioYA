import type { ClassType, Modality, ModalityFilter, TeacherSort, TeacherType } from "@estudioya/shared";

/** Textos en español de los valores que devuelve la API para profesores. */

export const TEACHER_TYPE_LABEL: Record<TeacherType, string> = {
  ADVANCED_STUDENT: "Estudiante avanzado",
  GRADUATE: "Graduado",
};

export const CLASS_TYPE_LABEL: Record<ClassType, string> = {
  INDIVIDUAL: "Individual",
  GROUP: "Grupal",
};

export const MODALITY_LABEL: Record<Modality, string> = {
  ONLINE: "Virtual",
  IN_PERSON: "Presencial",
};

export const MODALITY_FILTER_LABEL: Record<ModalityFilter, string> = {
  ...MODALITY_LABEL,
  BOTH: "Ambas",
};

export const TEACHER_SORT_LABEL: Record<TeacherSort, string> = {
  recommended: "Recomendados",
  price_asc: "Menor precio",
  price_desc: "Mayor precio",
  rating_desc: "Mejor puntaje",
};
