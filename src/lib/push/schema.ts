import { z } from "zod";

export const pushDeviceSchema = z.object({
  token: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/),
  platform: z.enum(["ios", "android"]),
});

/** Lo que envía el webhook de base de datos de Supabase al crear una fila. */
export const pushWebhookSchema = z.discriminatedUnion("table", [
  z.object({
    type: z.literal("INSERT"),
    table: z.literal("notifications"),
    record: z.object({ id: z.uuid(), user_id: z.uuid(), title: z.string(), body: z.string().nullable() }),
  }),
  z.object({
    type: z.literal("INSERT"),
    table: z.literal("messages"),
    record: z.object({ interest_id: z.uuid(), sender_id: z.uuid() }),
  }),
]);

export type PushWebhook = z.infer<typeof pushWebhookSchema>;
