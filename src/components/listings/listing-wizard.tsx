"use client";

import Link from "next/link";
import { contractAvailability } from "@/lib/contracts/availability";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { publishListing, saveListing, type SaveResult } from "@/app/publicar/actions";
import { PhotoManager } from "@/components/listings/photo-manager";
import { ENERGY_RATINGS, ENERGY_RATING_LABELS } from "@/lib/contracts/schema";
import { energyText, LARGE_HOLDER_LABEL, type EnergyRating } from "@/lib/listings/legal-info";
import { TensionedZoneNotice } from "@/components/listings/tensioned-zone-notice";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";
import {
  KIND_LABELS,
  academicYearFor,
  PROVINCES,
  RENTAL_TERM_LABELS,
  RENTAL_TERMS,
  RULE_KEYS,
  RULE_LABELS,
  type ListingKind,
  type ListingStatus,
  type RentalTerm,
  type RuleKey,
} from "@/lib/listings/options";
import { findCity, KNOWN_CITY_NAMES } from "@/lib/listings/cities";
import {
  hasEndDate,
  LISTING_SEASONAL_CAUSES,
  MIN_STAY_DAYS,
  PUBLISH_AS_HABITUAL_LABEL,
  PUBLISHER_ROLE_LABELS,
  PUBLISHER_ROLES,
  PUBLISHER_TYPE_HINT,
  PUBLISHER_TYPE_LABELS,
  PUBLISHER_TYPES,
  RENTAL_TYPE_HINT,
  RENTAL_TYPE_LABELS,
  RENTAL_TYPES,
  SEASONAL_CAUSE_OPTION_LABELS,
  SEASONAL_CAUSE_TAGS,
  SUBLET_CONSENT_LABEL,
  TEMPORAL_TOO_LONG_MESSAGE,
  type PublisherRole,
  type PublisherType,
  type RentalType,
} from "@/lib/listings/rdl";
import { hasTensionedAreas, isTensionedZone } from "@/lib/listings/tensioned-zones";
import type { SeasonalCause } from "@/lib/contracts/schema";
import { PERSONAL_DATA_HINT } from "@/lib/moderation/personal-data";
import { dateErrors, depositErrors, listingDraftSchema, liveTextErrors, publishErrors } from "@/lib/listings/schema";
import { fieldErrors } from "@/lib/validation/profile";

/** Valores del formulario tal como los escribe el usuario (texto). */
export type WizardValues = {
  title: string;
  description: string;
  city: string;
  province: string;
  neighborhood: string;
  monthlyRent: string;
  deposit: string;
  availableFrom: string;
  minStayDays: string;
  billsIncluded: string; // "" | "yes" | "no"
  furnished: string;
  sizeM2: string;
  bedrooms: string;
  bathrooms: string;
  currentFlatmates: string;
  maxBudget: string;
  zones: string; // separadas por comas
  moveInDate: string;
  /** "" = todavía no se ha elegido (se publicaría como «sin fecha de fin»). */
  rentalTerm: RentalTerm | "";
  availableUntil: string;
  addressLine: string;
  floorDoor: string;
  postalCode: string;
  rules: Partial<Record<RuleKey, string>>;
  /** RDL 29/2026: vivienda habitual o temporal (habitación o piso). */
  rentalType: RentalType | "";
  /** RDL 29/2026: particular o profesional, propietario o realquiler y causa del temporal. */
  publisherType: PublisherType | "";
  publisherRole: PublisherRole | "";
  subletConsent: boolean;
  signsInHommie: boolean;
  seasonalCause: SeasonalCause | "";
  energyConsumption: EnergyRating | "";
  energyEmissions: EnergyRating | "";
  referenceIndex: string;
  rentLimit: string;
  largeHolder: boolean;
  registryCode: string;
};

type Step = "datos" | "fotos" | "revision";

const triToBool = (v: string) => (v === "yes" ? true : v === "no" ? false : null);

