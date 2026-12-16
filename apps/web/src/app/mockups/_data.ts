/**
 * DATOS DE EJEMPLO para los mockups (FE-14). No se usan en ninguna pantalla real.
 * Tienen la misma forma que los DTOs de `@estudioya/shared` para que, al implementar
 * FE-05/FE-06/etc., alcance con reemplazar estas constantes por la llamada a la API.
 * Dinero en centavos de ARS y fechas en UTC (ISO 8601), igual que la API.
 */
import type { BookingStatus, TeacherCardDto, TeacherProfileDto, TeacherStatus } from "@estudioya/shared";

export const FACULTIES = [
  { id: "f1", name: "Facultad de Ingeniería" },
  { id: "f2", name: "Facultad de Ciencias Económicas" },
  { id: "f3", name: "Facultad de Ciencias Exactas" },
];

export const SUBJECTS = [
  { id: "s1", facultyId: "f1", name: "Análisis Matemático I" },
  { id: "s2", facultyId: "f1", name: "Física I" },
  { id: "s3", facultyId: "f1", name: "Álgebra y Geometría Analítica" },
  { id: "s4", facultyId: "f2", name: "Contabilidad Básica" },
  { id: "s5", facultyId: "f2", name: "Microeconomía" },
  { id: "s6", facultyId: "f3", name: "Química General" },
];

export const TEACHERS: TeacherCardDto[] = [
  {
    id: "t1",
    firstName: "Lucía",
    lastName: "Fernández",
    avatarUrl: null,
    type: "GRADUATE",
    bioSummary:
      "Ingeniera civil. Doy Análisis I y Física I hace 3 años, con ejercicios de parciales reales y mucha práctica.",
    faculty: { id: "f1", name: "Facultad de Ingeniería" },
    careerName: "Ingeniería Civil",
    ratingAvg: 4.9,
    ratingCount: 38,
    modalities: ["ONLINE", "IN_PERSON"],
    subjects: [
      { subjectId: "s1", subjectName: "Análisis Matemático I", facultyId: "f1", individualPriceCents: 1_500_000, groupPriceCents: 900_000 },
      { subjectId: "s2", subjectName: "Física I", facultyId: "f1", individualPriceCents: 1_600_000, groupPriceCents: null },
    ],
  },
  {
    id: "t2",
    firstName: "Martín",
    lastName: "Gómez",
    avatarUrl: null,
    type: "ADVANCED_STUDENT",
    bioSummary:
      "Estudiante de 5.º año de Sistemas. Explico Álgebra desde cero, sin saltear pasos. Ideal para recursantes.",
    faculty: { id: "f1", name: "Facultad de Ingeniería" },
    careerName: "Ingeniería en Sistemas",
    ratingAvg: 4.6,
    ratingCount: 12,
    modalities: ["ONLINE"],
    subjects: [
      { subjectId: "s3", subjectName: "Álgebra y Geometría Analítica", facultyId: "f1", individualPriceCents: 1_300_000, groupPriceCents: 850_000 },
    ],
  },
  {
    id: "t3",
    firstName: "Sofía",
    lastName: "Ramírez",
    avatarUrl: null,
    type: "GRADUATE",
    bioSummary: "Contadora pública. Preparo finales de Contabilidad Básica con guías propias y simulacros.",
    faculty: { id: "f2", name: "Facultad de Ciencias Económicas" },
    careerName: "Contador Público",
    ratingAvg: 0,
    ratingCount: 0,
    modalities: ["IN_PERSON"],
    subjects: [
      { subjectId: "s4", subjectName: "Contabilidad Básica", facultyId: "f2", individualPriceCents: 1_400_000, groupPriceCents: 900_000 },
      { subjectId: "s5", subjectName: "Microeconomía", facultyId: "f2", individualPriceCents: null, groupPriceCents: 1_000_000 },
    ],
  },
];

