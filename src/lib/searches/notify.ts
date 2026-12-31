import "server-only";

import { searchAlertEmail } from "@/lib/email/templates";
import { emailUser } from "@/lib/email/notify";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Envía los emails de alertas pendientes (uno por persona). Se llama al publicar
 * o reactivar un anuncio y en la tarea diaria. Nunca lanza: publicar no depende
 * de ello.
 */
export async function runSearchAlertEmails(): Promise<number> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.secretkey) return 0;
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("saved_search_matches")
      .select("search_id, listing_id, user_id, saved_searches!inner(email), listings!inner(title, status)")
      .eq("notified", true)
      .is("emailed_at", null)
      .eq("listings.status", "active")
      .limit(200);
    if (error) throw error;
    const byUser = new Map<string, NonNullable<typeof data>>();
    for (const m of data ?? []) byUser.set(m.user_id, [...(byUser.get(m.user_id) ?? []), m]);
    const site = await getSiteUrl();
    let sent = 0;
    for (const [userId, matches] of byUser) {
      // Se marca antes de enviar: mejor perder un email que repetirlo.
      for (const m of matches) {
        const { error: e } = await admin
          .from("saved_search_matches")
          .update({ emailed_at: new Date().toISOString() })
          .eq("search_id", m.search_id)
          .eq("listing_id", m.listing_id);
        if (e) throw e;
      }
      const wanted = matches.filter((m) => m.saved_searches.email);
      if (!wanted.length) continue;
      await emailUser(userId, () =>
        searchAlertEmail({
          listings: wanted.map((m) => ({ title: m.listings.title ?? "Anuncio", url: `${site}/anuncios/${m.listing_id}` })),
          manageUrl: `${site}/mis-alertas`,
        }),
      );
      sent++;
    }
    return sent;
  } catch (error) {
    console.error("[alertas]", error);
    return 0;
  }
}
