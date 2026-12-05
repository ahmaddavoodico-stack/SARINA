export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activepieces_automation_inbox: {
        Row: {
          error_code: string | null
          event_id: string
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error_code?: string | null
          event_id: string
          event_type: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Update: {
          error_code?: string | null
          event_id?: string
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      agricultural_admin_regions: {
        Row: {
          authority_namespace: string
          country_id: string
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          official_code: string
          parent_region_id: string | null
          region_level: string
          source_reference: string | null
          source_version: string | null
          updated_at: string
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          authority_namespace: string
          country_id: string
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          official_code: string
          parent_region_id?: string | null
          region_level: string
          source_reference?: string | null
          source_version?: string | null
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          authority_namespace?: string
          country_id?: string
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          official_code?: string
          parent_region_id?: string | null
          region_level?: string
          source_reference?: string | null
          source_version?: string | null
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agricultural_admin_regions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agricultural_admin_regions_parent_region_id_fkey"
            columns: ["parent_region_id"]
            isOneToOne: false
            referencedRelation: "agricultural_admin_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_analysis_runs: {
        Row: {
          analysis_type: string
          completed_at: string | null
          confidence_level: string | null
          conversation_id: string | null
          created_at: string
          farm_id: string
          id: string
          input_refs: NonNullable<Json>
          model_id: string | null
          result_payload: NonNullable<Json>
          result_summary: string | null
          safety_flags: NonNullable<Json>
          started_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis_type: string
          completed_at?: string | null
          confidence_level?: string | null
          conversation_id?: string | null
          created_at?: string
          farm_id: string
          id?: string
          input_refs?: NonNullable<Json>
          model_id?: string | null
          result_payload?: NonNullable<Json>
          result_summary?: string | null
          safety_flags?: NonNullable<Json>
          started_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          analysis_type?: string
          completed_at?: string | null
          confidence_level?: string | null
          conversation_id?: string | null
          created_at?: string
          farm_id?: string
          id?: string
          input_refs?: NonNullable<Json>
          model_id?: string | null
          result_payload?: NonNullable<Json>
          result_summary?: string | null
          safety_flags?: NonNullable<Json>
          started_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_analysis_runs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_analysis_runs_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_analysis_runs_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "ai_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_analysis_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_conversation_credit_ledger: {
        Row: {
          created_at: string
          delta_units: number
          description_code: string | null
          entry_type: string
          id: string
          idempotency_key: string
          metadata: NonNullable<Json>
          period_end: string | null
          period_start: string | null
          usage_event_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta_units: number
          description_code?: string | null
          entry_type: string
          id?: string
          idempotency_key: string
          metadata?: NonNullable<Json>
          period_end?: string | null
          period_start?: string | null
          usage_event_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta_units?: number
          description_code?: string | null
          entry_type?: string
          id?: string
          idempotency_key?: string
          metadata?: NonNullable<Json>
          period_end?: string | null
          period_start?: string | null
          usage_event_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversation_credit_ledger_usage_event_id_fkey"
            columns: ["usage_event_id"]
            isOneToOne: false
            referencedRelation: "ai_usage_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_conversation_credit_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_conversations: {
        Row: {
          conversation_type: string
          created_at: string
          farm_id: string | null
          id: string
          language_code: string
          status: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_type?: string
          created_at?: string
          farm_id?: string | null
          id?: string
          language_code?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          conversation_type?: string
          created_at?: string
          farm_id?: string | null
          id?: string
          language_code?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_infrastructure_cost_entries: {
        Row: {
          amount: number
          cost_basis: string
          currency_code: string
          id: string
          metadata: NonNullable<Json>
          period_end: string
          period_start: string
          provider_code: string
          recorded_at: string
          service_category: string
          service_code: string
          source_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          cost_basis?: string
          currency_code: string
          id?: string
          metadata?: NonNullable<Json>
          period_end: string
          period_start: string
          provider_code: string
          recorded_at?: string
          service_category: string
          service_code: string
          source_reference?: string | null
        }
        Update: {
          amount?: number
          cost_basis?: string
          currency_code?: string
          id?: string
          metadata?: NonNullable<Json>
          period_end?: string
          period_start?: string
          provider_code?: string
          recorded_at?: string
          service_category?: string
          service_code?: string
          source_reference?: string | null
        }
        Relationships: []
      }
      ai_message_feedback: {
        Row: {
          comment: string | null
          created_at: string
          feedback_code: string | null
          id: string
          message_id: string
          rating: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          feedback_code?: string | null
          id?: string
          message_id: string
          rating: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          feedback_code?: string | null
          id?: string
          message_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_message_feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "ai_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_message_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          content_parts: NonNullable<Json>
          conversation_id: string
          created_at: string
          id: string
          latency_ms: number | null
          message_text: string | null
          model_id: string | null
          sender_type: string
          sender_user_id: string | null
          status: string
          token_input: number | null
          token_output: number | null
        }
        ComputedFields: never
        Insert: {
          content_parts?: NonNullable<Json>
          conversation_id: string
          created_at?: string
          id?: string
          latency_ms?: number | null
          message_text?: string | null
          model_id?: string | null
          sender_type: string
          sender_user_id?: string | null
          status?: string
          token_input?: number | null
          token_output?: number | null
        }
        Update: {
          content_parts?: NonNullable<Json>
          conversation_id?: string
          created_at?: string
          id?: string
          latency_ms?: number | null
          message_text?: string | null
          model_id?: string | null
          sender_type?: string
          sender_user_id?: string | null
          status?: string
          token_input?: number | null
          token_output?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_messages_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "ai_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_model_pricing: {
        Row: {
          cached_input_per_million: number | null
          created_at: string
          currency_code: string
          id: string
          image_unit_price: number | null
          input_per_million: number | null
          is_active: boolean
          model_code: string
          notes: string | null
          output_per_million: number | null
          pricing_version: string
          provider_code: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          cached_input_per_million?: number | null
          created_at?: string
          currency_code?: string
          id?: string
          image_unit_price?: number | null
          input_per_million?: number | null
          is_active?: boolean
          model_code: string
          notes?: string | null
          output_per_million?: number | null
          pricing_version: string
          provider_code: string
          valid_from: string
          valid_until?: string | null
        }
        Update: {
          cached_input_per_million?: number | null
          created_at?: string
          currency_code?: string
          id?: string
          image_unit_price?: number | null
          input_per_million?: number | null
          is_active?: boolean
          model_code?: string
          notes?: string | null
          output_per_million?: number | null
          pricing_version?: string
          provider_code?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      ai_model_routing_rules: {
        Row: {
          allow_fallback: boolean
          fallback_model_code: string | null
          id: string
          is_enabled: boolean
          max_input_tokens: number | null
          max_output_tokens: number | null
          preferred_model_code: string | null
          request_class: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_fallback?: boolean
          fallback_model_code?: string | null
          id?: string
          is_enabled?: boolean
          max_input_tokens?: number | null
          max_output_tokens?: number | null
          preferred_model_code?: string | null
          request_class: string
          updated_at?: string
        }
        Update: {
          allow_fallback?: boolean
          fallback_model_code?: string | null
          id?: string
          is_enabled?: boolean
          max_input_tokens?: number | null
          max_output_tokens?: number | null
          preferred_model_code?: string | null
          request_class?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_models: {
        Row: {
          capability: string
          configuration: NonNullable<Json>
          context_limit: number | null
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          model_code: string
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          configuration?: NonNullable<Json>
          context_limit?: number | null
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          model_code: string
          provider_id: string
        }
        Update: {
          capability?: string
          configuration?: NonNullable<Json>
          context_limit?: number | null
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          model_code?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_models_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "ai_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_platform_budgets: {
        Row: {
          budget_amount: number
          budget_month: string
          budget_scope: string
          created_at: string
          currency_code: string
          hard_limit_enabled: boolean
          id: string
          is_enabled: boolean
          scope_code: string
          updated_at: string
          warning_threshold_percent: number
        }
        ComputedFields: never
        Insert: {
          budget_amount: number
          budget_month: string
          budget_scope: string
          created_at?: string
          currency_code?: string
          hard_limit_enabled?: boolean
          id?: string
          is_enabled?: boolean
          scope_code?: string
          updated_at?: string
          warning_threshold_percent?: number
        }
        Update: {
          budget_amount?: number
          budget_month?: string
          budget_scope?: string
          created_at?: string
          currency_code?: string
          hard_limit_enabled?: boolean
          id?: string
          is_enabled?: boolean
          scope_code?: string
          updated_at?: string
          warning_threshold_percent?: number
        }
        Relationships: []
      }
      ai_providers: {
        Row: {
          configuration: NonNullable<Json>
          created_at: string
          display_name: string
          id: string
          provider_code: string
          provider_type: string
          secret_ref: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          configuration?: NonNullable<Json>
          created_at?: string
          display_name: string
          id?: string
          provider_code: string
          provider_type?: string
          secret_ref?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          configuration?: NonNullable<Json>
          created_at?: string
          display_name?: string
          id?: string
          provider_code?: string
          provider_type?: string
          secret_ref?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_usage_events: {
        Row: {
          cached_input_tokens: number
          conversation_id: string | null
          cost_basis: string
          created_at: string
          farm_id: string | null
          farmer_credit_units: number | null
          feature_code: string
          id: string
          image_units: number
          input_tokens: number
          latency_ms: number | null
          metadata: NonNullable<Json>
          model_code: string
          output_tokens: number
          pricing_version: string | null
          provider_code: string
          provider_cost_amount: number | null
          provider_cost_currency: string
          reasoning_tokens: number
          request_id: string
          status: string
          tool_calls: number
          usage_class: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cached_input_tokens?: number
          conversation_id?: string | null
          cost_basis?: string
          created_at?: string
          farm_id?: string | null
          farmer_credit_units?: number | null
          feature_code: string
          id?: string
          image_units?: number
          input_tokens?: number
          latency_ms?: number | null
          metadata?: NonNullable<Json>
          model_code: string
          output_tokens?: number
          pricing_version?: string | null
          provider_code: string
          provider_cost_amount?: number | null
          provider_cost_currency?: string
          reasoning_tokens?: number
          request_id: string
          status: string
          tool_calls?: number
          usage_class?: string
          user_id: string
        }
        Update: {
          cached_input_tokens?: number
          conversation_id?: string | null
          cost_basis?: string
          created_at?: string
          farm_id?: string | null
          farmer_credit_units?: number | null
          feature_code?: string
          id?: string
          image_units?: number
          input_tokens?: number
          latency_ms?: number | null
          metadata?: NonNullable<Json>
          model_code?: string
          output_tokens?: number
          pricing_version?: string | null
          provider_code?: string
          provider_cost_amount?: number | null
          provider_cost_currency?: string
          reasoning_tokens?: number
          request_id?: string
          status?: string
          tool_calls?: number
          usage_class?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_events_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      authority_onboarding_request_events: {
        Row: {
          actor_user_id: string | null
          from_status: string | null
          id: string
          occurred_at: string
          request_id: string
          review_notes: string | null
          to_status: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          from_status?: string | null
          id?: string
          occurred_at?: string
          request_id: string
          review_notes?: string | null
          to_status: string
        }
        Update: {
          actor_user_id?: string | null
          from_status?: string | null
          id?: string
          occurred_at?: string
          request_id?: string
          review_notes?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "authority_onboarding_request_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authority_onboarding_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "authority_onboarding_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      authority_onboarding_requests: {
        Row: {
          applicant_contact_email: string | null
          applicant_contact_name: string
          applicant_contact_phone: string | null
          applicant_user_id: string
          country_name: string
          county_name: string
          created_at: string
          evidence_document_paths: string[]
          id: string
          mandate_reference: string | null
          organization_display_name: string
          organization_legal_name: string
          organization_type: string
          proposed_admin_email: string
          proposed_admin_full_name: string
          proposed_admin_phone: string | null
          province_name: string
          registration_or_authority_reference: string | null
          requested_service_locations: string[]
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by_user_id: string | null
          service_hub_name: string
          service_scope_description: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_contact_email?: string | null
          applicant_contact_name: string
          applicant_contact_phone?: string | null
          applicant_user_id: string
          country_name?: string
          county_name?: string
          created_at?: string
          evidence_document_paths?: string[]
          id?: string
          mandate_reference?: string | null
          organization_display_name: string
          organization_legal_name: string
          organization_type?: string
          proposed_admin_email: string
          proposed_admin_full_name: string
          proposed_admin_phone?: string | null
          province_name?: string
          registration_or_authority_reference?: string | null
          requested_service_locations?: string[]
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          service_hub_name?: string
          service_scope_description: string
          status?: string
          updated_at?: string
        }
        Update: {
          applicant_contact_email?: string | null
          applicant_contact_name?: string
          applicant_contact_phone?: string | null
          applicant_user_id?: string
          country_name?: string
          county_name?: string
          created_at?: string
          evidence_document_paths?: string[]
          id?: string
          mandate_reference?: string | null
          organization_display_name?: string
          organization_legal_name?: string
          organization_type?: string
          proposed_admin_email?: string
          proposed_admin_full_name?: string
          proposed_admin_phone?: string | null
          province_name?: string
          registration_or_authority_reference?: string | null
          requested_service_locations?: string[]
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          service_hub_name?: string
          service_scope_description?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "authority_onboarding_requests_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authority_onboarding_requests_reviewed_by_user_id_fkey"
            columns: ["reviewed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_logs: {
        Row: {
          channel_id: string
          connection_id: string | null
          delivery_status: string
          direction: string
          id: string
          message_type: string
          metadata: NonNullable<Json>
          occurred_at: string
          provider_message_ref: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          connection_id?: string | null
          delivery_status?: string
          direction: string
          id?: string
          message_type?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          provider_message_ref?: string | null
          user_id?: string | null
        }
        Update: {
          channel_id?: string
          connection_id?: string | null
          delivery_status?: string
          direction?: string
          id?: string
          message_type?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          provider_message_ref?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "communication_logs_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "messaging_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "messaging_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_audit_events: {
        Row: {
          actor_user_id: string | null
          contract_id: string
          created_at: string
          event_payload: NonNullable<Json>
          event_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          contract_id: string
          created_at?: string
          event_payload?: NonNullable<Json>
          event_type: string
          id?: string
        }
        Update: {
          actor_user_id?: string | null
          contract_id?: string
          created_at?: string
          event_payload?: NonNullable<Json>
          event_type?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_audit_events_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "expert_supervised_farm_dashboard"
            referencedColumns: ["service_contract_id"]
          },
          {
            foreignKeyName: "contract_audit_events_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "service_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_invoice_items: {
        Row: {
          created_at: string
          currency_code: string
          description: string
          id: string
          invoice_id: string
          item_kind: string
          line_total: number
          quantity: number
          unit_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency_code: string
          description: string
          id?: string
          invoice_id: string
          item_kind: string
          line_total: number
          quantity?: number
          unit_amount: number
        }
        Update: {
          created_at?: string
          currency_code?: string
          description?: string
          id?: string
          invoice_id?: string
          item_kind?: string
          line_total?: number
          quantity?: number
          unit_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "contract_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_invoices: {
        Row: {
          contract_id: string
          created_at: string
          currency_code: string
          discount_amount: number
          due_at: string | null
          id: string
          invoice_number: string
          issued_at: string | null
          status: string
          subtotal: number
          tax_amount: number
          tax_status: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          currency_code: string
          discount_amount?: number
          due_at?: string | null
          id?: string
          invoice_number: string
          issued_at?: string | null
          status?: string
          subtotal: number
          tax_amount?: number
          tax_status?: string
          total_amount: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          currency_code?: string
          discount_amount?: number
          due_at?: string | null
          id?: string
          invoice_number?: string
          issued_at?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "expert_supervised_farm_dashboard"
            referencedColumns: ["service_contract_id"]
          },
          {
            foreignKeyName: "contract_invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "service_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_settlement_allocations: {
        Row: {
          allocation_kind: string
          amount: number
          contract_id: string
          created_at: string
          currency_code: string
          eligible_at: string | null
          external_settlement_ref: string | null
          id: string
          invoice_id: string | null
          payment_transaction_id: string | null
          recipient_ref: string | null
          recipient_type: string
          settled_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          allocation_kind: string
          amount: number
          contract_id: string
          created_at?: string
          currency_code: string
          eligible_at?: string | null
          external_settlement_ref?: string | null
          id?: string
          invoice_id?: string | null
          payment_transaction_id?: string | null
          recipient_ref?: string | null
          recipient_type: string
          settled_at?: string | null
          status?: string
        }
        Update: {
          allocation_kind?: string
          amount?: number
          contract_id?: string
          created_at?: string
          currency_code?: string
          eligible_at?: string | null
          external_settlement_ref?: string | null
          id?: string
          invoice_id?: string | null
          payment_transaction_id?: string | null
          recipient_ref?: string | null
          recipient_type?: string
          settled_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_settlement_allocations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "expert_supervised_farm_dashboard"
            referencedColumns: ["service_contract_id"]
          },
          {
            foreignKeyName: "contract_settlement_allocations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "service_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_settlement_allocations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "contract_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_settlement_allocations_payment_transaction_id_fkey"
            columns: ["payment_transaction_id"]
            isOneToOne: false
            referencedRelation: "payment_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      countries: {
        Row: {
          created_at: string
          default_language: string | null
          id: string
          is_active: boolean
          iso2: string
          iso3: string | null
          name_en: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_language?: string | null
          id?: string
          is_active?: boolean
          iso2: string
          iso3?: string | null
          name_en: string
        }
        Update: {
          created_at?: string
          default_language?: string | null
          id?: string
          is_active?: boolean
          iso2?: string
          iso3?: string | null
          name_en?: string
        }
        Relationships: []
      }
      crop_activities: {
        Row: {
          activity_date: string
          activity_type: string
          cost_amount: number | null
          cost_currency: string | null
          created_at: string
          crop_cycle_id: string | null
          description: string | null
          farm_id: string
          field_id: string | null
          id: string
          input_name: string | null
          input_quantity: number | null
          input_unit: string | null
          metadata: NonNullable<Json>
          performed_by: string | null
        }
        ComputedFields: never
        Insert: {
          activity_date: string
          activity_type: string
          cost_amount?: number | null
          cost_currency?: string | null
          created_at?: string
          crop_cycle_id?: string | null
          description?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          input_name?: string | null
          input_quantity?: number | null
          input_unit?: string | null
          metadata?: NonNullable<Json>
          performed_by?: string | null
        }
        Update: {
          activity_date?: string
          activity_type?: string
          cost_amount?: number | null
          cost_currency?: string | null
          created_at?: string
          crop_cycle_id?: string | null
          description?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          input_name?: string | null
          input_quantity?: number | null
          input_unit?: string | null
          metadata?: NonNullable<Json>
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crop_activities_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_activities_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_activities_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_activities_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      crop_catalog: {
        Row: {
          common_name: string
          created_at: string
          crop_category: string | null
          id: string
          is_active: boolean
          local_names: NonNullable<Json>
          metadata: NonNullable<Json>
          perennial: boolean
          scientific_name: string | null
        }
        ComputedFields: never
        Insert: {
          common_name: string
          created_at?: string
          crop_category?: string | null
          id?: string
          is_active?: boolean
          local_names?: NonNullable<Json>
          metadata?: NonNullable<Json>
          perennial?: boolean
          scientific_name?: string | null
        }
        Update: {
          common_name?: string
          created_at?: string
          crop_category?: string | null
          id?: string
          is_active?: boolean
          local_names?: NonNullable<Json>
          metadata?: NonNullable<Json>
          perennial?: boolean
          scientific_name?: string | null
        }
        Relationships: []
      }
      crop_cycles: {
        Row: {
          actual_harvest_date: string | null
          area_unit: string
          created_at: string
          created_by: string | null
          crop_id: string
          crop_label: string | null
          crop_role: string
          cycle_name: string | null
          expected_harvest_date: string | null
          farm_id: string
          field_id: string | null
          id: string
          intercrop_notes: string | null
          notes: string | null
          plant_spacing_m: number | null
          planted_area: number | null
          planting_date: string | null
          planting_method: string | null
          planting_pattern: string | null
          row_spacing_m: number | null
          status: string
          tree_age_years: number | null
          tree_count: number | null
          updated_at: string
          variety_id: string | null
          variety_label: string | null
          yield_period: string | null
          yield_quantity: number | null
          yield_unit: string | null
        }
        ComputedFields: never
        Insert: {
          actual_harvest_date?: string | null
          area_unit?: string
          created_at?: string
          created_by?: string | null
          crop_id: string
          crop_label?: string | null
          crop_role?: string
          cycle_name?: string | null
          expected_harvest_date?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          intercrop_notes?: string | null
          notes?: string | null
          plant_spacing_m?: number | null
          planted_area?: number | null
          planting_date?: string | null
          planting_method?: string | null
          planting_pattern?: string | null
          row_spacing_m?: number | null
          status?: string
          tree_age_years?: number | null
          tree_count?: number | null
          updated_at?: string
          variety_id?: string | null
          variety_label?: string | null
          yield_period?: string | null
          yield_quantity?: number | null
          yield_unit?: string | null
        }
        Update: {
          actual_harvest_date?: string | null
          area_unit?: string
          created_at?: string
          created_by?: string | null
          crop_id?: string
          crop_label?: string | null
          crop_role?: string
          cycle_name?: string | null
          expected_harvest_date?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          intercrop_notes?: string | null
          notes?: string | null
          plant_spacing_m?: number | null
          planted_area?: number | null
          planting_date?: string | null
          planting_method?: string | null
          planting_pattern?: string | null
          row_spacing_m?: number | null
          status?: string
          tree_age_years?: number | null
          tree_count?: number | null
          updated_at?: string
          variety_id?: string | null
          variety_label?: string | null
          yield_period?: string | null
          yield_quantity?: number | null
          yield_unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crop_cycles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_cycles_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crop_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_cycles_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_cycles_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_cycles_variety_id_fkey"
            columns: ["variety_id"]
            isOneToOne: false
            referencedRelation: "crop_varieties"
            referencedColumns: ["id"]
          },
        ]
      }
      crop_varieties: {
        Row: {
          characteristics: NonNullable<Json>
          crop_id: string
          id: string
          is_active: boolean
          origin_country_id: string | null
          variety_name: string
        }
        ComputedFields: never
        Insert: {
          characteristics?: NonNullable<Json>
          crop_id: string
          id?: string
          is_active?: boolean
          origin_country_id?: string | null
          variety_name: string
        }
        Update: {
          characteristics?: NonNullable<Json>
          crop_id?: string
          id?: string
          is_active?: boolean
          origin_country_id?: string | null
          variety_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "crop_varieties_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crop_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crop_varieties_origin_country_id_fkey"
            columns: ["origin_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
        ]
      }
      deployment_regions: {
        Row: {
          created_at: string
          display_name: string
          hosting_country_iso2: string | null
          id: string
          notes: string | null
          region_code: string
          region_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          hosting_country_iso2?: string | null
          id?: string
          notes?: string | null
          region_code: string
          region_status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          hosting_country_iso2?: string | null
          id?: string
          notes?: string | null
          region_code?: string
          region_status?: string
          updated_at?: string
        }
        Relationships: []
      }
      educational_categories: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          parent_id: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          parent_id?: string | null
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          parent_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "educational_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "educational_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_category_localizations: {
        Row: {
          category_id: string
          description: string | null
          id: string
          language_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          description?: string | null
          id?: string
          language_code: string
          name: string
        }
        Update: {
          category_id?: string
          description?: string | null
          id?: string
          language_code?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "educational_category_localizations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "educational_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_content_localizations: {
        Row: {
          body: string | null
          content_id: string
          id: string
          language_code: string
          summary: string | null
          title: string
          transcript: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          content_id: string
          id?: string
          language_code: string
          summary?: string | null
          title: string
          transcript?: string | null
        }
        Update: {
          body?: string | null
          content_id?: string
          id?: string
          language_code?: string
          summary?: string | null
          title?: string
          transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "educational_content_localizations_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "educational_contents"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_content_providers: {
        Row: {
          created_at: string
          id: string
          is_verified: boolean
          organization_id: string | null
          provider_name: string
          provider_type: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_verified?: boolean
          organization_id?: string | null
          provider_name: string
          provider_type?: string
          website_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_verified?: boolean
          organization_id?: string | null
          provider_name?: string
          provider_type?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "educational_content_providers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_content_reviews: {
        Row: {
          content_id: string
          created_at: string
          id: string
          rating: number
          review_text: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          id?: string
          rating: number
          review_text?: string | null
          status?: string
          user_id: string
        }
        Update: {
          content_id?: string
          created_at?: string
          id?: string
          rating?: number
          review_text?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "educational_content_reviews_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "educational_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "educational_content_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_contents: {
        Row: {
          age_max: number | null
          age_min: number | null
          category_id: string | null
          content_type: string
          created_at: string
          difficulty_level: string | null
          estimated_duration_minutes: number | null
          external_content_reference: string | null
          external_provider: string | null
          id: string
          provider_id: string | null
          published_at: string | null
          status: string
          thumbnail_storage_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_max?: number | null
          age_min?: number | null
          category_id?: string | null
          content_type: string
          created_at?: string
          difficulty_level?: string | null
          estimated_duration_minutes?: number | null
          external_content_reference?: string | null
          external_provider?: string | null
          id?: string
          provider_id?: string | null
          published_at?: string | null
          status?: string
          thumbnail_storage_key?: string | null
          updated_at?: string
        }
        Update: {
          age_max?: number | null
          age_min?: number | null
          category_id?: string | null
          content_type?: string
          created_at?: string
          difficulty_level?: string | null
          estimated_duration_minutes?: number | null
          external_content_reference?: string | null
          external_provider?: string | null
          id?: string
          provider_id?: string | null
          published_at?: string | null
          status?: string
          thumbnail_storage_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "educational_contents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "educational_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "educational_contents_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "educational_content_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_lesson_localizations: {
        Row: {
          body: string | null
          id: string
          language_code: string
          lesson_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          id?: string
          language_code: string
          lesson_id: string
          title: string
        }
        Update: {
          body?: string | null
          id?: string
          language_code?: string
          lesson_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "educational_lesson_localizations_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "educational_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_lessons: {
        Row: {
          content_id: string
          duration_minutes: number | null
          external_content_reference: string | null
          id: string
          is_preview: boolean
          lesson_order: number
        }
        ComputedFields: never
        Insert: {
          content_id: string
          duration_minutes?: number | null
          external_content_reference?: string | null
          id?: string
          is_preview?: boolean
          lesson_order: number
        }
        Update: {
          content_id?: string
          duration_minutes?: number | null
          external_content_reference?: string | null
          id?: string
          is_preview?: boolean
          lesson_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "educational_lessons_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "educational_contents"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_audio_sessions: {
        Row: {
          consultation_id: string
          created_at: string
          ended_at: string | null
          expires_at: string
          id: string
          initiated_by: string
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          initiated_by: string
          started_at?: string | null
          status?: string
        }
        Update: {
          consultation_id?: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          initiated_by?: string
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_audio_sessions_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_audio_sessions_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_authority_consents: {
        Row: {
          consent_scopes: string[]
          consent_version: string
          created_at: string
          expert_profile_id: string
          expires_at: string | null
          granted_at: string
          id: string
          organization_id: string | null
          purpose_code: string
          revoked_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          consent_scopes?: string[]
          consent_version?: string
          created_at?: string
          expert_profile_id: string
          expires_at?: string | null
          granted_at?: string
          id?: string
          organization_id?: string | null
          purpose_code?: string
          revoked_at?: string | null
          status?: string
        }
        Update: {
          consent_scopes?: string[]
          consent_version?: string
          created_at?: string
          expert_profile_id?: string
          expires_at?: string | null
          granted_at?: string
          id?: string
          organization_id?: string | null
          purpose_code?: string
          revoked_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_authority_consents_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_authority_consents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_availability: {
        Row: {
          availability_status: string
          expert_profile_id: string
          id: string
          max_open_cases: number
          pause_new_cases: boolean
          status_note: string | null
          substitute_expert_profile_id: string | null
          updated_at: string
          vacation_end: string | null
          vacation_start: string | null
          working_hours: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          availability_status?: string
          expert_profile_id: string
          id?: string
          max_open_cases?: number
          pause_new_cases?: boolean
          status_note?: string | null
          substitute_expert_profile_id?: string | null
          updated_at?: string
          vacation_end?: string | null
          vacation_start?: string | null
          working_hours?: NonNullable<Json>
        }
        Update: {
          availability_status?: string
          expert_profile_id?: string
          id?: string
          max_open_cases?: number
          pause_new_cases?: boolean
          status_note?: string | null
          substitute_expert_profile_id?: string | null
          updated_at?: string
          vacation_end?: string | null
          vacation_start?: string | null
          working_hours?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "expert_availability_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: true
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_availability_substitute_expert_profile_id_fkey"
            columns: ["substitute_expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_case_assistant_cases: {
        Row: {
          assistant_status: string
          assistant_summary: string | null
          completeness_status: string
          escalated_at: string | null
          id: string
          last_reminded_at: string | null
          missing_information: string[]
          received_at: string
          reminder_count: number
          request_id: string
          reviewed_at: string | null
          reviewed_by_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assistant_status?: string
          assistant_summary?: string | null
          completeness_status?: string
          escalated_at?: string | null
          id?: string
          last_reminded_at?: string | null
          missing_information?: string[]
          received_at?: string
          reminder_count?: number
          request_id: string
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          updated_at?: string
        }
        Update: {
          assistant_status?: string
          assistant_summary?: string | null
          completeness_status?: string
          escalated_at?: string | null
          id?: string
          last_reminded_at?: string | null
          missing_information?: string[]
          received_at?: string
          reminder_count?: number
          request_id?: string
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_case_assistant_cases_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_assistant_cases_reviewed_by_user_id_fkey"
            columns: ["reviewed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_case_conversation_facts: {
        Row: {
          consultation_id: string
          created_at: string
          created_by: string
          fact_kind: string
          fact_text: string
          id: string
          request_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          source_message_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          created_by: string
          fact_kind?: string
          fact_text: string
          id?: string
          request_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_message_id: string
          status?: string
        }
        Update: {
          consultation_id?: string
          created_at?: string
          created_by?: string
          fact_kind?: string
          fact_text?: string
          id?: string
          request_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_message_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_case_conversation_facts_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_conversation_facts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_conversation_facts_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_conversation_facts_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_conversation_facts_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "expert_consultation_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_case_handovers: {
        Row: {
          completed_at: string | null
          farmer_responded_at: string | null
          from_expert_profile_id: string
          id: string
          initiated_at: string
          reason: string | null
          request_id: string
          requester_user_id: string
          status: string
          to_expert_profile_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          farmer_responded_at?: string | null
          from_expert_profile_id: string
          id?: string
          initiated_at?: string
          reason?: string | null
          request_id: string
          requester_user_id: string
          status?: string
          to_expert_profile_id: string
        }
        Update: {
          completed_at?: string | null
          farmer_responded_at?: string | null
          from_expert_profile_id?: string
          id?: string
          initiated_at?: string
          reason?: string | null
          request_id?: string
          requester_user_id?: string
          status?: string
          to_expert_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_case_handovers_from_expert_profile_id_fkey"
            columns: ["from_expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_handovers_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_handovers_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_handovers_to_expert_profile_id_fkey"
            columns: ["to_expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_case_notes: {
        Row: {
          author_user_id: string
          body: string
          created_at: string
          id: string
          note_type: string
          request_id: string
          source_refs: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          body: string
          created_at?: string
          id?: string
          note_type?: string
          request_id: string
          source_refs?: NonNullable<Json>
        }
        Update: {
          author_user_id?: string
          body?: string
          created_at?: string
          id?: string
          note_type?: string
          request_id?: string
          source_refs?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "expert_case_notes_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_notes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_case_notifications: {
        Row: {
          actor_user_id: string | null
          consultation_id: string | null
          created_at: string
          event_type: string
          id: string
          preview: string | null
          read_at: string | null
          recipient_user_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          consultation_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          preview?: string | null
          read_at?: string | null
          recipient_user_id: string
          request_id: string
        }
        Update: {
          actor_user_id?: string | null
          consultation_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          preview?: string | null
          read_at?: string | null
          recipient_user_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_case_notifications_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_case_notifications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_consultation_ai_messages: {
        Row: {
          consultation_id: string
          created_at: string
          id: string
          message_text: string
          status: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          id?: string
          message_text: string
          status?: string
        }
        Update: {
          consultation_id?: string
          created_at?: string
          id?: string
          message_text?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_consultation_ai_messages_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_consultation_messages: {
        Row: {
          consultation_id: string
          content_parts: NonNullable<Json>
          created_at: string
          id: string
          message_text: string | null
          sender_user_id: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          content_parts?: NonNullable<Json>
          created_at?: string
          id?: string
          message_text?: string | null
          sender_user_id: string
        }
        Update: {
          consultation_id?: string
          content_parts?: NonNullable<Json>
          created_at?: string
          id?: string
          message_text?: string | null
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_consultation_messages_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_consultation_messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_consultations: {
        Row: {
          consultation_mode: string
          created_at: string
          ended_at: string | null
          external_session_ref: string | null
          home_region_id: string | null
          id: string
          request_id: string
          scheduled_end: string | null
          scheduled_start: string | null
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          consultation_mode?: string
          created_at?: string
          ended_at?: string | null
          external_session_ref?: string | null
          home_region_id?: string | null
          id?: string
          request_id: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          started_at?: string | null
          status?: string
        }
        Update: {
          consultation_mode?: string
          created_at?: string
          ended_at?: string | null
          external_session_ref?: string | null
          home_region_id?: string | null
          id?: string
          request_id?: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_consultations_home_region_id_fkey"
            columns: ["home_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_consultations_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_credentials: {
        Row: {
          created_at: string
          credential_ref: string | null
          credential_type: string
          document_ref: string | null
          expert_profile_id: string | null
          expires_on: string | null
          id: string
          issued_on: string | null
          issuing_body: string | null
          owner_user_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by_organization_id: string | null
          reviewed_by_user_id: string | null
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_ref?: string | null
          credential_type: string
          document_ref?: string | null
          expert_profile_id?: string | null
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          issuing_body?: string | null
          owner_user_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by_organization_id?: string | null
          reviewed_by_user_id?: string | null
          verification_status?: string
        }
        Update: {
          created_at?: string
          credential_ref?: string | null
          credential_type?: string
          document_ref?: string | null
          expert_profile_id?: string | null
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          issuing_body?: string | null
          owner_user_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by_organization_id?: string | null
          reviewed_by_user_id?: string | null
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_credentials_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_credentials_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_credentials_reviewed_by_organization_id_fkey"
            columns: ["reviewed_by_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_credentials_reviewed_by_user_id_fkey"
            columns: ["reviewed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_impact_assessments: {
        Row: {
          assessed_at: string | null
          assessed_by: string | null
          assessment_version: number
          attribution_confidence: string
          confounding_factors: NonNullable<Json>
          created_at: string
          economic_score: number | null
          id: string
          impact_record_id: string
          innovation_score: number | null
          reviewer_notes: string | null
          social_score: number | null
          sustainability_score: number | null
          technical_score: number | null
        }
        ComputedFields: never
        Insert: {
          assessed_at?: string | null
          assessed_by?: string | null
          assessment_version?: number
          attribution_confidence?: string
          confounding_factors?: NonNullable<Json>
          created_at?: string
          economic_score?: number | null
          id?: string
          impact_record_id: string
          innovation_score?: number | null
          reviewer_notes?: string | null
          social_score?: number | null
          sustainability_score?: number | null
          technical_score?: number | null
        }
        Update: {
          assessed_at?: string | null
          assessed_by?: string | null
          assessment_version?: number
          attribution_confidence?: string
          confounding_factors?: NonNullable<Json>
          created_at?: string
          economic_score?: number | null
          id?: string
          impact_record_id?: string
          innovation_score?: number | null
          reviewer_notes?: string | null
          social_score?: number | null
          sustainability_score?: number | null
          technical_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expert_impact_assessments_assessed_by_fkey"
            columns: ["assessed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_impact_assessments_impact_record_id_fkey"
            columns: ["impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_impact_records: {
        Row: {
          baseline_metrics: NonNullable<Json>
          beneficiary_consent_at: string | null
          consultation_id: string | null
          created_at: string
          evidence_refs: string[]
          expert_contribution: string | null
          expert_profile_id: string
          farm_id: string | null
          id: string
          innovation_details: NonNullable<Json>
          outcome_metrics: NonNullable<Json>
          problem_context: NonNullable<Json>
          record_kind: string
          status: string
          submitted_at: string | null
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baseline_metrics?: NonNullable<Json>
          beneficiary_consent_at?: string | null
          consultation_id?: string | null
          created_at?: string
          evidence_refs?: string[]
          expert_contribution?: string | null
          expert_profile_id: string
          farm_id?: string | null
          id?: string
          innovation_details?: NonNullable<Json>
          outcome_metrics?: NonNullable<Json>
          problem_context?: NonNullable<Json>
          record_kind: string
          status?: string
          submitted_at?: string | null
          summary: string
          title: string
          updated_at?: string
        }
        Update: {
          baseline_metrics?: NonNullable<Json>
          beneficiary_consent_at?: string | null
          consultation_id?: string | null
          created_at?: string
          evidence_refs?: string[]
          expert_contribution?: string | null
          expert_profile_id?: string
          farm_id?: string | null
          id?: string
          innovation_details?: NonNullable<Json>
          outcome_metrics?: NonNullable<Json>
          problem_context?: NonNullable<Json>
          record_kind?: string
          status?: string
          submitted_at?: string | null
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_impact_records_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_impact_records_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_impact_records_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_impact_signals: {
        Row: {
          acknowledged_at: string | null
          assessment_id: string | null
          attribution_confidence: string
          created_at: string
          evidence_summary: NonNullable<Json>
          expert_profile_id: string
          generated_at: string
          id: string
          impact_record_id: string | null
          message: string
          signal_status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          assessment_id?: string | null
          attribution_confidence?: string
          created_at?: string
          evidence_summary?: NonNullable<Json>
          expert_profile_id: string
          generated_at?: string
          id?: string
          impact_record_id?: string | null
          message: string
          signal_status?: string
          title: string
        }
        Update: {
          acknowledged_at?: string | null
          assessment_id?: string | null
          attribution_confidence?: string
          created_at?: string
          evidence_summary?: NonNullable<Json>
          expert_profile_id?: string
          generated_at?: string
          id?: string
          impact_record_id?: string | null
          message?: string
          signal_status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_impact_signals_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_impact_signals_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_impact_signals_impact_record_id_fkey"
            columns: ["impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_institutional_impact_reports: {
        Row: {
          ai_draft: boolean
          beneficiary_consent_at: string | null
          created_at: string
          expert_profile_id: string
          farm_id: string
          id: string
          impact_record_id: string
          organization_reference: string | null
          organization_response: string | null
          privacy_scope: NonNullable<Json>
          recipient_organization_id: string | null
          report_body: string
          report_title: string
          status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_draft?: boolean
          beneficiary_consent_at?: string | null
          created_at?: string
          expert_profile_id: string
          farm_id: string
          id?: string
          impact_record_id: string
          organization_reference?: string | null
          organization_response?: string | null
          privacy_scope?: NonNullable<Json>
          recipient_organization_id?: string | null
          report_body: string
          report_title: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          ai_draft?: boolean
          beneficiary_consent_at?: string | null
          created_at?: string
          expert_profile_id?: string
          farm_id?: string
          id?: string
          impact_record_id?: string
          organization_reference?: string | null
          organization_response?: string | null
          privacy_scope?: NonNullable<Json>
          recipient_organization_id?: string | null
          report_body?: string
          report_title?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_institutional_impact_repo_recipient_organization_id_fkey"
            columns: ["recipient_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_institutional_impact_reports_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_institutional_impact_reports_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_institutional_impact_reports_impact_record_id_fkey"
            columns: ["impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_ip_applications: {
        Row: {
          application_type: string
          co_inventors: NonNullable<Json>
          created_at: string
          evidence_refs: string[]
          expert_profile_id: string
          id: string
          impact_record_id: string
          legal_jurisdiction: string | null
          novelty_summary: string
          proposed_claims: string | null
          status: string
          submitted_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_type: string
          co_inventors?: NonNullable<Json>
          created_at?: string
          evidence_refs?: string[]
          expert_profile_id: string
          id?: string
          impact_record_id: string
          legal_jurisdiction?: string | null
          novelty_summary: string
          proposed_claims?: string | null
          status?: string
          submitted_at?: string
          title: string
          updated_at?: string
        }
        Update: {
          application_type?: string
          co_inventors?: NonNullable<Json>
          created_at?: string
          evidence_refs?: string[]
          expert_profile_id?: string
          id?: string
          impact_record_id?: string
          legal_jurisdiction?: string | null
          novelty_summary?: string
          proposed_claims?: string | null
          status?: string
          submitted_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_ip_applications_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_ip_applications_impact_record_id_fkey"
            columns: ["impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_profiles: {
        Row: {
          avatar_path: string | null
          biography: string | null
          consultation_modes: NonNullable<Json>
          country_id: string | null
          created_at: string
          id: string
          languages: NonNullable<Json>
          profile_visibility: string
          public_name: string
          updated_at: string
          user_id: string
          verification_status: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          biography?: string | null
          consultation_modes?: NonNullable<Json>
          country_id?: string | null
          created_at?: string
          id?: string
          languages?: NonNullable<Json>
          profile_visibility?: string
          public_name: string
          updated_at?: string
          user_id: string
          verification_status?: string
          years_experience?: number | null
        }
        Update: {
          avatar_path?: string | null
          biography?: string | null
          consultation_modes?: NonNullable<Json>
          country_id?: string | null
          created_at?: string
          id?: string
          languages?: NonNullable<Json>
          profile_visibility?: string
          public_name?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expert_profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_public_identifiers: {
        Row: {
          created_at: string
          expert_profile_id: string
          id: string
          issued_at: string
          public_code: string
          retired_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expert_profile_id: string
          id?: string
          issued_at?: string
          public_code: string
          retired_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          expert_profile_id?: string
          id?: string
          issued_at?: string
          public_code?: string
          retired_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_public_identifiers_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: true
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_recognition_awards: {
        Row: {
          award_code: string
          award_level: string
          citation: string
          created_at: string
          expert_profile_id: string
          id: string
          impact_record_id: string | null
          issued_at: string | null
          issuer_authorization_ref: string | null
          issuer_name: string
          issuer_organization_id: string | null
          issuer_type: string
          issuer_user_id: string | null
          public_verification_token: string
          revoked_at: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          award_code: string
          award_level: string
          citation: string
          created_at?: string
          expert_profile_id: string
          id?: string
          impact_record_id?: string | null
          issued_at?: string | null
          issuer_authorization_ref?: string | null
          issuer_name: string
          issuer_organization_id?: string | null
          issuer_type: string
          issuer_user_id?: string | null
          public_verification_token?: string
          revoked_at?: string | null
          status?: string
          title: string
        }
        Update: {
          award_code?: string
          award_level?: string
          citation?: string
          created_at?: string
          expert_profile_id?: string
          id?: string
          impact_record_id?: string | null
          issued_at?: string | null
          issuer_authorization_ref?: string | null
          issuer_name?: string
          issuer_organization_id?: string | null
          issuer_type?: string
          issuer_user_id?: string | null
          public_verification_token?: string
          revoked_at?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_recognition_awards_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recognition_awards_impact_record_id_fkey"
            columns: ["impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recognition_awards_issuer_organization_id_fkey"
            columns: ["issuer_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recognition_awards_issuer_user_id_fkey"
            columns: ["issuer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_recognition_requests: {
        Row: {
          created_at: string
          expert_note: string | null
          expert_profile_id: string
          id: string
          impact_record_id: string
          request_type: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by_user_id: string | null
          signal_id: string
          status: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expert_note?: string | null
          expert_profile_id: string
          id?: string
          impact_record_id: string
          request_type?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          signal_id: string
          status?: string
          submitted_at?: string
        }
        Update: {
          created_at?: string
          expert_note?: string | null
          expert_profile_id?: string
          id?: string
          impact_record_id?: string
          request_type?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          signal_id?: string
          status?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_recognition_requests_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recognition_requests_impact_record_id_fkey"
            columns: ["impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recognition_requests_reviewed_by_user_id_fkey"
            columns: ["reviewed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recognition_requests_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: true
            referencedRelation: "expert_impact_signals"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_recommendation_actions: {
        Row: {
          approved_at: string
          author_user_id: string
          completed_at: string | null
          consultation_id: string
          created_at: string
          due_on: string | null
          evidence: NonNullable<Json>
          expert_profile_id: string
          farm_id: string
          farmer_note: string | null
          field_id: string | null
          id: string
          instructions: string
          priority: string
          request_id: string
          starts_on: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          author_user_id: string
          completed_at?: string | null
          consultation_id: string
          created_at?: string
          due_on?: string | null
          evidence?: NonNullable<Json>
          expert_profile_id: string
          farm_id: string
          farmer_note?: string | null
          field_id?: string | null
          id?: string
          instructions: string
          priority?: string
          request_id: string
          starts_on?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string
          author_user_id?: string
          completed_at?: string | null
          consultation_id?: string
          created_at?: string
          due_on?: string | null
          evidence?: NonNullable<Json>
          expert_profile_id?: string
          farm_id?: string
          farmer_note?: string | null
          field_id?: string | null
          id?: string
          instructions?: string
          priority?: string
          request_id?: string
          starts_on?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_recommendation_actions_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_actions_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_actions_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_actions_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_actions_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_actions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_recommendation_reviews: {
        Row: {
          created_at: string
          created_by_user_id: string
          evidence_assessment: string | null
          id: string
          outcome_status: string
          outcome_summary: string
          recommendation_id: string
          reviewed_at: string
          reviewer_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_user_id: string
          evidence_assessment?: string | null
          id?: string
          outcome_status: string
          outcome_summary: string
          recommendation_id: string
          reviewed_at?: string
          reviewer_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          evidence_assessment?: string | null
          id?: string
          outcome_status?: string
          outcome_summary?: string
          recommendation_id?: string
          reviewed_at?: string
          reviewer_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_recommendation_reviews_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_reviews_recommendation_id_fkey"
            columns: ["recommendation_id"]
            isOneToOne: true
            referencedRelation: "expert_recommendation_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_recommendation_reviews_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_request_assignments: {
        Row: {
          assignment_status: string
          expert_profile_id: string
          id: string
          offered_at: string
          request_id: string
          responded_at: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_status?: string
          expert_profile_id: string
          id?: string
          offered_at?: string
          request_id: string
          responded_at?: string | null
        }
        Update: {
          assignment_status?: string
          expert_profile_id?: string
          id?: string
          offered_at?: string
          request_id?: string
          responded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expert_request_assignments_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_request_assignments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_request_reports: {
        Row: {
          author_user_id: string
          consultation_id: string
          created_at: string
          evidence_notes: NonNullable<Json>
          id: string
          limitations: string | null
          recommendations: string | null
          request_id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          consultation_id: string
          created_at?: string
          evidence_notes?: NonNullable<Json>
          id?: string
          limitations?: string | null
          recommendations?: string | null
          request_id: string
          summary: string
        }
        Update: {
          author_user_id?: string
          consultation_id?: string
          created_at?: string
          evidence_notes?: NonNullable<Json>
          id?: string
          limitations?: string | null
          recommendations?: string | null
          request_id?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_request_reports_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_request_reports_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_request_reports_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_requests: {
        Row: {
          assigned_expert_profile_id: string | null
          consent_at: string | null
          consent_scope: NonNullable<Json>
          consented_context_snapshot: NonNullable<Json>
          created_at: string
          crop_cycle_id: string | null
          farm_id: string | null
          field_id: string | null
          id: string
          preferred_language: string
          priority: string
          problem_description: string
          referral_context: NonNullable<Json>
          referral_source: string
          request_type: string
          requested_mode: string
          requester_user_id: string
          resolved_at: string | null
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_expert_profile_id?: string | null
          consent_at?: string | null
          consent_scope?: NonNullable<Json>
          consented_context_snapshot?: NonNullable<Json>
          created_at?: string
          crop_cycle_id?: string | null
          farm_id?: string | null
          field_id?: string | null
          id?: string
          preferred_language?: string
          priority?: string
          problem_description: string
          referral_context?: NonNullable<Json>
          referral_source?: string
          request_type?: string
          requested_mode?: string
          requester_user_id: string
          resolved_at?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          assigned_expert_profile_id?: string | null
          consent_at?: string | null
          consent_scope?: NonNullable<Json>
          consented_context_snapshot?: NonNullable<Json>
          created_at?: string
          crop_cycle_id?: string | null
          farm_id?: string | null
          field_id?: string | null
          id?: string
          preferred_language?: string
          priority?: string
          problem_description?: string
          referral_context?: NonNullable<Json>
          referral_source?: string
          request_type?: string
          requested_mode?: string
          requester_user_id?: string
          resolved_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_requests_assigned_expert_profile_id_fkey"
            columns: ["assigned_expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_requests_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_requests_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_requests_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_requests_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_reviews: {
        Row: {
          consultation_id: string
          created_at: string
          id: string
          rating: number
          review_text: string | null
          reviewer_user_id: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          id?: string
          rating: number
          review_text?: string | null
          reviewer_user_id: string
        }
        Update: {
          consultation_id?: string
          created_at?: string
          id?: string
          rating?: number
          review_text?: string | null
          reviewer_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_reviews_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: true
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_reviews_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_specialties: {
        Row: {
          experience_note: string | null
          expert_profile_id: string
          expertise_category_id: string
        }
        ComputedFields: never
        Insert: {
          experience_note?: string | null
          expert_profile_id: string
          expertise_category_id: string
        }
        Update: {
          experience_note?: string | null
          expert_profile_id?: string
          expertise_category_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_specialties_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_specialties_expertise_category_id_fkey"
            columns: ["expertise_category_id"]
            isOneToOne: false
            referencedRelation: "expertise_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_weekly_tasks: {
        Row: {
          completed_at: string | null
          completion_note: string | null
          created_at: string
          created_by_user_id: string
          description: string | null
          due_at: string | null
          estimated_minutes: number
          expert_profile_id: string
          farm_id: string | null
          id: string
          original_due_at: string | null
          priority: string
          request_id: string | null
          rescheduled_at: string | null
          scheduled_end: string | null
          scheduled_start: string | null
          source_id: string | null
          source_kind: string
          status: string
          task_type: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by_user_id: string
          description?: string | null
          due_at?: string | null
          estimated_minutes?: number
          expert_profile_id: string
          farm_id?: string | null
          id?: string
          original_due_at?: string | null
          priority?: string
          request_id?: string | null
          rescheduled_at?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          source_id?: string | null
          source_kind?: string
          status?: string
          task_type?: string
          title: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by_user_id?: string
          description?: string | null
          due_at?: string | null
          estimated_minutes?: number
          expert_profile_id?: string
          farm_id?: string | null
          id?: string
          original_due_at?: string | null
          priority?: string
          request_id?: string | null
          rescheduled_at?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          source_id?: string | null
          source_kind?: string
          status?: string
          task_type?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_weekly_tasks_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_weekly_tasks_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_weekly_tasks_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_weekly_tasks_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      expertise_categories: {
        Row: {
          category_code: string
          display_name: string
          id: string
          is_active: boolean
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_code: string
          display_name: string
          id?: string
          is_active?: boolean
          parent_id?: string | null
        }
        Update: {
          category_code?: string
          display_name?: string
          id?: string
          is_active?: boolean
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expertise_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "expertise_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_asset_events: {
        Row: {
          actor_auth_user_id: string | null
          asset_id: string
          created_at: string
          event_details: NonNullable<Json>
          event_source: string
          event_type: string
          farm_id: string
          id: string
          new_location: unknown
          occurred_at: string
          previous_location: unknown
        }
        ComputedFields: never
        Insert: {
          actor_auth_user_id?: string | null
          asset_id: string
          created_at?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type: string
          farm_id: string
          id?: string
          new_location?: unknown
          occurred_at?: string
          previous_location?: unknown
        }
        Update: {
          actor_auth_user_id?: string | null
          asset_id?: string
          created_at?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type?: string
          farm_id?: string
          id?: string
          new_location?: unknown
          occurred_at?: string
          previous_location?: unknown
        }
        Relationships: [
          {
            foreignKeyName: "farm_asset_events_asset_farm_fkey"
            columns: ["asset_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_assets"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "farm_asset_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_assets: {
        Row: {
          asset_code: string | null
          asset_name: string
          asset_type: string
          created_at: string
          created_by_auth_user_id: string | null
          farm_id: string
          field_id: string | null
          id: string
          is_location_confirmed: boolean
          location: unknown
          location_confirmed_at: string | null
          location_source: string | null
          metadata: NonNullable<Json>
          notes: string | null
          position_accuracy_m: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_code?: string | null
          asset_name: string
          asset_type: string
          created_at?: string
          created_by_auth_user_id?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          is_location_confirmed?: boolean
          location?: unknown
          location_confirmed_at?: string | null
          location_source?: string | null
          metadata?: NonNullable<Json>
          notes?: string | null
          position_accuracy_m?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          asset_code?: string | null
          asset_name?: string
          asset_type?: string
          created_at?: string
          created_by_auth_user_id?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          is_location_confirmed?: boolean
          location?: unknown
          location_confirmed_at?: string | null
          location_source?: string | null
          metadata?: NonNullable<Json>
          notes?: string | null
          position_accuracy_m?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_assets_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_assets_field_farm_fkey"
            columns: ["field_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id", "farm_id"]
          },
        ]
      }
      farm_documents: {
        Row: {
          created_at: string
          document_type: string
          farm_id: string
          file_name: string
          file_size_bytes: number
          id: string
          mime_type: string
          storage_path: string
          uploaded_by_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type?: string
          farm_id: string
          file_name: string
          file_size_bytes: number
          id?: string
          mime_type: string
          storage_path: string
          uploaded_by_user_id: string
        }
        Update: {
          created_at?: string
          document_type?: string
          farm_id?: string
          file_name?: string
          file_size_bytes?: number
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_documents_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_documents_uploaded_by_user_id_fkey"
            columns: ["uploaded_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_environmental_assessments: {
        Row: {
          assessed_at: string
          assessment_schema_version: string
          assessment_status: string
          created_at: string
          created_by_auth_user_id: string | null
          evidence_payload: NonNullable<Json>
          farm_id: string
          id: string
          missing_domains: NonNullable<Json>
          quality_summary: NonNullable<Json>
          source_manifest: NonNullable<Json>
          valid_until: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          assessed_at?: string
          assessment_schema_version?: string
          assessment_status?: string
          created_at?: string
          created_by_auth_user_id?: string | null
          evidence_payload?: NonNullable<Json>
          farm_id: string
          id?: string
          missing_domains?: NonNullable<Json>
          quality_summary?: NonNullable<Json>
          source_manifest?: NonNullable<Json>
          valid_until?: string | null
          version: number
        }
        Update: {
          assessed_at?: string
          assessment_schema_version?: string
          assessment_status?: string
          created_at?: string
          created_by_auth_user_id?: string | null
          evidence_payload?: NonNullable<Json>
          farm_id?: string
          id?: string
          missing_domains?: NonNullable<Json>
          quality_summary?: NonNullable<Json>
          source_manifest?: NonNullable<Json>
          valid_until?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "farm_environmental_assessments_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_fields: {
        Row: {
          area: number | null
          area_unit: string
          boundary: unknown
          boundary_capture_method: string | null
          boundary_confirmed_at: string | null
          created_at: string
          farm_id: string
          field_name: string
          gps_accuracy_m: number | null
          id: string
          soil_description: string | null
        }
        ComputedFields: never
        Insert: {
          area?: number | null
          area_unit?: string
          boundary?: unknown
          boundary_capture_method?: string | null
          boundary_confirmed_at?: string | null
          created_at?: string
          farm_id: string
          field_name: string
          gps_accuracy_m?: number | null
          id?: string
          soil_description?: string | null
        }
        Update: {
          area?: number | null
          area_unit?: string
          boundary?: unknown
          boundary_capture_method?: string | null
          boundary_confirmed_at?: string | null
          created_at?: string
          farm_id?: string
          field_name?: string
          gps_accuracy_m?: number | null
          id?: string
          soil_description?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_fields_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_improvement_actions: {
        Row: {
          actual_cost: number | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          currency_code: string | null
          description: string | null
          due_date: string | null
          field_id: string | null
          id: string
          outcome_notes: string | null
          plan_id: string
          source_recommendation_action_id: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_cost?: number | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency_code?: string | null
          description?: string | null
          due_date?: string | null
          field_id?: string | null
          id?: string
          outcome_notes?: string | null
          plan_id: string
          source_recommendation_action_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          actual_cost?: number | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency_code?: string | null
          description?: string | null
          due_date?: string | null
          field_id?: string | null
          id?: string
          outcome_notes?: string | null
          plan_id?: string
          source_recommendation_action_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_improvement_actions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_actions_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_actions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "expert_farm_action_schedule"
            referencedColumns: ["plan_id"]
          },
          {
            foreignKeyName: "farm_improvement_actions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "farm_improvement_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_actions_source_recommendation_action_id_fkey"
            columns: ["source_recommendation_action_id"]
            isOneToOne: false
            referencedRelation: "expert_recommendation_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_improvement_plans: {
        Row: {
          baseline_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          farm_id: string
          field_id: string | null
          id: string
          origin: string
          priority: string
          requires_expert_review: boolean
          source_consultation_id: string | null
          source_request_id: string | null
          start_date: string | null
          status: string
          target_date: string | null
          target_metrics: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baseline_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          origin?: string
          priority?: string
          requires_expert_review?: boolean
          source_consultation_id?: string | null
          source_request_id?: string | null
          start_date?: string | null
          status?: string
          target_date?: string | null
          target_metrics?: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          baseline_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          origin?: string
          priority?: string
          requires_expert_review?: boolean
          source_consultation_id?: string | null
          source_request_id?: string | null
          start_date?: string | null
          status?: string
          target_date?: string | null
          target_metrics?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_improvement_plans_baseline_id_fkey"
            columns: ["baseline_id"]
            isOneToOne: false
            referencedRelation: "farm_productivity_baselines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_plans_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_plans_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_plans_source_consultation_id_fkey"
            columns: ["source_consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_improvement_plans_source_request_id_fkey"
            columns: ["source_request_id"]
            isOneToOne: true
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_locations: {
        Row: {
          captured_at: string | null
          confirmed_by_user: boolean
          created_at: string
          elevation_m: number | null
          farm_id: string
          id: string
          is_primary: boolean
          latitude: number | null
          location_source: string
          longitude: number | null
          precision_m: number | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string | null
          confirmed_by_user?: boolean
          created_at?: string
          elevation_m?: number | null
          farm_id: string
          id?: string
          is_primary?: boolean
          latitude?: number | null
          location_source?: string
          longitude?: number | null
          precision_m?: number | null
        }
        Update: {
          captured_at?: string | null
          confirmed_by_user?: boolean
          created_at?: string
          elevation_m?: number | null
          farm_id?: string
          id?: string
          is_primary?: boolean
          latitude?: number | null
          location_source?: string
          longitude?: number | null
          precision_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_locations_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_map_feature_events: {
        Row: {
          actor_auth_user_id: string | null
          created_at: string
          event_details: NonNullable<Json>
          event_source: string
          event_type: string
          farm_id: string
          feature_id: string
          id: string
          new_geometry: unknown
          occurred_at: string
          previous_geometry: unknown
        }
        ComputedFields: never
        Insert: {
          actor_auth_user_id?: string | null
          created_at?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type: string
          farm_id: string
          feature_id: string
          id?: string
          new_geometry?: unknown
          occurred_at?: string
          previous_geometry?: unknown
        }
        Update: {
          actor_auth_user_id?: string | null
          created_at?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type?: string
          farm_id?: string
          feature_id?: string
          id?: string
          new_geometry?: unknown
          occurred_at?: string
          previous_geometry?: unknown
        }
        Relationships: [
          {
            foreignKeyName: "farm_map_feature_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_map_feature_events_feature_farm_fkey"
            columns: ["feature_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_map_features"
            referencedColumns: ["id", "farm_id"]
          },
        ]
      }
      farm_map_features: {
        Row: {
          attributes: NonNullable<Json>
          capacity_unit: string | null
          capacity_value: number | null
          created_at: string
          created_by_auth_user_id: string | null
          crop_cycle_id: string | null
          depth_m: number | null
          farm_id: string
          feature_type: string
          field_id: string | null
          geometry: unknown
          geometry_confirmed_at: string | null
          geometry_source: string
          id: string
          is_geometry_confirmed: boolean
          length_m: number | null
          position_accuracy_m: number | null
          status: string
          updated_at: string
          width_m: number | null
        }
        ComputedFields: never
        Insert: {
          attributes?: NonNullable<Json>
          capacity_unit?: string | null
          capacity_value?: number | null
          created_at?: string
          created_by_auth_user_id?: string | null
          crop_cycle_id?: string | null
          depth_m?: number | null
          farm_id: string
          feature_type: string
          field_id?: string | null
          geometry: unknown
          geometry_confirmed_at?: string | null
          geometry_source?: string
          id?: string
          is_geometry_confirmed?: boolean
          length_m?: number | null
          position_accuracy_m?: number | null
          status?: string
          updated_at?: string
          width_m?: number | null
        }
        Update: {
          attributes?: NonNullable<Json>
          capacity_unit?: string | null
          capacity_value?: number | null
          created_at?: string
          created_by_auth_user_id?: string | null
          crop_cycle_id?: string | null
          depth_m?: number | null
          farm_id?: string
          feature_type?: string
          field_id?: string | null
          geometry?: unknown
          geometry_confirmed_at?: string | null
          geometry_source?: string
          id?: string
          is_geometry_confirmed?: boolean
          length_m?: number | null
          position_accuracy_m?: number | null
          status?: string
          updated_at?: string
          width_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_map_features_crop_cycle_farm_fkey"
            columns: ["crop_cycle_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "farm_map_features_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_map_features_field_farm_fkey"
            columns: ["field_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id", "farm_id"]
          },
        ]
      }
      farm_map_layouts: {
        Row: {
          created_at: string
          farm_id: string
          id: string
          layout: NonNullable<Json>
          updated_at: string
          updated_by_auth_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          farm_id: string
          id?: string
          layout?: NonNullable<Json>
          updated_at?: string
          updated_by_auth_user_id?: string | null
        }
        Update: {
          created_at?: string
          farm_id?: string
          id?: string
          layout?: NonNullable<Json>
          updated_at?: string
          updated_by_auth_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_map_layouts_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: true
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_observations: {
        Row: {
          created_at: string
          crop_cycle_id: string | null
          description: string | null
          farm_id: string
          field_id: string | null
          id: string
          image_refs: NonNullable<Json>
          location_latitude: number | null
          location_longitude: number | null
          observation_type: string
          observed_at: string
          reported_by: string | null
          severity: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crop_cycle_id?: string | null
          description?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          image_refs?: NonNullable<Json>
          location_latitude?: number | null
          location_longitude?: number | null
          observation_type: string
          observed_at: string
          reported_by?: string | null
          severity?: string | null
        }
        Update: {
          created_at?: string
          crop_cycle_id?: string | null
          description?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          image_refs?: NonNullable<Json>
          location_latitude?: number | null
          location_longitude?: number | null
          observation_type?: string
          observed_at?: string
          reported_by?: string | null
          severity?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_observations_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_observations_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_observations_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_observations_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_authority_consents: {
        Row: {
          access_scope: string
          created_at: string
          farm_id: string
          granted_at: string
          granted_by_user_id: string
          id: string
          organization_id: string
          revoked_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          access_scope?: string
          created_at?: string
          farm_id: string
          granted_at?: string
          granted_by_user_id: string
          id?: string
          organization_id: string
          revoked_at?: string | null
          status?: string
        }
        Update: {
          access_scope?: string
          created_at?: string
          farm_id?: string
          granted_at?: string
          granted_by_user_id?: string
          id?: string
          organization_id?: string
          revoked_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_authority_consents_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_authority_consents_granted_by_user_id_fkey"
            columns: ["granted_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_authority_consents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_baselines: {
        Row: {
          baseline_date: string
          completeness_percent: number
          created_at: string
          created_by: string | null
          crop_cycle_id: string | null
          farm_id: string
          field_id: string | null
          id: string
          methodology_version: string
          metrics_snapshot: NonNullable<Json>
          missing_metric_codes: string[]
          notes: string | null
          period_end: string | null
          period_start: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          baseline_date?: string
          completeness_percent?: number
          created_at?: string
          created_by?: string | null
          crop_cycle_id?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          methodology_version?: string
          metrics_snapshot?: NonNullable<Json>
          missing_metric_codes?: string[]
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          status?: string
        }
        Update: {
          baseline_date?: string
          completeness_percent?: number
          created_at?: string
          created_by?: string | null
          crop_cycle_id?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          methodology_version?: string
          metrics_snapshot?: NonNullable<Json>
          missing_metric_codes?: string[]
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_baselines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_baselines_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_baselines_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_baselines_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_benchmarks: {
        Row: {
          benchmark_methodology: string | null
          climate_zone: string | null
          country_code: string | null
          created_at: string
          crop_age_max_years: number | null
          crop_age_min_years: number | null
          crop_code: string | null
          geographic_resolution: string | null
          harvest_stage: string | null
          id: string
          irrigation_type: string | null
          management_intensity: string | null
          measurement_basis: string | null
          metric_code: string
          metric_value: number
          period_end: string | null
          period_start: string | null
          planting_density_max_trees_ha: number | null
          planting_density_min_trees_ha: number | null
          production_system: string | null
          quality_label: string
          region_code: string | null
          sample_size: number | null
          soil_texture: string | null
          source_license: string | null
          source_name: string
          source_url: string | null
          statistic_type: string
          status: string
          uncertainty: NonNullable<Json>
          unit_code: string
          updated_at: string
          variety_code: string | null
        }
        ComputedFields: never
        Insert: {
          benchmark_methodology?: string | null
          climate_zone?: string | null
          country_code?: string | null
          created_at?: string
          crop_age_max_years?: number | null
          crop_age_min_years?: number | null
          crop_code?: string | null
          geographic_resolution?: string | null
          harvest_stage?: string | null
          id?: string
          irrigation_type?: string | null
          management_intensity?: string | null
          measurement_basis?: string | null
          metric_code: string
          metric_value: number
          period_end?: string | null
          period_start?: string | null
          planting_density_max_trees_ha?: number | null
          planting_density_min_trees_ha?: number | null
          production_system?: string | null
          quality_label?: string
          region_code?: string | null
          sample_size?: number | null
          soil_texture?: string | null
          source_license?: string | null
          source_name: string
          source_url?: string | null
          statistic_type: string
          status?: string
          uncertainty?: NonNullable<Json>
          unit_code: string
          updated_at?: string
          variety_code?: string | null
        }
        Update: {
          benchmark_methodology?: string | null
          climate_zone?: string | null
          country_code?: string | null
          created_at?: string
          crop_age_max_years?: number | null
          crop_age_min_years?: number | null
          crop_code?: string | null
          geographic_resolution?: string | null
          harvest_stage?: string | null
          id?: string
          irrigation_type?: string | null
          management_intensity?: string | null
          measurement_basis?: string | null
          metric_code?: string
          metric_value?: number
          period_end?: string | null
          period_start?: string | null
          planting_density_max_trees_ha?: number | null
          planting_density_min_trees_ha?: number | null
          production_system?: string | null
          quality_label?: string
          region_code?: string | null
          sample_size?: number | null
          soil_texture?: string | null
          source_license?: string | null
          source_name?: string
          source_url?: string | null
          statistic_type?: string
          status?: string
          uncertainty?: NonNullable<Json>
          unit_code?: string
          updated_at?: string
          variety_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_benchmarks_metric_code_fkey"
            columns: ["metric_code"]
            isOneToOne: false
            referencedRelation: "farm_productivity_metric_definitions"
            referencedColumns: ["metric_code"]
          },
        ]
      }
      farm_productivity_candidate_signals: {
        Row: {
          baseline_id: string
          comparable_metric_count: number
          context_analysis: NonNullable<Json>
          created_at: string
          evaluated_at: string
          evidence_summary: NonNullable<Json>
          farm_id: string
          id: string
          methodology_version: string
          negative_metric_count: number
          positive_metric_count: number
          review_status: string
          signal_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baseline_id: string
          comparable_metric_count?: number
          context_analysis?: NonNullable<Json>
          created_at?: string
          evaluated_at?: string
          evidence_summary?: NonNullable<Json>
          farm_id: string
          id?: string
          methodology_version?: string
          negative_metric_count?: number
          positive_metric_count?: number
          review_status?: string
          signal_type: string
          updated_at?: string
        }
        Update: {
          baseline_id?: string
          comparable_metric_count?: number
          context_analysis?: NonNullable<Json>
          created_at?: string
          evaluated_at?: string
          evidence_summary?: NonNullable<Json>
          farm_id?: string
          id?: string
          methodology_version?: string
          negative_metric_count?: number
          positive_metric_count?: number
          review_status?: string
          signal_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_candidate_signals_baseline_id_fkey"
            columns: ["baseline_id"]
            isOneToOne: true
            referencedRelation: "farm_productivity_baselines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_candidate_signals_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_context_observations: {
        Row: {
          confidence_score: number | null
          created_at: string
          crop_cycle_id: string | null
          evidence_refs: NonNullable<Json>
          factor_code: string
          farm_id: string
          field_id: string | null
          id: string
          notes: string | null
          numeric_value: number | null
          observed_at: string
          period_end: string | null
          period_start: string | null
          quality_label: string
          recorded_by: string | null
          source_type: string
          text_value: string | null
          unit_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confidence_score?: number | null
          created_at?: string
          crop_cycle_id?: string | null
          evidence_refs?: NonNullable<Json>
          factor_code: string
          farm_id: string
          field_id?: string | null
          id?: string
          notes?: string | null
          numeric_value?: number | null
          observed_at?: string
          period_end?: string | null
          period_start?: string | null
          quality_label?: string
          recorded_by?: string | null
          source_type?: string
          text_value?: string | null
          unit_code?: string | null
          updated_at?: string
        }
        Update: {
          confidence_score?: number | null
          created_at?: string
          crop_cycle_id?: string | null
          evidence_refs?: NonNullable<Json>
          factor_code?: string
          farm_id?: string
          field_id?: string | null
          id?: string
          notes?: string | null
          numeric_value?: number | null
          observed_at?: string
          period_end?: string | null
          period_start?: string | null
          quality_label?: string
          recorded_by?: string | null
          source_type?: string
          text_value?: string | null
          unit_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_context_observations_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_knowledge_candidates: {
        Row: {
          anonymized_at: string | null
          anonymized_summary: string
          approved_at: string | null
          approved_by: string | null
          context_snapshot: NonNullable<Json>
          contribution_type: string
          created_at: string
          expert_consent_at: string | null
          farm_id: string
          farmer_consent_at: string | null
          id: string
          outcome_review_id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anonymized_at?: string | null
          anonymized_summary: string
          approved_at?: string | null
          approved_by?: string | null
          context_snapshot?: NonNullable<Json>
          contribution_type: string
          created_at?: string
          expert_consent_at?: string | null
          farm_id: string
          farmer_consent_at?: string | null
          id?: string
          outcome_review_id: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          anonymized_at?: string | null
          anonymized_summary?: string
          approved_at?: string | null
          approved_by?: string | null
          context_snapshot?: NonNullable<Json>
          contribution_type?: string
          created_at?: string
          expert_consent_at?: string | null
          farm_id?: string
          farmer_consent_at?: string | null
          id?: string
          outcome_review_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_knowledge_candidates_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_knowledge_candidates_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_knowledge_candidates_outcome_review_id_fkey"
            columns: ["outcome_review_id"]
            isOneToOne: false
            referencedRelation: "farm_productivity_outcome_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_measurements: {
        Row: {
          confidence_score: number | null
          created_at: string
          crop_cycle_id: string | null
          evidence_refs: NonNullable<Json>
          farm_id: string
          field_id: string | null
          id: string
          measurement_basis: string | null
          metric_code: string
          metric_value: number
          notes: string | null
          observed_at: string
          period_end: string | null
          period_start: string | null
          quality_label: string
          reported_by: string | null
          sample_size: number | null
          sampling_method: string | null
          source_type: string
          unit_code: string
        }
        ComputedFields: never
        Insert: {
          confidence_score?: number | null
          created_at?: string
          crop_cycle_id?: string | null
          evidence_refs?: NonNullable<Json>
          farm_id: string
          field_id?: string | null
          id?: string
          measurement_basis?: string | null
          metric_code: string
          metric_value: number
          notes?: string | null
          observed_at?: string
          period_end?: string | null
          period_start?: string | null
          quality_label?: string
          reported_by?: string | null
          sample_size?: number | null
          sampling_method?: string | null
          source_type?: string
          unit_code: string
        }
        Update: {
          confidence_score?: number | null
          created_at?: string
          crop_cycle_id?: string | null
          evidence_refs?: NonNullable<Json>
          farm_id?: string
          field_id?: string | null
          id?: string
          measurement_basis?: string | null
          metric_code?: string
          metric_value?: number
          notes?: string | null
          observed_at?: string
          period_end?: string | null
          period_start?: string | null
          quality_label?: string
          reported_by?: string | null
          sample_size?: number | null
          sampling_method?: string | null
          source_type?: string
          unit_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_measurements_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_metric_code_fkey"
            columns: ["metric_code"]
            isOneToOne: false
            referencedRelation: "farm_productivity_metric_definitions"
            referencedColumns: ["metric_code"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_productivity_metric_definitions: {
        Row: {
          created_at: string
          default_unit: string
          description_fa: string | null
          is_active: boolean
          is_core: boolean
          label_en: string
          label_fa: string
          metric_code: string
          metric_family: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_unit: string
          description_fa?: string | null
          is_active?: boolean
          is_core?: boolean
          label_en: string
          label_fa: string
          metric_code: string
          metric_family: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          default_unit?: string
          description_fa?: string | null
          is_active?: boolean
          is_core?: boolean
          label_en?: string
          label_fa?: string
          metric_code?: string
          metric_family?: string
          sort_order?: number
        }
        Relationships: []
      }
      farm_productivity_metric_evaluation_rules: {
        Row: {
          evaluation_enabled: boolean
          metric_code: string
          preferred_direction: string
          rationale: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          evaluation_enabled?: boolean
          metric_code: string
          preferred_direction: string
          rationale: string
          updated_at?: string
        }
        Update: {
          evaluation_enabled?: boolean
          metric_code?: string
          preferred_direction?: string
          rationale?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_metric_evaluation_rules_metric_code_fkey"
            columns: ["metric_code"]
            isOneToOne: true
            referencedRelation: "farm_productivity_metric_definitions"
            referencedColumns: ["metric_code"]
          },
        ]
      }
      farm_productivity_outcome_reviews: {
        Row: {
          attribution_confidence: string
          attribution_type: string
          baseline_id: string | null
          change_summary: NonNullable<Json>
          classification: string
          created_at: string
          evaluation_period_end: string | null
          evaluation_period_start: string | null
          evidence_quality: string
          expert_impact_record_id: string | null
          farm_id: string
          followup_priority: string
          followup_status: string
          id: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribution_confidence?: string
          attribution_type?: string
          baseline_id?: string | null
          change_summary?: NonNullable<Json>
          classification: string
          created_at?: string
          evaluation_period_end?: string | null
          evaluation_period_start?: string | null
          evidence_quality?: string
          expert_impact_record_id?: string | null
          farm_id: string
          followup_priority?: string
          followup_status?: string
          id?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
        }
        Update: {
          attribution_confidence?: string
          attribution_type?: string
          baseline_id?: string | null
          change_summary?: NonNullable<Json>
          classification?: string
          created_at?: string
          evaluation_period_end?: string | null
          evaluation_period_start?: string | null
          evidence_quality?: string
          expert_impact_record_id?: string | null
          farm_id?: string
          followup_priority?: string
          followup_status?: string
          id?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_productivity_outcome_reviews_baseline_id_fkey"
            columns: ["baseline_id"]
            isOneToOne: false
            referencedRelation: "farm_productivity_baselines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_outcome_reviews_expert_impact_record_id_fkey"
            columns: ["expert_impact_record_id"]
            isOneToOne: false
            referencedRelation: "expert_impact_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_outcome_reviews_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_outcome_reviews_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_recommendations: {
        Row: {
          analysis_run_id: string | null
          confidence_level: string | null
          created_at: string
          created_by_user_id: string | null
          crop_cycle_id: string | null
          evidence_refs: NonNullable<Json>
          farm_id: string
          field_id: string | null
          id: string
          recommendation_text: string
          recommendation_type: string
          requires_expert_review: boolean
          risk_level: string
          status: string
          title: string
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          analysis_run_id?: string | null
          confidence_level?: string | null
          created_at?: string
          created_by_user_id?: string | null
          crop_cycle_id?: string | null
          evidence_refs?: NonNullable<Json>
          farm_id: string
          field_id?: string | null
          id?: string
          recommendation_text: string
          recommendation_type: string
          requires_expert_review?: boolean
          risk_level?: string
          status?: string
          title: string
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          analysis_run_id?: string | null
          confidence_level?: string | null
          created_at?: string
          created_by_user_id?: string | null
          crop_cycle_id?: string | null
          evidence_refs?: NonNullable<Json>
          farm_id?: string
          field_id?: string | null
          id?: string
          recommendation_text?: string
          recommendation_type?: string
          requires_expert_review?: boolean
          risk_level?: string
          status?: string
          title?: string
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_recommendations_analysis_run_id_fkey"
            columns: ["analysis_run_id"]
            isOneToOne: false
            referencedRelation: "ai_analysis_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_recommendations_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_recommendations_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_recommendations_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_recommendations_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_tree_events: {
        Row: {
          actor_auth_user_id: string | null
          created_at: string
          event_details: NonNullable<Json>
          event_source: string
          event_type: string
          farm_id: string
          id: string
          new_location: unknown
          occurred_at: string
          previous_location: unknown
          tree_id: string
        }
        ComputedFields: never
        Insert: {
          actor_auth_user_id?: string | null
          created_at?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type: string
          farm_id: string
          id?: string
          new_location?: unknown
          occurred_at?: string
          previous_location?: unknown
          tree_id: string
        }
        Update: {
          actor_auth_user_id?: string | null
          created_at?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type?: string
          farm_id?: string
          id?: string
          new_location?: unknown
          occurred_at?: string
          previous_location?: unknown
          tree_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_tree_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_tree_events_tree_farm_fkey"
            columns: ["tree_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_trees"
            referencedColumns: ["id", "farm_id"]
          },
        ]
      }
      farm_trees: {
        Row: {
          age_observed_at: string | null
          age_source: string | null
          age_years: number | null
          created_at: string
          created_by_auth_user_id: string | null
          crop_cycle_id: string | null
          death_cause: string | null
          death_date: string | null
          death_evidence_source: string | null
          farm_id: string
          field_id: string | null
          id: string
          is_location_confirmed: boolean
          lifecycle_status: string
          location: unknown
          location_confirmed_at: string | null
          location_source: string | null
          metadata: NonNullable<Json>
          notes: string | null
          planting_date: string | null
          position_accuracy_m: number | null
          replaced_by_tree_id: string | null
          tree_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_observed_at?: string | null
          age_source?: string | null
          age_years?: number | null
          created_at?: string
          created_by_auth_user_id?: string | null
          crop_cycle_id?: string | null
          death_cause?: string | null
          death_date?: string | null
          death_evidence_source?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          is_location_confirmed?: boolean
          lifecycle_status?: string
          location?: unknown
          location_confirmed_at?: string | null
          location_source?: string | null
          metadata?: NonNullable<Json>
          notes?: string | null
          planting_date?: string | null
          position_accuracy_m?: number | null
          replaced_by_tree_id?: string | null
          tree_code?: string | null
          updated_at?: string
        }
        Update: {
          age_observed_at?: string | null
          age_source?: string | null
          age_years?: number | null
          created_at?: string
          created_by_auth_user_id?: string | null
          crop_cycle_id?: string | null
          death_cause?: string | null
          death_date?: string | null
          death_evidence_source?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          is_location_confirmed?: boolean
          lifecycle_status?: string
          location?: unknown
          location_confirmed_at?: string | null
          location_source?: string | null
          metadata?: NonNullable<Json>
          notes?: string | null
          planting_date?: string | null
          position_accuracy_m?: number | null
          replaced_by_tree_id?: string | null
          tree_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_trees_crop_cycle_farm_fkey"
            columns: ["crop_cycle_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "farm_trees_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_trees_field_farm_fkey"
            columns: ["field_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "farm_trees_replacement_same_farm_fkey"
            columns: ["replaced_by_tree_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_trees"
            referencedColumns: ["id", "farm_id"]
          },
        ]
      }
      farm_weekly_working_hours: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string | null
          farm_id: string
          id: string
          is_working_day: boolean
          start_time: string | null
          updated_at: string
          week_start_date: string
          weekday_index: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          farm_id: string
          id?: string
          is_working_day?: boolean
          start_time?: string | null
          updated_at?: string
          week_start_date: string
          weekday_index: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          farm_id?: string
          id?: string
          is_working_day?: boolean
          start_time?: string | null
          updated_at?: string
          week_start_date?: string
          weekday_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "farm_weekly_working_hours_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_weekly_working_hours_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farmer_authority_consents: {
        Row: {
          consent_scopes: string[]
          consent_version: string
          created_at: string
          expires_at: string | null
          granted_at: string
          granted_by_user_id: string
          id: string
          organization_id: string
          purpose_code: string
          revoked_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_scopes: string[]
          consent_version: string
          created_at?: string
          expires_at?: string | null
          granted_at?: string
          granted_by_user_id: string
          id?: string
          organization_id: string
          purpose_code: string
          revoked_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          consent_scopes?: string[]
          consent_version?: string
          created_at?: string
          expires_at?: string | null
          granted_at?: string
          granted_by_user_id?: string
          id?: string
          organization_id?: string
          purpose_code?: string
          revoked_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farmer_authority_consents_granted_by_user_id_fkey"
            columns: ["granted_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_authority_consents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_authority_consents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farmer_credentials: {
        Row: {
          created_at: string
          credential_ref: string | null
          credential_type: string
          document_ref: string | null
          expires_on: string | null
          farmer_user_id: string
          id: string
          issued_on: string | null
          issuing_body: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by_organization_id: string | null
          reviewed_by_user_id: string | null
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_ref?: string | null
          credential_type: string
          document_ref?: string | null
          expires_on?: string | null
          farmer_user_id: string
          id?: string
          issued_on?: string | null
          issuing_body?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by_organization_id?: string | null
          reviewed_by_user_id?: string | null
          updated_at?: string
          verification_status?: string
        }
        Update: {
          created_at?: string
          credential_ref?: string | null
          credential_type?: string
          document_ref?: string | null
          expires_on?: string | null
          farmer_user_id?: string
          id?: string
          issued_on?: string | null
          issuing_body?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by_organization_id?: string | null
          reviewed_by_user_id?: string | null
          updated_at?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "farmer_credentials_farmer_user_id_fkey"
            columns: ["farmer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_credentials_reviewed_by_organization_id_fkey"
            columns: ["reviewed_by_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_credentials_reviewed_by_user_id_fkey"
            columns: ["reviewed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farmer_public_identifiers: {
        Row: {
          created_at: string
          id: string
          issued_at: string
          public_code: string
          retired_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issued_at?: string
          public_code: string
          retired_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          issued_at?: string
          public_code?: string
          retired_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farmer_public_identifiers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farmer_recognition_awards: {
        Row: {
          award_code: string
          award_level: string
          citation: string
          created_at: string
          farm_id: string | null
          farmer_user_id: string
          id: string
          issued_at: string | null
          issuer_organization_id: string | null
          issuer_type: string
          issuer_user_id: string | null
          public_verification_token: string
          revoked_at: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          award_code: string
          award_level: string
          citation: string
          created_at?: string
          farm_id?: string | null
          farmer_user_id: string
          id?: string
          issued_at?: string | null
          issuer_organization_id?: string | null
          issuer_type?: string
          issuer_user_id?: string | null
          public_verification_token?: string
          revoked_at?: string | null
          status?: string
          title: string
        }
        Update: {
          award_code?: string
          award_level?: string
          citation?: string
          created_at?: string
          farm_id?: string | null
          farmer_user_id?: string
          id?: string
          issued_at?: string | null
          issuer_organization_id?: string | null
          issuer_type?: string
          issuer_user_id?: string | null
          public_verification_token?: string
          revoked_at?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "farmer_recognition_awards_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_recognition_awards_farmer_user_id_fkey"
            columns: ["farmer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_recognition_awards_issuer_organization_id_fkey"
            columns: ["issuer_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmer_recognition_awards_issuer_user_id_fkey"
            columns: ["issuer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      farms: {
        Row: {
          admin_region_id: string | null
          area_unit: string
          country_id: string | null
          created_at: string
          drainage_description: string | null
          export_interest: boolean | null
          farm_district: string | null
          farm_name: string
          farm_province: string | null
          home_region_id: string | null
          id: string
          irrigation_equipment: NonNullable<Json>
          irrigation_method: string | null
          irrigation_notes: string | null
          irrigation_systems: NonNullable<Json>
          organization_id: string | null
          owner_user_id: string
          production_notes: string | null
          registration_profile: NonNullable<Json>
          soil_description: string | null
          status: string
          total_area: number | null
          updated_at: string
          water_source_description: string | null
          water_structures: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          admin_region_id?: string | null
          area_unit?: string
          country_id?: string | null
          created_at?: string
          drainage_description?: string | null
          export_interest?: boolean | null
          farm_district?: string | null
          farm_name: string
          farm_province?: string | null
          home_region_id?: string | null
          id?: string
          irrigation_equipment?: NonNullable<Json>
          irrigation_method?: string | null
          irrigation_notes?: string | null
          irrigation_systems?: NonNullable<Json>
          organization_id?: string | null
          owner_user_id: string
          production_notes?: string | null
          registration_profile?: NonNullable<Json>
          soil_description?: string | null
          status?: string
          total_area?: number | null
          updated_at?: string
          water_source_description?: string | null
          water_structures?: NonNullable<Json>
        }
        Update: {
          admin_region_id?: string | null
          area_unit?: string
          country_id?: string | null
          created_at?: string
          drainage_description?: string | null
          export_interest?: boolean | null
          farm_district?: string | null
          farm_name?: string
          farm_province?: string | null
          home_region_id?: string | null
          id?: string
          irrigation_equipment?: NonNullable<Json>
          irrigation_method?: string | null
          irrigation_notes?: string | null
          irrigation_systems?: NonNullable<Json>
          organization_id?: string | null
          owner_user_id?: string
          production_notes?: string | null
          registration_profile?: NonNullable<Json>
          soil_description?: string | null
          status?: string
          total_area?: number | null
          updated_at?: string
          water_source_description?: string | null
          water_structures?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "farms_admin_region_id_fkey"
            columns: ["admin_region_id"]
            isOneToOne: false
            referencedRelation: "agricultural_admin_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farms_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farms_home_region_id_fkey"
            columns: ["home_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farms_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      institutional_access_audit_events: {
        Row: {
          access_decision: string
          action_code: string
          actor_user_id: string
          country_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          organization_id: string
          purpose_code: string
          request_id: string
          resource_farm_id: string | null
          resource_type: string
          resource_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_decision: string
          action_code: string
          actor_user_id: string
          country_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id: string
          purpose_code: string
          request_id?: string
          resource_farm_id?: string | null
          resource_type: string
          resource_user_id?: string | null
        }
        Update: {
          access_decision?: string
          action_code?: string
          actor_user_id?: string
          country_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string
          purpose_code?: string
          request_id?: string
          resource_farm_id?: string | null
          resource_type?: string
          resource_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "institutional_access_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_access_audit_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_access_audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_access_audit_events_resource_farm_id_fkey"
            columns: ["resource_farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_access_audit_events_resource_user_id_fkey"
            columns: ["resource_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      institutional_message_threads: {
        Row: {
          created_at: string
          created_by_user_id: string
          id: string
          organization_display_name: string | null
          organization_id: string
          recipient_code: string
          recipient_country_id: string | null
          recipient_kind: string
          recipient_user_id: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_user_id: string
          id?: string
          organization_display_name?: string | null
          organization_id: string
          recipient_code: string
          recipient_country_id?: string | null
          recipient_kind: string
          recipient_user_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          id?: string
          organization_display_name?: string | null
          organization_id?: string
          recipient_code?: string
          recipient_country_id?: string | null
          recipient_kind?: string
          recipient_user_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "institutional_message_threads_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_message_threads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_message_threads_recipient_country_id_fkey"
            columns: ["recipient_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_message_threads_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      institutional_messages: {
        Row: {
          created_at: string
          id: string
          message_text: string
          read_at: string | null
          sender_user_id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_text: string
          read_at?: string | null
          sender_user_id: string
          thread_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_text?: string
          read_at?: string | null
          sender_user_id?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "institutional_messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "institutional_message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      institutional_request_events: {
        Row: {
          actor_organization_id: string | null
          actor_user_id: string | null
          event_type: string
          from_status: string | null
          id: string
          is_visible_to_farmer: boolean
          message: string | null
          metadata: NonNullable<Json>
          occurred_at: string
          request_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_organization_id?: string | null
          actor_user_id?: string | null
          event_type: string
          from_status?: string | null
          id?: string
          is_visible_to_farmer?: boolean
          message?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          request_id: string
          to_status?: string | null
        }
        Update: {
          actor_organization_id?: string | null
          actor_user_id?: string | null
          event_type?: string
          from_status?: string | null
          id?: string
          is_visible_to_farmer?: boolean
          message?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          request_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "institutional_request_events_actor_organization_id_fkey"
            columns: ["actor_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_request_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "institutional_service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      institutional_service_requests: {
        Row: {
          acknowledged_at: string | null
          attachments: NonNullable<Json>
          consent_scope: NonNullable<Json>
          external_tracking_reference: string | null
          farm_id: string | null
          farmer_consent_at: string
          farmer_message: string
          farmer_user_id: string
          id: string
          official_reference: string | null
          official_submission_at: string | null
          organization_id: string
          organization_response: string | null
          organization_service_id: string
          rejection_reason: string | null
          request_data: NonNullable<Json>
          request_number: number
          request_title: string
          resolved_at: string | null
          status: string
          submission_mode: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          attachments?: NonNullable<Json>
          consent_scope?: NonNullable<Json>
          external_tracking_reference?: string | null
          farm_id?: string | null
          farmer_consent_at: string
          farmer_message?: string
          farmer_user_id: string
          id?: string
          official_reference?: string | null
          official_submission_at?: string | null
          organization_id: string
          organization_response?: string | null
          organization_service_id: string
          rejection_reason?: string | null
          request_data?: NonNullable<Json>
          request_number?: never
          request_title: string
          resolved_at?: string | null
          status?: string
          submission_mode: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          attachments?: NonNullable<Json>
          consent_scope?: NonNullable<Json>
          external_tracking_reference?: string | null
          farm_id?: string | null
          farmer_consent_at?: string
          farmer_message?: string
          farmer_user_id?: string
          id?: string
          official_reference?: string | null
          official_submission_at?: string | null
          organization_id?: string
          organization_response?: string | null
          organization_service_id?: string
          rejection_reason?: string | null
          request_data?: NonNullable<Json>
          request_number?: never
          request_title?: string
          resolved_at?: string | null
          status?: string
          submission_mode?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "institutional_service_requests_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_service_requests_farmer_user_id_fkey"
            columns: ["farmer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_service_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_service_requests_organization_service_id_fkey"
            columns: ["organization_service_id"]
            isOneToOne: false
            referencedRelation: "organization_services"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_connections: {
        Row: {
          auth_method: string | null
          configuration: NonNullable<Json>
          created_at: string
          credentials_secret_ref: string | null
          environment: string
          id: string
          integration_name: string
          integration_type: string
          organization_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_method?: string | null
          configuration?: NonNullable<Json>
          created_at?: string
          credentials_secret_ref?: string | null
          environment?: string
          id?: string
          integration_name: string
          integration_type: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          auth_method?: string | null
          configuration?: NonNullable<Json>
          created_at?: string
          credentials_secret_ref?: string | null
          environment?: string
          id?: string
          integration_name?: string
          integration_type?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_endpoints: {
        Row: {
          connection_id: string
          created_at: string
          data_domain: string | null
          direction: string
          endpoint_name: string
          endpoint_path: string | null
          http_method: string | null
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          created_at?: string
          data_domain?: string | null
          direction: string
          endpoint_name: string
          endpoint_path?: string | null
          http_method?: string | null
          id?: string
          is_active?: boolean
        }
        Update: {
          connection_id?: string
          created_at?: string
          data_domain?: string | null
          direction?: string
          endpoint_name?: string
          endpoint_path?: string | null
          http_method?: string | null
          id?: string
          is_active?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "integration_endpoints_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "integration_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_logs: {
        Row: {
          connection_id: string
          details: NonNullable<Json>
          event_type: string
          id: string
          message: string | null
          occurred_at: string
          severity: string
          sync_job_id: string | null
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          message?: string | null
          occurred_at?: string
          severity?: string
          sync_job_id?: string | null
        }
        Update: {
          connection_id?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          message?: string | null
          occurred_at?: string
          severity?: string
          sync_job_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "integration_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_logs_sync_job_id_fkey"
            columns: ["sync_job_id"]
            isOneToOne: false
            referencedRelation: "integration_sync_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_sync_jobs: {
        Row: {
          connection_id: string
          created_at: string
          endpoint_id: string | null
          error_summary: string | null
          finished_at: string | null
          id: string
          idempotency_key: string | null
          records_read: number
          records_written: number
          started_at: string | null
          status: string
          sync_direction: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          created_at?: string
          endpoint_id?: string | null
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          records_read?: number
          records_written?: number
          started_at?: string | null
          status?: string
          sync_direction: string
        }
        Update: {
          connection_id?: string
          created_at?: string
          endpoint_id?: string | null
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          records_read?: number
          records_written?: number
          started_at?: string | null
          status?: string
          sync_direction?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_sync_jobs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "integration_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_sync_jobs_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "integration_endpoints"
            referencedColumns: ["id"]
          },
        ]
      }
      irrigation_events: {
        Row: {
          created_at: string
          crop_cycle_id: string | null
          duration_minutes: number | null
          ended_at: string | null
          farm_id: string
          field_id: string | null
          id: string
          irrigation_method: string
          notes: string | null
          recorded_by: string | null
          started_at: string
          water_source: string | null
          water_volume_m3: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crop_cycle_id?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          farm_id: string
          field_id?: string | null
          id?: string
          irrigation_method: string
          notes?: string | null
          recorded_by?: string | null
          started_at: string
          water_source?: string | null
          water_volume_m3?: number | null
        }
        Update: {
          created_at?: string
          crop_cycle_id?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          farm_id?: string
          field_id?: string | null
          id?: string
          irrigation_method?: string
          notes?: string | null
          recorded_by?: string | null
          started_at?: string
          water_source?: string | null
          water_volume_m3?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "irrigation_events_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "irrigation_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "irrigation_events_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "irrigation_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      irrigation_network_edge_events: {
        Row: {
          actor_auth_user_id: string | null
          created_at: string
          edge_id: string
          event_details: NonNullable<Json>
          event_source: string
          event_type: string
          farm_id: string
          id: string
          new_state: Json | null
          occurred_at: string
          previous_state: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_auth_user_id?: string | null
          created_at?: string
          edge_id: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type: string
          farm_id: string
          id?: string
          new_state?: Json | null
          occurred_at?: string
          previous_state?: Json | null
        }
        Update: {
          actor_auth_user_id?: string | null
          created_at?: string
          edge_id?: string
          event_details?: NonNullable<Json>
          event_source?: string
          event_type?: string
          farm_id?: string
          id?: string
          new_state?: Json | null
          occurred_at?: string
          previous_state?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "irrigation_network_edge_events_edge_farm_fkey"
            columns: ["edge_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "irrigation_network_edges"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "irrigation_network_edge_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      irrigation_network_edges: {
        Row: {
          connection_confirmed_at: string | null
          connection_source: string
          created_at: string
          created_by_auth_user_id: string | null
          farm_id: string
          flow_direction: string
          from_asset_id: string | null
          id: string
          irrigation_zone_feature_id: string | null
          is_connection_confirmed: boolean
          line_feature_id: string
          metadata: NonNullable<Json>
          network_role: string
          notes: string | null
          status: string
          to_asset_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connection_confirmed_at?: string | null
          connection_source?: string
          created_at?: string
          created_by_auth_user_id?: string | null
          farm_id: string
          flow_direction?: string
          from_asset_id?: string | null
          id?: string
          irrigation_zone_feature_id?: string | null
          is_connection_confirmed?: boolean
          line_feature_id: string
          metadata?: NonNullable<Json>
          network_role?: string
          notes?: string | null
          status?: string
          to_asset_id?: string | null
          updated_at?: string
        }
        Update: {
          connection_confirmed_at?: string | null
          connection_source?: string
          created_at?: string
          created_by_auth_user_id?: string | null
          farm_id?: string
          flow_direction?: string
          from_asset_id?: string | null
          id?: string
          irrigation_zone_feature_id?: string | null
          is_connection_confirmed?: boolean
          line_feature_id?: string
          metadata?: NonNullable<Json>
          network_role?: string
          notes?: string | null
          status?: string
          to_asset_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "irrigation_network_edges_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "irrigation_network_edges_from_asset_farm_fkey"
            columns: ["from_asset_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_assets"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "irrigation_network_edges_line_farm_fkey"
            columns: ["line_feature_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_map_features"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "irrigation_network_edges_to_asset_farm_fkey"
            columns: ["to_asset_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_assets"
            referencedColumns: ["id", "farm_id"]
          },
          {
            foreignKeyName: "irrigation_network_edges_zone_farm_fkey"
            columns: ["irrigation_zone_feature_id", "farm_id"]
            isOneToOne: false
            referencedRelation: "farm_map_features"
            referencedColumns: ["id", "farm_id"]
          },
        ]
      }
      job_applications: {
        Row: {
          applicant_user_id: string
          cover_message: string | null
          created_at: string
          id: string
          job_id: string
          proposed_pay: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_user_id: string
          cover_message?: string | null
          created_at?: string
          id?: string
          job_id: string
          proposed_pay?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          applicant_user_id?: string
          cover_message?: string | null
          created_at?: string
          id?: string
          job_id?: string
          proposed_pay?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_listings: {
        Row: {
          category: string
          city: string | null
          country_id: string | null
          created_at: string
          description: string
          employer_user_id: string
          employment_type: string
          ends_on: string | null
          experience_min_years: number | null
          expires_at: string | null
          farm_id: string | null
          id: string
          location_label: string | null
          pay_currency: string | null
          pay_max: number | null
          pay_min: number | null
          pay_type: string
          region: string | null
          required_skills: string[]
          starts_on: string | null
          status: string
          title: string
          updated_at: string
          worker_count: number
        }
        ComputedFields: never
        Insert: {
          category: string
          city?: string | null
          country_id?: string | null
          created_at?: string
          description: string
          employer_user_id: string
          employment_type: string
          ends_on?: string | null
          experience_min_years?: number | null
          expires_at?: string | null
          farm_id?: string | null
          id?: string
          location_label?: string | null
          pay_currency?: string | null
          pay_max?: number | null
          pay_min?: number | null
          pay_type?: string
          region?: string | null
          required_skills?: string[]
          starts_on?: string | null
          status?: string
          title: string
          updated_at?: string
          worker_count?: number
        }
        Update: {
          category?: string
          city?: string | null
          country_id?: string | null
          created_at?: string
          description?: string
          employer_user_id?: string
          employment_type?: string
          ends_on?: string | null
          experience_min_years?: number | null
          expires_at?: string | null
          farm_id?: string | null
          id?: string
          location_label?: string | null
          pay_currency?: string | null
          pay_max?: number | null
          pay_min?: number | null
          pay_type?: string
          region?: string | null
          required_skills?: string[]
          starts_on?: string | null
          status?: string
          title?: string
          updated_at?: string
          worker_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "job_listings_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_listings_employer_user_id_fkey"
            columns: ["employer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_listings_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      job_profiles: {
        Row: {
          availability: string
          bio: string | null
          city: string | null
          country_id: string | null
          created_at: string
          display_name: string
          employment_preferences: string[]
          expected_pay_max: number | null
          expected_pay_min: number | null
          experience_years: number | null
          headline: string | null
          id: string
          is_published: boolean
          location_label: string | null
          pay_currency: string | null
          region: string | null
          skills: string[]
          updated_at: string
          user_id: string
          worker_type: string
        }
        ComputedFields: never
        Insert: {
          availability?: string
          bio?: string | null
          city?: string | null
          country_id?: string | null
          created_at?: string
          display_name: string
          employment_preferences?: string[]
          expected_pay_max?: number | null
          expected_pay_min?: number | null
          experience_years?: number | null
          headline?: string | null
          id?: string
          is_published?: boolean
          location_label?: string | null
          pay_currency?: string | null
          region?: string | null
          skills?: string[]
          updated_at?: string
          user_id: string
          worker_type?: string
        }
        Update: {
          availability?: string
          bio?: string | null
          city?: string | null
          country_id?: string | null
          created_at?: string
          display_name?: string
          employment_preferences?: string[]
          expected_pay_max?: number | null
          expected_pay_min?: number | null
          experience_years?: number | null
          headline?: string | null
          id?: string
          is_published?: boolean
          location_label?: string | null
          pay_currency?: string | null
          region?: string | null
          skills?: string[]
          updated_at?: string
          user_id?: string
          worker_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      location_permissions: {
        Row: {
          consent_status: string
          consent_version: string
          farm_id: string | null
          id: string
          purpose: string
          recorded_at: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_status: string
          consent_version: string
          farm_id?: string | null
          id?: string
          purpose: string
          recorded_at?: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          consent_status?: string
          consent_version?: string
          farm_id?: string | null
          id?: string
          purpose?: string
          recorded_at?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_permissions_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_buyer_requirements: {
        Row: {
          buyer_label: string
          buyer_type: string
          buyer_user_id: string
          certifications: string[]
          city: string | null
          country: string | null
          created_at: string
          crop_name: string
          id: string
          logistics_requirements: string | null
          needed_by: string | null
          organization_id: string
          packaging_requirements: string | null
          quality_requirements: string | null
          region: string | null
          status: string
          target_quantity: number | null
          unit_label: string
          updated_at: string
          variety_label: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_label: string
          buyer_type?: string
          buyer_user_id: string
          certifications?: string[]
          city?: string | null
          country?: string | null
          created_at?: string
          crop_name: string
          id?: string
          logistics_requirements?: string | null
          needed_by?: string | null
          organization_id: string
          packaging_requirements?: string | null
          quality_requirements?: string | null
          region?: string | null
          status?: string
          target_quantity?: number | null
          unit_label?: string
          updated_at?: string
          variety_label?: string | null
        }
        Update: {
          buyer_label?: string
          buyer_type?: string
          buyer_user_id?: string
          certifications?: string[]
          city?: string | null
          country?: string | null
          created_at?: string
          crop_name?: string
          id?: string
          logistics_requirements?: string | null
          needed_by?: string | null
          organization_id?: string
          packaging_requirements?: string | null
          quality_requirements?: string | null
          region?: string | null
          status?: string
          target_quantity?: number | null
          unit_label?: string
          updated_at?: string
          variety_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_buyer_requirements_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_buyer_requirements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_cart_items: {
        Row: {
          buyer_user_id: string
          created_at: string
          id: string
          product_id: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_user_id: string
          created_at?: string
          id?: string
          product_id: string
          quantity: number
          updated_at?: string
        }
        Update: {
          buyer_user_id?: string
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_cart_items_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_categories: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          market_section: string
          name_en: string
          name_fa: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          market_section: string
          name_en: string
          name_fa: string
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          market_section?: string
          name_en?: string
          name_fa?: string
          sort_order?: number
        }
        Relationships: []
      }
      marketplace_conversations: {
        Row: {
          buyer_requirement_id: string | null
          buyer_user_id: string
          created_at: string
          id: string
          produce_offer_id: string | null
          quote_request_id: string | null
          seller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_requirement_id?: string | null
          buyer_user_id: string
          created_at?: string
          id?: string
          produce_offer_id?: string | null
          quote_request_id?: string | null
          seller_id: string
          updated_at?: string
        }
        Update: {
          buyer_requirement_id?: string | null
          buyer_user_id?: string
          created_at?: string
          id?: string
          produce_offer_id?: string | null
          quote_request_id?: string | null
          seller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_conversations_buyer_requirement_id_fkey"
            columns: ["buyer_requirement_id"]
            isOneToOne: false
            referencedRelation: "marketplace_buyer_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_conversations_buyer_requirement_id_fkey"
            columns: ["buyer_requirement_id"]
            isOneToOne: false
            referencedRelation: "marketplace_buyer_requirements_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_conversations_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_conversations_produce_offer_id_fkey"
            columns: ["produce_offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_conversations_produce_offer_id_fkey"
            columns: ["produce_offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_conversations_quote_request_id_fkey"
            columns: ["quote_request_id"]
            isOneToOne: true
            referencedRelation: "marketplace_quote_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_conversations_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_external_outreach: {
        Row: {
          approved_at: string | null
          channel: string
          created_at: string
          destination: string
          farmer_consent_at: string | null
          id: string
          manually_sent_at: string | null
          message_draft: string
          offer_id: string
          recipient_name: string
          reply_received_at: string | null
          reply_text: string | null
          seller_id: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          channel: string
          created_at?: string
          destination: string
          farmer_consent_at?: string | null
          id?: string
          manually_sent_at?: string | null
          message_draft: string
          offer_id: string
          recipient_name: string
          reply_received_at?: string | null
          reply_text?: string | null
          seller_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          channel?: string
          created_at?: string
          destination?: string
          farmer_consent_at?: string | null
          id?: string
          manually_sent_at?: string | null
          message_draft?: string
          offer_id?: string
          recipient_name?: string
          reply_received_at?: string | null
          reply_text?: string | null
          seller_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_external_outreach_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_external_outreach_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_external_outreach_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_invoices: {
        Row: {
          created_at: string
          currency: string
          id: string
          invoice_number: string
          issued_at: string | null
          order_id: string
          status: string
          subtotal: number
          tax_amount: number
          tax_status: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          id?: string
          invoice_number: string
          issued_at?: string | null
          order_id: string
          status?: string
          subtotal: number
          tax_amount?: number
          tax_status?: string
          total_amount: number
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          invoice_number?: string
          issued_at?: string | null
          order_id?: string
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "marketplace_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_manus_offer_briefs: {
        Row: {
          approved_at: string
          created_at: string
          id: string
          offer_id: string
          revoked_at: string | null
          seller_id: string
          snapshot: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          created_at?: string
          id?: string
          offer_id: string
          revoked_at?: string | null
          seller_id: string
          snapshot: NonNullable<Json>
          status?: string
        }
        Update: {
          approved_at?: string
          created_at?: string
          id?: string
          offer_id?: string
          revoked_at?: string | null
          seller_id?: string
          snapshot?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_manus_offer_briefs_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_manus_offer_briefs_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_manus_offer_briefs_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_messages: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          message_text: string
          read_at: string | null
          sender_user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          message_text: string
          read_at?: string | null
          sender_user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          message_text?: string
          read_at?: string | null
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "marketplace_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_offer_media: {
        Row: {
          consented_at: string
          consented_by: string
          created_at: string
          farm_document_id: string
          id: string
          offer_id: string
          published_at: string | null
          revoked_at: string | null
          seller_id: string
          status: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          consented_at?: string
          consented_by: string
          created_at?: string
          farm_document_id: string
          id?: string
          offer_id: string
          published_at?: string | null
          revoked_at?: string | null
          seller_id: string
          status?: string
          storage_path: string
        }
        Update: {
          consented_at?: string
          consented_by?: string
          created_at?: string
          farm_document_id?: string
          id?: string
          offer_id?: string
          published_at?: string | null
          revoked_at?: string | null
          seller_id?: string
          status?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_offer_media_consented_by_fkey"
            columns: ["consented_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_offer_media_farm_document_id_fkey"
            columns: ["farm_document_id"]
            isOneToOne: false
            referencedRelation: "farm_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_offer_media_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_offer_media_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_offer_media_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_order_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          order_id: string
          product_id: string | null
          product_name_snapshot: string
          product_snapshot: NonNullable<Json>
          quantity: number
          sku_snapshot: string | null
          unit_label: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          line_total: number
          order_id: string
          product_id?: string | null
          product_name_snapshot: string
          product_snapshot?: NonNullable<Json>
          quantity: number
          sku_snapshot?: string | null
          unit_label: string
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: number
          order_id?: string
          product_id?: string | null
          product_name_snapshot?: string
          product_snapshot?: NonNullable<Json>
          quantity?: number
          sku_snapshot?: string | null
          unit_label?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "marketplace_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_orders: {
        Row: {
          buyer_note: string | null
          buyer_user_id: string
          currency: string
          discount_amount: number
          fulfillment_status: string
          id: string
          order_number: string
          payment_status: string
          placed_at: string
          reservation_expires_at: string
          seller_id: string
          seller_note: string | null
          shipping_address: NonNullable<Json>
          shipping_amount: number
          status: string
          subtotal: number
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_note?: string | null
          buyer_user_id: string
          currency: string
          discount_amount?: number
          fulfillment_status?: string
          id?: string
          order_number: string
          payment_status?: string
          placed_at?: string
          reservation_expires_at?: string
          seller_id: string
          seller_note?: string | null
          shipping_address?: NonNullable<Json>
          shipping_amount?: number
          status?: string
          subtotal: number
          total_amount: number
          updated_at?: string
        }
        Update: {
          buyer_note?: string | null
          buyer_user_id?: string
          currency?: string
          discount_amount?: number
          fulfillment_status?: string
          id?: string
          order_number?: string
          payment_status?: string
          placed_at?: string
          reservation_expires_at?: string
          seller_id?: string
          seller_note?: string | null
          shipping_address?: NonNullable<Json>
          shipping_amount?: number
          status?: string
          subtotal?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_orders_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_orders_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_payment_events: {
        Row: {
          amount: number
          created_at: string
          currency: string
          event_type: string
          id: string
          order_id: string
          provider: string
          provider_event_id: string
          raw_reference: NonNullable<Json>
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          event_type: string
          id?: string
          order_id: string
          provider: string
          provider_event_id: string
          raw_reference?: NonNullable<Json>
          verified_at: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          event_type?: string
          id?: string
          order_id?: string
          provider?: string
          provider_event_id?: string
          raw_reference?: NonNullable<Json>
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_payment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "marketplace_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_price_observations: {
        Row: {
          created_at: string
          currency: string
          destination_country: string
          id: string
          market_region: string | null
          notes: string | null
          observed_at: string
          price_max: number
          price_min: number
          product_id: string
          quality_grade: string | null
          seller_id: string
          source_name: string
          source_url: string | null
          source_verified: boolean
          trade_basis: string
          unit_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          destination_country: string
          id?: string
          market_region?: string | null
          notes?: string | null
          observed_at: string
          price_max: number
          price_min: number
          product_id: string
          quality_grade?: string | null
          seller_id: string
          source_name: string
          source_url?: string | null
          source_verified?: boolean
          trade_basis?: string
          unit_label: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          destination_country?: string
          id?: string
          market_region?: string | null
          notes?: string | null
          observed_at?: string
          price_max?: number
          price_min?: number
          product_id?: string
          quality_grade?: string | null
          seller_id?: string
          source_name?: string
          source_url?: string | null
          source_verified?: boolean
          trade_basis?: string
          unit_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_price_observations_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_price_observations_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_produce_offers: {
        Row: {
          availability_state: string
          buyer_disclosure_level: string
          created_at: string
          crop_cycle_id: string
          expected_quantity: number | null
          expected_ready_date: string | null
          external_outreach_allowed: boolean
          farm_id: string
          farmer_approved_at: string | null
          farmer_approved_by: string | null
          id: string
          offer_status: string
          packaging_capabilities: string[]
          product_id: string
          public_farm_name: string | null
          public_producer_name: string | null
          quality_claims: string | null
          quality_evidence_status: string
          quantity_confidence: string
          quantity_source: string
          seller_id: string
          unit_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          availability_state?: string
          buyer_disclosure_level?: string
          created_at?: string
          crop_cycle_id: string
          expected_quantity?: number | null
          expected_ready_date?: string | null
          external_outreach_allowed?: boolean
          farm_id: string
          farmer_approved_at?: string | null
          farmer_approved_by?: string | null
          id?: string
          offer_status?: string
          packaging_capabilities?: string[]
          product_id: string
          public_farm_name?: string | null
          public_producer_name?: string | null
          quality_claims?: string | null
          quality_evidence_status?: string
          quantity_confidence?: string
          quantity_source?: string
          seller_id: string
          unit_label?: string
          updated_at?: string
        }
        Update: {
          availability_state?: string
          buyer_disclosure_level?: string
          created_at?: string
          crop_cycle_id?: string
          expected_quantity?: number | null
          expected_ready_date?: string | null
          external_outreach_allowed?: boolean
          farm_id?: string
          farmer_approved_at?: string | null
          farmer_approved_by?: string | null
          id?: string
          offer_status?: string
          packaging_capabilities?: string[]
          product_id?: string
          public_farm_name?: string | null
          public_producer_name?: string | null
          quality_claims?: string | null
          quality_evidence_status?: string
          quantity_confidence?: string
          quantity_source?: string
          seller_id?: string
          unit_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_produce_offers_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_produce_offers_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_produce_offers_farmer_approved_by_fkey"
            columns: ["farmer_approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_produce_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_produce_offers_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_product_external_links: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          label: string
          link_type: string
          product_id: string
          seller_id: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          label: string
          link_type: string
          product_id: string
          seller_id: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          label?: string
          link_type?: string
          product_id?: string
          seller_id?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_product_external_links_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_product_external_links_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_product_service_needs: {
        Row: {
          created_at: string
          description: string | null
          id: string
          notes: string | null
          organization_service_id: string | null
          product_id: string | null
          provider_contact: string | null
          provider_name: string | null
          provider_url: string | null
          seller_id: string
          service_code: string
          status: string
          target_date: string | null
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          notes?: string | null
          organization_service_id?: string | null
          product_id?: string | null
          provider_contact?: string | null
          provider_name?: string | null
          provider_url?: string | null
          seller_id: string
          service_code: string
          status?: string
          target_date?: string | null
          updated_at?: string
          urgency?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          notes?: string | null
          organization_service_id?: string | null
          product_id?: string | null
          provider_contact?: string | null
          provider_name?: string | null
          provider_url?: string | null
          seller_id?: string
          service_code?: string
          status?: string
          target_date?: string | null
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_product_service_needs_organization_service_id_fkey"
            columns: ["organization_service_id"]
            isOneToOne: false
            referencedRelation: "organization_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_product_service_needs_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_product_service_needs_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_products: {
        Row: {
          available_until: string | null
          category_id: string
          created_at: string
          currency: string
          description: string | null
          harvest_at: string | null
          id: string
          image_urls: NonNullable<Json>
          is_sarina_premium: boolean
          license_reference: string | null
          market_section: string
          minimum_order_qty: number
          name: string
          origin_country: string | null
          origin_region: string | null
          price: number | null
          pricing_model: string
          published_at: string | null
          quality_grade: string | null
          regulated: boolean
          regulatory_metadata: NonNullable<Json>
          regulatory_reviewed_at: string | null
          regulatory_status: string
          reserved_qty: number
          seller_id: string
          sku: string | null
          specifications: NonNullable<Json>
          status: string
          stock_qty: number | null
          unit_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available_until?: string | null
          category_id: string
          created_at?: string
          currency?: string
          description?: string | null
          harvest_at?: string | null
          id?: string
          image_urls?: NonNullable<Json>
          is_sarina_premium?: boolean
          license_reference?: string | null
          market_section: string
          minimum_order_qty?: number
          name: string
          origin_country?: string | null
          origin_region?: string | null
          price?: number | null
          pricing_model?: string
          published_at?: string | null
          quality_grade?: string | null
          regulated?: boolean
          regulatory_metadata?: NonNullable<Json>
          regulatory_reviewed_at?: string | null
          regulatory_status?: string
          reserved_qty?: number
          seller_id: string
          sku?: string | null
          specifications?: NonNullable<Json>
          status?: string
          stock_qty?: number | null
          unit_label?: string
          updated_at?: string
        }
        Update: {
          available_until?: string | null
          category_id?: string
          created_at?: string
          currency?: string
          description?: string | null
          harvest_at?: string | null
          id?: string
          image_urls?: NonNullable<Json>
          is_sarina_premium?: boolean
          license_reference?: string | null
          market_section?: string
          minimum_order_qty?: number
          name?: string
          origin_country?: string | null
          origin_region?: string | null
          price?: number | null
          pricing_model?: string
          published_at?: string | null
          quality_grade?: string | null
          regulated?: boolean
          regulatory_metadata?: NonNullable<Json>
          regulatory_reviewed_at?: string | null
          regulatory_status?: string
          reserved_qty?: number
          seller_id?: string
          sku?: string | null
          specifications?: NonNullable<Json>
          status?: string
          stock_qty?: number | null
          unit_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "marketplace_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_products_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_quote_requests: {
        Row: {
          buyer_user_id: string
          created_at: string
          id: string
          message: string
          product_id: string | null
          quantity: number | null
          seller_id: string
          seller_response: string | null
          status: string
          unit_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_user_id: string
          created_at?: string
          id?: string
          message: string
          product_id?: string | null
          quantity?: number | null
          seller_id: string
          seller_response?: string | null
          status?: string
          unit_label?: string | null
          updated_at?: string
        }
        Update: {
          buyer_user_id?: string
          created_at?: string
          id?: string
          message?: string
          product_id?: string | null
          quantity?: number | null
          seller_id?: string
          seller_response?: string | null
          status?: string
          unit_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_quote_requests_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_quote_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_quote_requests_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_sales_leads: {
        Row: {
          buyer_name: string
          buyer_type: string
          city: string | null
          contact_email: string | null
          contact_method: string | null
          contact_name: string | null
          contact_phone: string | null
          country: string | null
          created_at: string
          currency: string
          expected_unit_price: number | null
          id: string
          need_description: string | null
          next_action: string | null
          next_action_at: string | null
          notes: string | null
          product_id: string | null
          provenance: NonNullable<Json>
          region: string | null
          seller_id: string
          source_name: string | null
          source_type: string
          source_url: string | null
          stage: string
          target_quantity: number | null
          unit_label: string | null
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          buyer_name: string
          buyer_type?: string
          city?: string | null
          contact_email?: string | null
          contact_method?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          currency?: string
          expected_unit_price?: number | null
          id?: string
          need_description?: string | null
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          product_id?: string | null
          provenance?: NonNullable<Json>
          region?: string | null
          seller_id: string
          source_name?: string | null
          source_type?: string
          source_url?: string | null
          stage?: string
          target_quantity?: number | null
          unit_label?: string | null
          updated_at?: string
          verification_status?: string
        }
        Update: {
          buyer_name?: string
          buyer_type?: string
          city?: string | null
          contact_email?: string | null
          contact_method?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          currency?: string
          expected_unit_price?: number | null
          id?: string
          need_description?: string | null
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          product_id?: string | null
          provenance?: NonNullable<Json>
          region?: string | null
          seller_id?: string
          source_name?: string | null
          source_type?: string
          source_url?: string | null
          stage?: string
          target_quantity?: number | null
          unit_label?: string | null
          updated_at?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_sales_leads_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_sales_leads_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_sales_tasks: {
        Row: {
          completion_note: string | null
          created_at: string
          due_at: string | null
          farm_id: string | null
          id: string
          lead_id: string | null
          notes: string | null
          priority: string
          product_id: string | null
          seller_id: string
          status: string
          task_type: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completion_note?: string | null
          created_at?: string
          due_at?: string | null
          farm_id?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          priority?: string
          product_id?: string | null
          seller_id: string
          status?: string
          task_type?: string
          title: string
          updated_at?: string
        }
        Update: {
          completion_note?: string | null
          created_at?: string
          due_at?: string | null
          farm_id?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          priority?: string
          product_id?: string | null
          seller_id?: string
          status?: string
          task_type?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_sales_tasks_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_sales_tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sales_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_sales_tasks_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_sales_tasks_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_seller_change_requests: {
        Row: {
          created_at: string
          id: string
          proposed_changes: NonNullable<Json>
          reason: string | null
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          seller_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          proposed_changes: NonNullable<Json>
          reason?: string | null
          requested_by: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          seller_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          proposed_changes?: NonNullable<Json>
          reason?: string | null
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          seller_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_seller_change_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_seller_change_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_seller_change_requests_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_sellers: {
        Row: {
          city: string | null
          contact_email: string | null
          contact_phone: string | null
          country_code: string | null
          created_at: string
          description: string | null
          display_name: string
          id: string
          is_produce_market_profile: boolean
          legal_name: string | null
          organization_id: string | null
          owner_user_id: string
          region: string | null
          seller_type: string
          updated_at: string
          verification_notes: string | null
          verification_status: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          country_code?: string | null
          created_at?: string
          description?: string | null
          display_name: string
          id?: string
          is_produce_market_profile?: boolean
          legal_name?: string | null
          organization_id?: string | null
          owner_user_id: string
          region?: string | null
          seller_type: string
          updated_at?: string
          verification_notes?: string | null
          verification_status?: string
          website_url?: string | null
        }
        Update: {
          city?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          country_code?: string | null
          created_at?: string
          description?: string | null
          display_name?: string
          id?: string
          is_produce_market_profile?: boolean
          legal_name?: string | null
          organization_id?: string | null
          owner_user_id?: string
          region?: string | null
          seller_type?: string
          updated_at?: string
          verification_notes?: string | null
          verification_status?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_sellers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_sellers_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_shipments: {
        Row: {
          carrier_name: string | null
          created_at: string
          delivered_at: string | null
          estimated_delivery: string | null
          id: string
          notes: string | null
          order_id: string
          seller_id: string
          shipped_at: string | null
          status: string
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_name?: string | null
          created_at?: string
          delivered_at?: string | null
          estimated_delivery?: string | null
          id?: string
          notes?: string | null
          order_id: string
          seller_id: string
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
        }
        Update: {
          carrier_name?: string | null
          created_at?: string
          delivered_at?: string | null
          estimated_delivery?: string | null
          id?: string
          notes?: string | null
          order_id?: string
          seller_id?: string
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "marketplace_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_shipments_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_trade_checklist_items: {
        Row: {
          category: string
          created_at: string
          id: string
          item_code: string
          notes: string | null
          provider_name: string | null
          route_id: string
          seller_id: string
          source_url: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          item_code: string
          notes?: string | null
          provider_name?: string | null
          route_id: string
          seller_id: string
          source_url?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          item_code?: string
          notes?: string | null
          provider_name?: string | null
          route_id?: string
          seller_id?: string
          source_url?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_trade_checklist_items_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_trade_checklist_route_seller_fk"
            columns: ["route_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_trade_routes"
            referencedColumns: ["id", "seller_id"]
          },
        ]
      }
      marketplace_trade_cost_models: {
        Row: {
          assumptions: NonNullable<Json>
          calculated_unit_cost: number
          certification_cost: number
          contingency_percent: number
          created_at: string
          currency: string
          customs_cost: number
          destination_country: string
          farmgate_cost: number
          grading_cost: number
          id: string
          inland_transport_cost: number
          insurance_cost: number
          international_freight_cost: number
          notes: string | null
          other_cost: number
          packaging_cost: number
          platform_fee_percent: number
          product_id: string
          seller_id: string
          storage_cost: number
          suggested_unit_price: number
          target_margin_percent: number
          unit_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assumptions?: NonNullable<Json>
          calculated_unit_cost: number
          certification_cost?: number
          contingency_percent?: number
          created_at?: string
          currency?: string
          customs_cost?: number
          destination_country: string
          farmgate_cost?: number
          grading_cost?: number
          id?: string
          inland_transport_cost?: number
          insurance_cost?: number
          international_freight_cost?: number
          notes?: string | null
          other_cost?: number
          packaging_cost?: number
          platform_fee_percent?: number
          product_id: string
          seller_id: string
          storage_cost?: number
          suggested_unit_price: number
          target_margin_percent?: number
          unit_label: string
          updated_at?: string
        }
        Update: {
          assumptions?: NonNullable<Json>
          calculated_unit_cost?: number
          certification_cost?: number
          contingency_percent?: number
          created_at?: string
          currency?: string
          customs_cost?: number
          destination_country?: string
          farmgate_cost?: number
          grading_cost?: number
          id?: string
          inland_transport_cost?: number
          insurance_cost?: number
          international_freight_cost?: number
          notes?: string | null
          other_cost?: number
          packaging_cost?: number
          platform_fee_percent?: number
          product_id?: string
          seller_id?: string
          storage_cost?: number
          suggested_unit_price?: number
          target_margin_percent?: number
          unit_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_trade_cost_models_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_trade_cost_models_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_trade_routes: {
        Row: {
          created_at: string
          destination_country: string
          hs_code: string | null
          id: string
          incoterm: string | null
          notes: string | null
          product_id: string
          seller_id: string
          shipment_mode: string
          status: string
          target_buyer_type: string
          target_quantity: number | null
          unit_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination_country: string
          hs_code?: string | null
          id?: string
          incoterm?: string | null
          notes?: string | null
          product_id: string
          seller_id: string
          shipment_mode?: string
          status?: string
          target_buyer_type?: string
          target_quantity?: number | null
          unit_label?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          destination_country?: string
          hs_code?: string | null
          id?: string
          incoterm?: string | null
          notes?: string | null
          product_id?: string
          seller_id?: string
          shipment_mode?: string
          status?: string
          target_buyer_type?: string
          target_quantity?: number | null
          unit_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_trade_routes_product_seller_fk"
            columns: ["product_id", "seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id", "seller_id"]
          },
          {
            foreignKeyName: "marketplace_trade_routes_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      messaging_channels: {
        Row: {
          channel_code: string
          channel_type: string
          display_name: string
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          channel_code: string
          channel_type: string
          display_name: string
          id?: string
          is_active?: boolean
        }
        Update: {
          channel_code?: string
          channel_type?: string
          display_name?: string
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      messaging_connections: {
        Row: {
          channel_id: string
          configuration: NonNullable<Json>
          connection_status: string
          country_id: string | null
          created_at: string
          credentials_secret_ref: string | null
          external_account_ref: string | null
          id: string
          organization_id: string | null
          provider_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          configuration?: NonNullable<Json>
          connection_status?: string
          country_id?: string | null
          created_at?: string
          credentials_secret_ref?: string | null
          external_account_ref?: string | null
          id?: string
          organization_id?: string | null
          provider_name?: string | null
          updated_at?: string
        }
        Update: {
          channel_id?: string
          configuration?: NonNullable<Json>
          connection_status?: string
          country_id?: string | null
          created_at?: string
          credentials_secret_ref?: string | null
          external_account_ref?: string | null
          id?: string
          organization_id?: string | null
          provider_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messaging_connections_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "messaging_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messaging_connections_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messaging_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_access_scopes: {
        Row: {
          country_id: string | null
          created_at: string
          created_by_user_id: string | null
          id: string
          label: string | null
          organization_id: string
          scope_type: string
          target_admin_region_id: string | null
          target_farm_id: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          id?: string
          label?: string | null
          organization_id: string
          scope_type: string
          target_admin_region_id?: string | null
          target_farm_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          country_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          id?: string
          label?: string | null
          organization_id?: string
          scope_type?: string
          target_admin_region_id?: string | null
          target_farm_id?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_access_scopes_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_access_scopes_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_access_scopes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_access_scopes_target_admin_region_id_fkey"
            columns: ["target_admin_region_id"]
            isOneToOne: false
            referencedRelation: "agricultural_admin_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_access_scopes_target_farm_id_fkey"
            columns: ["target_farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_access_scopes_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_applications: {
        Row: {
          address: string | null
          applicant_user_id: string
          city: string | null
          contact_email: string | null
          contact_phone: string | null
          contact_phones: string[]
          country_id: string | null
          country_name: string | null
          created_at: string
          description: string | null
          display_name: string
          id: string
          latitude: number | null
          legal_documents: NonNullable<Json>
          legal_name: string
          longitude: number | null
          office_locations: NonNullable<Json>
          organization_type: string
          registration_number: string | null
          service_regions: string[]
          social_links: NonNullable<Json>
          status: string
          submitted_at: string
          support_areas: string[]
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          applicant_user_id: string
          city?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          contact_phones?: string[]
          country_id?: string | null
          country_name?: string | null
          created_at?: string
          description?: string | null
          display_name: string
          id?: string
          latitude?: number | null
          legal_documents?: NonNullable<Json>
          legal_name: string
          longitude?: number | null
          office_locations?: NonNullable<Json>
          organization_type: string
          registration_number?: string | null
          service_regions?: string[]
          social_links?: NonNullable<Json>
          status?: string
          submitted_at?: string
          support_areas?: string[]
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          address?: string | null
          applicant_user_id?: string
          city?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          contact_phones?: string[]
          country_id?: string | null
          country_name?: string | null
          created_at?: string
          description?: string | null
          display_name?: string
          id?: string
          latitude?: number | null
          legal_documents?: NonNullable<Json>
          legal_name?: string
          longitude?: number | null
          office_locations?: NonNullable<Json>
          organization_type?: string
          registration_number?: string | null
          service_regions?: string[]
          social_links?: NonNullable<Json>
          status?: string
          submitted_at?: string
          support_areas?: string[]
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_applications_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_audit_events: {
        Row: {
          actor_user_id: string | null
          details: NonNullable<Json>
          event_code: string
          id: string
          occurred_at: string
          organization_id: string | null
          subject_id: string | null
          subject_type: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          details?: NonNullable<Json>
          event_code: string
          id?: string
          occurred_at?: string
          organization_id?: string | null
          subject_id?: string | null
          subject_type?: string | null
        }
        Update: {
          actor_user_id?: string | null
          details?: NonNullable<Json>
          event_code?: string
          id?: string
          occurred_at?: string
          organization_id?: string | null
          subject_id?: string | null
          subject_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_audit_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_capabilities: {
        Row: {
          capability_code: string
          configuration: NonNullable<Json>
          created_at: string
          id: string
          is_enabled: boolean
          organization_id: string
          updated_at: string
          updated_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          capability_code: string
          configuration?: NonNullable<Json>
          created_at?: string
          id?: string
          is_enabled?: boolean
          organization_id: string
          updated_at?: string
          updated_by_user_id?: string | null
        }
        Update: {
          capability_code?: string
          configuration?: NonNullable<Json>
          created_at?: string
          id?: string
          is_enabled?: boolean
          organization_id?: string
          updated_at?: string
          updated_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_capabilities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_capabilities_updated_by_user_id_fkey"
            columns: ["updated_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          joined_at: string | null
          member_title: string | null
          membership_role: string
          organization_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string | null
          member_title?: string | null
          membership_role?: string
          organization_id: string
          status?: string
          user_id: string
        }
        Update: {
          joined_at?: string | null
          member_title?: string | null
          membership_role?: string
          organization_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_profiles: {
        Row: {
          applicant_user_id: string
          completion_percent: number
          created_at: string
          id: string
          profile_data: NonNullable<Json>
          review_notes: string | null
          reviewed_at: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_user_id: string
          completion_percent?: number
          created_at?: string
          id?: string
          profile_data?: NonNullable<Json>
          review_notes?: string | null
          reviewed_at?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          applicant_user_id?: string
          completion_percent?: number
          created_at?: string
          id?: string
          profile_data?: NonNullable<Json>
          review_notes?: string | null
          reviewed_at?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_profiles_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_reviews: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          rating: number
          review_text: string | null
          reviewer_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          rating: number
          review_text?: string | null
          reviewer_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          rating?: number
          review_text?: string | null
          reviewer_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_reviews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_reviews_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_services: {
        Row: {
          audience: string[]
          authority_scope: NonNullable<Json>
          configuration: NonNullable<Json>
          created_at: string
          created_by_user_id: string | null
          description: string | null
          eligibility_rules: NonNullable<Json>
          ends_at: string | null
          external_service_code: string | null
          id: string
          is_official_authority: boolean
          legal_basis: string | null
          official_contact: string | null
          official_service_url: string | null
          organization_id: string
          public_description: string | null
          required_documents: NonNullable<Json>
          response_sla_days: number | null
          service_category: string | null
          service_code: string
          service_regions: string[]
          starts_at: string | null
          status: string
          submission_mode: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string[]
          authority_scope?: NonNullable<Json>
          configuration?: NonNullable<Json>
          created_at?: string
          created_by_user_id?: string | null
          description?: string | null
          eligibility_rules?: NonNullable<Json>
          ends_at?: string | null
          external_service_code?: string | null
          id?: string
          is_official_authority?: boolean
          legal_basis?: string | null
          official_contact?: string | null
          official_service_url?: string | null
          organization_id: string
          public_description?: string | null
          required_documents?: NonNullable<Json>
          response_sla_days?: number | null
          service_category?: string | null
          service_code: string
          service_regions?: string[]
          starts_at?: string | null
          status?: string
          submission_mode?: string
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string[]
          authority_scope?: NonNullable<Json>
          configuration?: NonNullable<Json>
          created_at?: string
          created_by_user_id?: string | null
          description?: string | null
          eligibility_rules?: NonNullable<Json>
          ends_at?: string | null
          external_service_code?: string | null
          id?: string
          is_official_authority?: boolean
          legal_basis?: string | null
          official_contact?: string | null
          official_service_url?: string | null
          organization_id?: string
          public_description?: string | null
          required_documents?: NonNullable<Json>
          response_sla_days?: number | null
          service_category?: string | null
          service_code?: string
          service_regions?: string[]
          starts_at?: string | null
          status?: string
          submission_mode?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_services_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_services_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          city: string | null
          contact_email: string | null
          contact_phone: string | null
          country_id: string | null
          created_at: string
          creation_source: string
          description: string | null
          display_name: string
          id: string
          legal_name: string
          metadata: NonNullable<Json>
          organization_type: string
          registration_number: string | null
          service_regions: string[]
          specialties: string[]
          status: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          country_id?: string | null
          created_at?: string
          creation_source?: string
          description?: string | null
          display_name: string
          id?: string
          legal_name: string
          metadata?: NonNullable<Json>
          organization_type: string
          registration_number?: string | null
          service_regions?: string[]
          specialties?: string[]
          status?: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          country_id?: string | null
          created_at?: string
          creation_source?: string
          description?: string | null
          display_name?: string
          id?: string
          legal_name?: string
          metadata?: NonNullable<Json>
          organization_type?: string
          registration_number?: string | null
          service_regions?: string[]
          specialties?: string[]
          status?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizations_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount: number
          confirmed_at: string | null
          created_at: string
          currency_code: string
          id: string
          idempotency_key: string | null
          initiated_at: string
          invoice_id: string
          payer_user_id: string
          payment_provider: string
          provider_payload_ref: string | null
          provider_transaction_ref: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_at?: string | null
          created_at?: string
          currency_code: string
          id?: string
          idempotency_key?: string | null
          initiated_at?: string
          invoice_id: string
          payer_user_id: string
          payment_provider: string
          provider_payload_ref?: string | null
          provider_transaction_ref?: string | null
          status?: string
        }
        Update: {
          amount?: number
          confirmed_at?: string | null
          created_at?: string
          currency_code?: string
          id?: string
          idempotency_key?: string | null
          initiated_at?: string
          invoice_id?: string
          payer_user_id?: string
          payment_provider?: string
          provider_payload_ref?: string | null
          provider_transaction_ref?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "contract_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_payer_user_id_fkey"
            columns: ["payer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          description: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description?: string | null
          id?: string
        }
        Update: {
          code?: string
          description?: string | null
          id?: string
        }
        Relationships: []
      }
      recommendation_actions: {
        Row: {
          action_type: string
          id: string
          notes: string | null
          occurred_at: string
          recommendation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          id?: string
          notes?: string | null
          occurred_at?: string
          recommendation_id: string
          user_id: string
        }
        Update: {
          action_type?: string
          id?: string
          notes?: string | null
          occurred_at?: string
          recommendation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendation_actions_recommendation_id_fkey"
            columns: ["recommendation_id"]
            isOneToOne: false
            referencedRelation: "farm_recommendations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendation_actions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_data_sources: {
        Row: {
          coverage_notes: string | null
          created_at: string
          id: string
          is_active: boolean
          license_name: string | null
          provider: string | null
          region_id: string | null
          source_name: string
          source_url: string | null
          update_frequency: string | null
        }
        ComputedFields: never
        Insert: {
          coverage_notes?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          license_name?: string | null
          provider?: string | null
          region_id?: string | null
          source_name: string
          source_url?: string | null
          update_frequency?: string | null
        }
        Update: {
          coverage_notes?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          license_name?: string | null
          provider?: string | null
          region_id?: string | null
          source_name?: string
          source_url?: string | null
          update_frequency?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "regional_data_sources_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_data_transfer_consents: {
        Row: {
          consent_status: string
          consent_text_version: string
          consenting_user_id: string
          created_at: string
          expires_at: string | null
          granted_at: string
          id: string
          permitted_categories: NonNullable<Json>
          purpose_code: string
          revoked_at: string | null
          source_region_id: string
          subject_id: string
          subject_type: string
          target_region_id: string
        }
        ComputedFields: never
        Insert: {
          consent_status?: string
          consent_text_version: string
          consenting_user_id: string
          created_at?: string
          expires_at?: string | null
          granted_at?: string
          id?: string
          permitted_categories?: NonNullable<Json>
          purpose_code: string
          revoked_at?: string | null
          source_region_id: string
          subject_id: string
          subject_type: string
          target_region_id: string
        }
        Update: {
          consent_status?: string
          consent_text_version?: string
          consenting_user_id?: string
          created_at?: string
          expires_at?: string | null
          granted_at?: string
          id?: string
          permitted_categories?: NonNullable<Json>
          purpose_code?: string
          revoked_at?: string | null
          source_region_id?: string
          subject_id?: string
          subject_type?: string
          target_region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_data_transfer_consents_consenting_user_id_fkey"
            columns: ["consenting_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_data_transfer_consents_source_region_id_fkey"
            columns: ["source_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_data_transfer_consents_target_region_id_fkey"
            columns: ["target_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_datasets: {
        Row: {
          confidence_level: string | null
          dataset_type: string
          farm_id: string
          id: string
          observed_at: string | null
          payload: NonNullable<Json>
          quality_score: number | null
          region_id: string | null
          retrieved_at: string
          source_id: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          confidence_level?: string | null
          dataset_type: string
          farm_id: string
          id?: string
          observed_at?: string | null
          payload?: NonNullable<Json>
          quality_score?: number | null
          region_id?: string | null
          retrieved_at?: string
          source_id: string
          valid_until?: string | null
        }
        Update: {
          confidence_level?: string | null
          dataset_type?: string
          farm_id?: string
          id?: string
          observed_at?: string | null
          payload?: NonNullable<Json>
          quality_score?: number | null
          region_id?: string | null
          retrieved_at?: string
          source_id?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "regional_datasets_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_datasets_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_datasets_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "regional_data_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_entity_registry: {
        Row: {
          audited_at: string
          data_classification: string
          entity_name: string
          notes: string | null
          ownership_class: string
          ownership_paths: NonNullable<Json>
          region_resolution: string
          relation_kind: string
          review_status: string
          sync_mode: string
        }
        ComputedFields: never
        Insert: {
          audited_at?: string
          data_classification?: string
          entity_name: string
          notes?: string | null
          ownership_class?: string
          ownership_paths?: NonNullable<Json>
          region_resolution?: string
          relation_kind: string
          review_status?: string
          sync_mode?: string
        }
        Update: {
          audited_at?: string
          data_classification?: string
          entity_name?: string
          notes?: string | null
          ownership_class?: string
          ownership_paths?: NonNullable<Json>
          region_resolution?: string
          relation_kind?: string
          review_status?: string
          sync_mode?: string
        }
        Relationships: []
      }
      regional_sync_audit_events: {
        Row: {
          action_code: string
          aggregate_id: string | null
          aggregate_type: string | null
          event_id: string | null
          id: string
          metadata: NonNullable<Json>
          occurred_at: string
          outcome_code: string
          region_id: string
        }
        ComputedFields: never
        Insert: {
          action_code: string
          aggregate_id?: string | null
          aggregate_type?: string | null
          event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          outcome_code: string
          region_id: string
        }
        Update: {
          action_code?: string
          aggregate_id?: string | null
          aggregate_type?: string | null
          event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          outcome_code?: string
          region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_sync_audit_events_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_sync_conflicts: {
        Row: {
          aggregate_id: string
          aggregate_type: string
          conflict_code: string
          created_at: string
          current_event_id: string | null
          current_event_version: number | null
          id: string
          incoming_event_id: string
          incoming_event_version: number
          resolution_metadata: NonNullable<Json>
          resolution_status: string
          resolved_at: string | null
          source_region_id: string
          target_region_id: string
        }
        ComputedFields: never
        Insert: {
          aggregate_id: string
          aggregate_type: string
          conflict_code: string
          created_at?: string
          current_event_id?: string | null
          current_event_version?: number | null
          id?: string
          incoming_event_id: string
          incoming_event_version: number
          resolution_metadata?: NonNullable<Json>
          resolution_status?: string
          resolved_at?: string | null
          source_region_id: string
          target_region_id: string
        }
        Update: {
          aggregate_id?: string
          aggregate_type?: string
          conflict_code?: string
          created_at?: string
          current_event_id?: string | null
          current_event_version?: number | null
          id?: string
          incoming_event_id?: string
          incoming_event_version?: number
          resolution_metadata?: NonNullable<Json>
          resolution_status?: string
          resolved_at?: string | null
          source_region_id?: string
          target_region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_sync_conflicts_source_region_id_fkey"
            columns: ["source_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_sync_conflicts_target_region_id_fkey"
            columns: ["target_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_sync_inbox: {
        Row: {
          aggregate_id: string
          aggregate_type: string
          consent_id: string
          error_code: string | null
          event_payload: NonNullable<Json>
          event_type: string
          event_version: number
          id: string
          payload_sha256: string
          processed_at: string | null
          processing_status: string
          received_at: string
          schema_version: number
          source_event_id: string
          source_region_id: string
          target_region_id: string
        }
        ComputedFields: never
        Insert: {
          aggregate_id: string
          aggregate_type: string
          consent_id: string
          error_code?: string | null
          event_payload?: NonNullable<Json>
          event_type: string
          event_version: number
          id?: string
          payload_sha256: string
          processed_at?: string | null
          processing_status?: string
          received_at?: string
          schema_version: number
          source_event_id: string
          source_region_id: string
          target_region_id: string
        }
        Update: {
          aggregate_id?: string
          aggregate_type?: string
          consent_id?: string
          error_code?: string | null
          event_payload?: NonNullable<Json>
          event_type?: string
          event_version?: number
          id?: string
          payload_sha256?: string
          processed_at?: string | null
          processing_status?: string
          received_at?: string
          schema_version?: number
          source_event_id?: string
          source_region_id?: string
          target_region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_sync_inbox_consent_id_fkey"
            columns: ["consent_id"]
            isOneToOne: false
            referencedRelation: "regional_data_transfer_consents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_sync_inbox_source_region_id_fkey"
            columns: ["source_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_sync_inbox_target_region_id_fkey"
            columns: ["target_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_sync_outbox: {
        Row: {
          acknowledged_at: string | null
          aggregate_id: string
          aggregate_type: string
          attempt_count: number
          available_at: string
          consent_id: string
          created_at: string
          data_categories: NonNullable<Json>
          delivery_status: string
          event_payload: NonNullable<Json>
          event_type: string
          event_version: number
          id: string
          idempotency_key: string
          last_error_code: string | null
          locked_at: string | null
          schema_version: number
          sent_at: string | null
          source_region_id: string
          target_region_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          aggregate_id: string
          aggregate_type: string
          attempt_count?: number
          available_at?: string
          consent_id: string
          created_at?: string
          data_categories?: NonNullable<Json>
          delivery_status?: string
          event_payload?: NonNullable<Json>
          event_type: string
          event_version?: number
          id?: string
          idempotency_key: string
          last_error_code?: string | null
          locked_at?: string | null
          schema_version?: number
          sent_at?: string | null
          source_region_id: string
          target_region_id: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          aggregate_id?: string
          aggregate_type?: string
          attempt_count?: number
          available_at?: string
          consent_id?: string
          created_at?: string
          data_categories?: NonNullable<Json>
          delivery_status?: string
          event_payload?: NonNullable<Json>
          event_type?: string
          event_version?: number
          id?: string
          idempotency_key?: string
          last_error_code?: string | null
          locked_at?: string | null
          schema_version?: number
          sent_at?: string | null
          source_region_id?: string
          target_region_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_sync_outbox_consent_id_fkey"
            columns: ["consent_id"]
            isOneToOne: false
            referencedRelation: "regional_data_transfer_consents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_sync_outbox_source_region_id_fkey"
            columns: ["source_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_sync_outbox_target_region_id_fkey"
            columns: ["target_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_sync_projections: {
        Row: {
          aggregate_id: string
          aggregate_type: string
          last_event_id: string
          last_event_version: number
          projection_data: NonNullable<Json>
          received_at: string
          schema_version: number
          source_region_id: string
          source_updated_at: string
          target_region_id: string
        }
        ComputedFields: never
        Insert: {
          aggregate_id: string
          aggregate_type: string
          last_event_id: string
          last_event_version: number
          projection_data: NonNullable<Json>
          received_at?: string
          schema_version: number
          source_region_id: string
          source_updated_at?: string
          target_region_id: string
        }
        Update: {
          aggregate_id?: string
          aggregate_type?: string
          last_event_id?: string
          last_event_version?: number
          projection_data?: NonNullable<Json>
          received_at?: string
          schema_version?: number
          source_region_id?: string
          source_updated_at?: string
          target_region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_sync_projections_source_region_id_fkey"
            columns: ["source_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regional_sync_projections_target_region_id_fkey"
            columns: ["target_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regional_sync_request_nonces: {
        Row: {
          expires_at: string
          id: string
          received_at: string
          request_nonce: string
          source_region_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          id?: string
          received_at?: string
          request_nonce: string
          source_region_id: string
        }
        Update: {
          expires_at?: string
          id?: string
          received_at?: string
          request_nonce?: string
          source_region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regional_sync_request_nonces_source_region_id_fkey"
            columns: ["source_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          permission_id: string
          role_id: string
        }
        Update: {
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          description: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      sarina_admin_account_status_audit: {
        Row: {
          actor_user_id: string | null
          after_status: string
          before_status: string
          created_at: string
          id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          after_status: string
          before_status: string
          created_at?: string
          id?: string
          target_user_id?: string | null
        }
        Update: {
          actor_user_id?: string | null
          after_status?: string
          before_status?: string
          created_at?: string
          id?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_admin_account_status_audit_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_admin_account_status_audit_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_admin_application_audit: {
        Row: {
          actor_user_id: string | null
          after_status: string
          application_id: string
          before_status: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          after_status: string
          application_id: string
          before_status: string
          created_at?: string
          id?: string
        }
        Update: {
          actor_user_id?: string | null
          after_status?: string
          application_id?: string
          before_status?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_admin_application_audit_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_admin_audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          after_state: NonNullable<Json>
          before_state: NonNullable<Json>
          created_at: string
          id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          after_state?: NonNullable<Json>
          before_state?: NonNullable<Json>
          created_at?: string
          id?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_state?: NonNullable<Json>
          before_state?: NonNullable<Json>
          created_at?: string
          id?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_admin_audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_admin_audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_admin_password_reset_audit: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          outcome: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          outcome?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          outcome?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_admin_password_reset_audit_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_admin_password_reset_audit_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_agri_intercropping_relations: {
        Row: {
          approval_role: string | null
          approved_at: string | null
          approved_by: string | null
          companion_plant_id: string
          content_sha256: string
          created_at: string
          id: string
          primary_crop_id: string
          published_at: string | null
          relation_payload: NonNullable<Json>
          relation_slug: string
          review_state: string
          schema_version: string
          source_file: string
          status: string
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          approval_role?: string | null
          approved_at?: string | null
          approved_by?: string | null
          companion_plant_id: string
          content_sha256: string
          created_at?: string
          id?: string
          primary_crop_id: string
          published_at?: string | null
          relation_payload: NonNullable<Json>
          relation_slug: string
          review_state?: string
          schema_version?: string
          source_file: string
          status?: string
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          approval_role?: string | null
          approved_at?: string | null
          approved_by?: string | null
          companion_plant_id?: string
          content_sha256?: string
          created_at?: string
          id?: string
          primary_crop_id?: string
          published_at?: string | null
          relation_payload?: NonNullable<Json>
          relation_slug?: string
          review_state?: string
          schema_version?: string
          source_file?: string
          status?: string
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_agri_intercropping_relations_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_agri_intercropping_review_events: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          id: string
          rationale: string
          relation_id: string
          reviewer_role: string
          reviewer_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          rationale: string
          relation_id: string
          reviewer_role: string
          reviewer_user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          rationale?: string
          relation_id?: string
          reviewer_role?: string
          reviewer_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_agri_intercropping_review_events_relation_id_fkey"
            columns: ["relation_id"]
            isOneToOne: false
            referencedRelation: "sarina_agri_intercropping_relations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_agri_intercropping_review_events_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_agri_knowledge_entries: {
        Row: {
          answer_mode: string
          applicability: NonNullable<Json>
          created_at: string
          crop_code: string | null
          entry_slug: string
          entry_type: string
          id: string
          region_code: string | null
          risk_level: string
          status: string
          topic_id: string
          updated_at: string
          variety_code: string | null
        }
        ComputedFields: never
        Insert: {
          answer_mode?: string
          applicability?: NonNullable<Json>
          created_at?: string
          crop_code?: string | null
          entry_slug: string
          entry_type: string
          id?: string
          region_code?: string | null
          risk_level?: string
          status?: string
          topic_id: string
          updated_at?: string
          variety_code?: string | null
        }
        Update: {
          answer_mode?: string
          applicability?: NonNullable<Json>
          created_at?: string
          crop_code?: string | null
          entry_slug?: string
          entry_type?: string
          id?: string
          region_code?: string | null
          risk_level?: string
          status?: string
          topic_id?: string
          updated_at?: string
          variety_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_agri_knowledge_entries_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "sarina_agri_knowledge_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_agri_knowledge_evidence: {
        Row: {
          accessed_at: string
          citation_locator: string | null
          content_sha256: string | null
          created_at: string
          evidence_grade: string
          id: string
          knowledge_version_id: string
          publisher: string | null
          source_published_at: string | null
          source_title: string
          source_type: string
          source_uri: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          citation_locator?: string | null
          content_sha256?: string | null
          created_at?: string
          evidence_grade?: string
          id?: string
          knowledge_version_id: string
          publisher?: string | null
          source_published_at?: string | null
          source_title: string
          source_type: string
          source_uri: string
          valid_until?: string | null
        }
        Update: {
          accessed_at?: string
          citation_locator?: string | null
          content_sha256?: string | null
          created_at?: string
          evidence_grade?: string
          id?: string
          knowledge_version_id?: string
          publisher?: string | null
          source_published_at?: string | null
          source_title?: string
          source_type?: string
          source_uri?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_agri_knowledge_evidence_knowledge_version_id_fkey"
            columns: ["knowledge_version_id"]
            isOneToOne: false
            referencedRelation: "sarina_agri_knowledge_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_agri_knowledge_review_events: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          id: string
          knowledge_version_id: string
          rationale: string
          reviewer_role: string
          reviewer_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          knowledge_version_id: string
          rationale: string
          reviewer_role: string
          reviewer_user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          knowledge_version_id?: string
          rationale?: string
          reviewer_role?: string
          reviewer_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_agri_knowledge_review_events_knowledge_version_id_fkey"
            columns: ["knowledge_version_id"]
            isOneToOne: false
            referencedRelation: "sarina_agri_knowledge_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_agri_knowledge_review_events_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_agri_knowledge_topics: {
        Row: {
          category: string
          created_at: string
          crop_code: string | null
          id: string
          label_en: string
          label_fa: string
          sort_order: number
          status: string
          topic_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          crop_code?: string | null
          id?: string
          label_en: string
          label_fa: string
          sort_order?: number
          status?: string
          topic_slug: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          crop_code?: string | null
          id?: string
          label_en?: string
          label_fa?: string
          sort_order?: number
          status?: string
          topic_slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      sarina_agri_knowledge_versions: {
        Row: {
          approval_role: string | null
          approved_at: string | null
          approved_by: string | null
          canonical_name: string
          causal_factors: NonNullable<Json>
          common_names: string[]
          confidence: number
          created_at: string
          diagnostic_protocol: NonNullable<Json>
          differential_diagnosis: NonNullable<Json>
          entry_id: string
          evidence_grade: string
          favorable_conditions: NonNullable<Json>
          id: string
          language_code: string
          management_biological: NonNullable<Json>
          management_chemical: NonNullable<Json>
          management_cultural: NonNullable<Json>
          management_prevention: NonNullable<Json>
          published_at: string | null
          safety_and_regulatory_notes: string | null
          scientific_name: string | null
          search_document: unknown
          status: string
          summary: string
          symptoms: NonNullable<Json>
          synonyms: string[]
          valid_from: string
          valid_until: string | null
          version_no: number
          yield_impact: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          approval_role?: string | null
          approved_at?: string | null
          approved_by?: string | null
          canonical_name: string
          causal_factors?: NonNullable<Json>
          common_names?: string[]
          confidence?: number
          created_at?: string
          diagnostic_protocol?: NonNullable<Json>
          differential_diagnosis?: NonNullable<Json>
          entry_id: string
          evidence_grade?: string
          favorable_conditions?: NonNullable<Json>
          id?: string
          language_code: string
          management_biological?: NonNullable<Json>
          management_chemical?: NonNullable<Json>
          management_cultural?: NonNullable<Json>
          management_prevention?: NonNullable<Json>
          published_at?: string | null
          safety_and_regulatory_notes?: string | null
          scientific_name?: string | null
          search_document?: unknown
          status?: string
          summary: string
          symptoms?: NonNullable<Json>
          synonyms?: string[]
          valid_from?: string
          valid_until?: string | null
          version_no: number
          yield_impact?: NonNullable<Json>
        }
        Update: {
          approval_role?: string | null
          approved_at?: string | null
          approved_by?: string | null
          canonical_name?: string
          causal_factors?: NonNullable<Json>
          common_names?: string[]
          confidence?: number
          created_at?: string
          diagnostic_protocol?: NonNullable<Json>
          differential_diagnosis?: NonNullable<Json>
          entry_id?: string
          evidence_grade?: string
          favorable_conditions?: NonNullable<Json>
          id?: string
          language_code?: string
          management_biological?: NonNullable<Json>
          management_chemical?: NonNullable<Json>
          management_cultural?: NonNullable<Json>
          management_prevention?: NonNullable<Json>
          published_at?: string | null
          safety_and_regulatory_notes?: string | null
          scientific_name?: string | null
          search_document?: unknown
          status?: string
          summary?: string
          symptoms?: NonNullable<Json>
          synonyms?: string[]
          valid_from?: string
          valid_until?: string | null
          version_no?: number
          yield_impact?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "sarina_agri_knowledge_versions_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_agri_knowledge_versions_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "sarina_agri_knowledge_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_ai_budget_policy: {
        Row: {
          hard_limit_enabled: boolean
          input_usd_per_million: number
          is_enabled: boolean
          max_input_tokens: number
          max_output_tokens: number
          model_code: string
          monthly_budget_usd: number
          output_usd_per_million: number
          provider_code: string
          singleton: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          hard_limit_enabled?: boolean
          input_usd_per_million: number
          is_enabled?: boolean
          max_input_tokens: number
          max_output_tokens: number
          model_code: string
          monthly_budget_usd: number
          output_usd_per_million: number
          provider_code: string
          singleton?: boolean
          updated_at?: string
        }
        Update: {
          hard_limit_enabled?: boolean
          input_usd_per_million?: number
          is_enabled?: boolean
          max_input_tokens?: number
          max_output_tokens?: number
          model_code?: string
          monthly_budget_usd?: number
          output_usd_per_million?: number
          provider_code?: string
          singleton?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      sarina_ai_budget_reservations: {
        Row: {
          created_at: string
          expires_at: string
          month_start: string
          request_id: string
          reserved_usd: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          month_start: string
          request_id: string
          reserved_usd: number
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          month_start?: string
          request_id?: string
          reserved_usd?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_ai_budget_reservations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_ai_chat_requests: {
        Row: {
          created_at: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          request_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_ai_chat_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_companion_notifications: {
        Row: {
          created_at: string
          id: string
          message_text: string
          notification_type: string
          payload: NonNullable<Json>
          read_at: string | null
          recipient_user_id: string
          source_draft_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_text: string
          notification_type?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          recipient_user_id: string
          source_draft_id: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          message_text?: string
          notification_type?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          recipient_user_id?: string
          source_draft_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_companion_notifications_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_companion_notifications_source_draft_id_fkey"
            columns: ["source_draft_id"]
            isOneToOne: true
            referencedRelation: "sarina_manus_market_research_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_connect_channel_routes: {
        Row: {
          channel_id: string
          connection_id: string | null
          consent_scope: NonNullable<Json>
          consented_at: string | null
          consultation_id: string
          created_at: string
          endpoint_secret_ref: string | null
          id: string
          last_verified_at: string | null
          revoked_at: string | null
          route_status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          connection_id?: string | null
          consent_scope?: NonNullable<Json>
          consented_at?: string | null
          consultation_id: string
          created_at?: string
          endpoint_secret_ref?: string | null
          id?: string
          last_verified_at?: string | null
          revoked_at?: string | null
          route_status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel_id?: string
          connection_id?: string | null
          consent_scope?: NonNullable<Json>
          consented_at?: string | null
          consultation_id?: string
          created_at?: string
          endpoint_secret_ref?: string | null
          id?: string
          last_verified_at?: string | null
          revoked_at?: string | null
          route_status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_connect_channel_routes_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "messaging_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_connect_channel_routes_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "messaging_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_connect_channel_routes_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "expert_consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_connect_channel_routes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_connect_consent_events: {
        Row: {
          actor_user_id: string
          consent_scope: NonNullable<Json>
          event_type: string
          id: string
          recorded_at: string
          route_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          consent_scope?: NonNullable<Json>
          event_type: string
          id?: string
          recorded_at?: string
          route_id: string
        }
        Update: {
          actor_user_id?: string
          consent_scope?: NonNullable<Json>
          event_type?: string
          id?: string
          recorded_at?: string
          route_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_connect_consent_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_connect_consent_events_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "sarina_connect_channel_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_connect_delivery_jobs: {
        Row: {
          attempt_count: number
          available_at: string
          created_at: string
          delivered_at: string | null
          delivery_status: string
          id: string
          idempotency_key: string
          last_error_code: string | null
          locked_at: string | null
          message_id: string
          provider_message_ref: string | null
          route_id: string
          sent_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          available_at?: string
          created_at?: string
          delivered_at?: string | null
          delivery_status?: string
          id?: string
          idempotency_key: string
          last_error_code?: string | null
          locked_at?: string | null
          message_id: string
          provider_message_ref?: string | null
          route_id: string
          sent_at?: string | null
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          available_at?: string
          created_at?: string
          delivered_at?: string | null
          delivery_status?: string
          id?: string
          idempotency_key?: string
          last_error_code?: string | null
          locked_at?: string | null
          message_id?: string
          provider_message_ref?: string | null
          route_id?: string
          sent_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_connect_delivery_jobs_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "expert_consultation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_connect_delivery_jobs_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "sarina_connect_channel_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_connect_provider_events: {
        Row: {
          event_type: string
          id: string
          message_id: string | null
          processed_at: string | null
          processing_status: string
          provider_code: string
          provider_event_ref: string
          received_at: string
          route_id: string | null
          safe_metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          message_id?: string | null
          processed_at?: string | null
          processing_status?: string
          provider_code: string
          provider_event_ref: string
          received_at?: string
          route_id?: string | null
          safe_metadata?: NonNullable<Json>
        }
        Update: {
          event_type?: string
          id?: string
          message_id?: string | null
          processed_at?: string | null
          processing_status?: string
          provider_code?: string
          provider_event_ref?: string
          received_at?: string
          route_id?: string | null
          safe_metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "sarina_connect_provider_events_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "expert_consultation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_connect_provider_events_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "sarina_connect_channel_routes"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_faq_entries: {
        Row: {
          answer_mode: string
          created_at: string
          created_by: string | null
          entry_slug: string
          id: string
          risk_level: string
          scope_key: string | null
          scope_type: string
          status: string
          topic_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_mode?: string
          created_at?: string
          created_by?: string | null
          entry_slug: string
          id?: string
          risk_level?: string
          scope_key?: string | null
          scope_type?: string
          status?: string
          topic_id: string
          updated_at?: string
        }
        Update: {
          answer_mode?: string
          created_at?: string
          created_by?: string | null
          entry_slug?: string
          id?: string
          risk_level?: string
          scope_key?: string | null
          scope_type?: string
          status?: string
          topic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_faq_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_faq_entries_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_faq_question_signals: {
        Row: {
          created_at: string
          first_seen_at: string
          id: string
          language_code: string
          last_seen_at: string
          linked_faq_entry_id: string | null
          normalized_question_redacted: string | null
          occurrence_count: number
          privacy_redacted: boolean
          question_fingerprint: string
          signal_status: string
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_seen_at?: string
          id?: string
          language_code: string
          last_seen_at?: string
          linked_faq_entry_id?: string | null
          normalized_question_redacted?: string | null
          occurrence_count?: number
          privacy_redacted?: boolean
          question_fingerprint: string
          signal_status?: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_seen_at?: string
          id?: string
          language_code?: string
          last_seen_at?: string
          linked_faq_entry_id?: string | null
          normalized_question_redacted?: string | null
          occurrence_count?: number
          privacy_redacted?: boolean
          question_fingerprint?: string
          signal_status?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_faq_question_signals_linked_faq_entry_id_fkey"
            columns: ["linked_faq_entry_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_faq_question_signals_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_faq_review_events: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          faq_version_id: string
          id: string
          rationale: string
          reviewer_role: string
          reviewer_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          faq_version_id: string
          id?: string
          rationale: string
          reviewer_role: string
          reviewer_user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          faq_version_id?: string
          id?: string
          rationale?: string
          reviewer_role?: string
          reviewer_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_faq_review_events_faq_version_id_fkey"
            columns: ["faq_version_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_faq_review_events_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_faq_source_references: {
        Row: {
          accessed_at: string
          citation_locator: string | null
          content_sha256: string | null
          created_at: string
          faq_version_id: string
          id: string
          publisher: string | null
          source_published_at: string | null
          source_title: string
          source_type: string
          source_uri: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          citation_locator?: string | null
          content_sha256?: string | null
          created_at?: string
          faq_version_id: string
          id?: string
          publisher?: string | null
          source_published_at?: string | null
          source_title: string
          source_type: string
          source_uri: string
          valid_until?: string | null
        }
        Update: {
          accessed_at?: string
          citation_locator?: string | null
          content_sha256?: string | null
          created_at?: string
          faq_version_id?: string
          id?: string
          publisher?: string | null
          source_published_at?: string | null
          source_title?: string
          source_type?: string
          source_uri?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_faq_source_references_faq_version_id_fkey"
            columns: ["faq_version_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_faq_topics: {
        Row: {
          created_at: string
          id: string
          sort_order: number
          status: string
          topic_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sort_order?: number
          status?: string
          topic_slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          sort_order?: number
          status?: string
          topic_slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      sarina_faq_usage_events: {
        Row: {
          created_at: string
          faq_version_id: string
          id: string
          language_code: string
          outcome: string
          retrieval_method: string
          retrieval_score: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          faq_version_id: string
          id?: string
          language_code: string
          outcome?: string
          retrieval_method: string
          retrieval_score?: number | null
        }
        Update: {
          created_at?: string
          faq_version_id?: string
          id?: string
          language_code?: string
          outcome?: string
          retrieval_method?: string
          retrieval_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sarina_faq_usage_events_faq_version_id_fkey"
            columns: ["faq_version_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_faq_versions: {
        Row: {
          answer_markdown: string
          answer_short: string
          approval_role: string | null
          approved_at: string | null
          approved_by: string | null
          canonical_question: string
          confidence: number
          created_at: string
          created_by: string | null
          faq_entry_id: string
          id: string
          keywords: string[]
          language_code: string
          published_at: string | null
          search_document: unknown
          status: string
          valid_from: string
          valid_until: string | null
          version_no: number
        }
        ComputedFields: never
        Insert: {
          answer_markdown: string
          answer_short: string
          approval_role?: string | null
          approved_at?: string | null
          approved_by?: string | null
          canonical_question: string
          confidence?: number
          created_at?: string
          created_by?: string | null
          faq_entry_id: string
          id?: string
          keywords?: string[]
          language_code: string
          published_at?: string | null
          search_document?: unknown
          status?: string
          valid_from?: string
          valid_until?: string | null
          version_no: number
        }
        Update: {
          answer_markdown?: string
          answer_short?: string
          approval_role?: string | null
          approved_at?: string | null
          approved_by?: string | null
          canonical_question?: string
          confidence?: number
          created_at?: string
          created_by?: string | null
          faq_entry_id?: string
          id?: string
          keywords?: string[]
          language_code?: string
          published_at?: string | null
          search_document?: unknown
          status?: string
          valid_from?: string
          valid_until?: string | null
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "sarina_faq_versions_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_faq_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_faq_versions_faq_entry_id_fkey"
            columns: ["faq_entry_id"]
            isOneToOne: false
            referencedRelation: "sarina_faq_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_farm_registration_drafts: {
        Row: {
          confidence: number | null
          conversation_id: string | null
          created_at: string
          draft: NonNullable<Json>
          extracted_fields: string[]
          farm_id: string | null
          id: string
          last_extracted_message_at: string | null
          missing_fields: string[]
          owner_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          conversation_id?: string | null
          created_at?: string
          draft?: NonNullable<Json>
          extracted_fields?: string[]
          farm_id?: string | null
          id?: string
          last_extracted_message_at?: string | null
          missing_fields?: string[]
          owner_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          confidence?: number | null
          conversation_id?: string | null
          created_at?: string
          draft?: NonNullable<Json>
          extracted_fields?: string[]
          farm_id?: string | null
          id?: string
          last_extracted_message_at?: string | null
          missing_fields?: string[]
          owner_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_farm_registration_drafts_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_farm_registration_drafts_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_farm_registration_drafts_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_manus_catalog_tasks: {
        Row: {
          catalog_content: NonNullable<Json>
          catalog_html: string | null
          catalog_summary: string | null
          catalog_title: string | null
          completed_at: string | null
          consent_brief_id: string
          created_at: string
          farm_id: string | null
          id: string
          owner_user_id: string
          produce_offer_id: string
          quality_notes: NonNullable<Json>
          seller_id: string
          source_snapshot: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_content?: NonNullable<Json>
          catalog_html?: string | null
          catalog_summary?: string | null
          catalog_title?: string | null
          completed_at?: string | null
          consent_brief_id: string
          created_at?: string
          farm_id?: string | null
          id?: string
          owner_user_id: string
          produce_offer_id: string
          quality_notes?: NonNullable<Json>
          seller_id: string
          source_snapshot: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          catalog_content?: NonNullable<Json>
          catalog_html?: string | null
          catalog_summary?: string | null
          catalog_title?: string | null
          completed_at?: string | null
          consent_brief_id?: string
          created_at?: string
          farm_id?: string | null
          id?: string
          owner_user_id?: string
          produce_offer_id?: string
          quality_notes?: NonNullable<Json>
          seller_id?: string
          source_snapshot?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_manus_catalog_tasks_consent_brief_id_fkey"
            columns: ["consent_brief_id"]
            isOneToOne: false
            referencedRelation: "marketplace_manus_offer_briefs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_catalog_tasks_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_catalog_tasks_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_catalog_tasks_produce_offer_id_fkey"
            columns: ["produce_offer_id"]
            isOneToOne: true
            referencedRelation: "marketplace_produce_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_catalog_tasks_produce_offer_id_fkey"
            columns: ["produce_offer_id"]
            isOneToOne: true
            referencedRelation: "marketplace_produce_offers_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_catalog_tasks_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "marketplace_sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_manus_market_research_drafts: {
        Row: {
          created_at: string
          external_mission_id: string | null
          findings: NonNullable<Json>
          id: string
          market_scope: string
          produce_offer_id: string | null
          recommendations: NonNullable<Json>
          sources: NonNullable<Json>
          status: string
          submitted_by: string
          summary: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_mission_id?: string | null
          findings?: NonNullable<Json>
          id?: string
          market_scope: string
          produce_offer_id?: string | null
          recommendations?: NonNullable<Json>
          sources?: NonNullable<Json>
          status?: string
          submitted_by?: string
          summary: string
          title: string
        }
        Update: {
          created_at?: string
          external_mission_id?: string | null
          findings?: NonNullable<Json>
          id?: string
          market_scope?: string
          produce_offer_id?: string | null
          recommendations?: NonNullable<Json>
          sources?: NonNullable<Json>
          status?: string
          submitted_by?: string
          summary?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_manus_market_research_drafts_external_mission_id_fkey"
            columns: ["external_mission_id"]
            isOneToOne: false
            referencedRelation: "sci_external_missions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_market_research_drafts_produce_offer_id_fkey"
            columns: ["produce_offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_manus_market_research_drafts_produce_offer_id_fkey"
            columns: ["produce_offer_id"]
            isOneToOne: false
            referencedRelation: "marketplace_produce_offers_public"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_need_report_deliveries: {
        Row: {
          created_at: string
          decision: string
          id: string
          reason_code: string
          recipient_type: string
          recipient_user_id: string
          report_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision: string
          id?: string
          reason_code: string
          recipient_type: string
          recipient_user_id: string
          report_id: string
        }
        Update: {
          created_at?: string
          decision?: string
          id?: string
          reason_code?: string
          recipient_type?: string
          recipient_user_id?: string
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_need_report_deliveries_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_need_report_deliveries_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "sarina_need_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_need_reports: {
        Row: {
          aggregate_subject_count: number
          case_request_id: string | null
          consent_granted: boolean
          contains_farmer_identity: boolean
          contains_raw_farm_records: boolean
          created_at: string
          formally_referred: boolean
          generated_at: string
          id: string
          is_active: boolean
          is_aggregated: boolean
          is_assigned_to_recipient: boolean
          payload: NonNullable<Json>
          recipient_entity_id: string
          recipient_type: string
          recipient_user_id: string | null
          referral_id: string | null
          region_id: string | null
          report_kind: string
          source_refs: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          aggregate_subject_count?: number
          case_request_id?: string | null
          consent_granted?: boolean
          contains_farmer_identity?: boolean
          contains_raw_farm_records?: boolean
          created_at?: string
          formally_referred?: boolean
          generated_at?: string
          id?: string
          is_active?: boolean
          is_aggregated?: boolean
          is_assigned_to_recipient?: boolean
          payload: NonNullable<Json>
          recipient_entity_id: string
          recipient_type: string
          recipient_user_id?: string | null
          referral_id?: string | null
          region_id?: string | null
          report_kind: string
          source_refs?: NonNullable<Json>
        }
        Update: {
          aggregate_subject_count?: number
          case_request_id?: string | null
          consent_granted?: boolean
          contains_farmer_identity?: boolean
          contains_raw_farm_records?: boolean
          created_at?: string
          formally_referred?: boolean
          generated_at?: string
          id?: string
          is_active?: boolean
          is_aggregated?: boolean
          is_assigned_to_recipient?: boolean
          payload?: NonNullable<Json>
          recipient_entity_id?: string
          recipient_type?: string
          recipient_user_id?: string | null
          referral_id?: string | null
          region_id?: string | null
          report_kind?: string
          source_refs?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "sarina_need_reports_case_request_id_fkey"
            columns: ["case_request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_need_reports_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_need_reports_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "institutional_service_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_need_reports_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "agricultural_admin_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_report_access_audit: {
        Row: {
          actor_user_id: string
          after_state: NonNullable<Json>
          before_state: NonNullable<Json>
          created_at: string
          expert_profile_id: string | null
          id: string
          organization_id: string | null
          principal_type: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          after_state?: NonNullable<Json>
          before_state?: NonNullable<Json>
          created_at?: string
          expert_profile_id?: string | null
          id?: string
          organization_id?: string | null
          principal_type: string
          target_user_id: string
        }
        Update: {
          actor_user_id?: string
          after_state?: NonNullable<Json>
          before_state?: NonNullable<Json>
          created_at?: string
          expert_profile_id?: string | null
          id?: string
          organization_id?: string | null
          principal_type?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_report_access_audit_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_audit_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_audit_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_audit_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_report_access_grants: {
        Row: {
          access_level: string
          created_at: string
          created_by_user_id: string
          expert_profile_id: string | null
          id: string
          organization_id: string | null
          principal_type: string
          principal_user_id: string
          updated_at: string
          updated_by_user_id: string
        }
        ComputedFields: never
        Insert: {
          access_level: string
          created_at?: string
          created_by_user_id: string
          expert_profile_id?: string | null
          id?: string
          organization_id?: string | null
          principal_type: string
          principal_user_id: string
          updated_at?: string
          updated_by_user_id: string
        }
        Update: {
          access_level?: string
          created_at?: string
          created_by_user_id?: string
          expert_profile_id?: string | null
          id?: string
          organization_id?: string | null
          principal_type?: string
          principal_user_id?: string
          updated_at?: string
          updated_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_report_access_grants_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_grants_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_grants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_grants_principal_user_id_fkey"
            columns: ["principal_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_grants_updated_by_user_id_fkey"
            columns: ["updated_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_report_access_regions: {
        Row: {
          created_at: string
          grant_id: string
          region_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grant_id: string
          region_id: string
        }
        Update: {
          created_at?: string
          grant_id?: string
          region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_report_access_regions_grant_id_fkey"
            columns: ["grant_id"]
            isOneToOne: false
            referencedRelation: "sarina_report_access_grants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sarina_report_access_regions_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "agricultural_admin_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      sarina_service_entitlements: {
        Row: {
          access_status: string
          created_at: string
          expires_at: string | null
          id: string
          metadata: NonNullable<Json>
          service_code: string
          source_code: string
          starts_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_status?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          metadata?: NonNullable<Json>
          service_code: string
          source_code?: string
          starts_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_status?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          metadata?: NonNullable<Json>
          service_code?: string
          source_code?: string
          starts_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sarina_service_entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      sci_agent_health_events: {
        Row: {
          agent_instance_id: string
          event_type: string
          evidence: NonNullable<Json>
          health: string
          id: number
          occurred_at: string
          reason_code: string
          runtime_state: string
        }
        ComputedFields: never
        Insert: {
          agent_instance_id: string
          event_type: string
          evidence?: NonNullable<Json>
          health: string
          id?: never
          occurred_at?: string
          reason_code: string
          runtime_state: string
        }
        Update: {
          agent_instance_id?: string
          event_type?: string
          evidence?: NonNullable<Json>
          health?: string
          id?: never
          occurred_at?: string
          reason_code?: string
          runtime_state?: string
        }
        Relationships: [
          {
            foreignKeyName: "sci_agent_health_events_agent_instance_id_fkey"
            columns: ["agent_instance_id"]
            isOneToOne: false
            referencedRelation: "sci_agent_runtime"
            referencedColumns: ["agent_instance_id"]
          },
        ]
      }
      sci_agent_runtime: {
        Row: {
          active_task_count: number
          adapter_id: string
          agent_instance_id: string
          capabilities: string[]
          capability_check_ok: boolean | null
          capacity: number | null
          created_at: string
          dispatch_enabled: boolean
          last_capability_check_at: string | null
          last_error_at: string | null
          last_error_code: string | null
          last_heartbeat_at: string | null
          last_success_at: string | null
          lifecycle_state: string
          runtime_metadata: NonNullable<Json>
          specialist_role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_task_count?: number
          adapter_id: string
          agent_instance_id: string
          capabilities?: string[]
          capability_check_ok?: boolean | null
          capacity?: number | null
          created_at?: string
          dispatch_enabled?: boolean
          last_capability_check_at?: string | null
          last_error_at?: string | null
          last_error_code?: string | null
          last_heartbeat_at?: string | null
          last_success_at?: string | null
          lifecycle_state?: string
          runtime_metadata?: NonNullable<Json>
          specialist_role: string
          updated_at?: string
        }
        Update: {
          active_task_count?: number
          adapter_id?: string
          agent_instance_id?: string
          capabilities?: string[]
          capability_check_ok?: boolean | null
          capacity?: number | null
          created_at?: string
          dispatch_enabled?: boolean
          last_capability_check_at?: string | null
          last_error_at?: string | null
          last_error_code?: string | null
          last_heartbeat_at?: string | null
          last_success_at?: string | null
          lifecycle_state?: string
          runtime_metadata?: NonNullable<Json>
          specialist_role?: string
          updated_at?: string
        }
        Relationships: []
      }
      sci_external_missions: {
        Row: {
          adapter_id: string
          created_at: string
          domain: string
          draft_id: string | null
          external_started_at: string | null
          external_task_id: string
          external_task_url: string
          id: string
          linked_by_auth_user_id: string | null
          report_received_at: string | null
          specialist_role: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adapter_id: string
          created_at?: string
          domain: string
          draft_id?: string | null
          external_started_at?: string | null
          external_task_id: string
          external_task_url: string
          id?: string
          linked_by_auth_user_id?: string | null
          report_received_at?: string | null
          specialist_role: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          adapter_id?: string
          created_at?: string
          domain?: string
          draft_id?: string | null
          external_started_at?: string | null
          external_task_id?: string
          external_task_url?: string
          id?: string
          linked_by_auth_user_id?: string | null
          report_received_at?: string | null
          specialist_role?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sci_external_missions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "sarina_manus_market_research_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      service_contracts: {
        Row: {
          base_amount: number
          cancelled_at: string | null
          completed_at: string | null
          contract_code: string
          created_at: string
          currency_code: string
          description: string
          end_at: string | null
          expert_accepted_at: string | null
          expert_profile_id: string | null
          expert_result_share_rate: number | null
          farm_id: string | null
          farmer_accepted_at: string | null
          farmer_user_id: string
          id: string
          payment_schedule: NonNullable<Json>
          platform_fee_model: string
          platform_fee_rate: number | null
          pricing_model: string
          proposed_at: string | null
          result_definition: NonNullable<Json>
          service_key: string | null
          service_type: string
          source_request_id: string | null
          start_at: string | null
          status: string
          terms_snapshot: NonNullable<Json>
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          base_amount?: number
          cancelled_at?: string | null
          completed_at?: string | null
          contract_code?: string
          created_at?: string
          currency_code?: string
          description?: string
          end_at?: string | null
          expert_accepted_at?: string | null
          expert_profile_id?: string | null
          expert_result_share_rate?: number | null
          farm_id?: string | null
          farmer_accepted_at?: string | null
          farmer_user_id: string
          id?: string
          payment_schedule?: NonNullable<Json>
          platform_fee_model?: string
          platform_fee_rate?: number | null
          pricing_model: string
          proposed_at?: string | null
          result_definition?: NonNullable<Json>
          service_key?: string | null
          service_type: string
          source_request_id?: string | null
          start_at?: string | null
          status?: string
          terms_snapshot?: NonNullable<Json>
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          base_amount?: number
          cancelled_at?: string | null
          completed_at?: string | null
          contract_code?: string
          created_at?: string
          currency_code?: string
          description?: string
          end_at?: string | null
          expert_accepted_at?: string | null
          expert_profile_id?: string | null
          expert_result_share_rate?: number | null
          farm_id?: string | null
          farmer_accepted_at?: string | null
          farmer_user_id?: string
          id?: string
          payment_schedule?: NonNullable<Json>
          platform_fee_model?: string
          platform_fee_rate?: number | null
          pricing_model?: string
          proposed_at?: string | null
          result_definition?: NonNullable<Json>
          service_key?: string | null
          service_type?: string
          source_request_id?: string | null
          start_at?: string | null
          status?: string
          terms_snapshot?: NonNullable<Json>
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_contracts_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_contracts_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_contracts_farmer_user_id_fkey"
            columns: ["farmer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_contracts_source_request_id_fkey"
            columns: ["source_request_id"]
            isOneToOne: false
            referencedRelation: "expert_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      siacp_key_registry: {
        Row: {
          alg: string
          created_at: string
          id: string
          kid: string
          notes: NonNullable<Json>
          public_key_b64url: string
          public_key_fingerprint: string
          revoked_at: string | null
          sender: string
          status: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          alg: string
          created_at?: string
          id?: string
          kid: string
          notes?: NonNullable<Json>
          public_key_b64url: string
          public_key_fingerprint: string
          revoked_at?: string | null
          sender: string
          status?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          alg?: string
          created_at?: string
          id?: string
          kid?: string
          notes?: NonNullable<Json>
          public_key_b64url?: string
          public_key_fingerprint?: string
          revoked_at?: string | null
          sender?: string
          status?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      soil_tests: {
        Row: {
          calcium_carbonate_pct: number | null
          cec_cmol_kg: number | null
          chloride_mg_kg: number | null
          created_at: string
          created_by: string | null
          data_source: string
          ec_ds_m: number | null
          farm_id: string
          field_id: string | null
          id: string
          laboratory_name: string | null
          nitrogen_mg_kg: number | null
          notes: string | null
          organic_matter_pct: number | null
          ph: number | null
          phosphorus_mg_kg: number | null
          potassium_mg_kg: number | null
          report_file_ref: string | null
          sample_code: string | null
          sampled_at: string
          sodium_mg_kg: number | null
          soil_texture: string | null
          test_method: string | null
        }
        ComputedFields: never
        Insert: {
          calcium_carbonate_pct?: number | null
          cec_cmol_kg?: number | null
          chloride_mg_kg?: number | null
          created_at?: string
          created_by?: string | null
          data_source?: string
          ec_ds_m?: number | null
          farm_id: string
          field_id?: string | null
          id?: string
          laboratory_name?: string | null
          nitrogen_mg_kg?: number | null
          notes?: string | null
          organic_matter_pct?: number | null
          ph?: number | null
          phosphorus_mg_kg?: number | null
          potassium_mg_kg?: number | null
          report_file_ref?: string | null
          sample_code?: string | null
          sampled_at: string
          sodium_mg_kg?: number | null
          soil_texture?: string | null
          test_method?: string | null
        }
        Update: {
          calcium_carbonate_pct?: number | null
          cec_cmol_kg?: number | null
          chloride_mg_kg?: number | null
          created_at?: string
          created_by?: string | null
          data_source?: string
          ec_ds_m?: number | null
          farm_id?: string
          field_id?: string | null
          id?: string
          laboratory_name?: string | null
          nitrogen_mg_kg?: number | null
          notes?: string | null
          organic_matter_pct?: number | null
          ph?: number | null
          phosphorus_mg_kg?: number | null
          potassium_mg_kg?: number | null
          report_file_ref?: string | null
          sample_code?: string | null
          sampled_at?: string
          sodium_mg_kg?: number | null
          soil_texture?: string | null
          test_method?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "soil_tests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "soil_tests_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "soil_tests_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      spatial_ref_sys: {
        Row: {
          auth_name: string | null
          auth_srid: number | null
          proj4text: string | null
          srid: number
          srtext: string | null
        }
        ComputedFields: never
        Insert: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid: number
          srtext?: string | null
        }
        Update: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid?: number
          srtext?: string | null
        }
        Relationships: []
      }
      specialist_productivity_reward_events: {
        Row: {
          awarded_credit_units: number | null
          created_at: string
          evidence_summary: NonNullable<Json>
          expert_profile_id: string
          farm_id: string
          id: string
          improvement_action_id: string | null
          measurement_id: string | null
          product_id: string
          requested_credit_units: number
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          awarded_credit_units?: number | null
          created_at?: string
          evidence_summary?: NonNullable<Json>
          expert_profile_id: string
          farm_id: string
          id?: string
          improvement_action_id?: string | null
          measurement_id?: string | null
          product_id: string
          requested_credit_units: number
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          awarded_credit_units?: number | null
          created_at?: string
          evidence_summary?: NonNullable<Json>
          expert_profile_id?: string
          farm_id?: string
          id?: string
          improvement_action_id?: string | null
          measurement_id?: string | null
          product_id?: string
          requested_credit_units?: number
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "specialist_productivity_reward_event_improvement_action_id_fkey"
            columns: ["improvement_action_id"]
            isOneToOne: false
            referencedRelation: "expert_farm_action_schedule"
            referencedColumns: ["action_id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_event_improvement_action_id_fkey"
            columns: ["improvement_action_id"]
            isOneToOne: false
            referencedRelation: "farm_improvement_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_events_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_events_measurement_id_fkey"
            columns: ["measurement_id"]
            isOneToOne: false
            referencedRelation: "farm_productivity_measurements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_events_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      specialist_productivity_reward_rules: {
        Row: {
          created_at: string
          created_by: string | null
          credit_units: number
          id: string
          is_active: boolean
          minimum_measurements: number
          product_id: string
          requires_expert_review: boolean
          rule_notes: string | null
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          credit_units: number
          id?: string
          is_active?: boolean
          minimum_measurements?: number
          product_id: string
          requires_expert_review?: boolean
          rule_notes?: string | null
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          credit_units?: number
          id?: string
          is_active?: boolean
          minimum_measurements?: number
          product_id?: string
          requires_expert_review?: boolean
          rule_notes?: string | null
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "specialist_productivity_reward_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_productivity_reward_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "marketplace_products"
            referencedColumns: ["id"]
          },
        ]
      }
      specialist_secretary_learning_events: {
        Row: {
          created_at: string
          decision: string | null
          decision_event_id: string | null
          event_type: string
          evidence_snapshot: NonNullable<Json>
          farm_id: string
          id: string
          insight_key: string
          insight_title: string
          note: string | null
          outcome: string | null
          reason: string
          reviewer_user_id: string
          source_fingerprint: string
          suggested_next_step: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision?: string | null
          decision_event_id?: string | null
          event_type: string
          evidence_snapshot?: NonNullable<Json>
          farm_id: string
          id?: string
          insight_key: string
          insight_title: string
          note?: string | null
          outcome?: string | null
          reason: string
          reviewer_user_id: string
          source_fingerprint: string
          suggested_next_step: string
        }
        Update: {
          created_at?: string
          decision?: string | null
          decision_event_id?: string | null
          event_type?: string
          evidence_snapshot?: NonNullable<Json>
          farm_id?: string
          id?: string
          insight_key?: string
          insight_title?: string
          note?: string | null
          outcome?: string | null
          reason?: string
          reviewer_user_id?: string
          source_fingerprint?: string
          suggested_next_step?: string
        }
        Relationships: [
          {
            foreignKeyName: "specialist_secretary_learning_events_decision_event_id_fkey"
            columns: ["decision_event_id"]
            isOneToOne: false
            referencedRelation: "specialist_secretary_learning_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_secretary_learning_events_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialist_secretary_learning_events_reviewer_user_id_fkey"
            columns: ["reviewer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      specialist_workspace_credit_ledger: {
        Row: {
          created_at: string
          delta_units: number
          description_code: string
          entry_type: string
          expert_profile_id: string
          id: string
          idempotency_key: string
          metadata: NonNullable<Json>
          source_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta_units: number
          description_code: string
          entry_type: string
          expert_profile_id: string
          id?: string
          idempotency_key: string
          metadata?: NonNullable<Json>
          source_event_id?: string | null
        }
        Update: {
          created_at?: string
          delta_units?: number
          description_code?: string
          entry_type?: string
          expert_profile_id?: string
          id?: string
          idempotency_key?: string
          metadata?: NonNullable<Json>
          source_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "specialist_workspace_credit_ledger_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      specialist_workspace_pricing: {
        Row: {
          ai_price_per_1k_tokens: number
          billing_enabled: boolean
          credit_unit_price: number
          currency_code: string
          grace_period_days: number
          id: number
          included_monthly_credits: number
          overage_enabled: boolean
          reward_multiplier: number
          reward_review_required: boolean
          updated_at: string
          updated_by: string | null
          workspace_monthly_fee: number
        }
        ComputedFields: never
        Insert: {
          ai_price_per_1k_tokens?: number
          billing_enabled?: boolean
          credit_unit_price?: number
          currency_code?: string
          grace_period_days?: number
          id?: number
          included_monthly_credits?: number
          overage_enabled?: boolean
          reward_multiplier?: number
          reward_review_required?: boolean
          updated_at?: string
          updated_by?: string | null
          workspace_monthly_fee?: number
        }
        Update: {
          ai_price_per_1k_tokens?: number
          billing_enabled?: boolean
          credit_unit_price?: number
          currency_code?: string
          grace_period_days?: number
          id?: number
          included_monthly_credits?: number
          overage_enabled?: boolean
          reward_multiplier?: number
          reward_review_required?: boolean
          updated_at?: string
          updated_by?: string | null
          workspace_monthly_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "specialist_workspace_pricing_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      specialist_workspace_subscriptions: {
        Row: {
          billing_status: string
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          expert_profile_id: string
          external_customer_ref: string | null
          external_subscription_ref: string | null
          id: string
          metadata: NonNullable<Json>
          next_billing_at: string | null
          plan_code: string
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_status?: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          expert_profile_id: string
          external_customer_ref?: string | null
          external_subscription_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          next_billing_at?: string | null
          plan_code?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          billing_status?: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          expert_profile_id?: string
          external_customer_ref?: string | null
          external_subscription_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          next_billing_at?: string | null
          plan_code?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "specialist_workspace_subscriptions_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: true
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_content_bookmarks: {
        Row: {
          content_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          content_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_content_bookmarks_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "educational_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_content_bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_content_progress: {
        Row: {
          completed_at: string | null
          content_id: string
          id: string
          last_accessed_at: string
          last_position_seconds: number | null
          lesson_id: string | null
          progress_percent: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          content_id: string
          id?: string
          last_accessed_at?: string
          last_position_seconds?: number | null
          lesson_id?: string | null
          progress_percent?: number
          user_id: string
        }
        Update: {
          completed_at?: string | null
          content_id?: string
          id?: string
          last_accessed_at?: string
          last_position_seconds?: number | null
          lesson_id?: string | null
          progress_percent?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_content_progress_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "educational_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_content_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "educational_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_content_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          granted_at: string
          granted_by: string | null
          id: string
          role_id: string
          scope_id: string | null
          scope_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          role_id: string
          scope_id?: string | null
          scope_type?: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          role_id?: string
          scope_id?: string | null
          scope_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          account_status: string
          auth_user_id: string | null
          avatar_path: string | null
          communication_preferences: NonNullable<Json>
          conversation_locale: string
          country_id: string | null
          created_at: string
          email: string | null
          full_name: string | null
          has_shop: boolean | null
          home_region_id: string | null
          id: string
          livestock_types: string[]
          organization_region: string | null
          organization_region_scope: string | null
          phone_e164: string | null
          preferred_language: string
          registration_track: string | null
          ui_locale: string
          updated_at: string
          username: string | null
          voice_locale: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          auth_user_id?: string | null
          avatar_path?: string | null
          communication_preferences?: NonNullable<Json>
          conversation_locale?: string
          country_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          has_shop?: boolean | null
          home_region_id?: string | null
          id?: string
          livestock_types?: string[]
          organization_region?: string | null
          organization_region_scope?: string | null
          phone_e164?: string | null
          preferred_language?: string
          registration_track?: string | null
          ui_locale?: string
          updated_at?: string
          username?: string | null
          voice_locale?: string
        }
        Update: {
          account_status?: string
          auth_user_id?: string | null
          avatar_path?: string | null
          communication_preferences?: NonNullable<Json>
          conversation_locale?: string
          country_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          has_shop?: boolean | null
          home_region_id?: string | null
          id?: string
          livestock_types?: string[]
          organization_region?: string | null
          organization_region_scope?: string | null
          phone_e164?: string | null
          preferred_language?: string
          registration_track?: string | null
          ui_locale?: string
          updated_at?: string
          username?: string | null
          voice_locale?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_home_region_id_fkey"
            columns: ["home_region_id"]
            isOneToOne: false
            referencedRelation: "deployment_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      water_tests: {
        Row: {
          bicarbonate_mg_l: number | null
          boron_mg_l: number | null
          calcium_mg_l: number | null
          chloride_mg_l: number | null
          created_at: string
          created_by: string | null
          data_source: string
          ec_ds_m: number | null
          farm_id: string
          id: string
          laboratory_name: string | null
          magnesium_mg_l: number | null
          notes: string | null
          ph: number | null
          report_file_ref: string | null
          sample_code: string | null
          sampled_at: string
          sar: number | null
          sodium_mg_l: number | null
          tds_mg_l: number | null
          test_method: string | null
          water_source: string | null
        }
        ComputedFields: never
        Insert: {
          bicarbonate_mg_l?: number | null
          boron_mg_l?: number | null
          calcium_mg_l?: number | null
          chloride_mg_l?: number | null
          created_at?: string
          created_by?: string | null
          data_source?: string
          ec_ds_m?: number | null
          farm_id: string
          id?: string
          laboratory_name?: string | null
          magnesium_mg_l?: number | null
          notes?: string | null
          ph?: number | null
          report_file_ref?: string | null
          sample_code?: string | null
          sampled_at: string
          sar?: number | null
          sodium_mg_l?: number | null
          tds_mg_l?: number | null
          test_method?: string | null
          water_source?: string | null
        }
        Update: {
          bicarbonate_mg_l?: number | null
          boron_mg_l?: number | null
          calcium_mg_l?: number | null
          chloride_mg_l?: number | null
          created_at?: string
          created_by?: string | null
          data_source?: string
          ec_ds_m?: number | null
          farm_id?: string
          id?: string
          laboratory_name?: string | null
          magnesium_mg_l?: number | null
          notes?: string | null
          ph?: number | null
          report_file_ref?: string | null
          sample_code?: string | null
          sampled_at?: string
          sar?: number | null
          sodium_mg_l?: number | null
          tds_mg_l?: number | null
          test_method?: string | null
          water_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "water_tests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "water_tests_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_records: {
        Row: {
          created_at: string
          data_kind: string
          farm_id: string
          feels_like_c: number | null
          id: string
          observed_at: string
          precipitation_mm: number | null
          quality_score: number | null
          raw_payload: NonNullable<Json>
          relative_humidity_pct: number | null
          solar_radiation_w_m2: number | null
          source_id: string | null
          temperature_c: number | null
          wind_direction_deg: number | null
          wind_speed_m_s: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_kind?: string
          farm_id: string
          feels_like_c?: number | null
          id?: string
          observed_at: string
          precipitation_mm?: number | null
          quality_score?: number | null
          raw_payload?: NonNullable<Json>
          relative_humidity_pct?: number | null
          solar_radiation_w_m2?: number | null
          source_id?: string | null
          temperature_c?: number | null
          wind_direction_deg?: number | null
          wind_speed_m_s?: number | null
        }
        Update: {
          created_at?: string
          data_kind?: string
          farm_id?: string
          feels_like_c?: number | null
          id?: string
          observed_at?: string
          precipitation_mm?: number | null
          quality_score?: number | null
          raw_payload?: NonNullable<Json>
          relative_humidity_pct?: number | null
          solar_radiation_w_m2?: number | null
          source_id?: string | null
          temperature_c?: number | null
          wind_direction_deg?: number | null
          wind_speed_m_s?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "weather_records_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weather_records_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "regional_data_sources"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      expert_farm_action_schedule: {
        Row: {
          action_description: string | null
          action_id: string | null
          action_status: string | null
          action_title: string | null
          actual_cost: number | null
          completed_at: string | null
          currency_code: string | null
          due_date: string | null
          farm_id: string | null
          farm_name: string | null
          farmer_user_id: string | null
          is_due_this_week: boolean | null
          is_overdue: boolean | null
          outcome_notes: string | null
          plan_id: string | null
          plan_origin: string | null
          plan_priority: string | null
          plan_status: string | null
          plan_title: string | null
          requires_expert_review: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "farm_improvement_plans_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farms_owner_user_id_fkey"
            columns: ["farmer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_farm_productivity_timeline: {
        Row: {
          confidence_score: number | null
          crop_cycle_id: string | null
          default_unit: string | null
          evidence_refs: Json | null
          farm_id: string | null
          farm_name: string | null
          field_id: string | null
          label_en: string | null
          label_fa: string | null
          metric_code: string | null
          metric_value: number | null
          notes: string | null
          observed_at: string | null
          period_end: string | null
          period_start: string | null
          quality_label: string | null
          source_type: string | null
          unit_code: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "farm_productivity_measurements_crop_cycle_id_fkey"
            columns: ["crop_cycle_id"]
            isOneToOne: false
            referencedRelation: "crop_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "farm_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_productivity_measurements_metric_code_fkey"
            columns: ["metric_code"]
            isOneToOne: false
            referencedRelation: "farm_productivity_metric_definitions"
            referencedColumns: ["metric_code"]
          },
        ]
      }
      expert_supervised_farm_dashboard: {
        Row: {
          actions_due_this_week_count: number | null
          active_plan_count: number | null
          area_unit: string | null
          contract_status: string | null
          country_id: string | null
          farm_id: string | null
          farm_name: string | null
          farmer_user_id: string | null
          latest_farm_observation_at: string | null
          latest_productivity_measurement_at: string | null
          overdue_action_count: number | null
          service_contract_id: string | null
          service_end_at: string | null
          service_start_at: string | null
          total_area: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "farms_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_contracts_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_contracts_farmer_user_id_fkey"
            columns: ["farmer_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      geography_columns: {
        Row: {
          coord_dimension: number | null
          f_geography_column: unknown
          f_table_catalog: unknown
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      geometry_columns: {
        Row: {
          coord_dimension: number | null
          f_geometry_column: unknown
          f_table_catalog: string | null
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Update: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Relationships: []
      }
      marketplace_buyer_requirements_public: {
        Row: {
          buyer_label: string | null
          buyer_type: string | null
          certifications: string[] | null
          city: string | null
          country: string | null
          created_at: string | null
          crop_name: string | null
          id: string | null
          logistics_requirements: string | null
          needed_by: string | null
          organization_id: string | null
          packaging_requirements: string | null
          quality_requirements: string | null
          region: string | null
          status: string | null
          target_quantity: number | null
          unit_label: string | null
          updated_at: string | null
          variety_label: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_label?: string | null
          buyer_type?: string | null
          certifications?: string[] | null
          city?: string | null
          country?: string | null
          created_at?: string | null
          crop_name?: string | null
          id?: string | null
          logistics_requirements?: string | null
          needed_by?: string | null
          organization_id?: string | null
          packaging_requirements?: string | null
          quality_requirements?: string | null
          region?: string | null
          status?: string | null
          target_quantity?: number | null
          unit_label?: string | null
          updated_at?: string | null
          variety_label?: string | null
        }
        Update: {
          buyer_label?: string | null
          buyer_type?: string | null
          certifications?: string[] | null
          city?: string | null
          country?: string | null
          created_at?: string | null
          crop_name?: string | null
          id?: string | null
          logistics_requirements?: string | null
          needed_by?: string | null
          organization_id?: string | null
          packaging_requirements?: string | null
          quality_requirements?: string | null
          region?: string | null
          status?: string | null
          target_quantity?: number | null
          unit_label?: string | null
          updated_at?: string | null
          variety_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_buyer_requirements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_produce_offers_public: {
        Row: {
          availability_state: string | null
          buyer_disclosure_level: string | null
          created_at: string | null
          description: string | null
          expected_quantity: number | null
          expected_ready_date: string | null
          id: string | null
          image_urls: Json | null
          name: string | null
          origin_country: string | null
          origin_region: string | null
          packaging_capabilities: string[] | null
          producer_label: string | null
          quality_claims: string | null
          quality_evidence_status: string | null
          quantity_confidence: string | null
          quantity_source: string | null
          unit_label: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      organization_rating_summary: {
        Row: {
          average_rating: number | null
          organization_id: string | null
          review_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "organization_reviews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string }
        Returns: undefined
      }
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown }
        Returns: unknown
      }
      _postgis_pgsql_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _postgis_scripts_pgsql_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown }
        Returns: number
      }
      _postgis_stats: {
        Args: { ""?: string; att_name: string; tbl: unknown }
        Returns: string
      }
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      _st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_sortablehash: { Args: { geom: unknown }; Returns: number }
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_voronoi: {
        Args: {
          clip?: unknown
          g1: unknown
          return_polygons?: boolean
          tolerance?: number
        }
        Returns: unknown
      }
      _st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      addauth: { Args: { "": string }; Returns: boolean }
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              new_dim: number
              new_srid_in: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
      admin_create_specialist_productivity_reward_rule: {
        Args: {
          p_credit_units: number
          p_minimum_measurements?: number
          p_product_id: string
          p_rule_notes?: string
        }
        Returns: string
      }
      admin_list_marketplace_review_queue: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_list_sarina_market_research_drafts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_list_sarina_report_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_level: string
          expert_profile_id: string
          organization_id: string
          principal_type: string
          principal_user_id: string
          region_ids: string[]
          updated_at: string
        }[]
      }
      admin_list_sarina_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          created_at: string
          email: string
          full_name: string
          id: string
          role_codes: string[]
        }[]
      }
      admin_review_expert_profile: {
        Args: { p_profile_id: string; p_status: string }
        Returns: Json
      }
      admin_review_expert_profile_with_report_access: {
        Args: {
          p_profile_id: string
          p_region_ids?: string[]
          p_report_access_level?: string
          p_status: string
        }
        Returns: Json
      }
      admin_review_marketplace_product: {
        Args: { p_notes?: string; p_product_id: string; p_status: string }
        Returns: Json
      }
      admin_review_marketplace_seller: {
        Args: { p_notes?: string; p_seller_id: string; p_status: string }
        Returns: Json
      }
      admin_review_organization_application: {
        Args: { p_application_id: string; p_status: string }
        Returns: Json
      }
      admin_review_organization_application_with_report_access: {
        Args: {
          p_application_id: string
          p_region_ids?: string[]
          p_report_access_level?: string
          p_status: string
        }
        Returns: Json
      }
      admin_review_sarina_market_research_draft: {
        Args: { p_decision: string; p_draft_id: string }
        Returns: Json
      }
      admin_set_sarina_report_access: {
        Args: {
          p_access_level: string
          p_expert_profile_id: string
          p_organization_id: string
          p_principal_type: string
          p_region_ids?: string[]
          p_target_user_id: string
        }
        Returns: Json
      }
      admin_set_sarina_user_roles: {
        Args: { p_role_codes: string[]; p_target_user_id: string }
        Returns: Json
      }
      admin_set_sarina_user_status: {
        Args: { p_status: string; p_target_user_id: string }
        Returns: Json
      }
      cancel_marketplace_order: {
        Args: { p_order_id: string }
        Returns: boolean
      }
      create_expert_partnership_offer: {
        Args: { p_offer: Json; p_request_id: string }
        Returns: string
      }
      create_marketplace_order: {
        Args: {
          p_buyer_note?: string
          p_seller_id: string
          p_shipping_address: Json
        }
        Returns: string
      }
      create_marketplace_produce_conversation: {
        Args: { p_buyer_requirement_id: string; p_offer_id: string }
        Returns: string
      }
      create_marketplace_quote_request: {
        Args: {
          p_message: string
          p_product_id: string
          p_quantity: number
          p_seller_id: string
          p_unit_label: string
        }
        Returns: string
      }
      current_sarina_user_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_has_role: { Args: { p_role_code: string }; Returns: boolean }
      disablelongtransactions: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { column_name: string; table_name: string }; Returns: string }
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string }
      enablelongtransactions: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ensure_my_expert_public_identifier: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ensure_my_sarina_farmer_identifier: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      farmer_has_organization_service_scope: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      geometry: { Args: { "": string }; Returns: unknown }
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geomfromewkt: { Args: { "": string }; Returns: unknown }
      get_farm_field_boundary_geojson: {
        Args: { p_farm_id: string }
        Returns: Json
      }
      get_sarina_chat_sender_profiles: {
        Args: { p_user_ids: string[] }
        Returns: {
          auth_user_id: string
          avatar_bucket: string
          avatar_path: string
          display_name: string
          role_label: string
        }[]
      }
      gettransactionid: { Args: Record<PropertyKey, never>; Returns: unknown }
      is_current_user_active_expert_for_farm: {
        Args: { p_farm_id: string }
        Returns: boolean
      }
      is_sarina_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_my_marketplace_organizations: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          organization_id: string
        }[]
      }
      list_my_marketplace_seller_change_requests: {
        Args: { p_seller_id: string }
        Returns: {
          created_at: string
          id: string
          proposed_changes: Json
          reason: string
          review_note: string
          reviewed_at: string
          status: string
        }[]
      }
      longtransactionsenabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      lookup_farmer_by_public_code: {
        Args: { p_organization_id: string; p_public_code: string }
        Returns: {
          administrative_regions: string[]
          consent_expires_at: string
          consent_scopes: string[]
          country_id: string
          farmer_code: string
          farmer_name: string
          visible_farm_count: number
        }[]
      }
      lookup_institutional_message_recipient: {
        Args: { p_organization_id: string; p_public_code: string }
        Returns: {
          consent_expires_at: string
          display_name: string
          public_code: string
          recipient_kind: string
        }[]
      }
      mark_institutional_thread_read: {
        Args: { p_thread_id: string }
        Returns: number
      }
      mark_marketplace_messages_read: {
        Args: { p_conversation_id: string }
        Returns: number
      }
      organization_has_scoped_access: {
        Args: {
          p_capability_code: string
          p_organization_id: string
          p_target_country_id?: string
          p_target_farm_id?: string
          p_target_user_id?: string
        }
        Returns: boolean
      }
      organization_member_has_capability: {
        Args: { p_capability_code: string; p_organization_id: string }
        Returns: boolean
      }
      organization_update_institutional_request: {
        Args: {
          p_external_tracking_reference?: string
          p_message?: string
          p_new_status: string
          p_official_reference?: string
          p_request_id: string
        }
        Returns: boolean
      }
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string }
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: string
      }
      postgis_extensions_upgrade: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_full_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_geos_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_build_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_revision: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_libjson_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_liblwgeom_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_libprotobuf_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_libxml_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_proj_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_build_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_installed: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_released: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_svn_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_type_name: {
        Args: {
          coord_dimension: number
          geomname: string
          use_new_name?: boolean
        }
        Returns: string
      }
      postgis_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_wagyu_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      record_sarina_faq_question_signal: {
        Args: {
          p_language_code: string
          p_question_fingerprint: string
          p_topic_id?: string
        }
        Returns: undefined
      }
      regional_accept_sync_event: {
        Args: {
          p_aggregate_id: string
          p_aggregate_type: string
          p_consent_id: string
          p_data_categories: Json
          p_event_payload: Json
          p_event_type: string
          p_event_version: number
          p_payload_sha256: string
          p_request_nonce: string
          p_schema_version: number
          p_source_event_id: string
          p_source_region_id: string
          p_source_updated_at?: string
          p_target_region_id: string
        }
        Returns: Json
      }
      regional_claim_sync_outbox: {
        Args: { p_lease_seconds?: number; p_limit?: number }
        Returns: {
          acknowledged_at: string | null
          aggregate_id: string
          aggregate_type: string
          attempt_count: number
          available_at: string
          consent_id: string
          created_at: string
          data_categories: NonNullable<Json>
          delivery_status: string
          event_payload: NonNullable<Json>
          event_type: string
          event_version: number
          id: string
          idempotency_key: string
          last_error_code: string | null
          locked_at: string | null
          schema_version: number
          sent_at: string | null
          source_region_id: string
          target_region_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "regional_sync_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      regional_enqueue_sync_event: {
        Args: {
          p_aggregate_id: string
          p_aggregate_type: string
          p_consent_id: string
          p_data_categories: Json
          p_event_payload: Json
          p_event_type: string
          p_event_version: number
          p_idempotency_key: string
          p_schema_version: number
          p_source_region_id: string
          p_target_region_id: string
        }
        Returns: string
      }
      regional_record_sync_delivery: {
        Args: {
          p_error_code?: string
          p_event_id: string
          p_retry_after_seconds?: number
          p_success: boolean
        }
        Returns: Json
      }
      reply_institutional_message: {
        Args: { p_message: string; p_thread_id: string }
        Returns: string
      }
      resolve_institutional_message_recipient: {
        Args: { p_organization_id: string; p_public_code: string }
        Returns: {
          consent_expires_at: string
          country_id: string
          display_name: string
          public_code: string
          recipient_kind: string
          recipient_user_id: string
        }[]
      }
      respond_to_expert_case_handover: {
        Args: { p_accept: boolean; p_handover_id: string }
        Returns: Json
      }
      review_authority_onboarding_request: {
        Args: {
          p_new_status: string
          p_request_id: string
          p_review_notes: string
        }
        Returns: Json
      }
      review_marketplace_seller_change_request: {
        Args: {
          p_decision: string
          p_request_id: string
          p_review_note?: string
        }
        Returns: boolean
      }
      review_specialist_productivity_reward: {
        Args: {
          p_approve: boolean
          p_review_note?: string
          p_reward_event_id: string
        }
        Returns: string
      }
      revoke_my_farmer_authority_consent: {
        Args: { p_consent_id: string }
        Returns: boolean
      }
      run_farm_productivity_context_analysis: {
        Args: { p_farm_id?: string }
        Returns: Json
      }
      run_farm_productivity_evaluation: {
        Args: { p_farm_id?: string }
        Returns: Json
      }
      sarina_finalize_public_chat_unknown_cost: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      sarina_release_public_chat_budget: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      sarina_reserve_public_chat_budget: {
        Args: { p_request_id: string; p_user_id: string }
        Returns: {
          allowed: boolean
          code: string
          reserved_amount: number
        }[]
      }
      sarina_settle_public_chat_budget: {
        Args: {
          p_input_tokens: number
          p_latency_ms?: number
          p_output_tokens: number
          p_request_id: string
        }
        Returns: boolean
      }
      sci_authorize_task_dispatch: {
        Args: {
          p_human_approval_ref?: string
          p_policy_decision_ref: string
          p_task_id: string
        }
        Returns: Json
      }
      sci_cancel_task: {
        Args: { p_owner_auth_user_id: string; p_task_id: string }
        Returns: Json
      }
      sci_claim_tasks: {
        Args: {
          p_lease_seconds?: number
          p_limit?: number
          p_worker_id: string
        }
        Returns: Json[]
      }
      sci_complete_task: {
        Args: { p_lease_token: string; p_result: Json; p_task_id: string }
        Returns: Json
      }
      sci_create_task: { Args: { p_task: Json }; Returns: Json }
      sci_fail_task: {
        Args: {
          p_error_code: string
          p_lease_token: string
          p_retryable?: boolean
          p_task_id: string
        }
        Returns: Json
      }
      sci_get_task_tree: {
        Args: { p_owner_auth_user_id: string; p_task_id: string }
        Returns: Json
      }
      sci_heartbeat_task: {
        Args: {
          p_lease_seconds?: number
          p_lease_token: string
          p_task_id: string
        }
        Returns: Json
      }
      sci_recover_expired_tasks: { Args: { p_limit?: number }; Returns: Json }
      search_sarina_agri_knowledge: {
        Args: {
          p_crop_code?: string
          p_language_code?: string
          p_limit?: number
          p_query: string
          p_region_code?: string
          p_topic_slug?: string
          p_variety_code?: string
        }
        Returns: {
          answer_mode: string
          canonical_name: string
          causal_factors: Json
          confidence: number
          crop_code: string
          diagnostic_protocol: Json
          differential_diagnosis: Json
          entry_id: string
          entry_type: string
          evidence_grade: string
          evidence_references: Json
          favorable_conditions: Json
          language_code: string
          management_biological: Json
          management_chemical: Json
          management_cultural: Json
          management_prevention: Json
          region_code: string
          retrieval_score: number
          risk_level: string
          safety_and_regulatory_notes: string
          scientific_name: string
          summary: string
          symptoms: Json
          topic_slug: string
          variety_code: string
          version_id: string
          yield_impact: Json
        }[]
      }
      search_sarina_faq: {
        Args: {
          p_fallback_language_code?: string
          p_language_code?: string
          p_limit?: number
          p_query: string
          p_scope_key?: string
          p_scope_type?: string
          p_topic_slug?: string
        }
        Returns: {
          answer_markdown: string
          answer_mode: string
          answer_short: string
          canonical_question: string
          confidence: number
          faq_entry_id: string
          faq_version_id: string
          language_code: string
          retrieval_score: number
          risk_level: string
          source_references: Json
          topic_slug: string
        }[]
      }
      send_institutional_message: {
        Args: {
          p_message: string
          p_organization_id: string
          p_public_code: string
          p_subject: string
        }
        Returns: {
          message_id: string
          recipient_kind: string
          recipient_name: string
          thread_id: string
        }[]
      }
      send_marketplace_message: {
        Args: { p_message: string; p_quote_request_id: string }
        Returns: string
      }
      send_marketplace_produce_message: {
        Args: { p_conversation_id: string; p_message: string }
        Returns: string
      }
      set_expert_profile_avatar: {
        Args: { p_avatar_path: string }
        Returns: undefined
      }
      set_my_sarina_avatar: {
        Args: { p_avatar_path: string }
        Returns: undefined
      }
      set_my_sarina_roles: {
        Args: { p_role_codes: string[] }
        Returns: {
          role_code: string
        }[]
      }
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown }
            Returns: number
          }
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number }
        Returns: string
      }
      st_asewkt: { Args: { "": string }; Returns: string }
      st_asgeojson:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: {
              geom_column?: string
              maxdecimaldigits?: number
              pretty_bool?: boolean
              r: Record<string, unknown>
            }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_asgml:
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
            }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
      st_askml:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string }
        Returns: string
      }
      st_asmarc21: { Args: { format?: string; geom: unknown }; Returns: string }
      st_asmvtgeom: {
        Args: {
          bounds: unknown
          buffer?: number
          clip_geom?: boolean
          extent?: number
          geom: unknown
        }
        Returns: unknown
      }
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_astext: { Args: { "": string }; Returns: string }
      st_astwkb:
        | {
            Args: {
              geom: unknown
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown[]
              ids: number[]
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
        Returns: string
      }
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown }
        Returns: unknown
      }
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number }
            Returns: unknown
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number }
            Returns: unknown
          }
      st_centroid: { Args: { "": string }; Returns: unknown }
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown }
        Returns: unknown
      }
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_collect: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean
          param_geom: unknown
          param_pctconvex: number
        }
        Returns: unknown
      }
      st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_coorddim: { Args: { geometry: unknown }; Returns: number }
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_crosses: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number }
        Returns: unknown
      }
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean }
            Returns: number
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number }
            Returns: number
          }
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number }
            Returns: unknown
          }
        | {
            Args: {
              dm?: number
              dx: number
              dy: number
              dz?: number
              geom: unknown
            }
            Returns: unknown
          }
      st_force3d: { Args: { geom: unknown; zvalue?: number }; Returns: unknown }
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number }
        Returns: unknown
      }
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number }
        Returns: unknown
      }
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number }
        Returns: unknown
      }
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number }
            Returns: unknown
          }
      st_geogfromtext: { Args: { "": string }; Returns: unknown }
      st_geographyfromtext: { Args: { "": string }; Returns: unknown }
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string }
      st_geomcollfromtext: { Args: { "": string }; Returns: unknown }
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean
          g: unknown
          max_iter?: number
          tolerance?: number
        }
        Returns: unknown
      }
      st_geometryfromtext: { Args: { "": string }; Returns: unknown }
      st_geomfromewkt: { Args: { "": string }; Returns: unknown }
      st_geomfromgeojson:
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": string }; Returns: unknown }
      st_geomfromgml: { Args: { "": string }; Returns: unknown }
      st_geomfromkml: { Args: { "": string }; Returns: unknown }
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown }
      st_geomfromtext: { Args: { "": string }; Returns: unknown }
      st_gmltosql: { Args: { "": string }; Returns: unknown }
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean }
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_hexagon: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_hexagongrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown }
        Returns: number
      }
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown }
        Returns: Database["public"]["CompositeTypes"]["valid_detail"]
        SetofOptions: {
          from: "*"
          to: "valid_detail"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown }
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string }
        Returns: unknown
      }
      st_linefromtext: { Args: { "": string }; Returns: unknown }
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown }
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number }
        Returns: unknown
      }
      st_locatebetween: {
        Args: {
          frommeasure: number
          geometry: unknown
          leftrightoffset?: number
          tomeasure: number
        }
        Returns: unknown
      }
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number }
        Returns: unknown
      }
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makevalid: {
        Args: { geom: unknown; params: string }
        Returns: unknown
      }
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number }
        Returns: unknown
      }
      st_mlinefromtext: { Args: { "": string }; Returns: unknown }
      st_mpointfromtext: { Args: { "": string }; Returns: unknown }
      st_mpolyfromtext: { Args: { "": string }; Returns: unknown }
      st_multilinestringfromtext: { Args: { "": string }; Returns: unknown }
      st_multipointfromtext: { Args: { "": string }; Returns: unknown }
      st_multipolygonfromtext: { Args: { "": string }; Returns: unknown }
      st_node: { Args: { g: unknown }; Returns: unknown }
      st_normalize: { Args: { geom: unknown }; Returns: unknown }
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string }
        Returns: unknown
      }
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean }
        Returns: number
      }
      st_pointfromtext: { Args: { "": string }; Returns: unknown }
      st_pointm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
        }
        Returns: unknown
      }
      st_pointz: {
        Args: {
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_pointzm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_polyfromtext: { Args: { "": string }; Returns: unknown }
      st_polygonfromtext: { Args: { "": string }; Returns: unknown }
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown }
        Returns: unknown
      }
      st_quantizecoordinates: {
        Args: {
          g: unknown
          prec_m?: number
          prec_x: number
          prec_y?: number
          prec_z?: number
        }
        Returns: unknown
      }
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number }
        Returns: unknown
      }
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string }
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number }
        Returns: unknown
      }
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number }
        Returns: unknown
      }
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown }
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number }
        Returns: unknown
      }
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_square: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_squaregrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number }
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number }
        Returns: unknown[]
      }
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown }
        Returns: unknown
      }
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_tileenvelope: {
        Args: {
          bounds?: unknown
          margin?: number
          x: number
          y: number
          zoom: number
        }
        Returns: unknown
      }
      st_touches: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string }
            Returns: unknown
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number }
            Returns: unknown
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown }
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown }
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number }
            Returns: unknown
          }
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown }
      st_wkttosql: { Args: { "": string }; Returns: unknown }
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number }
        Returns: unknown
      }
      submit_marketplace_seller_change_request: {
        Args: {
          p_proposed_changes: Json
          p_reason?: string
          p_seller_id: string
        }
        Returns: string
      }
      submit_organization_review: {
        Args: {
          p_organization_id: string
          p_rating: number
          p_review_text?: string
        }
        Returns: string
      }
      transition_service_contract: {
        Args: {
          p_action: string
          p_actor_user_id: string
          p_contract_id: string
        }
        Returns: Json
      }
      unlockrows: { Args: { "": string }; Returns: number }
      update_institutional_service_request: {
        Args: {
          p_event_message?: string
          p_organization_response?: string
          p_request_id: string
          p_status: string
        }
        Returns: {
          new_status: string
          old_status: string
          request_id: string
          updated_at: string
        }[]
      }
      updategeometrysrid: {
        Args: {
          catalogn_name: string
          column_name: string
          new_srid_in: number
          schema_name: string
          table_name: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null
        geom: unknown
      }
      valid_detail: {
        valid: boolean | null
        reason: string | null
        location: unknown
      }
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
