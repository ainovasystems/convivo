import { describe, expect, it } from "vitest";

import {
  BLOCK_CONFIRM_TEXT,
  CHAT_REPORT_REASONS,
  chatReportSchema,
  CONVERSATION_CLOSED_TEXT,
  DECLINE_CONFIRM_TEXT,
  DECLINE_HINT,
  DECLINED_GUEST_TEXT,
} from "@/lib/conversations/schema";
import { reviewHiddenEmail } from "@/lib/email/templates";
import { REVIEW_HIDDEN_TEXT } from "@/lib/reviews/labels";
import { REPORT_REASONS } from "@/lib/reviews/schema";
import { isStayOverdue, LATE_REVIEW_DAYS, pastDates, pastDatesNotice, REGISTERED_LATE_LABEL } from "@/lib/stays/past-dates";

const TODAY = "2026-11-24";
const ID = "3f0e6f4e-8d0b-4c56-9f0e-2b1c3d4e5f60";

describe("fechas pasadas en estancias y contratos (dudas 2 y 3)", () => {
  it("distingue lo que empieza hoy o después, lo ya empezado y lo que ya pasó entero", () => {
    expect(pastDates("2026-11-24", null, TODAY)).toBe("none");
    expect(pastDates("2026-12-01", "2027-06-30", TODAY)).toBe("none");
    expect(pastDates("2026-11-23", null, TODAY)).toBe("started");
    expect(pastDates("2026-09-01", "2027-06-30", TODAY)).toBe("started");
    expect(pastDates("2026-09-01", "2026-11-24", TODAY)).toBe("started");
    expect(pastDates("2026-08-01", "2026-10-31", TODAY)).toBe("finished");
  });

  it("no avisa con fechas vacías o a medio escribir", () => {
    expect(pastDates("", "", TODAY)).toBe("none");
    expect(pastDates(null, undefined, TODAY)).toBe("none");
    expect(pastDates("2026-1", "", TODAY)).toBe("none");
    expect(pastDatesNotice("stay", "none")).toBeNull();
  });

  it("el aviso dice la etiqueta y los 7 días, y es más fuerte si todo el periodo ya pasó", () => {
    for (const what of ["stay", "contract"] as const) {
      const started = pastDatesNotice(what, "started")!;
      const finished = pastDatesNotice(what, "finished")!;
      expect(started.strong).toBe(false);
      expect(finished.strong).toBe(true);
      for (const n of [started, finished]) {
        expect(n.text).toContain(`«${REGISTERED_LATE_LABEL}»`);
        expect(n.text).toContain(`${LATE_REVIEW_DAYS} días`);
        expect(n.text).toContain("no el mismo día");
      }
      expect(finished.title).toMatch(/todas las fechas en el pasado/);
      expect(finished.text).toMatch(/solo si de verdad ocurrió así/);
    }
    expect(pastDatesNotice("contract", "started")!.title).toMatch(/^Este contrato/);
    expect(pastDatesNotice("stay", "started")!.title).toMatch(/^Esta estancia/);
    expect(REGISTERED_LATE_LABEL).toBe("Registrada a posteriori");
    expect(LATE_REVIEW_DAYS).toBe(7);
  });
});

describe("estancias que ya llegaron a su fecha de fin (menor 18)", () => {
  it("solo las activas con la fecha de fin ya pasada", () => {
    expect(isStayOverdue({ status: "active", end_date: "2026-11-23" }, TODAY)).toBe(true);
    expect(isStayOverdue({ status: "active", end_date: "2026-11-24" }, TODAY)).toBe(false);
    expect(isStayOverdue({ status: "active", end_date: null }, TODAY)).toBe(false);
    expect(isStayOverdue({ status: "ended", end_date: "2026-10-01" }, TODAY)).toBe(false);
    expect(isStayOverdue({ status: "proposed", end_date: "2026-10-01" }, TODAY)).toBe(false);
  });
});

describe("denunciar y bloquear en el chat (menor 17)", () => {
  it("la denuncia exige motivo de la lista y una explicación", () => {
    const ok = chatReportSchema.safeParse({ interestId: ID, reason: "fraud", details: "Me pide un Bizum antes de ver el piso." });
    expect(ok.success).toBe(true);
    expect(chatReportSchema.safeParse({ interestId: ID, reason: "fraud", details: "corto" }).success).toBe(false);
    expect(chatReportSchema.safeParse({ interestId: ID, reason: undefined, details: "Me pide un Bizum antes de ver el piso." }).success).toBe(false);
    // La solicitud de retirada de una reseña no se puede colar como motivo.
    expect(chatReportSchema.safeParse({ interestId: ID, reason: "author_withdrawal", details: "Me pide un Bizum antes de ver el piso." }).success).toBe(false);
    expect(Object.keys(CHAT_REPORT_REASONS)).toContain("fraud");
  });

  it("los motivos del chat son valores del mismo tipo de denuncia interna", () => {
    const dbReasons = ["spam", "fraud", "offensive", "discrimination", "personal_data", "false_information", "other"];
    for (const key of Object.keys(CHAT_REPORT_REASONS)) expect(dbReasons).toContain(key);
    for (const key of Object.keys(REPORT_REASONS)) expect(dbReasons).toContain(key);
  });

  it("bloquear avisa de lo que pasa y de que se puede deshacer; el texto de «cerrada» no menciona bloqueos", () => {
    expect(BLOCK_CONFIRM_TEXT).toMatch(/No se le avisa/);
    expect(BLOCK_CONFIRM_TEXT).toMatch(/Mi cuenta/);
    expect(CONVERSATION_CLOSED_TEXT).not.toMatch(/bloque/i);
  });
});

describe("rechazo definitivo (duda 1)", () => {
  it("antes de rechazar se dice «No podrás deshacerlo», y a quien es rechazado, que ya no puede escribir", () => {
    expect(DECLINE_CONFIRM_TEXT).toContain("No podrás deshacerlo");
    expect(DECLINE_HINT).toMatch(/no podrás deshacerlo/i);
    expect(DECLINED_GUEST_TEXT).toMatch(/Ya no puedes escribir sobre este anuncio/);
    expect(DECLINED_GUEST_TEXT).toMatch(/otros anuncios/);
  });
});

describe("ocultación cautelar: email al autor (duda 5)", () => {
  const email = reviewHiddenEmail({
    name: "Bruno <b>",
    subjectName: "Ana Casera",
    url: "https://hommie.es/mis-resenas",
    termsUrl: "https://hommie.es/terminos",
  });

  it("explica el motivo, qué pasa ahora y cómo responder", () => {
    expect(email.subject).toMatch(/oculta/);
    expect(email.text).toMatch(/Motivo: .*datos personales/);
    expect(email.text).toMatch(/Cómo responder: .*responde a este email/);
    expect(email.text).toMatch(/canal de reclamaciones/);
    expect(email.text).toContain("https://hommie.es/terminos");
    expect(email.text).toMatch(/volverá a verse/);
    expect(email.html).toContain("Bruno &lt;b&gt;");
  });

  it("no dice quién avisó", () => {
    expect(email.text).toMatch(/alguien ha avisado/);
    expect(email.text).not.toMatch(/Ana Casera (ha|te ha) (denunciado|avisado)/);
    expect(REVIEW_HIDDEN_TEXT).toMatch(/Alguien ha avisado/);
    expect(REVIEW_HIDDEN_TEXT).toMatch(/solo la ves tú/);
  });
});