/** Texto del formulario -> entrada del esquema Zod (mismo esquema que el servidor). */
export function toDraftInput(v: WizardValues) {
  return {
    title: v.title,
    description: v.description,
    city: v.city,
    province: v.province || null,
    neighborhood: v.neighborhood,
    monthlyRent: v.monthlyRent,
    deposit: v.deposit,
    availableFrom: v.availableFrom,
    minStayDays: v.minStayDays,
    billsIncluded: triToBool(v.billsIncluded),
    furnished: triToBool(v.furnished),
    sizeM2: v.sizeM2,
    bedrooms: v.bedrooms,
    bathrooms: v.bathrooms,
    currentFlatmates: v.currentFlatmates,
    maxBudget: v.maxBudget,
    zones: v.zones
      .split(",")
      .map((z) => z.trim())
      .filter(Boolean),
    moveInDate: v.moveInDate,
    rentalTerm: v.rentalTerm || "indefinite",
    availableUntil: !v.rentalTerm || v.rentalTerm === "indefinite" ? "" : v.availableUntil,
    rules: Object.fromEntries(
      Object.entries(v.rules)
        .map(([k, val]) => [k, triToBool(val ?? "")])
        .filter(([, val]) => val !== null),
    ),
    address: { addressLine: v.addressLine, floorDoor: v.floorDoor, postalCode: v.postalCode },
    rentalType: v.rentalType || null,
    publisherType: v.publisherType || null,
    publisherRole: v.publisherRole || null,
    subletConsent: v.publisherRole === "tenant" && v.subletConsent,
    signsInHommie: v.signsInHommie,
    seasonalCause: v.rentalType === "seasonal" ? v.seasonalCause || null : null,
    energyConsumption: v.energyConsumption || null,
    energyEmissions: v.energyEmissions || null,
    referenceIndex: v.referenceIndex,
    rentLimit: v.rentLimit,
    largeHolder: v.largeHolder,
    registryCode: v.registryCode,
  };
}

const photoCount = (n: number) => (n === 1 ? "1 foto" : `${n} fotos`);

const YES_NO = [
  { value: "yes", label: "Sí" },
  { value: "no", label: "No" },
];

