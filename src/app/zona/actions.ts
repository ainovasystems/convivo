"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { isRegionCode, REGION_COOKIE } from "@/lib/regions";

/** Guarda la zona elegida («es» = toda España) y lleva a sus anuncios. */
export async function chooseRegion(formData: FormData) {
  const value = String(formData.get("zona") ?? "");
  const zona = isRegionCode(value) ? value : "es";
  (await cookies()).set(REGION_COOKIE, zona, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(`/anuncios?zona=${zona}`);
}