export const TEACHER_PROFILE: TeacherProfileDto = {
  ...TEACHERS[0]!,
  bio:
    "Soy ingeniera civil recibida en 2022. Desde tercer año doy clases particulares de Análisis Matemático I y Física I.\n\n" +
    "Trabajo con ejercicios de parciales y finales de los últimos años, y al final de cada clase te llevás un resumen de lo que vimos. " +
    "Si es tu primera clase, arrancamos con un diagnóstico rápido para ver dónde estás.",
  graduationYear: 2022,
  minutesTaught: 7_320,
  cancellationRate: 0.02,
};

/** Horarios disponibles del perfil (vendrán de los `availability_slots`, BE-02). */
export const SLOTS = [
  { id: "sl1", startsAt: "2026-11-26T21:00:00.000Z", durationMinutes: 60, classType: "INDIVIDUAL" as const, subjectId: "s1", seatsLeft: 1 },
  { id: "sl2", startsAt: "2026-11-26T22:30:00.000Z", durationMinutes: 90, classType: "GROUP" as const, subjectId: "s1", seatsLeft: 3 },
  { id: "sl3", startsAt: "2026-11-27T13:00:00.000Z", durationMinutes: 60, classType: "INDIVIDUAL" as const, subjectId: "s2", seatsLeft: 1 },
  { id: "sl4", startsAt: "2026-11-28T15:00:00.000Z", durationMinutes: 60, classType: "INDIVIDUAL" as const, subjectId: "s1", seatsLeft: 1 },
];

export const REVIEWS = [
  { id: "r1", author: "Juan P.", rating: 5, comment: "Me salvó el parcial de Análisis. Explica muy claro y tiene paciencia.", createdAt: "2026-11-10T18:00:00.000Z" },
  { id: "r2", author: "Camila R.", rating: 5, comment: "Muy buena la clase grupal, nos dio un resumen al final.", createdAt: "2026-11-03T20:00:00.000Z" },
  { id: "r3", author: "Tomás L.", rating: 4, comment: "Buena clase, aunque se nos hizo corta la hora.", createdAt: "2026-10-28T14:00:00.000Z" },
];

/** Datos de cobro del profesor (BR-20). Solo los ve el alumno de una reserva PENDING_PAYMENT o PAYMENT_REPORTED. */
export const TEACHER_PAYMENT_INFO = { paymentAlias: "lucia.fernandez.mp", paymentHolderName: "Lucía Belén Fernández" };

/**
 * Reservas del alumno, con la forma prevista para `GET /bookings` (BE-04). Estados de ADR 0003 §3.1;
 * `BookingStatus` viene de `@estudioya/shared`.
 */
