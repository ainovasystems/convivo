import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { pushDeviceSchema } from "@/lib/push/schema";
import { createClient } from "@/lib/supabase/server";

/**
 * Alta y baja del móvil para los avisos. La llama la app desde su navegador
 * interno, con la sesión de la web. Ver docs/APP-MOVIL.md.
 */
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  return NextResponse.json({ loggedIn: Boolean(await getCurrentUser()) }, { headers });
}

async function readDevice(request: NextRequest) {
  // Solo JSON: un formulario de otra web no puede enviar esta cabecera sin permiso (CSRF).
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const parsed = pushDeviceSchema.safeParse(await request.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

export async function POST(request: NextRequest) {
  const device = await readDevice(request);
  if (!device) return NextResponse.json({ ok: false }, { status: 400, headers });
  if (!(await getCurrentUser())) return NextResponse.json({ ok: false }, { status: 401, headers });
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_push_device", { p_token: device.token, p_platform: device.platform });
  return NextResponse.json({ ok: !error }, { status: error ? 500 : 200, headers });
}

export async function DELETE(request: NextRequest) {
  const device = await readDevice(request);
  if (!device) return NextResponse.json({ ok: false }, { status: 400, headers });
  const supabase = await createClient();
  const { error } = await supabase.rpc("unregister_push_device", { p_token: device.token });
  return NextResponse.json({ ok: !error }, { status: error ? 500 : 200, headers });
}
