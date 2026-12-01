import { describe, expect, it } from "vitest";

/** Arreglos de la auditoría 4A: pantallas y textos (hallazgos menores, numeración del informe). */

import { initialsOf } from "@/components/profile/avatar";
import { CONTRACT_MONEY_MAX, contractTermsSchema } from "@/lib/contracts/schema";
import { shouldSendOnEnter } from "@/lib/conversations/keys";
import { photosAddedText, skippedPhotosText } from "@/lib/images/photo-texts";
import { DISCRIMINATION_MESSAGE, findDiscriminatoryFragments } from "@/lib/listings/discrimination";
import { filterChips, invertedPriceRange, parseFilters } from "@/lib/listings/filters";
import { homeCityLinks } from "@/lib/listings/home-cities";
import { dateErrors, listingDraftSchema, liveTextErrors, publishErrors } from "@/lib/listings/schema";
import { PERSONAL_DATA_PREFIX, PRIVATE_TEXT_HINT, SENSITIVE_DATA_NOTICES } from "@/lib/moderation/personal-data";
import { criterionHint } from "@/lib/reviews/targets";

describe("menor 2 · iniciales del avatar", () => {
  it("solo toman letras", () => {
    expect(initialsOf("[AUDITORÍA] Casera")).toBe("AC");
    expect(initialsOf("Ana López")).toBe("AL");
    expect(initialsOf("¡Íñigo!")).toBe("Í");
    expect(initialsOf("ñandú ébano")).toBe("ÑÉ");
    expect(initialsOf("123 ***")).toBe("?");
    expect(initialsOf("")).toBe("?");
  });
});

describe("menores 5 y 6 · búsqueda", () => {
  it("precio mínimo mayor que el máximo: no se filtra, no hay chip y se detecta para avisar", () => {
    const params = { precio_min: "500", precio_max: "100" };
    const f = parseFilters(params);
    expect(f.precio_min).toBeUndefined();
    expect(f.precio_max).toBeUndefined();
    expect(filterChips(f).some((c) => c.key === "precio")).toBe(false);
    expect(invertedPriceRange(params)).toEqual({ min: 500, max: 100 });
    expect(invertedPriceRange({ precio_min: "100", precio_max: "500" })).toBeNull();
    expect(parseFilters({ precio_min: "100", precio_max: "500" })).toMatchObject({ precio_min: 100, precio_max: 500 });
  });

  it("ciudad y provincia iguales en mayúsculas distintas dan un solo chip con el nombre oficial", () => {
    const f = parseFilters({ ciudad: "lugo", provincia: "Lugo" });
    expect(f.ciudad).toBe("Lugo");
    const chips = filterChips(f);
    expect(chips.map((c) => c.label)).toEqual(["Lugo"]);
    expect(chips[0].removeHref).toBe("/anuncios");
  });

  it("una ciudad de otra provincia lleva la provincia en el mismo chip; una desconocida, dos chips", () => {
    expect(filterChips(parseFilters({ ciudad: "santiago de compostela", provincia: "A Coruña" })).map((c) => c.label)).toEqual([
      "Santiago de Compostela (A Coruña)",
    ]);
    expect(filterChips(parseFilters({ ciudad: "Pueblo inventado", provincia: "Lugo" })).map((c) => c.label)).toEqual(["Pueblo inventado", "Lugo"]);
  });
});

describe("menor 7 · ciudades de la portada", () => {
  it("solo salen las que tienen anuncios, con el enlace adecuado", () => {
    const links = homeCityLinks(["Madrid", "Barcelona", "Lugo", "Valencia", "Sevilla"], {
      Lugo: { room: 3 },
      Madrid: { flat: 1 },
      Sevilla: { seeking: 2 },
    });
    expect(links).toEqual([
      { name: "Madrid", href: "/pisos/madrid" },
      { name: "Lugo", href: "/habitaciones/lugo" },
      { name: "Sevilla", href: "/anuncios?ciudad=Sevilla" },
    ]);
    expect(homeCityLinks(["Lugo"], {})).toEqual([]);
  });
});

describe("menores 9 a 12 · avisos del asistente", () => {
  const base = {
    title: "Habitación luminosa en el centro",
    description: "Habitación exterior con escritorio y armario, a cinco minutos de la universidad.",
    city: "Lugo",
    monthlyRent: 320,
    availableFrom: "2099-09-01",
  };

  it("datos personales y discriminación se ven a la vez en el mismo campo", () => {
    const d = listingDraftSchema.parse({ ...base, description: `${base.description} Solo españoles. Llama al 600 123 456.` });
    const live = liveTextErrors(d).description;
    expect(live).toContain(DISCRIMINATION_MESSAGE);
    expect(live).toContain(PERSONAL_DATA_PREFIX);
    const publish = publishErrors("room", d).description;
    expect(publish).toContain(DISCRIMINATION_MESSAGE);
    expect(publish).toContain(PERSONAL_DATA_PREFIX);
  });

  it("el aviso de discriminación cita lo escrito, con ñ y tildes", () => {
    expect(findDiscriminatoryFragments("Piso tranquilo. ¡SÓLO   Españoles!")).toEqual(["SÓLO   Españoles"]);
    const d = listingDraftSchema.parse({ ...base, description: `${base.description} Solo españoles.` });
    expect(publishErrors("room", d).description).toContain("«Solo españoles»");
    expect(publishErrors("room", d).description).not.toContain("espanoles");
  });

  it("«Disponible desde» en el pasado no vale en un anuncio nuevo, sí en uno ya publicado", () => {
    const d = listingDraftSchema.parse({ ...base, availableFrom: "2026-01-15" });
    const today = "2026-11-23";
    expect(dateErrors("room", d, { newListing: true, today }).availableFrom).toMatch(/no puede ser una fecha pasada/);
    expect(dateErrors("room", d, { newListing: false, today })).toEqual({});
    expect(publishErrors("room", d, { newListing: true, today }).availableFrom).toBeDefined();
    expect(dateErrors("room", listingDraftSchema.parse({ ...base, availableFrom: today }), { newListing: true, today })).toEqual({});
  });

  it("fin anterior a la entrada: el aviso va en su campo y dice qué fecha es", () => {
    const room = listingDraftSchema.parse({ ...base, rentalTerm: "fixed", availableUntil: "2099-08-01" });
    expect(dateErrors("room", room).availableUntil).toBe("«Hasta (último día)» tiene que ser posterior a «Disponible desde».");
    const seeking = listingDraftSchema.parse({ ...base, maxBudget: 300, zones: ["Centro"], moveInDate: "2099-09-01", rentalTerm: "fixed", availableUntil: "2099-08-01" });
    expect(dateErrors("seeking", seeking).availableUntil).toBe("«Hasta (último día)» tiene que ser posterior a «Fecha de entrada».");
  });
});

