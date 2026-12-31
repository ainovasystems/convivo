import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { PROVINCES } from "@/lib/listings/options";
import { communityOf, depositSentences, PROVINCES_BY_REGION, REGIONS } from "@/lib/regions";

describe("comunidades", () => {
  it("las 19 comunidades y todas las provincias, una sola vez", () => {
    expect(REGIONS).toHaveLength(19);
    const all = Object.values(PROVINCES_BY_REGION).flat();
    expect([...all].sort()).toEqual([...PROVINCES].sort());
  });

  it("coincide con private.community_of de la base de datos", () => {
    const sql = readFileSync("supabase/migrations/20270106000100_billing.sql", "utf8");
    const body = sql.slice(sql.indexOf("function private.community_of"), sql.indexOf("$$;", sql.indexOf("function private.community_of")));
    const fromSql = new Map<string, string>();
    for (const [, one, many, code] of body.matchAll(/p_province (?:= ('[^']+')|in \(([^)]+)\)) then '(ES-..)'/g)) {
      for (const p of (one ?? many).split(",")) fromSql.set(p.trim().slice(1, -1), code);
    }
    expect(fromSql.size).toBe(PROVINCES.length);
    for (const p of PROVINCES) expect(communityOf(p)).toBe(fromSql.get(p));
  });

  it("solo afirma lo confirmado", () => {
    expect(depositSentences("Barcelona").join(" ")).toContain("INCASÒL");
    expect(depositSentences("Sevilla").join(" ")).toContain("no es obligatorio");
    expect(depositSentences(null).join(" ")).toContain("Consúltalo allí");
  });
});

describe("zona en la búsqueda", () => {
  it("filtra por las provincias de la comunidad y «es» la quita", async () => {
    const { filterChips, parseFilters, serializeFilters } = await import("@/lib/listings/filters");
    const f = parseFilters({ zona: "ES-GA", tipo: "room" });
    expect(f.zona).toBe("ES-GA");
    expect(filterChips(f).find((c) => c.key === "zona")).toEqual({ key: "zona", label: "Galicia", removeHref: "/anuncios?tipo=room&zona=es" });
    expect(parseFilters({ zona: "ES-GA", ciudad: "Madrid" }).zona).toBeUndefined();
    expect(serializeFilters(parseFilters({ zona: "es" }))).toBe("?zona=es");
    expect(parseFilters({ zona: "XX" }).zona).toBeUndefined();
  });
});