export function ListingWizard({
  listing,
  initialValues,
  initialStep,
}: {
  listing: { id: string; kind: ListingKind; status: ListingStatus; photos: string[]; ownerId: string };
  initialValues: WizardValues;
  initialStep: Step;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const isSeeking = listing.kind === "seeking";
  const isDraft = listing.status === "draft";
  const steps: Step[] = isSeeking ? ["datos", "revision"] : ["datos", "fotos", "revision"];
  const [step, setStep] = useState<Step>(steps.includes(initialStep) ? initialStep : "datos");
  const [values, setValues] = useState(initialValues);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<{ tone: "idle" | "saving" | "saved" | "error"; text: string }>({
    tone: "idle",
    text: isDraft ? "Los cambios se guardan solos." : "",
  });
  const [pending, startTransition] = useTransition();
  const dirty = useRef(false);
  // Fotos actuales (el paso Fotos las guarda al momento): la revisión y el
  // propio paso las ven aunque se vaya y se vuelva.
  const [photos, setPhotos] = useState(listing.photos);
  // Anuncio publicado: ¿hay cambios sin guardar? (los borradores se guardan solos).
  const [unsaved, setUnsaved] = useState(false);

  const parsed = useMemo(() => listingDraftSchema.safeParse(toDraftInput(values)), [values]);
  const fieldErrs = parsed.success ? {} : fieldErrors(parsed.error);
  const missing = parsed.success ? publishErrors(listing.kind, parsed.data, { newListing: isDraft }) : {};
  // Se marcan mientras se escribe, a la vez y en su campo: requisitos
  // discriminatorios, datos personales y fechas que no encajan. El resto de lo
  // que falta para publicar se enseña en el paso Revisión.
  const live = parsed.success ? {
        ...liveTextErrors(parsed.data),
        ...dateErrors(listing.kind, parsed.data, { newListing: isDraft }),
        ...depositErrors(listing.kind, parsed.data),
      } : {};
  const errors = { ...serverErrors, ...live, ...fieldErrs };

  const set = useCallback(<K extends keyof WizardValues>(key: K, value: WizardValues[K]) => {
    dirty.current = true;
    setUnsaved(true);
    setValues((v) => ({ ...v, [key]: value }));
  }, []);

  const handleResult = useCallback((r: SaveResult) => {
    setServerErrors(r.errors ?? {});
    setSaveState(
      r.ok
        ? // Guardado del todo, o guardado salvo algún campo no válido (lo dice el mensaje).
          { tone: r.message ? "error" : "saved", text: r.message ?? "Guardado." }
        : { tone: "error", text: r.message ?? "No se ha podido guardar." },
    );
  }, []);

  // Autoguardado de borradores (con espera de 1 s tras dejar de escribir).
  useEffect(() => {
    // También con algún campo no válido: el servidor guarda lo demás y dice cuál falla.
    if (!isDraft || !dirty.current) return;
    const t = setTimeout(() => {
      setSaveState({ tone: "saving", text: "Guardando…" });
      saveListing(listing.id, toDraftInput(values)).then(handleResult);
      dirty.current = false;
    }, 1000);
    return () => clearTimeout(t);
  }, [values, isDraft, listing.id, handleResult]);

  function goTo(next: Step) {
    setStep(next);
    router.replace(`${pathname}?paso=${next}`, { scroll: false });
    window.scrollTo({ top: 0 });
  }

  function saveNow() {
    setSaveState({ tone: "saving", text: "Guardando…" });
    startTransition(async () => {
      const r = await saveListing(listing.id, toDraftInput(values));
      handleResult(r);
      if (r.ok && !r.message) {
        setUnsaved(false);
        setSaveState({ tone: "saved", text: "Cambios guardados." });
      }
    });
  }

  /** Anuncio publicado o pausado: «Guardar cambios» está en todos los pasos (auditoría, menor 15). */
  const saveChangesButton = !isDraft ? (
    <button type="button" className={buttonClass} disabled={pending || !unsaved} onClick={saveNow}>
      {pending ? "Guardando…" : unsaved ? "Guardar cambios" : "Sin cambios por guardar"}
    </button>
  ) : null;

  function publish() {
    setSaveState({ tone: "saving", text: "Publicando…" });
    startTransition(async () => {
      const r = await publishListing(listing.id, toDraftInput(values));
      if (r && !r.ok) handleResult(r);
    });
  }

  const text = (key: keyof WizardValues & string, label: string, extra: Record<string, unknown> = {}) => (
    <TextField
      id={key}
      label={label}
      value={values[key] as string}
      onChange={(e) => set(key, e.target.value as never)}
      error={errors[key]}
      {...extra}
    />
  );
  const tri = (key: "billsIncluded" | "furnished", label: string) => (
    <SelectField id={key} label={label} options={YES_NO} value={values[key]} onChange={(e) => set(key, e.target.value)} />
  );
  const knownCity = findCity(values.city);

  /** Periodo de alquiler. Al elegir "curso" se propone el fin del curso en marcha según la fecha de entrada. */
  function changeTerm(term: RentalTerm | "", startKey: "availableFrom" | "moveInDate") {
    dirty.current = true;
    setUnsaved(true);
    setValues((v) => {
      if (term !== "academic_year") return { ...v, rentalTerm: term };
      const course = academicYearFor(v[startKey]);
      // En un temporal, un curso suele ser por estudios: se propone esa causa (se puede cambiar).
      const seasonalCause = v.rentalType === "seasonal" ? v.seasonalCause || "studies" : v.seasonalCause;
      return { ...v, rentalTerm: term, [startKey]: v[startKey] || course.from, availableUntil: course.until, seasonalCause };
    });
  }
  /** Vivienda habitual o temporal. Un temporal siempre tiene fecha de fin: si no la había, se pide el periodo. */
  function changeRentalType(type: RentalType | "") {
    dirty.current = true;
    setUnsaved(true);
    setValues((v) => ({ ...v, rentalType: type, rentalTerm: type === "seasonal" && v.rentalTerm === "indefinite" ? "" : v.rentalTerm }));
  }
  const seasonal = !isSeeking && values.rentalType === "seasonal";
  const termOptions = RENTAL_TERMS.filter((t) => !seasonal || t !== "indefinite");
  const periodFields = (startKey: "availableFrom" | "moveInDate") => (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {!isSeeking ? (
          <SelectField
            id="rentalType"
            label="Tipo de alquiler"
            options={RENTAL_TYPES.map((t) => ({ value: t, label: RENTAL_TYPE_LABELS[t] }))}
            placeholder="Elige el tipo"
            value={values.rentalType}
            onChange={(e) => changeRentalType(e.target.value as RentalType | "")}
            error={errors.rentalType}
            hint={RENTAL_TYPE_HINT}
          />
        ) : null}
        <SelectField
          id="rentalTerm"
          label={isSeeking ? "¿Para cuánto tiempo?" : "Periodo de alquiler"}
          options={termOptions.map((t) => ({ value: t, label: RENTAL_TERM_LABELS[t] }))}
          placeholder="Elige el periodo"
          value={values.rentalTerm}
          onChange={(e) => changeTerm(e.target.value as RentalTerm | "", startKey)}
          error={errors.rentalTerm}
          hint={
            seasonal
              ? `De 32 días a 12 meses.${values.rentalTerm === "academic_year" ? " Un curso suele ir de septiembre a junio: ajusta las fechas si hace falta." : ""}`
              : "Hommie es solo para alquileres de más de 31 días."
          }
        />
        {hasEndDate(values.rentalTerm) ? text("availableUntil", "Hasta (último día)", { type: "date" }) : null}
        {seasonal ? (
          <SelectField
            id="seasonalCause"
            label="Causa del alquiler temporal"
            options={LISTING_SEASONAL_CAUSES.map((c) => ({ value: c, label: SEASONAL_CAUSE_OPTION_LABELS[c] }))}
            placeholder="Elige la causa"
            value={values.seasonalCause}
            onChange={(e) => set("seasonalCause", e.target.value as SeasonalCause | "")}
            error={errors.seasonalCause}
            hint="En el anuncio solo se verá el tipo de causa. No pongas detalles ni documentos."
          />
        ) : null}
      </div>
      {seasonal && errors.availableUntil === TEMPORAL_TOO_LONG_MESSAGE ? (
        <button type="button" className="text-sm font-medium text-brand underline" onClick={() => changeRentalType("habitual")}>
          {PUBLISH_AS_HABITUAL_LABEL}
        </button>
      ) : null}
    </div>
  );

  const stepIndex = steps.indexOf(step);
  const STEP_LABELS: Record<Step, string> = { datos: "Datos", fotos: "Fotos", revision: "Revisión" };

  return (
    <div className="space-y-8">
      <nav aria-label="Pasos">
        <ol className="flex flex-wrap gap-2 text-sm">
          <li className="rounded-full border border-border px-3 py-1 text-muted">1. Tipo: {KIND_LABELS[listing.kind]}</li>
          {steps.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => goTo(s)}
                aria-current={s === step ? "step" : undefined}
                className={
                  "rounded-full border px-3 py-1 " +
                  (s === step ? "border-brand bg-brand text-brand-foreground" : "border-border hover:border-brand")
                }
              >
                {i + 2}. {STEP_LABELS[s]}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <p
        role={saveState.tone === "error" ? "alert" : "status"}
        aria-live="polite"
        className={"text-sm " + (saveState.tone === "error" ? "text-red-700 dark:text-red-400" : "text-muted")}
      >
        {saveState.text}
      </p>

      {step === "datos" ? (
        <div className="space-y-8">
          <fieldset className="space-y-4">
            <legend className="text-lg font-semibold">Lo básico</legend>
            <p className="text-sm text-muted">{PERSONAL_DATA_HINT}</p>
            {text("title", "Título", {
              maxLength: 120,
              hint: isSeeking ? "Ej.: Enfermera busca habitación tranquila en Lugo" : "Ej.: Habitación exterior junto a la Muralla",
            })}
            <TextAreaField
              id="description"
              label="Descripción"
              rows={6}
              maxLength={5000}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              error={errors.description}
              hint="Mínimo 30 caracteres. Sin teléfonos, emails, datos de pago ni requisitos sobre origen, religión o similares."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {text("city", "Ciudad", { maxLength: 80, list: "known-cities", autoComplete: "off" })}
              <datalist id="known-cities">
                {KNOWN_CITY_NAMES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <SelectField
                id="province"
                label="Provincia"
                options={PROVINCES.map((p) => ({ value: p, label: p }))}
                placeholder="Elige provincia"
                value={knownCity ? knownCity.province : values.province}
                onChange={(e) => set("province", e.target.value)}
                disabled={Boolean(knownCity)}
                hint={knownCity ? `Se rellena sola: ${knownCity.name} está en la provincia de ${knownCity.province}.` : undefined}
                error={knownCity ? undefined : errors.province}
              />
            </div>
            {!isSeeking && isTensionedZone(values.city) ? (
              <TensionedZoneNotice context="listing" />
            ) : !isSeeking && hasTensionedAreas(findCity(values.city)?.province ?? values.province) ? (
              <TensionedZoneNotice context="community" />
            ) : null}
            {!isSeeking ? text("neighborhood", "Barrio o zona", { maxLength: 120, hint: "Se muestra en el anuncio. La dirección exacta, no." }) : null}
          </fieldset>

          {!isSeeking ? (
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold">Datos obligatorios por ley</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                {(["energyConsumption", "energyEmissions"] as const).map((key) => (
                  <SelectField
                    key={key}
                    id={key}
                    label={key === "energyConsumption" ? "Certificado energético: consumo" : "Certificado energético: emisiones"}
                    options={ENERGY_RATINGS.map((r) => ({ value: r, label: ENERGY_RATING_LABELS[r] }))}
                    placeholder="Elige la letra"
                    value={values[key]}
                    onChange={(e) => set(key, e.target.value as EnergyRating | "")}
                    error={errors[key]}
                  />
                ))}
              </div>
              {isTensionedZone(values.city) || hasTensionedAreas(findCity(values.city)?.province ?? values.province) ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {text("referenceIndex", "Índice de referencia del alquiler", { maxLength: 200, hint: "El que da el índice oficial para esta vivienda. Obligatorio en zona tensionada." })}
                  {text("rentLimit", "Límite de renta (€/mes)", { type: "number", inputMode: "numeric", min: 1, hint: "El máximo que se puede pedir según la ley. Obligatorio en zona tensionada." })}
                </div>
              ) : null}
              {text("registryCode", "Número de registro (opcional)", { maxLength: 60, hint: "Si tu comunidad te ha dado un número o código para esta vivienda." })}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={values.largeHolder} onChange={(e) => set("largeHolder", e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)]" />
                {LARGE_HOLDER_LABEL}
              </label>
            </fieldset>
          ) : null}

          {!isSeeking ? (
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold">Quién publica</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  id="publisherType"
                  label="Publicas como"
                  options={PUBLISHER_TYPES.map((t) => ({ value: t, label: PUBLISHER_TYPE_LABELS[t] }))}
                  placeholder="Elige una opción"
                  value={values.publisherType}
                  onChange={(e) => set("publisherType", e.target.value as PublisherType | "")}
                  error={errors.publisherType}
                  hint={PUBLISHER_TYPE_HINT}
                />
                <SelectField
                  id="publisherRole"
                  label="Tu relación con la vivienda"
                  options={PUBLISHER_ROLES.map((r) => ({ value: r, label: PUBLISHER_ROLE_LABELS[r] }))}
                  placeholder="Elige una opción"
                  value={values.publisherRole}
                  onChange={(e) => set("publisherRole", e.target.value as PublisherRole | "")}
                  error={errors.publisherRole}
                />
              </div>
              {values.publisherRole === "tenant" ? (
                <div className="space-y-1">
                  <div className="flex items-start gap-2">
                    <input
                      id="subletConsent"
                      type="checkbox"
                      checked={values.subletConsent}
                      onChange={(e) => set("subletConsent", e.target.checked)}
                      className="mt-1 size-4 accent-[var(--brand)]"
                      aria-invalid={errors.subletConsent ? true : undefined}
                      aria-describedby={errors.subletConsent ? "subletConsent-error" : "subletConsent-hint"}
                    />
                    <label htmlFor="subletConsent" className="text-sm font-medium">
                      {SUBLET_CONSENT_LABEL}
                    </label>
                  </div>
                  {errors.subletConsent ? (
                    <p id="subletConsent-error" className="text-sm text-red-700 dark:text-red-400">
                      {errors.subletConsent}
                    </p>
                  ) : (
                    <p id="subletConsent-hint" className="text-sm text-muted">
                      Obligatoria para realquilar. Guardamos que la has marcado y cuándo.
                    </p>
                  )}
                </div>
              ) : null}
              {listing.kind !== "seeking" && contractAvailability(listing.kind, (knownCity ? knownCity.province : values.province) || null).available ? (
                <div className="flex items-start gap-2">
                  <input
                    id="signsInHommie"
                    type="checkbox"
                    checked={values.signsInHommie}
                    onChange={(e) => set("signsInHommie", e.target.checked)}
                    className="mt-1 size-4 accent-[var(--brand)]"
                  />
                  <label htmlFor="signsInHommie" className="text-sm font-medium">
                    Firmaré el contrato en Hommie (tu anuncio lo dirá y saldrá al filtrar por ello)
                  </label>
                </div>
              ) : null}
            </fieldset>
          ) : null}

          {isSeeking ? (
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold">Lo que buscas</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                {text("maxBudget", "Presupuesto máximo (€/mes)", { type: "number", inputMode: "numeric", min: 50 })}
                {text("moveInDate", "Fecha de entrada", { type: "date" })}
              </div>
              {periodFields("moveInDate")}
              {text("zones", "Zonas que te interesan", { hint: "Separadas por comas. Ej.: Centro, Milagrosa" })}
            </fieldset>
          ) : (
            <>
              <fieldset className="space-y-4">
                <legend className="text-lg font-semibold">Precio y disponibilidad</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {text("monthlyRent", "Precio (€/mes)", { type: "number", inputMode: "numeric", min: 50 })}
                  {text("deposit", "Fianza (€)", { type: "number", inputMode: "numeric", min: 0 })}
                  {text("availableFrom", "Disponible desde", { type: "date" })}
                  {text("minStayDays", "Estancia mínima (días)", { type: "number", inputMode: "numeric", min: MIN_STAY_DAYS, hint: `${MIN_STAY_DAYS} días o más.` })}
                  {tri("billsIncluded", "¿Gastos incluidos?")}
                  {tri("furnished", "¿Amueblado?")}
                </div>
                {listing.kind === "room" && values.publisherRole !== "tenant" ? (
                  <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-testid="rooms-sum-notice">
                    Si alquilas el piso por habitaciones, lo que cobres entre todas no puede superar la renta del piso entero (art. 17.9 LAU). Compruébalo antes de poner el precio.
                  </p>
                ) : null}
                {periodFields("availableFrom")}
              </fieldset>
              <fieldset className="space-y-4">
                <legend className="text-lg font-semibold">La vivienda</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {text("sizeM2", "Superficie (m²)", { type: "number", inputMode: "numeric" })}
                  {text("bedrooms", "Habitaciones", { type: "number", inputMode: "numeric", min: 0 })}
                  {text("bathrooms", "Baños", { type: "number", inputMode: "numeric", min: 0 })}
                  {listing.kind === "room"
                    ? text("currentFlatmates", "Compañeros actuales", { type: "number", inputMode: "numeric", min: 0 })
                    : null}
                </div>
              </fieldset>
              <fieldset className="space-y-4">
                <legend className="text-lg font-semibold">Normas de la casa</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {RULE_KEYS.map((k) => (
                    <SelectField
                      key={k}
                      id={`rule-${k}`}
                      label={RULE_LABELS[k].question}
                      options={YES_NO}
                      value={values.rules[k] ?? ""}
                      onChange={(e) => set("rules", { ...values.rules, [k]: e.target.value })}
                    />
                  ))}
                </div>
              </fieldset>
              <fieldset className="space-y-4">
                <legend className="text-lg font-semibold">Dirección exacta (privada)</legend>
                <p className="text-sm text-muted">
                  Solo la verán las personas cuyo interés aceptes. En el anuncio público se muestra el barrio.
                </p>
                {text("addressLine", "Calle y número", { maxLength: 200, autoComplete: "street-address", error: errors["address.addressLine"] })}
                <div className="grid gap-4 sm:grid-cols-2">
                  {text("floorDoor", "Piso y puerta", { maxLength: 40, error: errors["address.floorDoor"] })}
                  {text("postalCode", "Código postal", { inputMode: "numeric", maxLength: 5, autoComplete: "postal-code", error: errors["address.postalCode"] })}
                </div>
              </fieldset>
            </>
          )}
        </div>
      ) : null}

      {step === "fotos" ? (
        <PhotoManager listingId={listing.id} ownerId={listing.ownerId} initialPhotos={photos} onChange={setPhotos} />
      ) : null}

      {step === "revision" ? (
        <section aria-labelledby="revision" className="space-y-4">
          <h2 id="revision" className="text-lg font-semibold">
            Revisión
          </h2>
          {Object.keys(missing).length || Object.keys(fieldErrs).length ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
              <p className="font-medium">Antes de {isDraft ? "publicar" : "guardar"} falta:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {Object.entries({ ...fieldErrs, ...missing }).map(([k, msg]) => (
                  <li key={k}>
                    <button type="button" className="underline" onClick={() => goTo("datos")}>
                      {msg}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">
              Todo listo.{" "}
              {isDraft ? "Al publicar, tu anuncio aparecerá en las búsquedas." : unsaved ? "Guarda para aplicar los cambios." : "No hay cambios sin guardar."}
            </p>
          )}
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Título</dt>
              <dd className="font-medium">{values.title || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Ubicación</dt>
              <dd className="font-medium">{[...new Set([values.neighborhood, knownCity?.name ?? values.city, knownCity?.province ?? values.province].filter(Boolean))].join(", ") || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Periodo</dt>
              <dd className="font-medium">
                {!isSeeking && values.rentalType ? `${RENTAL_TYPE_LABELS[values.rentalType]} · ` : ""}
                {values.rentalTerm ? (
                  <>
                    {RENTAL_TERM_LABELS[values.rentalTerm]}
                    {values.rentalTerm !== "indefinite" && values.availableUntil ? ` (hasta el ${values.availableUntil.split("-").reverse().join("/")})` : ""}
                    {seasonal && values.seasonalCause ? `. ${SEASONAL_CAUSE_TAGS[values.seasonalCause]}` : ""}
                  </>
                ) : (
                  <>
                    Sin elegir: se publicará sin fecha de fin.{" "}
                    <button type="button" className="font-normal text-brand underline" onClick={() => goTo("datos")}>
                      Elegir el periodo
                    </button>
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{isSeeking ? "Presupuesto" : "Precio"}</dt>
              <dd className="font-medium">{(isSeeking ? values.maxBudget : values.monthlyRent) ? `${isSeeking ? values.maxBudget : values.monthlyRent} €/mes` : "—"}</dd>
            </div>
            {!isSeeking ? (
              <div>
                <dt className="text-muted">Certificado energético</dt>
                <dd className="font-medium">{energyText(values.energyConsumption || null, values.energyEmissions || null) ?? "Sin elegir"}</dd>
              </div>
            ) : null}
            {!isSeeking ? (
              <div>
                <dt className="text-muted">Publicas como</dt>
                <dd className="font-medium">
                  {values.publisherType ? PUBLISHER_TYPE_LABELS[values.publisherType] : "Sin elegir"}
                  {values.publisherRole === "tenant" ? " · realquiler" : ""}
                </dd>
              </div>
            ) : null}
            {!isSeeking ? (
              <div>
                <dt className="text-muted">Fianza</dt>
                <dd className="font-medium">{values.deposit ? `${values.deposit} €` : "Sin indicar"}</dd>
              </div>
            ) : null}
            {!isSeeking ? (
              <div>
                <dt className="text-muted">Fotos</dt>
                <dd className="font-medium">
                  {photos.length ? `${photoCount(photos.length)} (la primera es la portada)` : "Sin fotos: los anuncios con fotos reciben muchas más visitas"}.{" "}
                  <button type="button" className="font-normal text-brand underline" onClick={() => goTo("fotos")}>
                    {photos.length ? "Cambiar las fotos" : "Añadir fotos"}
                  </button>
                </dd>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <dt className="text-muted">Descripción</dt>
              <dd className="font-medium whitespace-pre-line">
                {values.description.trim() ? (values.description.length > 300 ? `${values.description.slice(0, 300).trimEnd()}…` : values.description) : "—"}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-3">
            {isDraft ? (
              <button type="button" className={buttonClass} disabled={pending || Object.keys(missing).length > 0 || !parsed.success} onClick={publish}>
                {pending ? "Publicando…" : "Publicar anuncio"}
              </button>
            ) : (
              saveChangesButton
            )}
            <Link href="/mis-anuncios" className="rounded-full px-3 py-2.5 font-semibold text-brand underline">
              {isDraft ? "Seguir más tarde" : "Volver a mis anuncios"}
            </Link>
          </div>
        </section>
      ) : null}

      <div className="flex justify-between border-t border-border pt-4">
        {stepIndex > 0 ? (
          <button type="button" onClick={() => goTo(steps[stepIndex - 1])} className="rounded-full px-4 py-2 font-semibold hover:bg-brand-soft hover:text-brand">
            ← Atrás
          </button>
        ) : (
          <span />
        )}
        {stepIndex < steps.length - 1 ? (
          <div className="flex flex-wrap justify-end gap-3">
            {saveChangesButton}
            <button type="button" onClick={() => goTo(steps[stepIndex + 1])} className={buttonClass}>
              Siguiente →
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
