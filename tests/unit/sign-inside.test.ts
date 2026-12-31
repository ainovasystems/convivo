import { describe, expect, it } from "vitest";

import { mentionsContactOrBank } from "@/lib/conversations/sign-inside";

describe("aviso de firmar dentro", () => {
  it("salta con un teléfono o una cuenta bancaria", () => {
    expect(mentionsContactOrBank(["Hola", "llámame al 612 34 56 78"])).toBe(true);
    expect(mentionsContactOrBank(["ES91 2100 0418 4502 0005 1332"])).toBe(true);
  });
  it("no salta con un precio ni una fecha", () => {
    expect(mentionsContactOrBank(["Son 320 € al mes desde el 1/09/2027"])).toBe(false);
  });
});
