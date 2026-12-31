import { describe, expect, it } from "vitest";

import { buildTimestampRequest, signedContractHash } from "@/lib/contracts/timestamp";

describe("sello de tiempo", () => {
  it("la petición es un TimeStampReq DER con la huella", () => {
    const hash = "ab".repeat(32);
    const hex = Buffer.from(buildTimestampRequest(hash)).toString("hex");
    expect(hex).toBe(`30390201013031300d060960864801650304020105000420${hash}0101ff`);
  });

  it("la huella sellada cambia si cambia una fecha de firma", () => {
    const h = "0".repeat(64);
    expect(signedContractHash(h, "2027-01-01", "2027-01-02")).not.toBe(signedContractHash(h, "2027-01-01", "2027-01-03"));
  });
});