export const BOOKINGS: {
  id: string;
  status: BookingStatus;
  teacherName: string;
  subjectName: string;
  classType: "INDIVIDUAL" | "GROUP";
  startsAt: string;
  durationMinutes: number;
  amountCents: number;
  paymentDueAt?: string;
  paymentReportedAt?: string;
  rejectionReason?: string;
  cancelledBy?: "STUDENT" | "TEACHER" | "SYSTEM" | "ADMIN";
  refundDue?: boolean;
  refundDoneAt?: string;
  reviewed?: boolean;
}[] = [
  { id: "b1", status: "PENDING_PAYMENT", teacherName: "Lucía Fernández", subjectName: "Análisis Matemático I", classType: "INDIVIDUAL", startsAt: "2026-11-28T15:00:00.000Z", durationMinutes: 60, amountCents: 1_500_000, paymentDueAt: "2026-11-25T22:42:00.000Z" },
  { id: "b6", status: "PAYMENT_REPORTED", teacherName: "Lucía Fernández", subjectName: "Física I", classType: "INDIVIDUAL", startsAt: "2026-11-27T13:00:00.000Z", durationMinutes: 60, amountCents: 1_600_000, paymentReportedAt: "2026-11-25T19:10:00.000Z" },
  { id: "b2", status: "CONFIRMED", teacherName: "Martín Gómez", subjectName: "Álgebra y Geometría Analítica", classType: "GROUP", startsAt: "2026-11-26T22:30:00.000Z", durationMinutes: 90, amountCents: 1_275_000 },
  { id: "b7", status: "CANCELLED", teacherName: "Sofía Ramírez", subjectName: "Microeconomía", classType: "GROUP", startsAt: "2026-11-24T21:00:00.000Z", durationMinutes: 60, amountCents: 1_000_000, cancelledBy: "TEACHER", refundDue: true },
  { id: "b3", status: "COMPLETED", teacherName: "Lucía Fernández", subjectName: "Física I", classType: "INDIVIDUAL", startsAt: "2026-11-18T21:00:00.000Z", durationMinutes: 60, amountCents: 1_600_000, reviewed: false },
  { id: "b8", status: "REJECTED", teacherName: "Martín Gómez", subjectName: "Álgebra y Geometría Analítica", classType: "INDIVIDUAL", startsAt: "2026-11-14T19:00:00.000Z", durationMinutes: 60, amountCents: 1_300_000, rejectionReason: "No me llegó la transferencia. Si la hiciste, escribime por el chat con el comprobante." },
  { id: "b4", status: "COMPLETED", teacherName: "Sofía Ramírez", subjectName: "Contabilidad Básica", classType: "INDIVIDUAL", startsAt: "2026-11-10T13:00:00.000Z", durationMinutes: 60, amountCents: 1_400_000, reviewed: true },
  { id: "b5", status: "CANCELLED", teacherName: "Martín Gómez", subjectName: "Álgebra y Geometría Analítica", classType: "INDIVIDUAL", startsAt: "2026-11-05T19:00:00.000Z", durationMinutes: 60, amountCents: 1_300_000, cancelledBy: "STUDENT", refundDue: true, refundDoneAt: "2026-11-04T12:00:00.000Z" },
  { id: "b9", status: "EXPIRED", teacherName: "Sofía Ramírez", subjectName: "Contabilidad Básica", classType: "INDIVIDUAL", startsAt: "2026-11-03T13:00:00.000Z", durationMinutes: 60, amountCents: 1_400_000 },
];

/** Panel de cobros del profesor (FE-19): reservas que esperan su confirmación y devoluciones pendientes. */
export const TEACHER_PENDING_PAYMENTS: {
  id: string;
  status: "PENDING_PAYMENT" | "PAYMENT_REPORTED";
  studentName: string;
  subjectName: string;
  classType: "INDIVIDUAL" | "GROUP";
  startsAt: string;
  amountCents: number;
  paymentReportedAt?: string;
  /** Hasta cuándo puede confirmar (BR-12): 24 h desde el aviso y nunca después del inicio. */
  confirmDueAt?: string;
  paymentDueAt?: string;
  receipt?: { name: string; mimeType: string; sizeBytes: number };
}[] = [
  { id: "p1", status: "PAYMENT_REPORTED", studentName: "Juan Pérez", subjectName: "Física I", classType: "INDIVIDUAL", startsAt: "2026-11-27T13:00:00.000Z", amountCents: 1_600_000, paymentReportedAt: "2026-11-25T19:10:00.000Z", confirmDueAt: "2026-11-26T19:10:00.000Z", receipt: { name: "comprobante.pdf", mimeType: "application/pdf", sizeBytes: 184_320 } },
  { id: "p2", status: "PAYMENT_REPORTED", studentName: "Camila Rodríguez", subjectName: "Análisis Matemático I", classType: "GROUP", startsAt: "2026-11-26T22:30:00.000Z", amountCents: 1_350_000, paymentReportedAt: "2026-11-25T21:02:00.000Z", confirmDueAt: "2026-11-26T21:02:00.000Z" },
  { id: "p3", status: "PENDING_PAYMENT", studentName: "Tomás López", subjectName: "Análisis Matemático I", classType: "INDIVIDUAL", startsAt: "2026-11-28T15:00:00.000Z", amountCents: 1_500_000, paymentDueAt: "2026-11-25T22:42:00.000Z" },
];

export const TEACHER_PENDING_REFUNDS = [
  { id: "rf1", studentName: "Valentina Ruiz", subjectName: "Análisis Matemático I", startsAt: "2026-11-24T21:00:00.000Z", amountCents: 900_000, reason: "Cancelaste la clase (BR-13: devolución total)" },
];