describe("menor 14 · textos de las fotos", () => {
  it("plural correcto y aviso de las que no caben", () => {
    expect(photosAddedText(1)).toBe("1 foto añadida.");
    expect(photosAddedText(3)).toBe("3 fotos añadidas.");
    expect(skippedPhotosText(0, 8)).toBe("");
    expect(skippedPhotosText(1, 8)).toBe("Se ha quedado fuera 1 foto: el máximo es 8.");
    expect(skippedPhotosText(4, 6)).toBe("Se han quedado fuera 4 fotos: el máximo es 6.");
  });
});

describe("menor 19 · máximo de los importes del contrato", () => {
  // Desde el RDL 29/2026 la fianza es fija (una mensualidad); el importe libre es la garantía adicional.
  it("el mensaje dice el máximo, no «escribe un número»", () => {
    const terms = {
      landlord_name: "Ana Casera López",
      tenant_name: "Bruno Inquilino Pérez",
      address: "Rúa da Raíña 12, 2º B, 27001 Lugo",
      monthly_rent: 320,
      additional_guarantee: 99999,
      payment_day: 5,
      start_date: "2027-09-01",
    };
    const r = contractTermsSchema.safeParse(terms);
    expect(r.success).toBe(false);
    const msg = r.error!.issues.find((i) => i.path[0] === "additional_guarantee")!.message;
    expect(msg).toBe("Garantía adicional: máximo 20.000 €");
    expect(CONTRACT_MONEY_MAX).toBe(20000);
    expect(contractTermsSchema.safeParse({ ...terms, additional_guarantee: "abc" }).error!.issues[0].message).toBe("Garantía adicional: escribe un número");
  });
});

describe("menor 27 · textos", () => {
  it("el aviso de datos sensibles dice la consecuencia cierta en cada sitio", () => {
    expect(SENSITIVE_DATA_NOTICES.review).toContain("la reseña puede ocultarse");
    expect(SENSITIVE_DATA_NOTICES.response).toContain("la respuesta puede retirarse");
    expect(SENSITIVE_DATA_NOTICES.profile).toContain("puede retirarse de tu perfil");
    for (const ctx of ["response", "profile"] as const) expect(SENSITIVE_DATA_NOTICES[ctx]).not.toContain("reseña");
  });

  it("la pista de «Limpieza» es una sola pregunta, distinta para el inmueble y para un compañero", () => {
    expect(criterionHint("tenant_to_listing", "cleanliness")).toBe("¿Estaba limpio como en el anuncio?");
    expect(criterionHint("flatmate_to_flatmate", "cleanliness")).toBe("¿Mantiene limpios los espacios comunes?");
    for (const r of ["tenant_to_listing", "flatmate_to_flatmate"] as const) expect(criterionHint(r, "cleanliness")).not.toContain("/");
  });

  it("pista visible en los textos libres del contrato", () => {
    expect(PRIVATE_TEXT_HINT).toBe("No pongas teléfonos, IBAN ni datos personales de terceros.");
  });
});

describe("chat · Enter", () => {
  const key = (over: Partial<Parameters<typeof shouldSendOnEnter>[0]> = {}) => ({ key: "Enter", shiftKey: false, ctrlKey: false, metaKey: false, ...over });
  it("en escritorio, Enter envía y Mayús + Enter salta de línea", () => {
    expect(shouldSendOnEnter(key(), true)).toBe(true);
    expect(shouldSendOnEnter(key({ shiftKey: true }), true)).toBe(false);
  });
  it("en el móvil, Enter salta de línea; Ctrl/Cmd + Enter envía siempre", () => {
    expect(shouldSendOnEnter(key(), false)).toBe(false);
    expect(shouldSendOnEnter(key({ ctrlKey: true }), false)).toBe(true);
    expect(shouldSendOnEnter(key({ metaKey: true }), false)).toBe(true);
  });
  it("no envía mientras se compone un carácter ni con otras teclas", () => {
    expect(shouldSendOnEnter(key({ nativeEvent: { isComposing: true } }), true)).toBe(false);
    expect(shouldSendOnEnter(key({ key: "a" }), true)).toBe(false);
  });
});
