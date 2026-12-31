import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { sendExpoPush } from "@/lib/push/expo";
import { pushWebhookSchema, type PushWebhook } from "@/lib/push/schema";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * La llama Supabase (Database Webhook) al crear un aviso o un mensaje, y manda el
 * aviso al móvil. Protegida con PUSH_WEBHOOK_SECRET. Usa service_role: hay que
 * saber los móviles de la otra persona. Nunca lleva el texto de un mensaje.
 */
export const dynamic = "force-dynamic";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: NextRequest) {
  const secret = process.env.PUSH_WEBHOOK_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const parsed = pushWebhookSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  const supabase = createAdminClient();
  const notice = await buildNotice(supabase, parsed.data);
  if (!notice) return NextResponse.json({ ok: true, sent: 0 });

  const { data: devices, error } = await supabase.from("push_devices").select("token").eq("user_id", notice.userId);
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  const gone = await sendExpoPush(
    devices.map(({ token }) => ({ to: token, title: notice.title, body: notice.body, data: { url: notice.url } })),
  );
  if (gone.length) await supabase.from("push_devices").delete().in("token", gone);
  return NextResponse.json({ ok: true, sent: devices.length - gone.length });
}

async function buildNotice(supabase: ReturnType<typeof createAdminClient>, event: PushWebhook) {
  if (event.table === "notifications") {
    const { id, user_id, title, body } = event.record;
    return { userId: user_id, title, body: body ?? undefined, url: `/avisos/${id}` };
  }
  const { interest_id, sender_id } = event.record;
  const { data: interest } = await supabase
    .from("interests")
    .select("from_user, listing:listings!inner(owner_id)")
    .eq("id", interest_id)
    .maybeSingle();
  if (!interest) return null;
  const listing = Array.isArray(interest.listing) ? interest.listing[0] : interest.listing;
  const userId = sender_id === interest.from_user ? listing.owner_id : interest.from_user;
  return { userId, title: "Tienes un mensaje nuevo", body: undefined, url: `/mensajes/${interest_id}` };
}
