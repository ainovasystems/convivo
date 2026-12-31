import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Las acciones del servidor no se ejecutan en estas pruebas.
vi.mock("@/app/contratos/[id]/fianza/actions", () => ({
  recordDeposit: vi.fn(),
  declareKeys: vi.fn(),
  confirmKeys: vi.fn(),
  markReturned: vi.fn(),
  respondReturn: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { DepositSection } from "@/components/contracts/deposit-section";
import type { DepositView } from "@/lib/contracts/deposit-queries";
import { EMPTY_DEPOSIT, madridToday, type DepositRow } from "@/lib/contracts/deposit-tracking";

const day = (n: number) => madridToday(new Date(Date.now() + n * 86_400_000));
const view = (row: Partial<DepositRow> = {}, extra: Partial<DepositView> = {}): DepositView => ({
  row: { ...EMPTY_DEPOSIT, ...row },
  tracked: true,
  events: [],
  receiptUrl: null,
  canDeclareKeys: true,
  settlement: null,
  exitLocked: false,
  ...extra,
});
const render = (v: DepositView, o: { landlord: boolean; kind?: string; galicia?: boolean; deposit?: number }) =>
  renderToStaticMarkup(
    createElement(DepositSection, {
      contractId: "11111111-1111-4111-8111-111111111111",
      deposit: o.deposit ?? 320,
      view: v,
      isLandlord: o.landlord,
      contractKind: o.kind ?? "room_habitual",
      isGalicia: o.galicia ?? true,
      otherName: "Bruno",
    }),
  );

describe("apartado «Fianza»", () => {
  it("sin fianza no hay seguimiento", () => {
    const html = render(view(), { landlord: true, deposit: 0 });
    expect(html).toContain("no tiene fianza");
    expect(html).not.toContain("Anotar el depósito");
  });

  it("el casero anota el depósito; en Galicia ve los avisos del IGVS según el tipo, sin importes; el inquilino solo espera", () => {
    const room = render(view(), { landlord: true });
    expect(room).toContain("Pendiente de depositar");
    expect(room).toContain("Anotar el depósito");
    expect(room).toContain("La fianza de una habitación también se deposita en el IGVS");
    expect(room).toContain("guarda captura o justificante del intento");
    expect(room).not.toMatch(/en el plazo de un mes para depositar|plazo para depositar/);
    expect(room).toContain("Hommie no cobra");
    expect(room).toContain("pendiente de revisión legal");

    const seasonalRoom = render(view(), { landlord: true, kind: "room_seasonal" });
    expect(seasonalRoom).toContain("el importe a depositar puede no coincidir con la fianza del contrato");
    expect(seasonalRoom).toContain("Trámite en el IGVS");
    expect(seasonalRoom).toContain("La fianza de una habitación también se deposita en el IGVS");

    const flat = render(view(), { landlord: true, kind: "flat_habitual" });
    expect(flat).toContain("una mensualidad de fianza");
    expect(flat).not.toContain("puede no coincidir");

    const outside = render(view(), { landlord: true, kind: "flat_habitual", galicia: false });
    expect(outside).toContain("Si tu comunidad lo exige");
    expect(outside).not.toContain("IGVS");

    const tenant = render(view(), { landlord: false });
    expect(tenant).not.toContain("Anotar el depósito");
  });

  it("las dos partes ven estado, fecha y número; solo el casero ve el enlace al resguardo", () => {
    const row = { status: "deposited" as const, deposited_on: "2027-01-15", receipt_number: "RES-77", has_receipt: true, deposit_recorded_at: "2027-01-15T10:00:00Z" };
    const v = view(row, { receiptUrl: "https://example.test/firmado" });
    const landlord = render(v, { landlord: true });
    const tenant = render(v, { landlord: false });
    for (const html of [landlord, tenant]) {
      expect(html).toContain("RES-77");
      expect(html).toContain("15 de enero de 2027");
      expect(html).toContain("Depositada");
    }
    expect(landlord).toContain("Ver mi resguardo");
    expect(tenant).not.toContain("example.test/firmado");
    expect(tenant).not.toContain("Ver mi resguardo");
  });

  it("el inquilino declara las llaves solo con la estancia terminada; el casero las confirma", () => {
    expect(render(view({}, { canDeclareKeys: false }), { landlord: false })).toContain("cuando la estancia haya terminado");
    expect(render(view(), { landlord: false })).toContain("Declarar la entrega de llaves");
    const declared = { keys_declared_on: day(-2), keys_declared_at: new Date().toISOString() };
    const landlord = render(view(declared), { landlord: true });
    expect(landlord).toContain("Confirmar la entrega de llaves");
    expect(landlord).toContain("Declarada por el inquilino, sin confirmar");
    expect(landlord).toContain("recordatorios");
    expect(render(view(declared), { landlord: false })).not.toContain("Confirmar la entrega de llaves");
  });

  it("Hommie nunca da la fecha de llaves por confirmada: ni a los 7 días ni a los 60", () => {
    for (const ago of [8, 60]) {
      const declared = { keys_declared_on: day(-ago), keys_declared_at: day(-ago) + "T10:00:00Z" };
      for (const landlord of [true, false]) {
        const html = render(view(declared), { landlord });
        expect(html).toContain("Declarada por el inquilino, sin confirmar");
        expect(html).toContain("Hommie no da esta fecha por confirmada");
        expect(html).not.toMatch(/se dará por confirmada|se da por confirmada|dada por confirmada|Dada por confirmada/);
        expect(html).not.toContain("7 días");
      }
    }
  });

  it("fecha sin confirmar pasado un mes: el inquilino puede preparar el paquete y la página avisa de que no está confirmada", () => {
    const declared = { keys_declared_on: day(-45), keys_declared_at: day(-45) + "T10:00:00Z" };
    const tenant = render(view(declared), { landlord: false });
    expect(tenant).toContain("Preparar el paquete de pruebas");
    expect(tenant).toContain("el casero no ha confirmado esa fecha");
    expect(render(view(declared), { landlord: true })).not.toContain("Preparar el paquete de pruebas");
    // Antes del mes, no.
    const recent = { keys_declared_on: day(-10), keys_declared_at: day(-10) + "T10:00:00Z" };
    expect(render(view(recent), { landlord: false })).not.toContain("Preparar el paquete de pruebas");
  });

  it("auditoría I6: declarada hoy una fecha antigua, el casero la ve pendiente de confirmar y aún no hay paquete ni «no la ha confirmado»", () => {
    const justDeclared = { keys_declared_on: day(-45), keys_declared_at: new Date().toISOString() };
    for (const landlord of [true, false]) {
      const html = render(view(justDeclared), { landlord });
      expect(html).toContain("Pendiente de confirmar");
      // Al casero (o casera) se le habla en segunda persona (auditoría 4A, menor 23).
      expect(html).toContain(landlord ? "Pendiente de que confirmes la fecha de llaves" : "Pendiente de que el casero confirme la fecha de llaves");
      expect(html).not.toMatch(/no la ha confirmado|el casero no ha confirmado|no la has confirmado|No has confirmado/);
      expect(html).not.toContain("Preparar el paquete de pruebas");
      expect(html).not.toMatch(/se dará por confirmada|se da por confirmada/);
    }
    expect(render(view(justDeclared), { landlord: true })).toContain("Confirmar la entrega de llaves");
    // A los 7 días de registrarla (y pasado el mes desde la fecha declarada) ya sí.
    const weekAgo = { keys_declared_on: day(-45), keys_declared_at: new Date(Date.now() - 7 * 86_400_000 - 60_000).toISOString() };
    expect(render(view(weekAgo), { landlord: false })).toContain("Preparar el paquete de pruebas");
    const landlordView = render(view(weekAgo), { landlord: true });
    expect(landlordView).toContain("y no la has confirmado");
    expect(landlordView).not.toMatch(/el casero no/);
    expect(render(view(weekAgo), { landlord: false })).toContain("el casero no la ha confirmado");
  });

  it("liquidación de salida: se ofrece al casero con el inventario de salida bloqueado; el inquilino solo espera", () => {
    expect(render(view({}, { exitLocked: false }), { landlord: true })).toContain("Se abre cuando los dos hayáis confirmado el inventario de salida");
    const landlord = render(view({}, { exitLocked: true }), { landlord: true });
    expect(landlord).toContain("Abrir la liquidación");
    expect(landlord).toContain("no media");
    expect(render(view({}, { exitLocked: true }), { landlord: false })).toContain("todavía no ha abierto la liquidación");
    const open = { id: "s", status: "disputed" as const, locked_at: null, landlord_confirmed_at: null, tenant_confirmed_at: null, deposit_amount: 320 };
    expect(render(view({}, { exitLocked: true, settlement: open }), { landlord: false })).toContain("Con discrepancias");
  });

  it("la devolución muestra el importe indicado por el casero (informativo)", () => {
    const row = {
      keys_declared_on: day(-20),
      keys_declared_at: day(-20) + "T10:00:00Z",
      keys_confirmed_at: day(-15) + "T10:00:00Z",
      keys_confirmation: "landlord" as const,
      return_due_on: day(10),
      return_marked_on: day(-1),
      return_marked_at: new Date().toISOString(),
      returned_amount: 270.5,
    };
    expect(render(view(row), { landlord: false })).toContain("importe indicado");
  });

  it("con las llaves confirmadas corre el reloj visible para las dos partes", () => {
    const row = {
      keys_declared_on: day(-25),
      keys_declared_at: new Date().toISOString(),
      keys_confirmed_at: new Date().toISOString(),
      keys_confirmation: "landlord" as const,
      return_due_on: day(5),
    };
    for (const landlord of [true, false]) {
      const html = render(view(row), { landlord });
      expect(html).toContain("Quedan 5 días");
      expect(html).toContain("art. 36.4 LAU");
      expect(html).toContain(landlord ? "Confirmada por ti" : "Confirmada por el casero");
      expect(html).not.toContain("Preparar el paquete de pruebas");
    }
  });

  it("vencido y sin devolver: el paquete de pruebas es solo del inquilino", () => {
    const row = {
      keys_declared_on: day(-60),
      keys_declared_at: day(-60) + "T10:00:00Z",
      keys_confirmed_at: day(-55) + "T10:00:00Z",
      keys_confirmation: "landlord" as const,
      return_due_on: day(-3),
    };
    const tenant = render(view(row), { landlord: false });
    expect(tenant).toContain("Preparar el paquete de pruebas");
    expect(tenant).toContain("no hace");
    expect(tenant).toContain("hace 3 días");
    expect(render(view(row), { landlord: true })).not.toContain("Preparar el paquete de pruebas");
    expect(render(view(row), { landlord: true })).toContain("Marcar como devuelta");
  });

  it("devolución marcada: el inquilino confirma o dice que no; devuelta queda cerrada", () => {
    const base = {
      keys_declared_on: day(-20),
      keys_declared_at: day(-20) + "T10:00:00Z",
      keys_confirmed_at: day(-15) + "T10:00:00Z",
      keys_confirmation: "landlord" as const,
      return_due_on: day(10),
      return_marked_on: day(-1),
      return_marked_at: new Date().toISOString(),
    };
    const tenant = render(view(base), { landlord: false });
    expect(tenant).toContain("He recibido la fianza");
    expect(tenant).toContain("No la he recibido");
    expect(render(view(base), { landlord: true })).not.toContain("He recibido la fianza");

    const done = render(view({ ...base, status: "returned", return_response: "confirmed", return_response_at: new Date().toISOString() }), { landlord: false });
    expect(done).toContain("Devuelta");
    expect(done).toContain("ya no se puede cambiar");
    expect(done).not.toContain("He recibido la fianza");
  });
});
