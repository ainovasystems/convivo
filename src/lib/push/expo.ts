/** Envío de avisos al móvil a través del servicio de Expo. */

export type PushMessage = { to: string; title: string; body?: string; data: { url: string } };

/** Envía y devuelve los identificadores que ya no existen (app desinstalada). */
export async function sendExpoPush(messages: PushMessage[], fetcher: typeof fetch = fetch): Promise<string[]> {
  if (!messages.length) return [];
  const token = process.env.EXPO_ACCESS_TOKEN;
  const response = await fetcher("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(messages),
  });
  if (!response.ok) throw new Error(`Expo respondió ${response.status}`);
  const result = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
  return messages.filter((_, i) => result.data?.[i]?.details?.error === "DeviceNotRegistered").map((m) => m.to);
}
