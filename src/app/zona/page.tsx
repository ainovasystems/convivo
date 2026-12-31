import type { Metadata } from "next";
import { cookies } from "next/headers";

import { RegionPicker } from "@/components/regions/region-picker";
import { REGION_COOKIE } from "@/lib/regions";

export const metadata: Metadata = { title: "Elige tu zona", robots: { index: false, follow: true } };

export default async function RegionPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <RegionPicker current={(await cookies()).get(REGION_COOKIE)?.value} />
    </div>
  );
}
