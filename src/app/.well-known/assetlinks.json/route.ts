import { NextResponse } from "next/server";

/** Para que los enlaces de Hommie abran la app en Android. Sin la huella de la firma, 404. */
export const dynamic = "force-dynamic";

export function GET() {
  // Admite varias huellas separadas por comas (firma de Google Play y de pruebas).
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((f) => f.trim()).filter(Boolean);
  if (!fingerprints.length) return new NextResponse(null, { status: 404 });
  return NextResponse.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "es.hommie.app", sha256_cert_fingerprints: fingerprints },
    },
  ]);
}