// ───────────── Suscripciones y contenido (PLANES, ADR 0003) ─────────────

/** Claves de beneficio de PLANES §8. El código pregunta por la clave, nunca por el nombre del plan (BR-21). */
export type FeatureKey =
  | "content.preview"
  | "content.full"
  | "exams.statements"
  | "exams.solutions"
  | "chat.post_class"
  | "recordings.view"
  | "ads.hidden";

export type PlanCode = "FREE" | "PLUS" | "PRO";

/**
 * Planes de PLANES §2. Precios decididos en D-09: Plus $15.000 y Pro $30.000 por mes.
 * Los beneficios de cada plan siguen en revisión (D-10, en pausa).
 */
export const PLANS: {
  code: PlanCode;
  name: string;
  tagline: string;
  priceCents: number;
  features: FeatureKey[];
  highlights: { text: string; included: boolean | "partial"; note?: string }[];
}[] = [
  {
    code: "FREE",
    name: "Gratis",
    tagline: "Para buscar profesores y reservar clases",
    priceCents: 0,
    features: ["content.preview"],
    highlights: [
      { text: "Buscar profesores, reservar y pagar por transferencia", included: true },
      { text: "Mis reservas, recordatorios y reseñas", included: true },
      { text: "Material por materia", included: "partial", note: "Vista previa" },
      { text: "Modelos de examen", included: false },
      { text: "Soluciones explicadas", included: false },
      { text: "Chat posclase con el profesor", included: false },
    ],
  },
  {
    code: "PLUS",
    name: "Plus",
    tagline: "Para estudiar solo con buen material",
    priceCents: 1_500_000,
    features: ["content.preview", "content.full", "exams.statements", "ads.hidden"],
    highlights: [
      { text: "Todo lo del plan Gratis", included: true },
      { text: "Material por materia completo", included: true },
      { text: "Modelos de examen", included: "partial", note: "Enunciados" },
      { text: "Soluciones explicadas", included: false },
      { text: "Chat posclase con el profesor", included: false },
    ],
  },
  {
    code: "PRO",
    name: "Pro",
    tagline: "Para preparar un parcial o un final",
    priceCents: 3_000_000,
    features: ["content.preview", "content.full", "exams.statements", "exams.solutions", "chat.post_class", "recordings.view", "ads.hidden"],
    highlights: [
      { text: "Todo lo del plan Plus", included: true },
      { text: "Modelos de examen con soluciones explicadas", included: true },
      { text: "Chat posclase con el profesor", included: true, note: "7 días, 3 consultas por clase" },
      { text: "Clases grabadas", included: "partial", note: "Más adelante" },
    ],
  },
];

/** Suscripción del alumno para "Mi plan" (FE-17), con la forma prevista para SUB-02/SUB-05. */
export const MY_SUBSCRIPTION = {
  planCode: "PLUS" as PlanCode,
  status: "ACTIVE" as "PENDING" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "EXPIRED",
  currentPeriodEnd: "2026-12-24T03:00:00.000Z",
  cancelAtPeriodEnd: false,
  priceCents: 1_500_000,
  payments: [
    { id: "sp3", paidAt: "2026-11-24T14:02:00.000Z", amountCents: 1_500_000, status: "APPROVED" as const },
    { id: "sp2", paidAt: "2026-10-24T14:00:00.000Z", amountCents: 1_500_000, status: "APPROVED" as const },
    { id: "sp1", paidAt: "2026-09-24T14:05:00.000Z", amountCents: 1_500_000, status: "REJECTED" as const },
  ],
};

export const CONTENT_KIND_LABEL = {
  NOTES: "Apunte",
  SUMMARY: "Resumen",
  EXERCISES: "Guía de ejercicios",
  EXAM: "Modelo de examen",
  SOLUTION: "Solución explicada",
} as const;

