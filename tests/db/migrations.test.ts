import { describe, expect, it } from "vitest";

import { createTestDb } from "./helpers";

describe("migraciones", () => {
  it("se aplican sobre un Postgres limpio", async () => {
    const db = await createTestDb();
    const { rows } = await db.query<{ tablename: string; rowsecurity: boolean }>(
      `select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([
      "account_suspensions",
      "admin_users",
      "auth_attempts",
      "billing_cards",
      "billing_consents",
      "billing_customers",
      "billing_plans",
      "billing_prices",
      "billing_regions",
      "blocks",
      "contract_cosigners",
      "contract_deposit_events",
      "contract_deposits",
      "contract_end_notices",
      "contract_fees",
      "contract_inventories",
      "contract_parties",
      "contract_settlements",
      "contract_timestamps",
      "contracts",
      "conversation_reads",
      "interests",
      "inventory_items",
      "legal_notices",
      "listing_addresses",
      "listing_archives",
      "listing_flags",
      "listings",
      "messages",
      "moderation_log",
      "move_out_records",
      "notifications",
      "profiles",
      "push_devices",
      "reports",
      "review_responses",
      "review_window_notices",
      "reviews",
      "saved_search_matches",
      "saved_searches",
      "settlement_items",
      "signature_codes",
      "signature_evidence",
      "stay_participants",
      "stays",
      "substitution_requests",
      "terms_acceptances",
      "user_signals",
    ]);
    // RLS activada en TODAS las tablas públicas.
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
  });
});
