export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      account_suspensions: {
        Row: {
          id: string;
          lift_note: string | null;
          lifted_at: string | null;
          lifted_by: string | null;
          reason: string;
          suspended_at: string;
          suspended_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          lift_note?: string | null;
          lifted_at?: string | null;
          lifted_by?: string | null;
          reason: string;
          suspended_at?: string;
          suspended_by?: string | null;
          user_id: string;
        };
        Update: {
          id?: string;
          lift_note?: string | null;
          lifted_at?: string | null;
          lifted_by?: string | null;
          reason?: string;
          suspended_at?: string;
          suspended_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "account_suspensions_lifted_by_fkey";
            columns: ["lifted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_suspensions_suspended_by_fkey";
            columns: ["suspended_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_suspensions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_users: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      auth_attempts: {
        Row: {
          created_at: string;
          email_hash: string;
          id: number;
          ip_hash: string;
          kind: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email_hash: string;
          id?: never;
          ip_hash: string;
          kind: string;
        };
        Update: {
          created_at?: string;
          email_hash?: string;
          id?: never;
          ip_hash?: string;
          kind?: string;
        };
        Relationships: [];
      };
      billing_cards: {
        Row: {
          brand: string | null;
          customer_ref: string;
          last4: string | null;
          payment_method_ref: string;
          saved_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand?: string | null;
          customer_ref: string;
          last4?: string | null;
          payment_method_ref: string;
          saved_at?: string;
          user_id: string;
        };
        Update: {
          brand?: string | null;
          customer_ref?: string;
          last4?: string | null;
          payment_method_ref?: string;
          saved_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_cards_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_consents: {
        Row: {
          accepted_at: string;
          amount_cents: number;
          contract_id: string | null;
          id: string;
          kind: string;
          listing_id: string | null;
          text_version: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          amount_cents: number;
          contract_id?: string | null;
          id?: string;
          kind: string;
          listing_id?: string | null;
          text_version: string;
          user_id: string;
        };
        Update: {
          accepted_at?: string;
          amount_cents?: number;
          contract_id?: string | null;
          id?: string;
          kind?: string;
          listing_id?: string | null;
          text_version?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_consents_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_consents_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_consents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_customers: {
        Row: {
          created_at: string;
          customer_ref: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customer_ref: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          customer_ref?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_customers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_plans: {
        Row: {
          dwelling_key: string;
          ends_at: string;
          id: string;
          listing_id: string | null;
          paid_cents: number | null;
          payment_ref: string | null;
          refund_cents: number | null;
          refunded_at: string | null;
          starts_at: string;
          user_id: string;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          dwelling_key: string;
          ends_at: string;
          id?: string;
          listing_id?: string | null;
          paid_cents?: number | null;
          payment_ref?: string | null;
          refund_cents?: number | null;
          refunded_at?: string | null;
          starts_at?: string;
          user_id: string;
          withdrawn_at?: string | null;
        };
        Update: {
          dwelling_key?: string;
          ends_at?: string;
          id?: string;
          listing_id?: string | null;
          paid_cents?: number | null;
          payment_ref?: string | null;
          refund_cents?: number | null;
          refunded_at?: string | null;
          starts_at?: string;
          user_id?: string;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "billing_plans_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_plans_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      billing_prices: {
        Row: {
          flat_cents: number;
          id: boolean;
          plan_cents: number;
          room_cents: number;
        };
        ComputedFields: never;
        Insert: {
          flat_cents?: number;
          id?: boolean;
          plan_cents?: number;
          room_cents?: number;
        };
        Update: {
          flat_cents?: number;
          id?: boolean;
          plan_cents?: number;
          room_cents?: number;
        };
        Relationships: [];
      };
      billing_regions: {
        Row: {
          charging_active: boolean;
          code: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          charging_active?: boolean;
          code: string;
          name: string;
        };
        Update: {
          charging_active?: boolean;
          code?: string;
          name?: string;
        };
        Relationships: [];
      };
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_cosigners: {
        Row: {
          address: string | null;
          contract_id: string;
          created_at: string;
          email: string | null;
          full_name: string | null;
          id_number: string | null;
          id_type: string;
          signed_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          contract_id: string;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id_number?: string | null;
          id_type?: string;
          signed_at?: string | null;
          user_id: string;
        };
        Update: {
          address?: string | null;
          contract_id?: string;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id_number?: string | null;
          id_type?: string;
          signed_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_cosigners_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_cosigners_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_deposit_events: {
        Row: {
          actor_id: string | null;
          contract_id: string;
          created_at: string;
          data: NonNullable<Json>;
          id: number;
          kind: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          contract_id: string;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: never;
          kind: string;
        };
        Update: {
          actor_id?: string | null;
          contract_id?: string;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: never;
          kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_deposit_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_deposit_events_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_deposits: {
        Row: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          contract_id: string;
          created_at?: string;
          deposit_recorded_at?: string | null;
          deposited_on?: string | null;
          has_receipt?: never;
          keys_confirmation?: string | null;
          keys_confirmed_at?: string | null;
          keys_declared_at?: string | null;
          keys_declared_on?: string | null;
          receipt_number?: string | null;
          receipt_path?: string | null;
          return_due_on?: string | null;
          return_marked_at?: string | null;
          return_marked_on?: string | null;
          return_response?: string | null;
          return_response_at?: string | null;
          returned_amount?: number | null;
          status?: Database["public"]["Enums"]["deposit_status"];
          updated_at?: string;
        };
        Update: {
          contract_id?: string;
          created_at?: string;
          deposit_recorded_at?: string | null;
          deposited_on?: string | null;
          has_receipt?: never;
          keys_confirmation?: string | null;
          keys_confirmed_at?: string | null;
          keys_declared_at?: string | null;
          keys_declared_on?: string | null;
          receipt_number?: string | null;
          receipt_path?: string | null;
          return_due_on?: string | null;
          return_marked_at?: string | null;
          return_marked_on?: string | null;
          return_response?: string | null;
          return_response_at?: string | null;
          returned_amount?: number | null;
          status?: Database["public"]["Enums"]["deposit_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_deposits_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_end_notices: {
        Row: {
          contract_id: string;
          sent_at: string;
        };
        ComputedFields: never;
        Insert: {
          contract_id: string;
          sent_at?: string;
        };
        Update: {
          contract_id?: string;
          sent_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_end_notices_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_fees: {
        Row: {
          amount_cents: number;
          attempts: number;
          charge_on: string | null;
          charged_at: string | null;
          community: string | null;
          contract_id: string;
          created_at: string;
          dwelling_key: string | null;
          landlord_id: string;
          no_entry_confirmed_at: string | null;
          no_entry_reported_at: string | null;
          payment_ref: string | null;
          status: string;
          would_pay: boolean | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          attempts?: number;
          charge_on?: string | null;
          charged_at?: string | null;
          community?: string | null;
          contract_id: string;
          created_at?: string;
          dwelling_key?: string | null;
          landlord_id: string;
          no_entry_confirmed_at?: string | null;
          no_entry_reported_at?: string | null;
          payment_ref?: string | null;
          status: string;
          would_pay?: boolean | null;
        };
        Update: {
          amount_cents?: number;
          attempts?: number;
          charge_on?: string | null;
          charged_at?: string | null;
          community?: string | null;
          contract_id?: string;
          created_at?: string;
          dwelling_key?: string | null;
          landlord_id?: string;
          no_entry_confirmed_at?: string | null;
          no_entry_reported_at?: string | null;
          payment_ref?: string | null;
          status?: string;
          would_pay?: boolean | null;
        };
        Relationships: [
          {
            foreignKeyName: "contract_fees_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_fees_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_inventories: {
        Row: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          revision: number;
          stage: Database["public"]["Enums"]["inventory_stage"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          contract_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          landlord_confirmed_at?: string | null;
          locked_at?: string | null;
          revision?: number;
          stage: Database["public"]["Enums"]["inventory_stage"];
          tenant_confirmed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          contract_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          landlord_confirmed_at?: string | null;
          locked_at?: string | null;
          revision?: number;
          stage?: Database["public"]["Enums"]["inventory_stage"];
          tenant_confirmed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_inventories_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_inventories_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_parties: {
        Row: {
          address: string;
          contract_id: string;
          email: string;
          id_number: string;
          id_type: string;
          role: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          contract_id: string;
          email: string;
          id_number: string;
          id_type?: string;
          role: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          address?: string;
          contract_id?: string;
          email?: string;
          id_number?: string;
          id_type?: string;
          role?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_parties_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_parties_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_settlements: {
        Row: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          responded_at: string | null;
          sent_at: string | null;
          sent_hash: string | null;
          status: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          contract_id: string;
          created_at?: string;
          created_by?: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash?: string | null;
          id?: string;
          landlord_confirmed_at?: string | null;
          locked_at?: string | null;
          responded_at?: string | null;
          sent_at?: string | null;
          sent_hash?: string | null;
          status?: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          contract_id?: string;
          created_at?: string;
          created_by?: string | null;
          deposit_amount?: number;
          exit_inventory_id?: string;
          final_hash?: string | null;
          id?: string;
          landlord_confirmed_at?: string | null;
          locked_at?: string | null;
          responded_at?: string | null;
          sent_at?: string | null;
          sent_hash?: string | null;
          status?: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_settlements_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_settlements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contract_settlements_exit_inventory_id_fkey";
            columns: ["exit_inventory_id"];
            isOneToOne: false;
            referencedRelation: "contract_inventories";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_timestamps: {
        Row: {
          contract_id: string;
          created_at: string;
          stamped_hash: string;
          token: string;
          tsa_url: string;
        };
        ComputedFields: never;
        Insert: {
          contract_id: string;
          created_at?: string;
          stamped_hash: string;
          token: string;
          tsa_url: string;
        };
        Update: {
          contract_id?: string;
          created_at?: string;
          stamped_hash?: string;
          token?: string;
          tsa_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_timestamps_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      contracts: {
        Row: {
          cancelled_at: string | null;
          cancelled_by: string | null;
          cause_proof_confirmed_at: string | null;
          created_at: string;
          document_hash: string | null;
          document_text: string | null;
          id: string;
          interest_id: string | null;
          kind: Database["public"]["Enums"]["contract_kind"];
          landlord_id: string;
          landlord_signature: string | null;
          landlord_signed_at: string | null;
          landlord_signed_name: string | null;
          listing_id: string | null;
          personal_data_deleted_at: string | null;
          sent_at: string | null;
          signed_at: string | null;
          status: Database["public"]["Enums"]["contract_status"];
          stay_id: string | null;
          template_version: string;
          tenant_id: string;
          tenant_signature: string | null;
          tenant_signed_at: string | null;
          tenant_signed_name: string | null;
          terms: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cause_proof_confirmed_at?: string | null;
          created_at?: string;
          document_hash?: string | null;
          document_text?: string | null;
          id?: string;
          interest_id?: string | null;
          kind: Database["public"]["Enums"]["contract_kind"];
          landlord_id: string;
          landlord_signature?: string | null;
          landlord_signed_at?: string | null;
          landlord_signed_name?: string | null;
          listing_id?: string | null;
          personal_data_deleted_at?: string | null;
          sent_at?: string | null;
          signed_at?: string | null;
          status?: Database["public"]["Enums"]["contract_status"];
          stay_id?: string | null;
          template_version: string;
          tenant_id: string;
          tenant_signature?: string | null;
          tenant_signed_at?: string | null;
          tenant_signed_name?: string | null;
          terms?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cause_proof_confirmed_at?: string | null;
          created_at?: string;
          document_hash?: string | null;
          document_text?: string | null;
          id?: string;
          interest_id?: string | null;
          kind?: Database["public"]["Enums"]["contract_kind"];
          landlord_id?: string;
          landlord_signature?: string | null;
          landlord_signed_at?: string | null;
          landlord_signed_name?: string | null;
          listing_id?: string | null;
          personal_data_deleted_at?: string | null;
          sent_at?: string | null;
          signed_at?: string | null;
          status?: Database["public"]["Enums"]["contract_status"];
          stay_id?: string | null;
          template_version?: string;
          tenant_id?: string;
          tenant_signature?: string | null;
          tenant_signed_at?: string | null;
          tenant_signed_name?: string | null;
          terms?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contracts_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_interest_id_fkey";
            columns: ["interest_id"];
            isOneToOne: false;
            referencedRelation: "interests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_stay_id_fkey";
            columns: ["stay_id"];
            isOneToOne: false;
            referencedRelation: "stays";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_reads: {
        Row: {
          interest_id: string;
          last_read_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          interest_id: string;
          last_read_at?: string;
          user_id: string;
        };
        Update: {
          interest_id?: string;
          last_read_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_reads_interest_id_fkey";
            columns: ["interest_id"];
            isOneToOne: false;
            referencedRelation: "interests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_reads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      interests: {
        Row: {
          created_at: string;
          decided_at: string | null;
          from_user: string;
          id: string;
          listing_id: string;
          message: string;
          status: Database["public"]["Enums"]["interest_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          from_user: string;
          id?: string;
          listing_id: string;
          message: string;
          status?: Database["public"]["Enums"]["interest_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          from_user?: string;
          id?: string;
          listing_id?: string;
          message?: string;
          status?: Database["public"]["Enums"]["interest_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "interests_from_user_fkey";
            columns: ["from_user"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interests_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_items: {
        Row: {
          area: string;
          condition: Database["public"]["Enums"]["item_condition"];
          created_at: string;
          created_by: string | null;
          id: string;
          inventory_id: string;
          name: string;
          notes: string;
          photos: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          area: string;
          condition: Database["public"]["Enums"]["item_condition"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          inventory_id: string;
          name: string;
          notes?: string;
          photos?: string[];
          updated_at?: string;
        };
        Update: {
          area?: string;
          condition?: Database["public"]["Enums"]["item_condition"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          inventory_id?: string;
          name?: string;
          notes?: string;
          photos?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_items_inventory_id_fkey";
            columns: ["inventory_id"];
            isOneToOne: false;
            referencedRelation: "contract_inventories";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_notices: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          due_at: string;
          explanation: string;
          good_faith: boolean;
          id: string;
          notifier_email: string;
          notifier_name: string;
          notifier_user_id: string | null;
          reason: string;
          reference: string;
          status: string;
          target_id: string | null;
          target_type: string;
          target_url: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          due_at?: string;
          explanation: string;
          good_faith: boolean;
          id?: string;
          notifier_email: string;
          notifier_name: string;
          notifier_user_id?: string | null;
          reason: string;
          reference?: string;
          status?: string;
          target_id?: string | null;
          target_type: string;
          target_url: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          due_at?: string;
          explanation?: string;
          good_faith?: boolean;
          id?: string;
          notifier_email?: string;
          notifier_name?: string;
          notifier_user_id?: string | null;
          reason?: string;
          reference?: string;
          status?: string;
          target_id?: string | null;
          target_type?: string;
          target_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "legal_notices_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "legal_notices_notifier_user_id_fkey";
            columns: ["notifier_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_addresses: {
        Row: {
          address_line: string;
          created_at: string;
          floor_door: string | null;
          listing_id: string;
          postal_code: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_line: string;
          created_at?: string;
          floor_door?: string | null;
          listing_id: string;
          postal_code?: string | null;
          updated_at?: string;
        };
        Update: {
          address_line?: string;
          created_at?: string;
          floor_door?: string | null;
          listing_id?: string;
          postal_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listing_addresses_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: true;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_archives: {
        Row: {
          archived_at: string;
          listing_id: string;
          owner_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string;
          listing_id: string;
          owner_id: string;
        };
        Update: {
          archived_at?: string;
          listing_id?: string;
          owner_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listing_archives_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: true;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "listing_archives_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_flags: {
        Row: {
          created_at: string;
          details: string;
          id: string;
          listing_id: string;
          reason: string;
          resolution_note: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details: string;
          id?: string;
          listing_id: string;
          reason: string;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Update: {
          created_at?: string;
          details?: string;
          id?: string;
          listing_id?: string;
          reason?: string;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listing_flags_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "listing_flags_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listings: {
        Row: {
          available_from: string | null;
          available_until: string | null;
          bathrooms: number | null;
          bedrooms: number | null;
          bills_included: boolean | null;
          city: string | null;
          created_at: string;
          current_flatmates: number | null;
          deposit: number | null;
          description: string;
          energy_consumption: string | null;
          energy_emissions: string | null;
          furnished: boolean | null;
          id: string;
          kind: Database["public"]["Enums"]["listing_kind"];
          large_holder: boolean;
          max_budget: number | null;
          min_stay_days: number | null;
          min_stay_months: number | null;
          monthly_rent: number | null;
          move_in_date: string | null;
          neighborhood: string | null;
          owner_id: string;
          photos: string[];
          province: string | null;
          published_at: string | null;
          publisher_role: string | null;
          publisher_type: string | null;
          reference_index: string | null;
          registry_code: string | null;
          rent_limit: number | null;
          rental_term: Database["public"]["Enums"]["rental_term"];
          rental_type: string | null;
          rules: NonNullable<Json>;
          rules_deadline: string | null;
          seasonal_cause: string | null;
          signs_in_hommie: boolean;
          size_m2: number | null;
          status: Database["public"]["Enums"]["listing_status"];
          sublet_consent_at: string | null;
          title: string;
          updated_at: string;
          zones: string[];
        };
        ComputedFields: never;
        Insert: {
          available_from?: string | null;
          available_until?: string | null;
          bathrooms?: number | null;
          bedrooms?: number | null;
          bills_included?: boolean | null;
          city?: string | null;
          created_at?: string;
          current_flatmates?: number | null;
          deposit?: number | null;
          description?: string;
          energy_consumption?: string | null;
          energy_emissions?: string | null;
          furnished?: boolean | null;
          id?: string;
          kind: Database["public"]["Enums"]["listing_kind"];
          large_holder?: boolean;
          max_budget?: number | null;
          min_stay_days?: number | null;
          min_stay_months?: number | null;
          monthly_rent?: number | null;
          move_in_date?: string | null;
          neighborhood?: string | null;
          owner_id: string;
          photos?: string[];
          province?: string | null;
          published_at?: string | null;
          publisher_role?: string | null;
          publisher_type?: string | null;
          reference_index?: string | null;
          registry_code?: string | null;
          rent_limit?: number | null;
          rental_term?: Database["public"]["Enums"]["rental_term"];
          rental_type?: string | null;
          rules?: NonNullable<Json>;
          rules_deadline?: string | null;
          seasonal_cause?: string | null;
          signs_in_hommie?: boolean;
          size_m2?: number | null;
          status?: Database["public"]["Enums"]["listing_status"];
          sublet_consent_at?: string | null;
          title?: string;
          updated_at?: string;
          zones?: string[];
        };
        Update: {
          available_from?: string | null;
          available_until?: string | null;
          bathrooms?: number | null;
          bedrooms?: number | null;
          bills_included?: boolean | null;
          city?: string | null;
          created_at?: string;
          current_flatmates?: number | null;
          deposit?: number | null;
          description?: string;
          energy_consumption?: string | null;
          energy_emissions?: string | null;
          furnished?: boolean | null;
          id?: string;
          kind?: Database["public"]["Enums"]["listing_kind"];
          large_holder?: boolean;
          max_budget?: number | null;
          min_stay_days?: number | null;
          min_stay_months?: number | null;
          monthly_rent?: number | null;
          move_in_date?: string | null;
          neighborhood?: string | null;
          owner_id?: string;
          photos?: string[];
          province?: string | null;
          published_at?: string | null;
          publisher_role?: string | null;
          publisher_type?: string | null;
          reference_index?: string | null;
          registry_code?: string | null;
          rent_limit?: number | null;
          rental_term?: Database["public"]["Enums"]["rental_term"];
          rental_type?: string | null;
          rules?: NonNullable<Json>;
          rules_deadline?: string | null;
          seasonal_cause?: string | null;
          signs_in_hommie?: boolean;
          size_m2?: number | null;
          status?: Database["public"]["Enums"]["listing_status"];
          sublet_consent_at?: string | null;
          title?: string;
          updated_at?: string;
          zones?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "listings_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          interest_id: string;
          sender_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          interest_id: string;
          sender_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          interest_id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_interest_id_fkey";
            columns: ["interest_id"];
            isOneToOne: false;
            referencedRelation: "interests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: number;
          note: string | null;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          note?: string | null;
          target_id: string;
          target_type: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          note?: string | null;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      move_out_records: {
        Row: {
          contract_id: string;
          document_hash: string;
          document_text: string;
          dwelling_state: string;
          keys_on: string;
          landlord_signed_at: string | null;
          landlord_signed_name: string | null;
          tenant_signed_at: string | null;
          tenant_signed_name: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          contract_id: string;
          document_hash: string;
          document_text: string;
          dwelling_state: string;
          keys_on: string;
          landlord_signed_at?: string | null;
          landlord_signed_name?: string | null;
          tenant_signed_at?: string | null;
          tenant_signed_name?: string | null;
          updated_at?: string;
        };
        Update: {
          contract_id?: string;
          document_hash?: string;
          document_text?: string;
          dwelling_state?: string;
          keys_on?: string;
          landlord_signed_at?: string | null;
          landlord_signed_name?: string | null;
          tenant_signed_at?: string | null;
          tenant_signed_name?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "move_out_records_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          kind: string;
          read_at: string | null;
          resolved_at: string | null;
          title: string;
          url: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          read_at?: string | null;
          resolved_at?: string | null;
          title: string;
          url?: string | null;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          read_at?: string | null;
          resolved_at?: string | null;
          title?: string;
          url?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          bio: string | null;
          birth_year: number | null;
          city: string | null;
          created_at: string;
          deleted_at: string | null;
          display_name: string;
          email_verified: boolean;
          habits: NonNullable<Json>;
          id: string;
          languages: string[];
          occupation: string | null;
          phone_verified: boolean;
          restored_from: string | null;
          roles: Database["public"]["Enums"]["user_role"][];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          bio?: string | null;
          birth_year?: number | null;
          city?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          display_name: string;
          email_verified?: boolean;
          habits?: NonNullable<Json>;
          id: string;
          languages?: string[];
          occupation?: string | null;
          phone_verified?: boolean;
          restored_from?: string | null;
          roles?: Database["public"]["Enums"]["user_role"][];
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          bio?: string | null;
          birth_year?: number | null;
          city?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          display_name?: string;
          email_verified?: boolean;
          habits?: NonNullable<Json>;
          id?: string;
          languages?: string[];
          occupation?: string | null;
          phone_verified?: boolean;
          restored_from?: string | null;
          roles?: Database["public"]["Enums"]["user_role"][];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_restored_from_fkey";
            columns: ["restored_from"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      push_devices: {
        Row: {
          platform: string;
          token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          platform: string;
          token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          platform?: string;
          token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: Database["public"]["Enums"]["report_reason"];
          reporter_id: string;
          resolution_note: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          status: Database["public"]["Enums"]["report_status"];
          target_listing_id: string | null;
          target_message_id: string | null;
          target_review_id: string | null;
          target_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: Database["public"]["Enums"]["report_reason"];
          reporter_id: string;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: Database["public"]["Enums"]["report_status"];
          target_listing_id?: string | null;
          target_message_id?: string | null;
          target_review_id?: string | null;
          target_user_id?: string | null;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: Database["public"]["Enums"]["report_reason"];
          reporter_id?: string;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: Database["public"]["Enums"]["report_status"];
          target_listing_id?: string | null;
          target_message_id?: string | null;
          target_review_id?: string | null;
          target_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_target_listing_id_fkey";
            columns: ["target_listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_target_message_id_fkey";
            columns: ["target_message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_target_review_id_fkey";
            columns: ["target_review_id"];
            isOneToOne: false;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_target_user_id_fkey";
            columns: ["target_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      review_responses: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          review_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          review_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          review_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_responses_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_responses_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: true;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      review_window_notices: {
        Row: {
          kind: string;
          opens_at: string;
          sent_at: string;
          stay_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          kind: string;
          opens_at: string;
          sent_at?: string;
          stay_id: string;
          user_id: string;
        };
        Update: {
          kind?: string;
          opens_at?: string;
          sent_at?: string;
          stay_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_window_notices_stay_id_fkey";
            columns: ["stay_id"];
            isOneToOne: false;
            referencedRelation: "stays";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_window_notices_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          author_id: string;
          body: string | null;
          created_at: string;
          criteria: Json | null;
          deleted_at: string | null;
          deleted_by: string | null;
          deletion_reason: string | null;
          id: string;
          published_at: string;
          rating: number | null;
          registered_late: boolean;
          relationship: Database["public"]["Enums"]["review_relationship"];
          stay_id: string;
          subject_listing_id: string | null;
          subject_type: Database["public"]["Enums"]["review_subject_type"];
          subject_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body?: string | null;
          created_at?: string;
          criteria?: Json | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deletion_reason?: string | null;
          id?: string;
          published_at: string;
          rating?: number | null;
          registered_late?: boolean;
          relationship: Database["public"]["Enums"]["review_relationship"];
          stay_id: string;
          subject_listing_id?: string | null;
          subject_type: Database["public"]["Enums"]["review_subject_type"];
          subject_user_id?: string | null;
        };
        Update: {
          author_id?: string;
          body?: string | null;
          created_at?: string;
          criteria?: Json | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deletion_reason?: string | null;
          id?: string;
          published_at?: string;
          rating?: number | null;
          registered_late?: boolean;
          relationship?: Database["public"]["Enums"]["review_relationship"];
          stay_id?: string;
          subject_listing_id?: string | null;
          subject_type?: Database["public"]["Enums"]["review_subject_type"];
          subject_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_stay_id_fkey";
            columns: ["stay_id"];
            isOneToOne: false;
            referencedRelation: "stays";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_subject_listing_id_fkey";
            columns: ["subject_listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_subject_user_id_fkey";
            columns: ["subject_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_search_matches: {
        Row: {
          created_at: string;
          emailed_at: string | null;
          listing_id: string;
          notified: boolean;
          search_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          emailed_at?: string | null;
          listing_id: string;
          notified?: boolean;
          search_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          emailed_at?: string | null;
          listing_id?: string;
          notified?: boolean;
          search_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saved_search_matches_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_search_matches_search_id_fkey";
            columns: ["search_id"];
            isOneToOne: false;
            referencedRelation: "saved_searches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_search_matches_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_searches: {
        Row: {
          created_at: string;
          email: boolean;
          filters: NonNullable<Json>;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: boolean;
          filters: NonNullable<Json>;
          id?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          email?: boolean;
          filters?: NonNullable<Json>;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saved_searches_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      settlement_items: {
        Row: {
          amount: number;
          concept: string;
          created_at: string;
          id: string;
          inventory_item_id: string | null;
          responded_at: string | null;
          settlement_id: string;
          sort_order: number;
          tenant_comment: string | null;
          tenant_response: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          concept: string;
          created_at?: string;
          id?: string;
          inventory_item_id?: string | null;
          responded_at?: string | null;
          settlement_id: string;
          sort_order?: number;
          tenant_comment?: string | null;
          tenant_response?: string | null;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          concept?: string;
          created_at?: string;
          id?: string;
          inventory_item_id?: string | null;
          responded_at?: string | null;
          settlement_id?: string;
          sort_order?: number;
          tenant_comment?: string | null;
          tenant_response?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "settlement_items_inventory_item_id_fkey";
            columns: ["inventory_item_id"];
            isOneToOne: false;
            referencedRelation: "inventory_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settlement_items_settlement_id_fkey";
            columns: ["settlement_id"];
            isOneToOne: false;
            referencedRelation: "contract_settlements";
            referencedColumns: ["id"];
          },
        ];
      };
      signature_codes: {
        Row: {
          attempts: number;
          code_hash: string;
          contract_id: string;
          document_hash: string;
          email: string;
          id: string;
          ip_hash: string | null;
          sent_at: string;
          ua_hash: string | null;
          user_id: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          contract_id: string;
          document_hash: string;
          email: string;
          id?: string;
          ip_hash?: string | null;
          sent_at?: string;
          ua_hash?: string | null;
          user_id: string;
          verified_at?: string | null;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          contract_id?: string;
          document_hash?: string;
          email?: string;
          id?: string;
          ip_hash?: string | null;
          sent_at?: string;
          ua_hash?: string | null;
          user_id?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "signature_codes_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "signature_codes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      signature_evidence: {
        Row: {
          code_sent_at: string | null;
          code_verified_at: string | null;
          contract_id: string;
          document_hash: string;
          email: string | null;
          ip_hash: string | null;
          role: string;
          signed_at: string;
          ua_hash: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_sent_at?: string | null;
          code_verified_at?: string | null;
          contract_id: string;
          document_hash: string;
          email?: string | null;
          ip_hash?: string | null;
          role: string;
          signed_at: string;
          ua_hash?: string | null;
          user_id: string;
        };
        Update: {
          code_sent_at?: string | null;
          code_verified_at?: string | null;
          contract_id?: string;
          document_hash?: string;
          email?: string | null;
          ip_hash?: string | null;
          role?: string;
          signed_at?: string;
          ua_hash?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "signature_evidence_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "signature_evidence_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stay_participants: {
        Row: {
          added_by: string | null;
          confirmed_at: string | null;
          created_at: string;
          stay_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          confirmed_at?: string | null;
          created_at?: string;
          stay_id: string;
          user_id: string;
        };
        Update: {
          added_by?: string | null;
          confirmed_at?: string | null;
          created_at?: string;
          stay_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stay_participants_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stay_participants_stay_id_fkey";
            columns: ["stay_id"];
            isOneToOne: false;
            referencedRelation: "stays";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stay_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stays: {
        Row: {
          activated_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          end_date: string | null;
          ended_at: string | null;
          guest_confirmed_at: string | null;
          guest_id: string;
          host_confirmed_at: string | null;
          host_id: string;
          id: string;
          interest_id: string | null;
          is_retroactive: boolean;
          listing_id: string;
          proposed_by: string | null;
          registered_late: boolean;
          start_date: string;
          status: Database["public"]["Enums"]["stay_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          end_date?: string | null;
          ended_at?: string | null;
          guest_confirmed_at?: string | null;
          guest_id: string;
          host_confirmed_at?: string | null;
          host_id: string;
          id?: string;
          interest_id?: string | null;
          is_retroactive?: boolean;
          listing_id: string;
          proposed_by?: string | null;
          registered_late?: boolean;
          start_date: string;
          status?: Database["public"]["Enums"]["stay_status"];
          updated_at?: string;
        };
        Update: {
          activated_at?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          end_date?: string | null;
          ended_at?: string | null;
          guest_confirmed_at?: string | null;
          guest_id?: string;
          host_confirmed_at?: string | null;
          host_id?: string;
          id?: string;
          interest_id?: string | null;
          is_retroactive?: boolean;
          listing_id?: string;
          proposed_by?: string | null;
          registered_late?: boolean;
          start_date?: string;
          status?: Database["public"]["Enums"]["stay_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stays_guest_id_fkey";
            columns: ["guest_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stays_host_id_fkey";
            columns: ["host_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stays_interest_id_fkey";
            columns: ["interest_id"];
            isOneToOne: false;
            referencedRelation: "interests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stays_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stays_proposed_by_fkey";
            columns: ["proposed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      substitution_requests: {
        Row: {
          answered_at: string | null;
          contract_id: string;
          created_at: string;
          leave_on: string;
          note: string;
          requested_by: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string | null;
          contract_id: string;
          created_at?: string;
          leave_on: string;
          note?: string;
          requested_by: string;
          status?: string;
        };
        Update: {
          answered_at?: string | null;
          contract_id?: string;
          created_at?: string;
          leave_on?: string;
          note?: string;
          requested_by?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "substitution_requests_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: true;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "substitution_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      terms_acceptances: {
        Row: {
          accepted_at: string;
          user_id: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          user_id: string;
          version: string;
        };
        Update: {
          accepted_at?: string;
          user_id?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "terms_acceptances_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_signals: {
        Row: {
          first_seen_at: string;
          ip_hash: string;
          last_seen_at: string;
          ua_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          first_seen_at?: string;
          ip_hash: string;
          last_seen_at?: string;
          ua_hash: string;
          user_id: string;
        };
        Update: {
          first_seen_at?: string;
          ip_hash?: string;
          last_seen_at?: string;
          ua_hash?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_signals_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      activate_plan: {
        Args: { p_listing_id: string; p_payment_ref: string; p_user_id: string };
        Returns: undefined;
      };
      add_cosigner: { Args: { p_contract_id: string; p_interest_id: string }; Returns: undefined };
      add_stay_participant: {
        Args: { p_stay_id: string; p_user_id: string };
        Returns: {
          added_by: string | null;
          confirmed_at: string | null;
          created_at: string;
          stay_id: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "stay_participants";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_close_listing: { Args: { p_listing_id: string; p_note: string }; Returns: undefined };
      admin_decide_legal_notice: {
        Args: { p_decision: string; p_note: string; p_notice_id: string };
        Returns: undefined;
      };
      admin_fees_in_review: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_cents: number;
          contract_id: string;
          landlord_name: string;
        }[];
      };
      admin_landlord_channels: {
        Args: Record<PropertyKey, never>;
        Returns: {
          channel: string;
          landlords: number;
        }[];
      };
      admin_lift_suspension: { Args: { p_note: string; p_user_id: string }; Returns: undefined };
      admin_resolve_fee: { Args: { p_charge: boolean; p_contract_id: string }; Returns: undefined };
      admin_resolve_listing_flag: {
        Args: { p_action: string; p_flag_id: string; p_note: string };
        Returns: undefined;
      };
      admin_returning_account_flags: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          display_name: string;
          negative_reviews: number;
          previous_deleted_at: string;
          previous_profile_id: string;
          profile_id: string;
          shared_device: boolean;
        }[];
      };
      admin_review_flags: {
        Args: Record<PropertyKey, never>;
        Returns: {
          author_id: string;
          review_id: string;
          shared_device: boolean;
          shared_ip: boolean;
          subject_user_id: string;
        }[];
      };
      admin_set_charging: { Args: { p_active: boolean; p_code: string }; Returns: undefined };
      admin_suspend_account: {
        Args: { p_reason: string; p_user_id: string };
        Returns: {
          id: string;
          lift_note: string | null;
          lifted_at: string | null;
          lifted_by: string | null;
          reason: string;
          suspended_at: string;
          suspended_by: string | null;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "account_suspensions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      am_i_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      answer_no_entry: {
        Args: { p_contract_id: string; p_did_not_enter: boolean };
        Returns: undefined;
      };
      answer_pilot_fee: {
        Args: { p_contract_id: string; p_would_pay: boolean };
        Returns: undefined;
      };
      answer_substitute: { Args: { p_accept: boolean; p_contract_id: string }; Returns: undefined };
      attach_deposit_receipt: {
        Args: { p_contract_id: string; p_receipt_path: string };
        Returns: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_deposits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      auth_rate_allowed: {
        Args: { p_email_hash: string; p_ip_hash: string; p_kind: string };
        Returns: boolean;
      };
      auth_rate_failed: { Args: { p_email_hash: string; p_ip_hash: string }; Returns: undefined };
      billing_forget_due: {
        Args: Record<PropertyKey, never>;
        Returns: {
          customer_ref: string;
          user_id: string;
        }[];
      };
      cancel_contract: {
        Args: { p_contract_id: string };
        Returns: {
          cancelled_at: string | null;
          cancelled_by: string | null;
          cause_proof_confirmed_at: string | null;
          created_at: string;
          document_hash: string | null;
          document_text: string | null;
          id: string;
          interest_id: string | null;
          kind: Database["public"]["Enums"]["contract_kind"];
          landlord_id: string;
          landlord_signature: string | null;
          landlord_signed_at: string | null;
          landlord_signed_name: string | null;
          listing_id: string | null;
          personal_data_deleted_at: string | null;
          sent_at: string | null;
          signed_at: string | null;
          status: Database["public"]["Enums"]["contract_status"];
          stay_id: string | null;
          template_version: string;
          tenant_id: string;
          tenant_signature: string | null;
          tenant_signed_at: string | null;
          tenant_signed_name: string | null;
          terms: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contracts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cancel_stay: {
        Args: { p_stay_id: string };
        Returns: {
          activated_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          end_date: string | null;
          ended_at: string | null;
          guest_confirmed_at: string | null;
          guest_id: string;
          host_confirmed_at: string | null;
          host_id: string;
          id: string;
          interest_id: string | null;
          is_retroactive: boolean;
          listing_id: string;
          proposed_by: string | null;
          registered_late: boolean;
          start_date: string;
          status: Database["public"]["Enums"]["stay_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "stays";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_inventory: {
        Args: { p_inventory_id: string; p_revision: number };
        Returns: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          revision: number;
          stage: Database["public"]["Enums"]["inventory_stage"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_inventories";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_keys_handover: {
        Args: { p_contract_id: string };
        Returns: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_deposits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_settlement: {
        Args: { p_settlement_id: string };
        Returns: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          responded_at: string | null;
          sent_at: string | null;
          sent_hash: string | null;
          status: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_stay: {
        Args: { p_stay_id: string };
        Returns: {
          activated_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          end_date: string | null;
          ended_at: string | null;
          guest_confirmed_at: string | null;
          guest_id: string;
          host_confirmed_at: string | null;
          host_id: string;
          id: string;
          interest_id: string | null;
          is_retroactive: boolean;
          listing_id: string;
          proposed_by: string | null;
          registered_late: boolean;
          start_date: string;
          status: Database["public"]["Enums"]["stay_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "stays";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_stay_participation: {
        Args: { p_stay_id: string };
        Returns: {
          added_by: string | null;
          confirmed_at: string | null;
          created_at: string;
          stay_id: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "stay_participants";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      contract_end_notices_run: { Args: Record<PropertyKey, never>; Returns: number };
      contract_fee_preview: {
        Args: { p_contract_id: string };
        Returns: {
          amount_cents: number;
          has_card: boolean;
          status: string;
        }[];
      };
      contracts_purge_run: { Args: Record<PropertyKey, never>; Returns: number };
      conversation_closed: { Args: { p_interest_id: string }; Returns: boolean };
      cosigner_candidates: {
        Args: { p_contract_id: string };
        Returns: {
          display_name: string;
          interest_id: string;
          user_id: string;
        }[];
      };
      declare_keys_handover: {
        Args: { p_contract_id: string; p_keys_on: string };
        Returns: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_deposits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      decline_stay_participation: { Args: { p_stay_id: string }; Returns: undefined };
      delete_my_account: { Args: { p_confirm: string }; Returns: undefined };
      delete_review: { Args: { p_reason: string; p_review_id: string }; Returns: undefined };
      delete_settlement_item: { Args: { p_item_id: string }; Returns: undefined };
      deposit_receipt_path: { Args: { p_contract_id: string }; Returns: string };
      deposit_timers_run: {
        Args: Record<PropertyKey, never>;
        Returns: {
          contract_id: string;
          due_on: string;
          keys_on: string;
          kind: string;
          listing_title: string;
          party: string;
          user_id: string;
        }[];
      };
      end_stay: {
        Args: { p_end_date?: string; p_stay_id: string };
        Returns: {
          activated_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          end_date: string | null;
          ended_at: string | null;
          guest_confirmed_at: string | null;
          guest_id: string;
          host_confirmed_at: string | null;
          host_id: string;
          id: string;
          interest_id: string | null;
          is_retroactive: boolean;
          listing_id: string;
          proposed_by: string | null;
          registered_late: boolean;
          start_date: string;
          status: Database["public"]["Enums"]["stay_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "stays";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      fees_due: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_cents: number;
          attempts: number;
          contract_id: string;
          customer_ref: string;
          landlord_id: string;
          payment_method_ref: string;
          payment_ref: string;
          status: string;
        }[];
      };
      get_review_window: {
        Args: { p_stay_id: string };
        Returns: {
          closes_at: string;
          is_open: boolean;
          opens_at: string;
        }[];
      };
      is_account_suspended: { Args: { p_user_id: string }; Returns: boolean };
      issue_signature_code: {
        Args: {
          p_code: string;
          p_contract_id: string;
          p_ip_hash?: string;
          p_ua_hash?: string;
          p_user_id: string;
        };
        Returns: string;
      };
      listing_review_stats: {
        Args: { p_listing_id: string };
        Returns: {
          avg_rating: number;
          criteria_avg: Json;
          review_count: number;
        }[];
      };
      mark_conversation_read: { Args: { p_interest_id: string }; Returns: undefined };
      mark_deposit_returned: {
        Args: { p_contract_id: string; p_returned_amount?: number; p_returned_on: string };
        Returns: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_deposits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_hidden_reviews: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_notification_count: { Args: Record<PropertyKey, never>; Returns: number };
      my_notifications: {
        Args: { p_limit?: number };
        Returns: {
          body: string;
          created_at: string;
          id: string;
          kind: string;
          needs_action: boolean;
          pending: boolean;
          read_at: string;
          resolved_at: string;
          title: string;
          url: string;
        }[];
      };
      my_unread_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          interest_id: string;
          unread: number;
        }[];
      };
      open_settlement: {
        Args: { p_contract_id: string };
        Returns: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          responded_at: string | null;
          sent_at: string | null;
          sent_hash: string | null;
          status: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      plan_refunds_due: {
        Args: Record<PropertyKey, never>;
        Returns: {
          payment_ref: string;
          plan_id: string;
          refund_cents: number;
        }[];
      };
      profile_lineage: { Args: { p_user_id: string }; Returns: string[] };
      profile_review_stats: {
        Args: { p_user_id: string };
        Returns: {
          avg_rating: number;
          criteria_avg: Json;
          relationship: Database["public"]["Enums"]["review_relationship"];
          review_count: number;
        }[];
      };
      record_contract_consent: {
        Args: { p_contract_id: string; p_version: string };
        Returns: undefined;
      };
      record_deposit: {
        Args: {
          p_contract_id: string;
          p_deposited_on: string;
          p_receipt_number: string;
          p_receipt_path?: string;
        };
        Returns: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_deposits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_fee_result: {
        Args: { p_contract_id: string; p_outcome: string; p_payment_ref?: string };
        Returns: undefined;
      };
      record_plan_refund: { Args: { p_plan_id: string }; Returns: undefined };
      record_signal: { Args: { p_ip_hash: string; p_ua_hash: string }; Returns: undefined };
      register_push_device: { Args: { p_platform: string; p_token: string }; Returns: undefined };
      remove_cosigner: { Args: { p_contract_id: string; p_user_id: string }; Returns: undefined };
      reopen_settlement: {
        Args: { p_settlement_id: string };
        Returns: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          responded_at: string | null;
          sent_at: string | null;
          sent_hash: string | null;
          status: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      report_no_entry: { Args: { p_contract_id: string }; Returns: undefined };
      request_substitute: {
        Args: { p_contract_id: string; p_leave_on: string; p_note?: string };
        Returns: undefined;
      };
      respond_deposit_return: {
        Args: { p_contract_id: string; p_received: boolean };
        Returns: {
          contract_id: string;
          created_at: string;
          deposit_recorded_at: string | null;
          deposited_on: string | null;
          has_receipt: boolean | null;
          keys_confirmation: string | null;
          keys_confirmed_at: string | null;
          keys_declared_at: string | null;
          keys_declared_on: string | null;
          receipt_number: string | null;
          receipt_path: string | null;
          return_due_on: string | null;
          return_marked_at: string | null;
          return_marked_on: string | null;
          return_response: string | null;
          return_response_at: string | null;
          returned_amount: number | null;
          status: Database["public"]["Enums"]["deposit_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_deposits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      respond_settlement: {
        Args: { p_responses: Json; p_settlement_id: string };
        Returns: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          responded_at: string | null;
          sent_at: string | null;
          sent_hash: string | null;
          status: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      review_criteria_for: {
        Args: { p_relationship: Database["public"]["Enums"]["review_relationship"] };
        Returns: string[];
      };
      review_window_notices_due: {
        Args: Record<PropertyKey, never>;
        Returns: {
          closes_at: string;
          kind: string;
          listing_title: string;
          opens_at: string;
          stay_id: string;
          user_id: string;
        }[];
      };
      reviews_that_count: { Args: { p_review_ids: string[] }; Returns: string[] };
      save_cosigner_details: {
        Args: {
          p_address: string;
          p_contract_id: string;
          p_email: string;
          p_full_name: string;
          p_id_number: string;
          p_id_type: string;
        };
        Returns: undefined;
      };
      save_move_out: {
        Args: { p_contract_id: string; p_keys_on: string; p_state: string };
        Returns: undefined;
      };
      save_settlement_item: {
        Args: {
          p_amount: number;
          p_concept: string;
          p_inventory_item_id?: string;
          p_item_id: string;
          p_settlement_id: string;
        };
        Returns: {
          amount: number;
          concept: string;
          created_at: string;
          id: string;
          inventory_item_id: string | null;
          responded_at: string | null;
          settlement_id: string;
          sort_order: number;
          tenant_comment: string | null;
          tenant_response: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "settlement_items";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      send_contract: {
        Args: { p_cause_proof_checked?: boolean; p_contract_id: string; p_document_text: string };
        Returns: {
          cancelled_at: string | null;
          cancelled_by: string | null;
          cause_proof_confirmed_at: string | null;
          created_at: string;
          document_hash: string | null;
          document_text: string | null;
          id: string;
          interest_id: string | null;
          kind: Database["public"]["Enums"]["contract_kind"];
          landlord_id: string;
          landlord_signature: string | null;
          landlord_signed_at: string | null;
          landlord_signed_name: string | null;
          listing_id: string | null;
          personal_data_deleted_at: string | null;
          sent_at: string | null;
          signed_at: string | null;
          status: Database["public"]["Enums"]["contract_status"];
          stay_id: string | null;
          template_version: string;
          tenant_id: string;
          tenant_signature: string | null;
          tenant_signed_at: string | null;
          tenant_signed_name: string | null;
          terms: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contracts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      send_settlement: {
        Args: { p_settlement_id: string };
        Returns: {
          contract_id: string;
          created_at: string;
          created_by: string | null;
          deposit_amount: number;
          exit_inventory_id: string;
          final_hash: string | null;
          id: string;
          landlord_confirmed_at: string | null;
          locked_at: string | null;
          responded_at: string | null;
          sent_at: string | null;
          sent_hash: string | null;
          status: Database["public"]["Enums"]["settlement_status"];
          tenant_confirmed_at: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contract_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sign_contract: {
        Args: { p_contract_id: string; p_document_hash: string; p_full_name: string };
        Returns: {
          cancelled_at: string | null;
          cancelled_by: string | null;
          cause_proof_confirmed_at: string | null;
          created_at: string;
          document_hash: string | null;
          document_text: string | null;
          id: string;
          interest_id: string | null;
          kind: Database["public"]["Enums"]["contract_kind"];
          landlord_id: string;
          landlord_signature: string | null;
          landlord_signed_at: string | null;
          landlord_signed_name: string | null;
          listing_id: string | null;
          personal_data_deleted_at: string | null;
          sent_at: string | null;
          signed_at: string | null;
          status: Database["public"]["Enums"]["contract_status"];
          stay_id: string | null;
          template_version: string;
          tenant_id: string;
          tenant_signature: string | null;
          tenant_signed_at: string | null;
          tenant_signed_name: string | null;
          terms: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "contracts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sign_cosigner: {
        Args: { p_contract_id: string; p_document_hash: string; p_full_name: string };
        Returns: undefined;
      };
      sign_move_out: {
        Args: { p_contract_id: string; p_document_hash: string; p_full_name: string };
        Returns: undefined;
      };
      signature_code_required: { Args: Record<PropertyKey, never>; Returns: boolean };
      submit_legal_notice: {
        Args: {
          p_email_hash: string;
          p_explanation: string;
          p_good_faith: boolean;
          p_ip_hash: string;
          p_notifier_email: string;
          p_notifier_name: string;
          p_reason: string;
          p_target_id: string;
          p_target_type: string;
          p_target_url: string;
        };
        Returns: string;
      };
      unregister_push_device: { Args: { p_token: string }; Returns: undefined };
      verify_signature_code: { Args: { p_code: string; p_contract_id: string }; Returns: boolean };
      withdraw_plan: { Args: { p_plan_id: string }; Returns: number };
    };
    Enums: {
      contract_kind: "room" | "flat_habitual" | "flat_seasonal" | "room_habitual" | "room_seasonal";
      contract_status: "draft" | "sent" | "signed" | "cancelled";
      deposit_status: "pending" | "deposited" | "returned" | "claimed";
      interest_status: "pending" | "accepted" | "declined" | "withdrawn";
      inventory_stage: "entry" | "exit";
      item_condition: "new" | "good" | "worn" | "damaged";
      listing_kind: "room" | "flat" | "seeking";
      listing_status: "draft" | "active" | "paused" | "closed";
      rental_term: "indefinite" | "academic_year" | "fixed";
      report_reason:
        | "spam"
        | "fraud"
        | "offensive"
        | "discrimination"
        | "personal_data"
        | "false_information"
        | "other"
        | "author_withdrawal";
      report_status: "open" | "resolved" | "dismissed";
      review_relationship:
        | "tenant_to_listing"
        | "tenant_to_landlord"
        | "landlord_to_tenant"
        | "flatmate_to_flatmate";
      review_subject_type: "listing" | "user";
      settlement_status: "draft" | "sent" | "agreed" | "disputed";
      stay_status: "proposed" | "active" | "ended" | "cancelled";
      user_role: "tenant" | "landlord" | "flatmate";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      contract_kind: ["room", "flat_habitual", "flat_seasonal", "room_habitual", "room_seasonal"],
      contract_status: ["draft", "sent", "signed", "cancelled"],
      deposit_status: ["pending", "deposited", "returned", "claimed"],
      interest_status: ["pending", "accepted", "declined", "withdrawn"],
      inventory_stage: ["entry", "exit"],
      item_condition: ["new", "good", "worn", "damaged"],
      listing_kind: ["room", "flat", "seeking"],
      listing_status: ["draft", "active", "paused", "closed"],
      rental_term: ["indefinite", "academic_year", "fixed"],
      report_reason: [
        "spam",
        "fraud",
        "offensive",
        "discrimination",
        "personal_data",
        "false_information",
        "other",
        "author_withdrawal",
      ],
      report_status: ["open", "resolved", "dismissed"],
      review_relationship: [
        "tenant_to_listing",
        "tenant_to_landlord",
        "landlord_to_tenant",
        "flatmate_to_flatmate",
      ],
      review_subject_type: ["listing", "user"],
      settlement_status: ["draft", "sent", "agreed", "disputed"],
      stay_status: ["proposed", "active", "ended", "cancelled"],
      user_role: ["tenant", "landlord", "flatmate"],
    },
  },
} as const;