/** Material de la biblioteca (FE-18), con la forma prevista para `contents` (CNT-01). */
export const LIBRARY: {
  id: string;
  subjectId: string;
  kind: keyof typeof CONTENT_KIND_LABEL;
  title: string;
  author: string;
  pages: number;
  previewPages: number;
  /** Clave que da acceso completo. */
  requires: FeatureKey;
}[] = [
  { id: "ct1", subjectId: "s1", kind: "SUMMARY", title: "Límites y continuidad: resumen con ejemplos", author: "Lucía Fernández", pages: 12, previewPages: 3, requires: "content.full" },
  { id: "ct2", subjectId: "s1", kind: "EXERCISES", title: "Derivadas: 40 ejercicios resueltos paso a paso", author: "Lucía Fernández", pages: 24, previewPages: 3, requires: "content.full" },
  { id: "ct3", subjectId: "s1", kind: "EXAM", title: "Primer parcial 2025 · tema 1", author: "Equipo EstudioYA", pages: 2, previewPages: 1, requires: "exams.statements" },
  { id: "ct4", subjectId: "s1", kind: "SOLUTION", title: "Primer parcial 2025 · tema 1 · soluciones explicadas", author: "Lucía Fernández", pages: 9, previewPages: 1, requires: "exams.solutions" },
  { id: "ct5", subjectId: "s1", kind: "NOTES", title: "Apunte de cursada: integrales indefinidas", author: "Equipo EstudioYA", pages: 18, previewPages: 3, requires: "content.full" },
];

/** Solicitudes de profesor para el panel de admin (FE-08). */
export const APPLICATIONS: {
  id: string;
  applicant: string;
  email: string;
  type: "ADVANCED_STUDENT" | "GRADUATE";
  faculty: string;
  subjects: string[];
  status: TeacherStatus;
  submittedAt: string;
  documents: string[];
}[] = [
  { id: "a1", applicant: "Valentina Torres", email: "valentina@ejemplo.com", type: "ADVANCED_STUDENT", faculty: "Facultad de Ciencias Exactas", subjects: ["Química General"], status: "PENDING", submittedAt: "2026-11-23T16:20:00.000Z", documents: ["Certificado de alumno regular", "Certificado de materias aprobadas"] },
  { id: "a2", applicant: "Diego Herrera", email: "diego@ejemplo.com", type: "GRADUATE", faculty: "Facultad de Ingeniería", subjects: ["Física I", "Análisis Matemático I"], status: "PENDING", submittedAt: "2026-11-22T11:05:00.000Z", documents: ["Título"] },
  { id: "a3", applicant: "Agustina Molina", email: "agustina@ejemplo.com", type: "GRADUATE", faculty: "Facultad de Ciencias Económicas", subjects: ["Microeconomía"], status: "PENDING", submittedAt: "2026-11-20T09:40:00.000Z", documents: ["Título"] },
];

export const CONVERSATIONS = [
  { id: "c1", name: "Lucía Fernández", subject: "Análisis Matemático I", lastMessage: "Dale, traé los ejercicios del parcial 2025.", unread: 2, updatedAt: "2026-11-24T18:12:00.000Z" },
  { id: "c2", name: "Martín Gómez", subject: "Álgebra y Geometría Analítica", lastMessage: "Nos vemos el miércoles.", unread: 0, updatedAt: "2026-11-23T22:40:00.000Z" },
];

export const MESSAGES = [
  { id: "m1", fromMe: true, text: "Hola Lucía, reservé para el viernes. ¿Vemos límites y derivadas?", sentAt: "2026-11-24T17:58:00.000Z" },
  { id: "m2", fromMe: false, text: "¡Hola! Sí, perfecto. Arrancamos con límites y si llegamos vemos derivadas.", sentAt: "2026-11-24T18:05:00.000Z" },
  { id: "m3", fromMe: true, text: "Te paso mi número así coordinamos mejor: 11 5555-5555", sentAt: "2026-11-24T18:08:00.000Z" },
  { id: "m3b", fromMe: true, text: "(mensaje con insultos)", sentAt: "2026-11-24T18:10:00.000Z", blocked: true },
  { id: "m4", fromMe: false, text: "Dale, traé los ejercicios del parcial 2025.", sentAt: "2026-11-24T18:12:00.000Z" },
];

export const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? "";
