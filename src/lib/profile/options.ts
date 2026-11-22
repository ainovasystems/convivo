/**
 * Valores permitidos de los campos de perfil y sus etiquetas en español.
 * Deben coincidir con los CHECK y enums de la base de datos
 * (private.valid_habits, public.user_role; la edad, por el trigger profiles_check_age).
 */

/** Edad que se muestra a partir del año de nacimiento (puede ir un año por delante hasta el cumpleaños). */
export function ageFromBirthYear(birthYear: number | null | undefined, today = new Date()) {
  return birthYear ? today.getFullYear() - birthYear : null;
}
/** Último año de nacimiento admitido (18 años o más). */
export const maxBirthYear = (today = new Date()) => today.getFullYear() - 18;

export const USER_ROLES = ["tenant", "landlord", "flatmate"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const ROLE_LABELS: Record<UserRole, string> = {
  tenant: "Inquilino/a",
  landlord: "Propietario/a",
  flatmate: "Compañero/a de piso",
};

export const LANGUAGES = {
  es: "Español",
  gl: "Gallego",
  ca: "Catalán",
  eu: "Euskera",
  en: "Inglés",
  fr: "Francés",
  pt: "Portugués",
  it: "Italiano",
  de: "Alemán",
  ar: "Árabe",
  ro: "Rumano",
  zh: "Chino",
} as const;
export type LanguageCode = keyof typeof LANGUAGES;
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as [LanguageCode, ...LanguageCode[]];

/*
 * Hábitos: redacción neutra (sin «/a») y con el mismo formato en todas partes.
 * En el formulario se elige el valor («De mañanas»); en el perfil se enseña
 * con su tema delante y en minúscula («Horario: de mañanas»).
 */
export const SCHEDULES = ["early", "standard", "night", "shifts"] as const;
export const SCHEDULE_LABELS: Record<(typeof SCHEDULES)[number], string> = {
  early: "De mañanas",
  standard: "Estándar",
  night: "De noche",
  shifts: "A turnos",
};

export const GUESTS = ["rarely", "sometimes", "often"] as const;
export const GUESTS_LABELS: Record<(typeof GUESTS)[number], string> = {
  rarely: "Casi nunca",
  sometimes: "A veces",
  often: "A menudo",
};

export const CLEANLINESS_LABELS: Record<number, string> = {
  1: "Flexible",
  2: "Básica",
  3: "Normal",
  4: "Alta",
  5: "Muy alta",
};

export const NOISE_LABELS: Record<number, string> = {
  1: "Muy tranquilo",
  2: "Tranquilo",
  3: "Normal",
  4: "Animado",
  5: "Muy animado",
};

/** «Horario» + «De mañanas» → «Horario: de mañanas». */
const topic = (name: string, value: string) => `${name}: ${value.charAt(0).toLocaleLowerCase("es")}${value.slice(1)}`;

export type Habits = {
  smoker?: boolean;
  pets?: boolean;
  schedule?: (typeof SCHEDULES)[number];
  cleanliness?: number;
  noise?: number;
  guests?: (typeof GUESTS)[number];
};

/** Convierte los hábitos en "chips" legibles. */
export function habitChips(habits: Habits): string[] {
  const chips: string[] = [];
  if (habits.smoker !== undefined) chips.push(habits.smoker ? "Fuma" : "No fuma");
  if (habits.pets !== undefined) chips.push(habits.pets ? "Con mascotas" : "Sin mascotas");
  if (habits.schedule) chips.push(topic("Horario", SCHEDULE_LABELS[habits.schedule]));
  if (habits.cleanliness && CLEANLINESS_LABELS[habits.cleanliness]) chips.push(topic("Limpieza", CLEANLINESS_LABELS[habits.cleanliness]));
  if (habits.noise && NOISE_LABELS[habits.noise]) chips.push(topic("Ambiente", NOISE_LABELS[habits.noise]));
  if (habits.guests) chips.push(topic("Visitas", GUESTS_LABELS[habits.guests]));
  return chips;
}
