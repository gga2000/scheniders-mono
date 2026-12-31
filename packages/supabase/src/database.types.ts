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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      abandoned_carts: {
        Row: {
          address: string | null
          city: string | null
          consent_at: string | null
          consent_text_version: string | null
          created_at: string
          customer_name: string | null
          delivery_fee_iqd: number | null
          discount_iqd: number
          governorate: string | null
          id: string
          items: Json
          locale: string | null
          order_id: string | null
          phone: string
          recovered_at: string | null
          recovery_kind: string | null
          reminded_at: string | null
          subtotal_iqd: number
          tenant_id: string
          updated_at: string
          visitor_key: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          consent_at?: string | null
          consent_text_version?: string | null
          created_at?: string
          customer_name?: string | null
          delivery_fee_iqd?: number | null
          discount_iqd?: number
          governorate?: string | null
          id?: string
          items?: Json
          locale?: string | null
          order_id?: string | null
          phone: string
          recovered_at?: string | null
          recovery_kind?: never
          reminded_at?: string | null
          subtotal_iqd?: number
          tenant_id: string
          updated_at?: string
          visitor_key?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          consent_at?: string | null
          consent_text_version?: string | null
          created_at?: string
          customer_name?: string | null
          delivery_fee_iqd?: number | null
          discount_iqd?: number
          governorate?: string | null
          id?: string
          items?: Json
          locale?: string | null
          order_id?: string | null
          phone?: string
          recovered_at?: string | null
          recovery_kind?: never
          reminded_at?: string | null
          subtotal_iqd?: number
          tenant_id?: string
          updated_at?: string
          visitor_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "abandoned_carts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abandoned_carts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      access_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          name?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_link_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          provider: string
          target_user_id: string
          tenant_id: string
          token: string | null
          token_hash: string | null
          used_at: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          provider?: string
          target_user_id: string
          tenant_id: string
          token?: string | null
          token_hash?: string | null
          used_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          provider?: string
          target_user_id?: string
          tenant_id?: string
          token?: string | null
          token_hash?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_link_tokens_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_link_tokens_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_link_tokens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          tenant_id: string | null
          user_agent: string | null
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          tenant_id?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          tenant_id?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_insights_daily: {
        Row: {
          ad_id: string
          ad_name: string
          adset_id: string
          adset_name: string
          campaign_id: string
          clicks: number
          frequency: number
          impressions: number
          results: number
          spend_date: string
          spend_iqd: number
          spend_usd: number
          synced_at: string
          tenant_id: string
        }
        Insert: {
          ad_id: string
          ad_name: string
          adset_id: string
          adset_name: string
          campaign_id: string
          clicks?: number
          frequency?: number
          impressions?: number
          results?: number
          spend_date: string
          spend_iqd: number
          spend_usd: number
          synced_at?: string
          tenant_id: string
        }
        Update: {
          ad_id?: string
          ad_name?: string
          adset_id?: string
          adset_name?: string
          campaign_id?: string
          clicks?: number
          frequency?: number
          impressions?: number
          results?: number
          spend_date?: string
          spend_iqd?: number
          spend_usd?: number
          synced_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_insights_daily_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_products: {
        Row: {
          level: string
          meta_id: string
          product_id: string | null
          set_at: string
          set_by: string | null
          tenant_id: string
        }
        Insert: {
          level: string
          meta_id: string
          product_id?: string | null
          set_at?: string
          set_by?: string | null
          tenant_id: string
        }
        Update: {
          level?: string
          meta_id?: string
          product_id?: string | null
          set_at?: string
          set_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_spend_daily: {
        Row: {
          campaign_id: string
          campaign_name: string
          clicks: number
          impressions: number
          results: number
          spend_date: string
          spend_iqd: number
          spend_usd: number
          synced_at: string
          tenant_id: string
          usd_to_iqd: number
        }
        Insert: {
          campaign_id: string
          campaign_name: string
          clicks?: number
          impressions?: number
          results?: number
          spend_date: string
          spend_iqd: number
          spend_usd: number
          synced_at?: string
          tenant_id: string
          usd_to_iqd: number
        }
        Update: {
          campaign_id?: string
          campaign_name?: string
          clicks?: number
          impressions?: number
          results?: number
          spend_date?: string
          spend_iqd?: number
          spend_usd?: number
          synced_at?: string
          tenant_id?: string
          usd_to_iqd?: number
        }
        Relationships: [
          {
            foreignKeyName: "ad_spend_daily_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_activity_logs: {
        Row: {
          action: string
          actor_email: string | null
          admin_label: string | null
          admin_user_id: string | null
          created_at: string
          details: Json
          id: string
          ip_address: unknown
          tenant_id: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_email?: string | null
          admin_label?: string | null
          admin_user_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          ip_address?: unknown
          tenant_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          admin_label?: string | null
          admin_user_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          ip_address?: unknown
          tenant_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_activity_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_commission_config: {
        Row: {
          config: Json
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          type: Database["public"]["Enums"]["commission_type"]
          updated_at: string
        }
        Insert: {
          config?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          type?: Database["public"]["Enums"]["commission_type"]
          updated_at?: string
        }
        Update: {
          config?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          type?: Database["public"]["Enums"]["commission_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_commission_config_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_employee_achievements: {
        Row: {
          achievement_key: string
          admin_user_id: string
          id: string
          metadata: Json
          unlocked_at: string
        }
        Insert: {
          achievement_key: string
          admin_user_id: string
          id?: string
          metadata?: Json
          unlocked_at?: string
        }
        Update: {
          achievement_key?: string
          admin_user_id?: string
          id?: string
          metadata?: Json
          unlocked_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_employee_achievements_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_employee_commissions: {
        Row: {
          admin_user_id: string
          amount_earned: number
          commission_config_id: string | null
          created_at: string
          id: string
          lead_id: string | null
          notes: string | null
          order_revenue: number
          orders_count: number
          paid_at: string | null
          paid_by: string | null
          period_end: string
          period_start: string
          status: Database["public"]["Enums"]["commission_status"]
          tenant_id: string | null
        }
        Insert: {
          admin_user_id: string
          amount_earned?: number
          commission_config_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          notes?: string | null
          order_revenue?: number
          orders_count?: number
          paid_at?: string | null
          paid_by?: string | null
          period_end: string
          period_start: string
          status?: Database["public"]["Enums"]["commission_status"]
          tenant_id?: string | null
        }
        Update: {
          admin_user_id?: string
          amount_earned?: number
          commission_config_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          notes?: string | null
          order_revenue?: number
          orders_count?: number
          paid_at?: string | null
          paid_by?: string | null
          period_end?: string
          period_start?: string
          status?: Database["public"]["Enums"]["commission_status"]
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_employee_commissions_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_employee_commissions_commission_config_id_fkey"
            columns: ["commission_config_id"]
            isOneToOne: false
            referencedRelation: "admin_commission_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_employee_commissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_employee_commissions_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_employee_commissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_employee_tracking: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: Json
        }
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "admin_employee_tracking_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_notes: {
        Row: {
          admin_label: string | null
          admin_user_id: string | null
          content: string
          created_at: string
          id: string
          is_pinned: boolean
          tenant_id: string
          updated_at: string
        }
        Insert: {
          admin_label?: string | null
          admin_user_id?: string | null
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          admin_label?: string | null
          admin_user_id?: string | null
          content?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          admin_role: string
          created_at: string
          created_by: string | null
          deactivated_at: string | null
          display_name: string | null
          email: string | null
          is_active: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_role: string
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          display_name?: string | null
          email?: string | null
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_role?: string
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          display_name?: string | null
          email?: string | null
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_watchlist: {
        Row: {
          admin_user_id: string
          created_at: string
          note: string | null
          tenant_id: string
        }
        Insert: {
          admin_user_id: string
          created_at?: string
          note?: string | null
          tenant_id: string
        }
        Update: {
          admin_user_id?: string
          created_at?: string
          note?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_watchlist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          created_at: string
          event: string
          id: string
          props: Json
          tenant_id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event: string
          id?: string
          props?: Json
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          props?: Json
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          content: string
          created_at: string
          created_by_name: string
          id: string
          is_active: boolean
          is_pinned: boolean
          tenant_id: string | null
        }
        Insert: {
          content: string
          created_at?: string
          created_by_name: string
          id?: string
          is_active?: boolean
          is_pinned?: boolean
          tenant_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          created_by_name?: string
          id?: string
          is_active?: boolean
          is_pinned?: boolean
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "announcements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      api_rate_limits: {
        Row: {
          bucket_key: string
          request_count: number
          window_start: string
        }
        Insert: {
          bucket_key: string
          request_count?: number
          window_start?: string
        }
        Update: {
          bucket_key?: string
          request_count?: number
          window_start?: string
        }
        Relationships: []
      }
      app_crash_reports: {
        Row: {
          android_sdk: number
          app_version: number
          device_id: string
          device_label: string | null
          happened_at: string
          id: number
          received_at: string
          stack: string
          thread: string
        }
        Insert: {
          android_sdk: number
          app_version: number
          device_id: string
          device_label?: string | null
          happened_at: string
          id?: never
          received_at?: string
          stack: string
          thread: string
        }
        Update: {
          android_sdk?: number
          app_version?: number
          device_id?: string
          device_label?: string | null
          happened_at?: string
          id?: never
          received_at?: string
          stack?: string
          thread?: string
        }
        Relationships: []
      }
      app_devices: {
        Row: {
          alerts_on: boolean
          app_version: number | null
          created_at: string
          device_label: string | null
          fcm_token: string | null
          id: string
          last_seen_at: string
          secret_hash: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          alerts_on?: boolean
          app_version?: number | null
          created_at?: string
          device_label?: string | null
          fcm_token?: string | null
          id: string
          last_seen_at?: string
          secret_hash: string
          tenant_id: string
          user_id: string
        }
        Update: {
          alerts_on?: boolean
          app_version?: number | null
          created_at?: string
          device_label?: string | null
          fcm_token?: string | null
          id?: string
          last_seen_at?: string
          secret_hash?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          tenant_id: string
          updated_at: string | null
          updated_by: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          tenant_id: string
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Update: {
          description?: string | null
          key?: string
          tenant_id?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      basket_links: {
        Row: {
          basket: Json
          code: string
          created_at: string
          created_by: string | null
          customer_name: string | null
          draft: Json
          expires_at: string
          id: string
          last_opened_at: string | null
          opened_at: string | null
          order_id: string | null
          ordered_at: string | null
          phone: string | null
          sent_at: string
          tenant_id: string
          total: number
        }
        Insert: {
          basket: Json
          code: string
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          draft: Json
          expires_at: string
          id: string
          last_opened_at?: string | null
          opened_at?: string | null
          order_id?: string | null
          ordered_at?: string | null
          phone?: string | null
          sent_at?: string
          tenant_id: string
          total: number
        }
        Update: {
          basket?: Json
          code?: string
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          draft?: Json
          expires_at?: string
          id?: string
          last_opened_at?: string | null
          opened_at?: string | null
          order_id?: string | null
          ordered_at?: string | null
          phone?: string | null
          sent_at?: string
          tenant_id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "basket_links_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "basket_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      blacklist: {
        Row: {
          added_by: string | null
          created_at: string
          notes: string | null
          phone: string
          reason: string
          tenant_id: string | null
        }
        Insert: {
          added_by?: string | null
          created_at?: string
          notes?: string | null
          phone: string
          reason: string
          tenant_id?: string | null
        }
        Update: {
          added_by?: string | null
          created_at?: string
          notes?: string | null
          phone?: string
          reason?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blacklist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      bom_items: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          product_id: string
          quantity: number
          supply_id: string
          tenant_id: string
          unit: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          product_id: string
          quantity: number
          supply_id: string
          tenant_id: string
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          supply_id?: string
          tenant_id?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bom_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bom_items_supply_id_fkey"
            columns: ["supply_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bom_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_staff: {
        Row: {
          active: boolean
          created_at: string
          display_order: number
          hours: Json | null
          id: string
          name: string
          service_ids: string[]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          display_order?: number
          hours?: Json | null
          id?: string
          name: string
          service_ids?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_order?: number
          hours?: Json | null
          id?: string
          name?: string
          service_ids?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_staff_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          created_at: string
          created_via: string
          customer_name: string
          ends_at: string
          id: string
          idempotency_key: string | null
          items: Json
          notes: string | null
          phone: string
          reminder_opt_in: boolean
          staff_id: string | null
          starts_at: string
          status: string
          tenant_id: string
          total: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_via?: string
          customer_name: string
          ends_at: string
          id?: string
          idempotency_key?: string | null
          items?: Json
          notes?: string | null
          phone: string
          reminder_opt_in?: boolean
          staff_id?: string | null
          starts_at: string
          status?: string
          tenant_id: string
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_via?: string
          customer_name?: string
          ends_at?: string
          id?: string
          idempotency_key?: string | null
          items?: Json
          notes?: string | null
          phone?: string
          reminder_opt_in?: boolean
          staff_id?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "booking_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          accent_color: string | null
          archived_at: string | null
          banner_url: string | null
          brand_id: string | null
          canonical_url: string | null
          created_at: string
          description: string | null
          description_ar: string | null
          description_en: string | null
          display_order: number
          icon: string | null
          id: string
          image_url: string | null
          is_visible: boolean
          landing_page_url: string | null
          meta_description: string | null
          meta_title: string | null
          name: string
          name_ar: string | null
          name_en: string | null
          nav_variant: string
          og_image_url: string | null
          page_config: Json
          page_config_draft: Json | null
          parent_id: string | null
          published_at: string | null
          scope: string
          show_in_main_nav: boolean
          show_in_mega_menu: boolean
          show_in_mobile_drawer: boolean
          slug: string
          status: string

          status_before_archive: string | null
          tenant_id: string
          unpublish_at: string | null
          updated_at: string
        }
        Insert: {
          accent_color?: string | null
          archived_at?: string | null
          banner_url?: string | null
          brand_id?: string | null
          canonical_url?: string | null
          created_at?: string
          description?: string | null
          description_ar?: string | null
          description_en?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          image_url?: string | null
          is_visible?: boolean
          landing_page_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name: string
          name_ar?: string | null
          name_en?: string | null
          nav_variant?: string
          og_image_url?: string | null
          page_config?: Json
          page_config_draft?: Json | null
          parent_id?: string | null
          published_at?: string | null
          scope?: string
          show_in_main_nav?: boolean
          show_in_mega_menu?: boolean
          show_in_mobile_drawer?: boolean
          slug: string
          status?: string

          status_before_archive?: string | null
          tenant_id: string
          unpublish_at?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          archived_at?: string | null
          banner_url?: string | null
          brand_id?: string | null
          canonical_url?: string | null
          created_at?: string
          description?: string | null
          description_ar?: string | null
          description_en?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          image_url?: string | null
          is_visible?: boolean
          landing_page_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name?: string
          name_ar?: string | null
          name_en?: string | null
          nav_variant?: string
          og_image_url?: string | null
          page_config?: Json
          page_config_draft?: Json | null
          parent_id?: string | null
          published_at?: string | null
          scope?: string
          show_in_main_nav?: boolean
          show_in_mega_menu?: boolean
          show_in_mobile_drawer?: boolean
          slug?: string
          status?: string

          status_before_archive?: string | null
          tenant_id?: string
          unpublish_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          icon: string | null
          id: string
          is_private: boolean
          kind: string
          last_message_at: string | null
          name: string | null
          order_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          tenant_id: string
          topic: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          icon?: string | null
          id?: string
          is_private?: boolean
          kind: string
          last_message_at?: string | null
          name?: string | null
          order_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          tenant_id: string
          topic?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          icon?: string | null
          id?: string
          is_private?: boolean
          kind?: string
          last_message_at?: string | null
          name?: string | null
          order_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          tenant_id?: string
          topic?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "chat_conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "chat_conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "chat_conversations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_members: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string
          muted: boolean
          role: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string
          muted?: boolean
          role?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          muted?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_attachments: {
        Row: {
          created_at: string
          file_name: string
          height: number | null
          id: string
          message_id: string
          mime: string | null
          size_bytes: number | null
          storage_path: string
          width: number | null
        }
        Insert: {
          created_at?: string
          file_name: string
          height?: number | null
          id?: string
          message_id: string
          mime?: string | null
          size_bytes?: number | null
          storage_path: string
          width?: number | null
        }
        Update: {
          created_at?: string
          file_name?: string
          height?: number | null
          id?: string
          message_id?: string
          mime?: string | null
          size_bytes?: number | null
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_edits: {
        Row: {
          edited_at: string
          id: string
          message_id: string
          prev_body: string
        }
        Insert: {
          edited_at?: string
          id?: string
          message_id: string
          prev_body: string
        }
        Update: {
          edited_at?: string
          id?: string
          message_id?: string
          prev_body?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_edits_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_mentions: {
        Row: {
          id: string
          mentioned_user_id: string
          message_id: string
        }
        Insert: {
          id?: string
          mentioned_user_id: string
          message_id: string
        }
        Update: {
          id?: string
          mentioned_user_id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_mentions_mentioned_user_id_fkey"
            columns: ["mentioned_user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_references: {
        Row: {
          id: string
          message_id: string
          ref_id: string
          ref_type: string
          snapshot: Json
        }
        Insert: {
          id?: string
          message_id: string
          ref_id: string
          ref_type: string
          snapshot?: Json
        }
        Update: {
          id?: string
          message_id?: string
          ref_id?: string
          ref_type?: string
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_references_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string
          client_msg_id: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_system: boolean
          reply_to_id: string | null
          sender_id: string | null
          system_event: Json | null
          tenant_id: string
        }
        Insert: {
          body?: string
          client_msg_id?: string | null
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_system?: boolean
          reply_to_id?: string | null
          sender_id?: string | null
          system_event?: Json | null
          tenant_id: string
        }
        Update: {
          body?: string
          client_msg_id?: string | null
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_system?: boolean
          reply_to_id?: string | null
          sender_id?: string | null
          system_event?: Json | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_notification_prefs: {
        Row: {
          kind: string
          level: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          kind: string
          level?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          kind?: string
          level?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_notification_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_notification_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_pins: {
        Row: {
          conversation_id: string
          message_id: string
          pinned_at: string
          pinned_by: string | null
        }
        Insert: {
          conversation_id: string
          message_id: string
          pinned_at?: string
          pinned_by?: string | null
        }
        Update: {
          conversation_id?: string
          message_id?: string
          pinned_at?: string
          pinned_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_pins_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_pins_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_push_config: {
        Row: {
          app_function_url: string | null
          edge_secret: string | null
          function_url: string | null
          id: number
          order_function_url: string | null
          updated_at: string
        }
        Insert: {
          app_function_url?: string | null
          edge_secret?: string | null
          function_url?: string | null
          id?: number
          order_function_url?: string | null
          updated_at?: string
        }
        Update: {
          app_function_url?: string | null
          edge_secret?: string | null
          function_url?: string | null
          id?: number
          order_function_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          origin: string | null
          p256dh: string
          tenant_id: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          origin?: string | null
          p256dh: string
          tenant_id?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          origin?: string | null
          p256dh?: string
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_push_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_user_status: {
        Row: {
          custom_emoji: string | null
          custom_text: string | null
          dnd: boolean
          expires_at: string | null
          last_seen_at: string | null
          preset: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          custom_emoji?: string | null
          custom_text?: string | null
          dnd?: boolean
          expires_at?: string | null
          last_seen_at?: string | null
          preset?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          custom_emoji?: string | null
          custom_text?: string | null
          dnd?: boolean
          expires_at?: string | null
          last_seen_at?: string | null
          preset?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_user_status_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_user_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_queue: {
        Row: {
          attempts: number
          checkout_id: string
          id: string
          last_error: string | null
          process_after: string
          processed_at: string | null
          queued_at: string
          tenant_id: string | null
        }
        Insert: {
          attempts?: number
          checkout_id: string
          id?: string
          last_error?: string | null
          process_after: string
          processed_at?: string | null
          queued_at?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          checkout_id?: string
          id?: string
          last_error?: string | null
          process_after?: string
          processed_at?: string | null
          queued_at?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      community_ratings: {
        Row: {
          behavior_stars: number
          comment: string | null
          communication_stars: number
          created_at: string
          customer_phone: string
          dispute_reason: string | null
          disputed: boolean | null
          id: string
          is_anonymous: boolean | null
          order_id: string | null
          overall_type: string
          quick_tags: string[] | null
          rater_id: string | null
          rater_store_id: string | null
          tenant_id: string | null
          trust_stars: number
          updated_at: string | null
        }
        Insert: {
          behavior_stars: number
          comment?: string | null
          communication_stars: number
          created_at?: string
          customer_phone: string
          dispute_reason?: string | null
          disputed?: boolean | null
          id?: string
          is_anonymous?: boolean | null
          order_id?: string | null
          overall_type?: string
          quick_tags?: string[] | null
          rater_id?: string | null
          rater_store_id?: string | null
          tenant_id?: string | null
          trust_stars: number
          updated_at?: string | null
        }
        Update: {
          behavior_stars?: number
          comment?: string | null
          communication_stars?: number
          created_at?: string
          customer_phone?: string
          dispute_reason?: string | null
          disputed?: boolean | null
          id?: string
          is_anonymous?: boolean | null
          order_id?: string | null
          overall_type?: string
          quick_tags?: string[] | null
          rater_id?: string | null
          rater_store_id?: string | null
          tenant_id?: string | null
          trust_stars?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          code_id: string | null
          code_lower: string
          commission_kind: string | null
          commission_value: number | null
          created_at: string
          id: string
          order_id: string
          own_order: boolean
          partner_id: string | null
          phone_normalized: string
          saved_iqd: number | null
          tenant_id: string
        }
        Insert: {
          code_id?: string | null
          code_lower: string
          commission_kind?: string | null
          commission_value?: number | null
          created_at?: string
          id?: string
          order_id: string
          own_order?: boolean
          partner_id?: string | null
          phone_normalized: string
          saved_iqd?: number | null
          tenant_id: string
        }
        Update: {
          code_id?: string | null
          code_lower?: string
          commission_kind?: string | null
          commission_value?: number | null
          created_at?: string
          id?: string
          order_id?: string
          own_order?: boolean
          partner_id?: string | null
          phone_normalized?: string
          saved_iqd?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_credit_rules: {
        Row: {
          days: number
          staff_max_iqd: number
          tenant_id: string
          updated_at: string
        }
        Insert: {
          days?: number
          staff_max_iqd?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          days?: number
          staff_max_iqd?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_credit_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_credit_uses: {
        Row: {
          amount_iqd: number
          credit_id: string
          order_id: string
          tenant_id: string
          used_at: string
        }
        Insert: {
          amount_iqd: number
          credit_id: string
          order_id: string
          tenant_id: string
          used_at?: string
        }
        Update: {
          amount_iqd?: number
          credit_id?: string
          order_id?: string
          tenant_id?: string
          used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_credit_uses_credit_id_fkey"
            columns: ["credit_id"]
            isOneToOne: false
            referencedRelation: "customer_credits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_credit_uses_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_credit_uses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_credits: {
        Row: {
          amount_iqd: number
          cancelled_at: string | null
          cancelled_by: string | null
          customer_name: string | null
          given_at: string
          given_by: string | null
          id: string
          last_day: string
          link_code: string
          note: string | null
          order_id: string | null
          phone_key: string
          reason: string
          tenant_id: string
        }
        Insert: {
          amount_iqd: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          customer_name?: string | null
          given_at?: string
          given_by?: string | null
          id: string
          last_day: string
          link_code?: string
          note?: string | null
          order_id?: string | null
          phone_key: string
          reason: string
          tenant_id: string
        }
        Update: {
          amount_iqd?: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          customer_name?: string | null
          given_at?: string
          given_by?: string | null
          id?: string
          last_day?: string
          link_code?: string
          note?: string | null
          order_id?: string | null
          phone_key?: string
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_credits_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_credits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_filter_presets: {
        Row: {
          created_at: string
          filters: Json
          id: string
          name: string
          tenant_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          filters: Json
          id?: string
          name: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          filters?: Json
          id?: string
          name?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_filter_presets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_links: {
        Row: {
          created_at: string
          id: string
          linked_by: string | null
          phone_a: string
          phone_b: string
          relationship_type: string
          similarity_hint: string | null
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          linked_by?: string | null
          phone_a: string
          phone_b: string
          relationship_type?: string
          similarity_hint?: string | null
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          linked_by?: string | null
          phone_a?: string
          phone_b?: string
          relationship_type?: string
          similarity_hint?: string | null
          tenant_id?: string | null
        }
        Relationships: []
      }
      customer_metadata: {
        Row: {
          ai_summary: Json | null
          ai_summary_generated_at: string | null
          birthday: string | null
          created_at: string
          customer_phone: string
          manual_status: Database["public"]["Enums"]["customer_status"] | null
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          ai_summary?: Json | null
          ai_summary_generated_at?: string | null
          birthday?: string | null
          created_at?: string
          customer_phone: string
          manual_status?: Database["public"]["Enums"]["customer_status"] | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          ai_summary?: Json | null
          ai_summary_generated_at?: string | null
          birthday?: string | null
          created_at?: string
          customer_phone?: string
          manual_status?: Database["public"]["Enums"]["customer_status"] | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_metadata_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_notes: {
        Row: {
          created_at: string
          customer_phone: string
          id: string
          note: string
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          customer_phone: string
          id?: string
          note: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          customer_phone?: string
          id?: string
          note?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_points: {
        Row: {
          balance: number
          phone: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          balance?: number
          phone: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          balance?: number
          phone?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_points_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_points_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          order_id: string | null
          phone: string
          reason: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          delta: number
          id?: string
          order_id?: string | null
          phone: string
          reason: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          order_id?: string | null
          phone?: string
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_points_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_risk: {
        Row: {
          last_order_date: string | null
          last_updated: string
          phone: string
          reasons: string[] | null
          risk_level: string
          score: number
          stats: Json | null
          tenant_id: string | null
        }
        Insert: {
          last_order_date?: string | null
          last_updated?: string
          phone: string
          reasons?: string[] | null
          risk_level: string
          score?: number
          stats?: Json | null
          tenant_id?: string | null
        }
        Update: {
          last_order_date?: string | null
          last_updated?: string
          phone?: string
          reasons?: string[] | null
          risk_level?: string
          score?: number
          stats?: Json | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_risk_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_tag_assignments: {
        Row: {
          created_at: string
          customer_phone: string
          id: string
          tag_id: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          customer_phone: string
          id?: string
          tag_id: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          customer_phone?: string
          id?: string
          tag_id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_tag_assignments_tag_same_store_fkey"
            columns: ["tenant_id", "tag_id"]
            isOneToOne: false
            referencedRelation: "customer_tags"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "customer_tag_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_tags: {
        Row: {
          color: Database["public"]["Enums"]["tag_color"]
          created_at: string
          id: string
          name: string
          tenant_id: string | null
        }
        Insert: {
          color?: Database["public"]["Enums"]["tag_color"]
          created_at?: string
          id?: string
          name: string
          tenant_id?: string | null
        }
        Update: {
          color?: Database["public"]["Enums"]["tag_color"]
          created_at?: string
          id?: string
          name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_trust: {
        Row: {
          avg_basket: number | null
          cancelled_customer_count: number | null
          cancelled_merchant_count: number | null
          community_avg_rating: number | null
          community_rating_count: number | null
          delivered_count: number | null
          delivery_success_rate: number | null
          first_order_date: string | null
          last_order_date: string | null
          last_updated: string
          no_response_count: number | null
          phone: string
          preferred_city: string | null
          refund_count: number | null
          rejected_ambiguous_count: number | null
          rejected_customer_fault_count: number | null
          rejected_merchant_fault_count: number | null
          score_breakdown: Json | null
          tenant_id: string
          total_orders: number | null
          total_spent: number | null
          trust_score: number
          trust_tier: string
        }
        Insert: {
          avg_basket?: number | null
          cancelled_customer_count?: number | null
          cancelled_merchant_count?: number | null
          community_avg_rating?: number | null
          community_rating_count?: number | null
          delivered_count?: number | null
          delivery_success_rate?: number | null
          first_order_date?: string | null
          last_order_date?: string | null
          last_updated?: string
          no_response_count?: number | null
          phone: string
          preferred_city?: string | null
          refund_count?: number | null
          rejected_ambiguous_count?: number | null
          rejected_customer_fault_count?: number | null
          rejected_merchant_fault_count?: number | null
          score_breakdown?: Json | null
          tenant_id: string
          total_orders?: number | null
          total_spent?: number | null
          trust_score?: number
          trust_tier?: string
        }
        Update: {
          avg_basket?: number | null
          cancelled_customer_count?: number | null
          cancelled_merchant_count?: number | null
          community_avg_rating?: number | null
          community_rating_count?: number | null
          delivered_count?: number | null
          delivery_success_rate?: number | null
          first_order_date?: string | null
          last_order_date?: string | null
          last_updated?: string
          no_response_count?: number | null
          phone?: string
          preferred_city?: string | null
          refund_count?: number | null
          rejected_ambiguous_count?: number | null
          rejected_customer_fault_count?: number | null
          rejected_merchant_fault_count?: number | null
          score_breakdown?: Json | null
          tenant_id?: string
          total_orders?: number | null
          total_spent?: number | null
          trust_score?: number
          trust_tier?: string
        }
        Relationships: []
      }
      customer_trust_audit_log: {
        Row: {
          edited_at: string | null
          edited_by: string | null
          edited_reason: string | null
          event_date: string
          event_type: string
          id: string
          metadata: Json | null
          order_id: string | null
          original_reason: string | null
          phone: string
          reason: string | null
          score_after: number | null
          score_before: number | null
          score_change: number | null
          source: string | null
          tenant_id: string | null
        }
        Insert: {
          edited_at?: string | null
          edited_by?: string | null
          edited_reason?: string | null
          event_date?: string
          event_type: string
          id?: string
          metadata?: Json | null
          order_id?: string | null
          original_reason?: string | null
          phone: string
          reason?: string | null
          score_after?: number | null
          score_before?: number | null
          score_change?: number | null
          source?: string | null
          tenant_id?: string | null
        }
        Update: {
          edited_at?: string | null
          edited_by?: string | null
          edited_reason?: string | null
          event_date?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          order_id?: string | null
          original_reason?: string | null
          phone?: string
          reason?: string | null
          score_after?: number | null
          score_before?: number | null
          score_change?: number | null
          source?: string | null
          tenant_id?: string | null
        }
        Relationships: []
      }
      customer_voice_notes: {
        Row: {
          audio_url: string
          created_at: string
          customer_phone: string
          duration_seconds: number | null
          id: string
          recorded_by: string | null
          tenant_id: string | null
          text_note: string | null
        }
        Insert: {
          audio_url: string
          created_at?: string
          customer_phone: string
          duration_seconds?: number | null
          id?: string
          recorded_by?: string | null
          tenant_id?: string | null
          text_note?: string | null
        }
        Update: {
          audio_url?: string
          created_at?: string
          customer_phone?: string
          duration_seconds?: number | null
          id?: string
          recorded_by?: string | null
          tenant_id?: string | null
          text_note?: string | null
        }
        Relationships: []
      }
      customer_whitelist: {
        Row: {
          created_at: string
          phone: string
          reason: string | null
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          phone: string
          reason?: string | null
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          phone?: string
          reason?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_whitelist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      day_brief_seen: {
        Row: {
          day: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          day: string
          tenant_id: string
          user_id: string
        }
        Update: {
          day?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_brief_seen_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_import_items: {
        Row: {
          action: string | null
          created_at: string | null
          id: string
          import_id: string
          match_category: string
          match_details: Json | null
          new_status: string | null
          order_id: string | null
          pdf_amount: number | null
          pdf_delivery_fee: number | null
          pdf_item_count: number | null
          pdf_net_amount: number | null
          pdf_notes: string | null
          pdf_phone: string | null
          pdf_row_number: number
          pdf_shipment_number: string | null
          pdf_status: string | null
          previous_status: string | null
          previous_values: Json | null
          tenant_id: string | null
        }
        Insert: {
          action?: string | null
          created_at?: string | null
          id?: string
          import_id: string
          match_category: string
          match_details?: Json | null
          new_status?: string | null
          order_id?: string | null
          pdf_amount?: number | null
          pdf_delivery_fee?: number | null
          pdf_item_count?: number | null
          pdf_net_amount?: number | null
          pdf_notes?: string | null
          pdf_phone?: string | null
          pdf_row_number: number
          pdf_shipment_number?: string | null
          pdf_status?: string | null
          previous_status?: string | null
          previous_values?: Json | null
          tenant_id?: string | null
        }
        Update: {
          action?: string | null
          created_at?: string | null
          id?: string
          import_id?: string
          match_category?: string
          match_details?: Json | null
          new_status?: string | null
          order_id?: string | null
          pdf_amount?: number | null
          pdf_delivery_fee?: number | null
          pdf_item_count?: number | null
          pdf_net_amount?: number | null
          pdf_notes?: string | null
          pdf_phone?: string | null
          pdf_row_number?: number
          pdf_shipment_number?: string | null
          pdf_status?: string | null
          previous_status?: string | null
          previous_values?: Json | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_import_items_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "delivery_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_import_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_imports: {
        Row: {
          actual_amount_received: number | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string | null
          failed_count: number | null
          id: string
          imported_by: string | null
          payment_date: string
          pdf_filename: string | null
          processed_count: number | null
          raw_data: Json
          receipt_number: string
          receiving_agent: string | null
          skipped_count: number | null
          status: string
          tenant_id: string | null
          total_amount: number
          total_orders: number
        }
        Insert: {
          actual_amount_received?: number | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string | null
          failed_count?: number | null
          id?: string
          imported_by?: string | null
          payment_date: string
          pdf_filename?: string | null
          processed_count?: number | null
          raw_data: Json
          receipt_number: string
          receiving_agent?: string | null
          skipped_count?: number | null
          status?: string
          tenant_id?: string | null
          total_amount: number
          total_orders: number
        }
        Update: {
          actual_amount_received?: number | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string | null
          failed_count?: number | null
          id?: string
          imported_by?: string | null
          payment_date?: string
          pdf_filename?: string | null
          processed_count?: number | null
          raw_data?: Json
          receipt_number?: string
          receiving_agent?: string | null
          skipped_count?: number | null
          status?: string
          tenant_id?: string | null
          total_amount?: number
          total_orders?: number
        }
        Relationships: [
          {
            foreignKeyName: "delivery_imports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_salary_configs: {
        Row: {
          base_monthly_salary: number
          created_at: string
          employee_id: string
          id: string
          per_order_bonus: number
          tenant_id: string | null
          updated_at: string
          use_role_defaults: boolean
        }
        Insert: {
          base_monthly_salary?: number
          created_at?: string
          employee_id: string
          id?: string
          per_order_bonus?: number
          tenant_id?: string | null
          updated_at?: string
          use_role_defaults?: boolean
        }
        Update: {
          base_monthly_salary?: number
          created_at?: string
          employee_id?: string
          id?: string
          per_order_bonus?: number
          tenant_id?: string | null
          updated_at?: string
          use_role_defaults?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "employee_salary_configs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_salary_configs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          expense_date: string
          external_key: string | null
          id: string
          is_recurring: boolean | null
          notes: string | null
          order_id: string | null
          recurring_period: string | null
          source: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          amount?: number
          category: string
          created_at?: string
          description?: string | null
          expense_date: string
          external_key?: string | null
          id?: string
          is_recurring?: boolean | null
          notes?: string | null
          order_id?: string | null
          recurring_period?: string | null
          source?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          expense_date?: string
          external_key?: string | null
          id?: string
          is_recurring?: boolean | null
          notes?: string | null
          order_id?: string | null
          recurring_period?: string | null
          source?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      filter_presets: {
        Row: {
          created_at: string
          created_by: string | null
          filters: Json
          id: string
          name: string
          page: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          filters?: Json
          id?: string
          name: string
          page?: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          filters?: Json
          id?: string
          name?: string
          page?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "filter_presets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_reminders: {
        Row: {
          created_at: string
          id: string
          is_completed: boolean | null
          note: string | null
          order_id: string
          reminder_date: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_completed?: boolean | null
          note?: string | null
          order_id: string
          reminder_date: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_completed?: boolean | null
          note?: string | null
          order_id?: string
          reminder_date?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_reminders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "follow_up_reminders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "follow_up_reminders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_reminders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "follow_up_reminders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      group_basket_people: {
        Row: {
          basket_id: string
          id: string
          items: Json
          items_at: number
          joined_at: string
          key_hash: string
          name: string
        }
        Insert: {
          basket_id: string
          id?: string
          items?: Json
          items_at?: number
          joined_at?: string
          key_hash: string
          name: string
        }
        Update: {
          basket_id?: string
          id?: string
          items?: Json
          items_at?: number
          joined_at?: string
          key_hash?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_basket_people_basket_id_fkey"
            columns: ["basket_id"]
            isOneToOne: false
            referencedRelation: "group_baskets"
            referencedColumns: ["id"]
          },
        ]
      }
      group_baskets: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          order_id: string | null
          ordered_at: string | null
          ordered_by: string | null
          owner_name: string
          tenant_id: string
          version: number
        }
        Insert: {
          code: string
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string | null
          ordered_at?: string | null
          ordered_by?: string | null
          owner_name: string
          tenant_id: string
          version?: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string | null
          ordered_at?: string | null
          ordered_by?: string | null
          owner_name?: string
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_baskets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_baskets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      industries: {
        Row: {
          avg_order_value_iqd: number | null
          color: string | null
          created_at: string
          icon: string | null
          id: string
          is_active: boolean
          name: string
          name_ar: string | null
          recommended_template_id: string | null
          sort_order: number
        }
        Insert: {
          avg_order_value_iqd?: number | null
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          name_ar?: string | null
          recommended_template_id?: string | null
          sort_order?: number
        }
        Update: {
          avg_order_value_iqd?: number | null
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          name_ar?: string | null
          recommended_template_id?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      inventory_alerts: {
        Row: {
          alert_type: string
          created_at: string | null
          id: string
          is_dismissed: boolean | null
          is_read: boolean | null
          message: string
          metadata_json: Json | null
          product_id: string | null
          snoozed_until: string | null
          tenant_id: string
        }
        Insert: {
          alert_type: string
          created_at?: string | null
          id?: string
          is_dismissed?: boolean | null
          is_read?: boolean | null
          message: string
          metadata_json?: Json | null
          product_id?: string | null
          snoozed_until?: string | null
          tenant_id: string
        }
        Update: {
          alert_type?: string
          created_at?: string | null
          id?: string
          is_dismissed?: boolean | null
          is_read?: boolean | null
          message?: string
          metadata_json?: Json | null
          product_id?: string | null
          snoozed_until?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_alerts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_history: {
        Row: {
          change_type: string
          changed_by: string | null
          created_at: string
          id: string
          notes: string | null
          product_id: string
          quantity_after: number | null
          quantity_before: number | null
          quantity_change: number
          reference_id: string | null
          tenant_id: string | null
        }
        Insert: {
          change_type: string
          changed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          product_id: string
          quantity_after?: number | null
          quantity_before?: number | null
          quantity_change: number
          reference_id?: string | null
          tenant_id?: string | null
        }
        Update: {
          change_type?: string
          changed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          product_id?: string
          quantity_after?: number | null
          quantity_before?: number | null
          quantity_change?: number
          reference_id?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_ledger: {
        Row: {
          created_at: string
          delta_open_box: number
          delta_reserved: number
          delta_stock: number
          id: string
          order_id: string | null
          product_id: string | null
          reason: string
          tenant_id: string | null
          variant_id: string | null
        }
        Insert: {
          created_at?: string
          delta_open_box?: number
          delta_reserved?: number
          delta_stock?: number
          id?: string
          order_id?: string | null
          product_id?: string | null
          reason: string
          tenant_id?: string | null
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          delta_open_box?: number
          delta_reserved?: number
          delta_stock?: number
          id?: string
          order_id?: string | null
          product_id?: string | null
          reason?: string
          tenant_id?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "inventory_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "inventory_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "inventory_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_ledger_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_ledger_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          activity_type: Database["public"]["Enums"]["lead_activity_type"]
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          lead_id: string
          metadata: Json
          title: string
        }
        Insert: {
          activity_type: Database["public"]["Enums"]["lead_activity_type"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          lead_id: string
          metadata?: Json
          title: string
        }
        Update: {
          activity_type?: Database["public"]["Enums"]["lead_activity_type"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          lead_id?: string
          metadata?: Json
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_competitors: {
        Row: {
          competitor_lead_id: string | null
          competitor_tenant_id: string | null
          created_at: string
          id: string
          lead_id: string
          notes: string | null
          relationship_type: Database["public"]["Enums"]["competitor_relationship"]
        }
        Insert: {
          competitor_lead_id?: string | null
          competitor_tenant_id?: string | null
          created_at?: string
          id?: string
          lead_id: string
          notes?: string | null
          relationship_type?: Database["public"]["Enums"]["competitor_relationship"]
        }
        Update: {
          competitor_lead_id?: string | null
          competitor_tenant_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          notes?: string | null
          relationship_type?: Database["public"]["Enums"]["competitor_relationship"]
        }
        Relationships: [
          {
            foreignKeyName: "lead_competitors_competitor_lead_id_fkey"
            columns: ["competitor_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_competitors_competitor_tenant_id_fkey"
            columns: ["competitor_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_competitors_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_follow_ups: {
        Row: {
          assigned_to: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          description: string | null
          id: string
          is_completed: boolean
          lead_id: string
          scheduled_at: string
          title: string
        }
        Insert: {
          assigned_to: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_completed?: boolean
          lead_id: string
          scheduled_at: string
          title: string
        }
        Update: {
          assigned_to?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_completed?: boolean
          lead_id?: string
          scheduled_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_follow_ups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_follow_ups_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_follow_ups_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_social_links: {
        Row: {
          created_at: string
          follower_count: number | null
          id: string
          lead_id: string
          platform: string
          url: string
          username: string | null
        }
        Insert: {
          created_at?: string
          follower_count?: number | null
          id?: string
          lead_id: string
          platform: string
          url: string
          username?: string | null
        }
        Update: {
          created_at?: string
          follower_count?: number | null
          id?: string
          lead_id?: string
          platform?: string
          url?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_social_links_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          address: string | null
          assigned_at: string | null
          assigned_to: string | null
          avg_comments_count: number
          avg_like_count: number
          avg_order_count: number
          avg_view_count: number
          branches: Json
          city: string | null
          contact_via_dm: boolean
          converted_at: string | null
          converted_tenant_id: string | null
          created_at: string
          created_by: string | null
          custom_fields: Json
          email: string | null
          estimated_daily_orders: number
          estimated_monthly_revenue: number
          follower_count: number
          governorate_code: string | null
          handle: string | null
          id: string
          industry_detail: string | null
          industry_id: string | null
          is_draft: boolean
          is_online_only: boolean
          last_contacted_at: string | null
          lead_score: number
          management_info: string | null
          management_name: string | null
          merchant_name: string
          next_follow_up_at: string | null
          normalized_name: string | null
          normalized_phone: string | null
          page_phone: string | null
          phone_numbers: Json
          platform: Database["public"]["Enums"]["lead_source_platform"]
          platform_url: string | null
          post_count: number
          priority: Database["public"]["Enums"]["lead_priority"]
          prospect_tenant_id: string | null
          score_breakdown: Json
          source_campaign: string | null
          source_medium: string | null
          source_referrer: string | null
          status: Database["public"]["Enums"]["lead_status"]
          store_built_at: string | null
          tags: string[] | null
          tier: Database["public"]["Enums"]["lead_tier"]
          updated_at: string
          website_url: string | null
        }
        Insert: {
          address?: string | null
          assigned_at?: string | null
          assigned_to?: string | null
          avg_comments_count?: number
          avg_like_count?: number
          avg_order_count?: number
          avg_view_count?: number
          branches?: Json
          city?: string | null
          contact_via_dm?: boolean
          converted_at?: string | null
          converted_tenant_id?: string | null
          created_at?: string
          created_by?: string | null
          custom_fields?: Json
          email?: string | null
          estimated_daily_orders?: number
          estimated_monthly_revenue?: number
          follower_count?: number
          governorate_code?: string | null
          handle?: string | null
          id?: string
          industry_detail?: string | null
          industry_id?: string | null
          is_draft?: boolean
          is_online_only?: boolean
          last_contacted_at?: string | null
          lead_score?: number
          management_info?: string | null
          management_name?: string | null
          merchant_name: string
          next_follow_up_at?: string | null
          normalized_name?: string | null
          normalized_phone?: string | null
          page_phone?: string | null
          phone_numbers?: Json
          platform?: Database["public"]["Enums"]["lead_source_platform"]
          platform_url?: string | null
          post_count?: number
          priority?: Database["public"]["Enums"]["lead_priority"]
          prospect_tenant_id?: string | null
          score_breakdown?: Json
          source_campaign?: string | null
          source_medium?: string | null
          source_referrer?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          store_built_at?: string | null
          tags?: string[] | null
          tier?: Database["public"]["Enums"]["lead_tier"]
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          address?: string | null
          assigned_at?: string | null
          assigned_to?: string | null
          avg_comments_count?: number
          avg_like_count?: number
          avg_order_count?: number
          avg_view_count?: number
          branches?: Json
          city?: string | null
          contact_via_dm?: boolean
          converted_at?: string | null
          converted_tenant_id?: string | null
          created_at?: string
          created_by?: string | null
          custom_fields?: Json
          email?: string | null
          estimated_daily_orders?: number
          estimated_monthly_revenue?: number
          follower_count?: number
          governorate_code?: string | null
          handle?: string | null
          id?: string
          industry_detail?: string | null
          industry_id?: string | null
          is_draft?: boolean
          is_online_only?: boolean
          last_contacted_at?: string | null
          lead_score?: number
          management_info?: string | null
          management_name?: string | null
          merchant_name?: string
          next_follow_up_at?: string | null
          normalized_name?: string | null
          normalized_phone?: string | null
          page_phone?: string | null
          phone_numbers?: Json
          platform?: Database["public"]["Enums"]["lead_source_platform"]
          platform_url?: string | null
          post_count?: number
          priority?: Database["public"]["Enums"]["lead_priority"]
          prospect_tenant_id?: string | null
          score_breakdown?: Json
          source_campaign?: string | null
          source_medium?: string | null
          source_referrer?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          store_built_at?: string | null
          tags?: string[] | null
          tier?: Database["public"]["Enums"]["lead_tier"]
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_converted_tenant_id_fkey"
            columns: ["converted_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_prospect_tenant_id_fkey"
            columns: ["prospect_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          category: string | null
          content: string
          content_ar: string | null
          created_at: string
          discount_percentage: number | null
          id: string
          is_active: boolean | null
          name: string
          sort_order: number | null
          template_type: string | null
          tenant_id: string | null
          variables: string[] | null
        }
        Insert: {
          category?: string | null
          content: string
          content_ar?: string | null
          created_at?: string
          discount_percentage?: number | null
          id?: string
          is_active?: boolean | null
          name: string
          sort_order?: number | null
          template_type?: string | null
          tenant_id?: string | null
          variables?: string[] | null
        }
        Update: {
          category?: string | null
          content?: string
          content_ar?: string | null
          created_at?: string
          discount_percentage?: number | null
          id?: string
          is_active?: boolean | null
          name?: string
          sort_order?: number | null
          template_type?: string | null
          tenant_id?: string | null
          variables?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_guide_events: {
        Row: {
          created_at: string
          event: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_guide_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_guide_progress: {
        Row: {
          answers: Json
          created_at: string
          done_seen_at: string | null
          foundation_done_at: string | null
          phases: Json
          sound_on: boolean
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          answers?: Json
          created_at?: string
          done_seen_at?: string | null
          foundation_done_at?: string | null
          phases?: Json
          sound_on?: boolean
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: Json
          created_at?: string
          done_seen_at?: string | null
          foundation_done_at?: string | null
          phases?: Json
          sound_on?: boolean
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_guide_progress_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_ads_connections: {
        Row: {
          access_token: string | null
          ad_account_id: string
          created_at: string
          is_active: boolean
          last_error: string | null
          last_synced_at: string | null
          link_kind: string
          tenant_id: string
          updated_at: string
          usd_to_iqd: number
        }
        Insert: {
          access_token?: string | null
          ad_account_id: string
          created_at?: string
          is_active?: boolean
          last_error?: string | null
          last_synced_at?: string | null
          link_kind?: string
          tenant_id: string
          updated_at?: string
          usd_to_iqd: number
        }
        Update: {
          access_token?: string | null
          ad_account_id?: string
          created_at?: string
          is_active?: boolean
          last_error?: string | null
          last_synced_at?: string | null
          link_kind?: string
          tenant_id?: string
          updated_at?: string
          usd_to_iqd?: number
        }
        Relationships: [
          {
            foreignKeyName: "meta_ads_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          email: string
          id: string
          subscribed_at: string | null
          tenant_id: string
        }
        Insert: {
          email: string
          id?: string
          subscribed_at?: string | null
          tenant_id: string
        }
        Update: {
          email?: string
          id?: string
          subscribed_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_subscribers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          channel: string
          created_at: string
          detail: string | null
          id: number
          notification_id: string | null
          status: string
          tenant_id: string | null
          user_id: string | null
        }
        Insert: {
          channel: string
          created_at?: string
          detail?: string | null
          id?: number
          notification_id?: string | null
          status: string
          tenant_id?: string | null
          user_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          detail?: string | null
          id?: number
          notification_id?: string | null
          status?: string
          tenant_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_feed_state: {
        Row: {
          cleared_before: string | null
          read_before: string | null
          user_id: string
        }
        Insert: {
          cleared_before?: string | null
          read_before?: string | null
          user_id: string
        }
        Update: {
          cleared_before?: string | null
          read_before?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notification_mutes: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_mutes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_prefs: {
        Row: {
          category: string
          in_app: boolean
          phone: boolean | null
          push: boolean
          sound: boolean
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category: string
          in_app?: boolean
          phone?: boolean | null
          push?: boolean
          sound?: boolean
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          in_app?: boolean
          phone?: boolean | null
          push?: boolean
          sound?: boolean
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          digest_last_sent_at: string | null
          digest_mode: string
          locale: string
          quiet_end: number
          quiet_hours_enabled: boolean
          quiet_start: number
          tenant_id: string
          time_zone: string
          updated_at: string
          user_id: string
        }
        Insert: {
          digest_last_sent_at?: string | null
          digest_mode?: string
          locale?: string
          quiet_end?: number
          quiet_hours_enabled?: boolean
          quiet_start?: number
          tenant_id: string
          time_zone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          digest_last_sent_at?: string | null
          digest_mode?: string
          locale?: string
          quiet_end?: number
          quiet_hours_enabled?: boolean
          quiet_start?: number
          tenant_id?: string
          time_zone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_user_state: {
        Row: {
          dismissed_at: string | null
          notification_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          dismissed_at?: string | null
          notification_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          dismissed_at?: string | null
          notification_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_user_state_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_avatar: string | null
          actor_name: string | null
          audience: string
          category: string
          created_at: string
          entity_id: string | null
          entity_label: string | null
          entity_type: string | null
          group_key: string | null
          id: string
          payload: Json
          priority: string
          recipient_id: string | null
          tenant_id: string
          type: string
        }
        Insert: {
          actor_avatar?: string | null
          actor_name?: string | null
          audience: string
          category: string
          created_at?: string
          entity_id?: string | null
          entity_label?: string | null
          entity_type?: string | null
          group_key?: string | null
          id?: string
          payload?: Json
          priority?: string
          recipient_id?: string | null
          tenant_id: string
          type: string
        }
        Update: {
          actor_avatar?: string | null
          actor_name?: string | null
          audience?: string
          category?: string
          created_at?: string
          entity_id?: string | null
          entity_label?: string | null
          entity_type?: string | null
          group_key?: string | null
          id?: string
          payload?: Json
          priority?: string
          recipient_id?: string | null
          tenant_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_code_visits: {
        Row: {
          code_id: string
          created_at: string
          tenant_id: string
          visitor: string
        }
        Insert: {
          code_id: string
          created_at?: string
          tenant_id: string
          visitor: string
        }
        Update: {
          code_id?: string
          created_at?: string
          tenant_id?: string
          visitor?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_code_visits_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "offer_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_code_visits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_codes: {
        Row: {
          batch_id: string | null
          code: string
          code_lower: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_active: boolean
          kind: string
          label: string | null
          landing_product_id: string | null
          max_uses: number | null
          offer_id: string | null
          once_per_phone: boolean
          partner_id: string | null
          tenant_id: string
        }
        Insert: {
          batch_id?: string | null
          code: string
          code_lower?: never
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          label?: string | null
          landing_product_id?: string | null
          max_uses?: number | null
          offer_id?: string | null
          once_per_phone?: boolean
          partner_id?: string | null
          tenant_id: string
        }
        Update: {
          batch_id?: string | null
          code?: string
          code_lower?: never
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          label?: string | null
          landing_product_id?: string | null
          max_uses?: number | null
          offer_id?: string | null
          once_per_phone?: boolean
          partner_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_codes_landing_product_id_fkey"
            columns: ["landing_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_codes_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_codes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "offer_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_codes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event: string
          id: string
          offer_id: string
          order_id: string
          placement: string
          price: number | null
          product_id: string
          source: string
          tenant_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          event: string
          id?: string
          offer_id: string
          order_id: string
          placement: string
          price?: number | null
          product_id: string
          source: string
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event?: string
          id?: string
          offer_id?: string
          order_id?: string
          placement?: string
          price?: number | null
          product_id?: string
          source?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_partners: {
        Row: {
          commission_kind: string
          commission_value: number
          created_at: string
          created_by: string | null
          handle: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          phone_key: string | null
          platform: string | null
          tenant_id: string
        }
        Insert: {
          commission_kind: string
          commission_value: number
          created_at?: string
          created_by?: string | null
          handle?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          phone_key?: never
          platform?: string | null
          tenant_id: string
        }
        Update: {
          commission_kind?: string
          commission_value?: number
          created_at?: string
          created_by?: string | null
          handle?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          phone_key?: never
          platform?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_partners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_settings: {
        Row: {
          confirm_helper_enabled: boolean
          offers_paused: boolean
          tenant_id: string
          updated_at: string
        }
        Insert: {
          confirm_helper_enabled?: boolean
          offers_paused?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          confirm_helper_enabled?: boolean
          offers_paused?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_suggestion_dismissals: {
        Row: {
          created_at: string
          dismissed_by: string | null
          suggestion_key: string
          tenant_id: string
          until: string
        }
        Insert: {
          created_at?: string
          dismissed_by?: string | null
          suggestion_key: string
          tenant_id: string
          until: string
        }
        Update: {
          created_at?: string
          dismissed_by?: string | null
          suggestion_key?: string
          tenant_id?: string
          until?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_suggestion_dismissals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          access: string
          combines: boolean
          created_at: string
          created_by: string | null
          ends_at: string | null
          governorates: string[] | null
          group_id: string | null
          id: string
          is_active: boolean
          loss_confirmed_at: string | null
          max_orders: number | null
          min_pieces: number | null
          min_subtotal_iqd: number | null
          name: string | null
          once_per_phone: boolean
          product_ids: string[]
          reward_kind: string
          reward_value: number | null
          scope_kind: string
          show_left: boolean
          starts_at: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          access?: string
          combines?: boolean
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          governorates?: string[] | null
          group_id?: string | null
          id?: string
          is_active?: boolean
          loss_confirmed_at?: string | null
          max_orders?: number | null
          min_pieces?: number | null
          min_subtotal_iqd?: number | null
          name?: string | null
          once_per_phone?: boolean
          product_ids?: string[]
          reward_kind: string
          reward_value?: number | null
          scope_kind: string
          show_left?: boolean
          starts_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          access?: string
          combines?: boolean
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          governorates?: string[] | null
          group_id?: string | null
          id?: string
          is_active?: boolean
          loss_confirmed_at?: string | null
          max_orders?: number | null
          min_pieces?: number | null
          min_subtotal_iqd?: number | null
          name?: string | null
          once_per_phone?: boolean
          product_ids?: string[]
          reward_kind?: string
          reward_value?: number | null
          scope_kind?: string
          show_left?: boolean
          starts_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "product_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_address_requests: {
        Row: {
          address: string | null
          answered_at: string | null
          expires_at: string
          lat: number | null
          lng: number | null
          order_id: string
          requested_at: string
          requested_by: string
          tenant_id: string
          token: string
        }
        Insert: {
          address?: string | null
          answered_at?: string | null
          expires_at: string
          lat?: number | null
          lng?: number | null
          order_id: string
          requested_at?: string
          requested_by: string
          tenant_id: string
          token: string
        }
        Update: {
          address?: string | null
          answered_at?: string | null
          expires_at?: string
          lat?: number | null
          lng?: number | null
          order_id?: string
          requested_at?: string
          requested_by?: string
          tenant_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_address_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_deletion_log: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          deleted_by_email: string | null
          id: string
          order_count: number
          order_ids: string[]
          order_numbers: string[]
          tenant_id: string
        }
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_email?: string | null
          id?: string
          order_count: number
          order_ids: string[]
          order_numbers?: string[]
          tenant_id: string
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_email?: string | null
          id?: string
          order_count?: number
          order_ids?: string[]
          order_numbers?: string[]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_deletion_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          actor_name: string
          created_at: string
          data: Json
          id: string
          kind: string
          order_id: string
          tenant_id: string
        }
        Insert: {
          actor_id?: string | null
          actor_name: string
          created_at?: string
          data?: Json
          id?: string
          kind: string
          order_id: string
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string
          created_at?: string
          data?: Json
          id?: string
          kind?: string
          order_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_generation_config: {
        Row: {
          enabled: boolean
          is_autonomous: boolean
          orders_weight: number
          tenant_id: string
        }
        Insert: {
          enabled?: boolean
          is_autonomous?: boolean
          orders_weight?: number
          tenant_id: string
        }
        Update: {
          enabled?: boolean
          is_autonomous?: boolean
          orders_weight?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_generation_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_merge_log: {
        Row: {
          archive_before: Json
          archive_order_id: string
          id: string
          keep_before: Json
          keep_order_id: string
          merged_at: string
          merged_by: string | null
          tenant_id: string
          undone_at: string | null
        }
        Insert: {
          archive_before: Json
          archive_order_id: string
          id?: string
          keep_before: Json
          keep_order_id: string
          merged_at?: string
          merged_by?: string | null
          tenant_id: string
          undone_at?: string | null
        }
        Update: {
          archive_before?: Json
          archive_order_id?: string
          id?: string
          keep_before?: Json
          keep_order_id?: string
          merged_at?: string
          merged_by?: string | null
          tenant_id?: string
          undone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_merge_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_notes: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string
          order_id: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
          order_id: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          order_id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_offers: {
        Row: {
          created_at: string
          id: string
          kind: string
          offer_id: string
          order_id: string
          phone_normalized: string | null
          saved_iqd: number
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          offer_id: string
          order_id: string
          phone_normalized?: string | null
          saved_iqd: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          offer_id?: string
          order_id?: string
          phone_normalized?: string | null
          saved_iqd?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_offers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_reasons: {
        Row: {
          aliases: string[]
          color: string | null
          created_at: string
          emoji: string | null
          id: string
          is_active: boolean
          is_system: boolean
          kind: string
          label_ar: string
          label_en: string | null
          requires_note: boolean
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        Insert: {
          aliases?: string[]
          color?: string | null
          created_at?: string
          emoji?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          kind: string
          label_ar: string
          label_en?: string | null
          requires_note?: boolean
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          color?: string | null
          created_at?: string
          emoji?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          kind?: string
          label_ar?: string
          label_en?: string | null
          requires_note?: boolean
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_reasons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_shopper_requests: {
        Row: {
          created_at: string
          details: Json
          id: string
          kind: string
          order_id: string
          reply: string | null
          resolved_at: string | null
          resolved_by: string | null
          result_order_id: string | null
          status: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          details?: Json
          id?: string
          kind: string
          order_id: string
          reply?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          result_order_id?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          details?: Json
          id?: string
          kind?: string
          order_id?: string
          reply?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          result_order_id?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_shopper_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_shopper_requests_result_order_id_fkey"
            columns: ["result_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_shopper_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_split_log: {
        Row: {
          id: string
          original_before: Json
          original_order_id: string
          return_order_id: string
          split_at: string
          tenant_id: string
          undone_at: string | null
        }
        Insert: {
          id?: string
          original_before: Json
          original_order_id: string
          return_order_id: string
          split_at?: string
          tenant_id: string
          undone_at?: string | null
        }
        Update: {
          id?: string
          original_before?: Json
          original_order_id?: string
          return_order_id?: string
          split_at?: string
          tenant_id?: string
          undone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_split_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_by_id: string | null
          from_status: string | null
          id: string
          notes: string | null
          order_id: string
          tenant_id: string | null
          to_status: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_by_id?: string | null
          from_status?: string | null
          id?: string
          notes?: string | null
          order_id: string
          tenant_id?: string | null
          to_status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_by_id?: string | null
          from_status?: string | null
          id?: string
          notes?: string | null
          order_id?: string
          tenant_id?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          abandoned_cart_at: string | null
          abandoned_cart_order_id: string | null
          abandoned_cart_outcome: string | null
          abandoned_cart_resolved_at: string | null
          abandoned_cart_resolved_by_name: string | null
          ad_channel: string | null
          address_details: string | null
          address_issues: string[] | null
          address_status: string | null
          assigned_at: string | null
          assigned_to: string | null
          attention_reasons: string[] | null
          attribution: Json | null
          cancelled_at: string | null
          city: string | null
          completed_at: string | null
          confirmation_dispatched_at: string | null
          contact_count: number | null
          courier_name: string | null
          created_at: string
          customer_name: string
          deleted_at: string | null
          delivered_at: string | null
          delivered_source: string | null
          delivery_company: string | null
          delivery_fee: number | null
          delivery_note: string | null
          delivery_order_id: string | null
          delivery_slot: string | null
          discount_amount: number | null
          entered_by: string | null
          created_via: string | null
          governorate_code: string | null
          id: string
          idempotency_key: string | null
          internal_notes: string | null
          is_archived: boolean | null
          is_gift: boolean | null
          gift_message: string | null
          gift_anonymous: boolean
          gift_surprise: boolean
          recipient_name: string | null
          recipient_phone: string | null
          payer: string | null
          is_pinned: boolean | null
          is_replacement: boolean | null
          is_return: boolean | null
          is_reviewed: boolean | null
          is_shop_order: boolean | null
          guide_practice: boolean
          is_test: boolean | null
          is_verified_customer: boolean | null
          item_unit_costs: number[] | null
          items: Json
          last_batch_id: string | null
          last_contacted_at: string | null
          last_followup_at: string | null
          last_followup_by_avatar: string | null
          last_followup_by_name: string | null
          last_followup_type: string | null
          last_status_changed_by_avatar: string | null
          last_status_changed_by_name: string | null
          needs_attention: boolean | null
          net_profit: number | null
          notes: string | null
          offer_window_minutes: number | null
          order_id: string
          original_created_at: string | null
          original_order_id: string | null
          parcel_count: number
          payment_status: string | null
          phone: string
          price: number
          prime_district: Json | null
          print_count: number | null
          printed_at: string | null
          priority: string | null
          product_cost: number | null
          reason_id: string | null
          refund_paid_at: string | null
          refund_status: Database["public"]["Enums"]["refund_status"]
          refunded_at: string | null
          rejection_reason: string | null
          risk_metadata: Json | null
          scheduled_date: string | null
          secondary_phone: string | null
          self_confirmed_at: string | null
          sequence_number: number | null
          shield_excused: boolean
          shield_snapshot: Json | null
          shopper_edited: string[] | null
          shopper_request: string | null
          source: string | null
          status: string
          tag_color: string | null
          tenant_id: string | null
          updated_at: string | null
          validated_governorate_code: string | null
          version: number
          waseet_company_price: number | null
          waseet_invoice_id: string | null
          waseet_merchant_price: number | null
          waseet_qr_id: string | null
          waseet_qr_link: string | null
          waseet_status_id: number | null
          waseet_status_text: string | null
          waseet_submit_started_at: string | null
          waseet_submitted_at: string | null
          whatsapp_contact_slot: string | null
          whatsapp_link: string | null
        }
        Insert: {
          abandoned_cart_at?: string | null
          abandoned_cart_order_id?: string | null
          abandoned_cart_outcome?: string | null
          abandoned_cart_resolved_at?: string | null
          abandoned_cart_resolved_by_name?: string | null
          ad_channel?: string | null
          address_details?: string | null
          address_issues?: string[] | null
          address_status?: string | null
          assigned_at?: string | null
          assigned_to?: string | null
          attention_reasons?: string[] | null
          attribution?: Json | null
          cancelled_at?: string | null
          city?: string | null
          completed_at?: string | null
          confirmation_dispatched_at?: string | null
          contact_count?: number | null
          courier_name?: string | null
          created_at?: string
          customer_name: string
          deleted_at?: string | null
          delivered_at?: string | null
          delivered_source?: string | null
          delivery_company?: string | null
          delivery_fee?: number | null
          delivery_note?: string | null
          delivery_order_id?: string | null
          delivery_slot?: string | null
          discount_amount?: number | null
          entered_by?: string | null
          created_via?: string | null
          governorate_code?: string | null
          id?: string
          idempotency_key?: string | null
          internal_notes?: string | null
          is_archived?: boolean | null
          is_gift?: boolean | null
          gift_message?: string | null
          gift_anonymous?: boolean
          gift_surprise?: boolean
          recipient_name?: string | null
          recipient_phone?: string | null
          payer?: string | null
          is_pinned?: boolean | null
          is_replacement?: boolean | null
          is_return?: boolean | null
          is_reviewed?: boolean | null
          is_shop_order?: boolean | null
          guide_practice?: boolean
          is_test?: boolean | null
          is_verified_customer?: boolean | null
          item_unit_costs?: number[] | null
          items?: Json
          last_batch_id?: string | null
          last_contacted_at?: string | null
          last_followup_at?: string | null
          last_followup_by_avatar?: string | null
          last_followup_by_name?: string | null
          last_followup_type?: string | null
          last_status_changed_by_avatar?: string | null
          last_status_changed_by_name?: string | null
          needs_attention?: boolean | null
          net_profit?: number | null
          notes?: string | null
          offer_window_minutes?: number | null
          order_id: string
          original_created_at?: string | null
          original_order_id?: string | null
          parcel_count?: number
          payment_status?: string | null
          phone: string
          price: number
          prime_district?: Json | null
          print_count?: number | null
          printed_at?: string | null
          priority?: string | null
          product_cost?: number | null
          reason_id?: string | null
          refund_paid_at?: string | null
          refund_status?: Database["public"]["Enums"]["refund_status"]
          refunded_at?: string | null
          rejection_reason?: string | null
          risk_metadata?: Json | null
          scheduled_date?: string | null
          secondary_phone?: string | null
          self_confirmed_at?: string | null
          sequence_number?: number | null
          shield_excused?: boolean
          shield_snapshot?: Json | null
          shopper_edited?: string[] | null
          shopper_request?: string | null
          source?: string | null
          status?: string
          tag_color?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          validated_governorate_code?: string | null
          version?: number
          waseet_company_price?: number | null
          waseet_invoice_id?: string | null
          waseet_merchant_price?: number | null
          waseet_qr_id?: string | null
          waseet_qr_link?: string | null
          waseet_status_id?: number | null
          waseet_status_text?: string | null
          waseet_submit_started_at?: string | null
          waseet_submitted_at?: string | null
          whatsapp_contact_slot?: string | null
          whatsapp_link?: string | null
        }
        Update: {
          abandoned_cart_at?: string | null
          abandoned_cart_order_id?: string | null
          abandoned_cart_outcome?: string | null
          abandoned_cart_resolved_at?: string | null
          abandoned_cart_resolved_by_name?: string | null
          ad_channel?: string | null
          address_details?: string | null
          address_issues?: string[] | null
          address_status?: string | null
          assigned_at?: string | null
          assigned_to?: string | null
          attention_reasons?: string[] | null
          attribution?: Json | null
          cancelled_at?: string | null
          city?: string | null
          completed_at?: string | null
          confirmation_dispatched_at?: string | null
          contact_count?: number | null
          courier_name?: string | null
          created_at?: string
          customer_name?: string
          deleted_at?: string | null
          delivered_at?: string | null
          delivered_source?: string | null
          delivery_company?: string | null
          delivery_fee?: number | null
          delivery_note?: string | null
          delivery_order_id?: string | null
          delivery_slot?: string | null
          discount_amount?: number | null
          entered_by?: string | null
          created_via?: string | null
          governorate_code?: string | null
          id?: string
          idempotency_key?: string | null
          internal_notes?: string | null
          is_archived?: boolean | null
          is_gift?: boolean | null
          gift_message?: string | null
          gift_anonymous?: boolean
          gift_surprise?: boolean
          recipient_name?: string | null
          recipient_phone?: string | null
          payer?: string | null
          is_pinned?: boolean | null
          is_replacement?: boolean | null
          is_return?: boolean | null
          is_reviewed?: boolean | null
          is_shop_order?: boolean | null
          guide_practice?: boolean
          is_test?: boolean | null
          is_verified_customer?: boolean | null
          item_unit_costs?: number[] | null
          items?: Json
          last_batch_id?: string | null
          last_contacted_at?: string | null
          last_followup_at?: string | null
          last_followup_by_avatar?: string | null
          last_followup_by_name?: string | null
          last_followup_type?: string | null
          last_status_changed_by_avatar?: string | null
          last_status_changed_by_name?: string | null
          needs_attention?: boolean | null
          net_profit?: number | null
          notes?: string | null
          offer_window_minutes?: number | null
          order_id?: string
          original_created_at?: string | null
          original_order_id?: string | null
          parcel_count?: number
          payment_status?: string | null
          phone?: string
          price?: number
          prime_district?: Json | null
          print_count?: number | null
          printed_at?: string | null
          priority?: string | null
          product_cost?: number | null
          reason_id?: string | null
          refund_paid_at?: string | null
          refund_status?: Database["public"]["Enums"]["refund_status"]
          refunded_at?: string | null
          rejection_reason?: string | null
          risk_metadata?: Json | null
          scheduled_date?: string | null
          secondary_phone?: string | null
          self_confirmed_at?: string | null
          sequence_number?: number | null
          shield_excused?: boolean
          shield_snapshot?: Json | null
          shopper_edited?: string[] | null
          shopper_request?: string | null
          source?: string | null
          status?: string
          tag_color?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          validated_governorate_code?: string | null
          version?: number
          waseet_company_price?: number | null
          waseet_invoice_id?: string | null
          waseet_merchant_price?: number | null
          waseet_qr_id?: string | null
          waseet_qr_link?: string | null
          waseet_status_id?: number | null
          waseet_status_text?: string | null
          waseet_submit_started_at?: string | null
          waseet_submitted_at?: string | null
          whatsapp_contact_slot?: string | null
          whatsapp_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_abandoned_cart_order_id_fkey"
            columns: ["abandoned_cart_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_reason_id_fkey"
            columns: ["reason_id"]
            isOneToOne: false
            referencedRelation: "order_reasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reminders: {
        Row: {
          created_at: string
          remind_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          remind_at: string
          user_id: string
        }
        Update: {
          created_at?: string
          remind_at?: string
          user_id?: string
        }
        Relationships: []
      }
      partner_payments: {
        Row: {
          amount_iqd: number
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          paid_on: string
          partner_id: string
          tenant_id: string
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount_iqd: number
          created_at?: string
          created_by?: string | null
          id: string
          note?: string | null
          paid_on: string
          partner_id: string
          tenant_id: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_iqd?: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          paid_on?: string
          partner_id?: string
          tenant_id?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_payments_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "offer_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_orders: {
        Row: {
          employee_id: string
          order_id: string
          payroll_id: string
          tenant_id: string
        }
        Insert: {
          employee_id: string
          order_id: string
          payroll_id: string
          tenant_id: string
        }
        Update: {
          employee_id?: string
          order_id?: string
          payroll_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_orders_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_orders_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_records: {
        Row: {
          absence_days: number
          absence_deduction: number
          advances_deducted: number
          amount_paid: number | null
          base_salary: number
          carried_in: number
          completed_orders_count: number
          created_at: string
          employee_id: string
          gross_salary: number
          id: string
          net_salary: number
          notes: string | null
          order_bonus: number
          orders_counted: string | null
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          pdf_url: string | null
          penalties_deducted: number
          performance_bonuses_total: number
          period_end: string
          period_start: string
          status: string
          tenant_id: string | null
        }
        Insert: {
          absence_days?: number
          absence_deduction?: number
          advances_deducted?: number
          amount_paid?: number | null
          base_salary?: number
          carried_in?: number
          completed_orders_count?: number
          created_at?: string
          employee_id: string
          gross_salary?: number
          id?: string
          net_salary?: number
          notes?: string | null
          order_bonus?: number
          orders_counted?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          pdf_url?: string | null
          penalties_deducted?: number
          performance_bonuses_total?: number
          period_end: string
          period_start: string
          status?: string
          tenant_id?: string | null
        }
        Update: {
          absence_days?: number
          absence_deduction?: number
          advances_deducted?: number
          amount_paid?: number | null
          base_salary?: number
          carried_in?: number
          completed_orders_count?: number
          created_at?: string
          employee_id?: string
          gross_salary?: number
          id?: string
          net_salary?: number
          notes?: string | null
          order_bonus?: number
          orders_counted?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          pdf_url?: string | null
          penalties_deducted?: number
          performance_bonuses_total?: number
          period_end?: string
          period_start?: string
          status?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_records_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_bonuses: {
        Row: {
          amount: number
          carried_from_payroll_id: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          is_applied: boolean
          payroll_id: string | null
          reason: string | null
          tenant_id: string | null
        }
        Insert: {
          amount: number
          carried_from_payroll_id?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          is_applied?: boolean
          payroll_id?: string | null
          reason?: string | null
          tenant_id?: string | null
        }
        Update: {
          amount?: number
          carried_from_payroll_id?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          is_applied?: boolean
          payroll_id?: string | null
          reason?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_bonuses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_bonuses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_bonuses_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_bonuses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_packs: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          photos: number
          price_iqd: number
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id: string
          photos: number
          price_iqd: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          photos?: number
          price_iqd?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_packs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_checks: {
        Row: {
          first_at: string
          last_at: string
          phone: string
          serial_key: string
          tenant_id: string
          times: number
        }
        Insert: {
          first_at?: string
          last_at?: string
          phone: string
          serial_key: string
          tenant_id: string
          times?: number
        }
        Update: {
          first_at?: string
          last_at?: string
          phone?: string
          serial_key?: string
          tenant_id?: string
          times?: number
        }
        Relationships: [
          {
            foreignKeyName: "piece_checks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_stickers: {
        Row: {
          code: string
          made_at: string
          made_by: string | null
          product_id: string
          tenant_id: string
        }
        Insert: {
          code: string
          made_at?: string
          made_by?: string | null
          product_id: string
          tenant_id: string
        }
        Update: {
          code?: string
          made_at?: string
          made_by?: string | null
          product_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_stickers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_stickers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_limits: {
        Row: {
          base_price_iqd: number
          created_at: string
          extra_brand_price_iqd: number | null
          extra_member_price_iqd: number | null
          features: Json
          id: string
          lock_order_allowance: number
          max_orders_per_month: number
          max_stores: number
          max_team_members: number
          order_price_iqd: number
          overage_price_iqd: number
          plan: Database["public"]["Enums"]["plan_tier"]
          pos_branch_price_iqd: number | null
          pos_branches_included: number
          recommended: boolean
          self_serve: boolean
          sort_order: number
          trial_days: number
          trial_order_cap: number
          trial_whatsapp_cap: number
          updated_at: string
          whatsapp_marketing_price_iqd: number
          whatsapp_message_price_iqd: number
        }
        Insert: {
          base_price_iqd?: number
          created_at?: string
          extra_brand_price_iqd?: number | null
          extra_member_price_iqd?: number | null
          features?: Json
          id?: string
          lock_order_allowance?: number
          max_orders_per_month: number
          max_stores?: number
          max_team_members: number
          order_price_iqd?: number
          overage_price_iqd?: number
          plan: Database["public"]["Enums"]["plan_tier"]
          pos_branch_price_iqd?: number | null
          pos_branches_included?: number
          recommended?: boolean
          self_serve?: boolean
          sort_order?: number
          trial_days?: number
          trial_order_cap?: number
          trial_whatsapp_cap?: number
          updated_at?: string
          whatsapp_marketing_price_iqd?: number
          whatsapp_message_price_iqd?: number
        }
        Update: {
          base_price_iqd?: number
          created_at?: string
          extra_brand_price_iqd?: number | null
          extra_member_price_iqd?: number | null
          features?: Json
          id?: string
          lock_order_allowance?: number
          max_orders_per_month?: number
          max_stores?: number
          max_team_members?: number
          order_price_iqd?: number
          overage_price_iqd?: number
          plan?: Database["public"]["Enums"]["plan_tier"]
          pos_branch_price_iqd?: number | null
          pos_branches_included?: number
          recommended?: boolean
          self_serve?: boolean
          sort_order?: number
          trial_days?: number
          trial_order_cap?: number
          trial_whatsapp_cap?: number
          updated_at?: string
          whatsapp_marketing_price_iqd?: number
          whatsapp_message_price_iqd?: number
        }
        Relationships: []
      }
      post_purchase_offers: {
        Row: {
          copy: Json | null
          created_at: string
          display_order: number
          ends_at: string | null
          id: string
          is_active: boolean
          last_chance_price: number | null
          last_chance_product_id: string | null
          look: string
          loss_confirmed_at: string | null
          name: string | null
          offer_price: number
          offer_product_id: string
          starts_at: string | null
          tenant_id: string
          trigger_category_ids: string[]
          trigger_product_ids: string[]
          updated_at: string
          window_minutes: number
        }
        Insert: {
          copy?: Json | null
          created_at?: string
          display_order?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          last_chance_price?: number | null
          last_chance_product_id?: string | null
          look?: string
          loss_confirmed_at?: string | null
          name?: string | null
          offer_price: number
          offer_product_id: string
          starts_at?: string | null
          tenant_id: string
          trigger_category_ids?: string[]
          trigger_product_ids?: string[]
          updated_at?: string
          window_minutes?: number
        }
        Update: {
          copy?: Json | null
          created_at?: string
          display_order?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          last_chance_price?: number | null
          last_chance_product_id?: string | null
          look?: string
          loss_confirmed_at?: string | null
          name?: string | null
          offer_price?: number
          offer_product_id?: string
          starts_at?: string | null
          tenant_id?: string
          trigger_category_ids?: string[]
          trigger_product_ids?: string[]
          updated_at?: string
          window_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "post_purchase_offers_last_chance_product_id_fkey"
            columns: ["last_chance_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_purchase_offers_offer_product_id_fkey"
            columns: ["offer_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_purchase_offers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      price_list_items: {
        Row: {
          kind: string
          min_pieces: number | null
          place: number
          price_iqd: number | null
          product_id: string
          tenant_id: string
        }
        Insert: {
          kind: string
          min_pieces?: number | null
          place: number
          price_iqd?: number | null
          product_id: string
          tenant_id: string
        }
        Update: {
          kind?: string
          min_pieces?: number | null
          place?: number
          price_iqd?: number | null
          product_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_list_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_list_items_tenant_id_kind_fkey"
            columns: ["tenant_id", "kind"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["tenant_id", "kind"]
          },
        ]
      }
      price_list_opens: {
        Row: {
          day: string
          kind: string
          opens: number
          tenant_id: string
        }
        Insert: {
          day: string
          kind: string
          opens?: number
          tenant_id: string
        }
        Update: {
          day?: string
          kind?: string
          opens?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_list_opens_tenant_id_kind_fkey"
            columns: ["tenant_id", "kind"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["tenant_id", "kind"]
          },
        ]
      }
      price_list_orders: {
        Row: {
          created_at: string
          kind: string
          order_id: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          kind: string
          order_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          order_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_list_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_list_orders_tenant_id_kind_fkey"
            columns: ["tenant_id", "kind"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["tenant_id", "kind"]
          },
        ]
      }
      price_lists: {
        Row: {
          kind: string
          link_code: string
          look: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          kind: string
          link_code?: string
          look: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          kind?: string
          link_code?: string
          look?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_lists_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      price_test_orders: {
        Row: {
          arm_id: string
          created_at: string
          order_id: string
          tenant_id: string
          test_id: string
          visitor_key: string
        }
        Insert: {
          arm_id: string
          created_at?: string
          order_id: string
          tenant_id: string
          test_id: string
          visitor_key: string
        }
        Update: {
          arm_id?: string
          created_at?: string
          order_id?: string
          tenant_id?: string
          test_id?: string
          visitor_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_test_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_test_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_test_orders_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "price_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      price_test_visitors: {
        Row: {
          arm_id: string
          first_seen_at: string
          tenant_id: string
          test_id: string
          visitor_key: string
        }
        Insert: {
          arm_id: string
          first_seen_at?: string
          tenant_id: string
          test_id: string
          visitor_key: string
        }
        Update: {
          arm_id?: string
          first_seen_at?: string
          tenant_id?: string
          test_id?: string
          visitor_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_test_visitors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_test_visitors_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "price_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      price_tests: {
        Row: {
          arms: Json
          courier_fee_iqd: number
          created_at: string
          id: string
          name: string
          product_id: string
          started_at: string
          status: string
          stopped_at: string | null
          tenant_id: string
        }
        Insert: {
          arms: Json
          courier_fee_iqd?: number
          created_at?: string
          id?: string
          name: string
          product_id: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          tenant_id: string
        }
        Update: {
          arms?: Json
          courier_fee_iqd?: number
          created_at?: string
          id?: string
          name?: string
          product_id?: string
          started_at?: string
          status?: string
          stopped_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_tests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_tests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      print_batches: {
        Row: {
          cities: string[] | null
          context_switches: number | null
          created_at: string | null
          efficiency_score: number | null
          id: string
          invoice_template: string | null
          name: string
          order_count: number | null
          order_ids: string[] | null
          pdf_url: string | null
          pick_list: Json | null
          print_type: string | null
          sequence_order: string[] | null
          strategy: string | null
          tenant_id: string | null
          total_value: number | null
        }
        Insert: {
          cities?: string[] | null
          context_switches?: number | null
          created_at?: string | null
          efficiency_score?: number | null
          id?: string
          invoice_template?: string | null
          name: string
          order_count?: number | null
          order_ids?: string[] | null
          pdf_url?: string | null
          pick_list?: Json | null
          print_type?: string | null
          sequence_order?: string[] | null
          strategy?: string | null
          tenant_id?: string | null
          total_value?: number | null
        }
        Update: {
          cities?: string[] | null
          context_switches?: number | null
          created_at?: string | null
          efficiency_score?: number | null
          id?: string
          invoice_template?: string | null
          name?: string
          order_count?: number | null
          order_ids?: string[] | null
          pdf_url?: string | null
          pick_list?: Json | null
          print_type?: string | null
          sequence_order?: string[] | null
          strategy?: string | null
          tenant_id?: string | null
          total_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "print_batches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      print_history: {
        Row: {
          batch_id: string | null
          id: string
          label_size: string | null
          order_id: string | null
          print_type: string | null
          printed_at: string | null
          printed_by: string | null
          tenant_id: string | null
        }
        Insert: {
          batch_id?: string | null
          id?: string
          label_size?: string | null
          order_id?: string | null
          print_type?: string | null
          printed_at?: string | null
          printed_by?: string | null
          tenant_id?: string | null
        }
        Update: {
          batch_id?: string | null
          id?: string
          label_size?: string | null
          order_id?: string | null
          print_type?: string | null
          printed_at?: string | null
          printed_by?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "print_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_activity_log: {
        Row: {
          action: string
          changes_json: Json | null
          created_at: string
          id: string
          product_id: string
          tenant_id: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          changes_json?: Json | null
          created_at?: string
          id?: string
          product_id: string
          tenant_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          changes_json?: Json | null
          created_at?: string
          id?: string
          product_id?: string
          tenant_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_activity_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_activity_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_attribute_defs: {
        Row: {
          category_ids: string[] | null
          created_at: string
          display_order: number
          group_keys: Json | null
          id: string
          is_comparable: boolean
          is_filterable: boolean
          key: string
          kind: string
          name_i18n: Json
          options: Json | null
          range_max: number | null
          range_min: number | null
          tenant_id: string
          unit_i18n: Json | null
          updated_at: string
        }
        Insert: {
          category_ids?: string[] | null
          created_at?: string
          display_order?: number
          group_keys?: Json | null
          id?: string
          is_comparable?: boolean
          is_filterable?: boolean
          key: string
          kind: string
          name_i18n?: Json
          options?: Json | null
          range_max?: number | null
          range_min?: number | null
          tenant_id: string
          unit_i18n?: Json | null
          updated_at?: string
        }
        Update: {
          category_ids?: string[] | null
          created_at?: string
          display_order?: number
          group_keys?: Json | null
          id?: string
          is_comparable?: boolean
          is_filterable?: boolean
          key?: string
          kind?: string
          name_i18n?: Json
          options?: Json | null
          range_max?: number | null
          range_min?: number | null
          tenant_id?: string
          unit_i18n?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_attribute_defs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_attribute_values: {
        Row: {
          attribute_def_id: string
          created_at: string
          product_id: string
          tenant_id: string
          updated_at: string
          value: Json
        }
        Insert: {
          attribute_def_id: string
          created_at?: string
          product_id: string
          tenant_id: string
          updated_at?: string
          value: Json
        }
        Update: {
          attribute_def_id?: string
          created_at?: string
          product_id?: string
          tenant_id?: string
          updated_at?: string
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "product_attribute_values_attribute_def_id_fkey"
            columns: ["attribute_def_id"]
            isOneToOne: false
            referencedRelation: "product_attribute_defs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_attribute_values_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_attribute_values_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_batches: {
        Row: {
          batch_number: string
          cost_per_unit: number | null
          created_at: string | null
          expiry_date: string | null
          id: string
          notes: string | null
          product_id: string
          quantity: number
          received_at: string | null
          status: string | null
          tenant_id: string
          variant_id: string | null
        }
        Insert: {
          batch_number: string
          cost_per_unit?: number | null
          created_at?: string | null
          expiry_date?: string | null
          id?: string
          notes?: string | null
          product_id: string
          quantity?: number
          received_at?: string | null
          status?: string | null
          tenant_id: string
          variant_id?: string | null
        }
        Update: {
          batch_number?: string
          cost_per_unit?: number | null
          created_at?: string | null
          expiry_date?: string | null
          id?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          received_at?: string | null
          status?: string | null
          tenant_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_batches_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_bundle_items: {
        Row: {
          child_product_id: string
          created_at: string
          display_order: number
          id: string
          product_id: string
          quantity: number
          tenant_id: string | null
        }
        Insert: {
          child_product_id: string
          created_at?: string
          display_order?: number
          id?: string
          product_id: string
          quantity?: number
          tenant_id?: string | null
        }
        Update: {
          child_product_id?: string
          created_at?: string
          display_order?: number
          id?: string
          product_id?: string
          quantity?: number
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_bundle_items_child_product_id_fkey"
            columns: ["child_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_bundle_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_bundle_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          category_id: string
          created_at: string
          featured_order: number | null
          id: string
          is_featured: boolean
          is_primary: boolean
          product_id: string
          rule_id: string | null
          source: string
          tenant_id: string
        }
        Insert: {
          category_id: string
          created_at?: string
          featured_order?: number | null
          id?: string
          is_featured?: boolean
          is_primary?: boolean
          product_id: string
          rule_id?: string | null
          source?: string
          tenant_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          featured_order?: number | null
          id?: string
          is_featured?: boolean
          is_primary?: boolean
          product_id?: string
          rule_id?: string | null
          source?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_categories_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_cost_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_cost: number | null
          old_cost: number | null
          product_id: string
          reviewed_at: string | null
          tenant_id: string
          variant_id: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_cost?: number | null
          old_cost?: number | null
          product_id: string
          reviewed_at?: string | null
          tenant_id: string
          variant_id?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_cost?: number | null
          old_cost?: number | null
          product_id?: string
          reviewed_at?: string | null
          tenant_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_cost_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_cost_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_cost_history_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_floor_prices: {
        Row: {
          price: number
          product_id: string
          set_at: string
          set_by: string | null
          tenant_id: string
        }
        Insert: {
          price: number
          product_id: string
          set_at?: string
          set_by?: string | null
          tenant_id: string
        }
        Update: {
          price?: number
          product_id?: string
          set_at?: string
          set_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_floor_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_floor_prices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          product_ids: string[]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          product_ids?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          product_ids?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_groups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt_text: string | null
          created_at: string
          display_order: number
          id: string
          image_url: string
          product_id: string
          tenant_id: string
        }
        Insert: {
          alt_text?: string | null
          created_at?: string
          display_order?: number
          id?: string
          image_url: string
          product_id: string
          tenant_id: string
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          display_order?: number
          id?: string
          image_url?: string
          product_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_options: {
        Row: {
          created_at: string | null
          display_order: number | null
          id: string
          name: string
          option_type: string | null
          product_id: string
          tenant_id: string | null
          values: Json
          values_metadata: Json | null
        }
        Insert: {
          created_at?: string | null
          display_order?: number | null
          id?: string
          name: string
          option_type?: string | null
          product_id: string
          tenant_id?: string | null
          values?: Json
          values_metadata?: Json | null
        }
        Update: {
          created_at?: string | null
          display_order?: number | null
          id?: string
          name?: string
          option_type?: string | null
          product_id?: string
          tenant_id?: string | null
          values?: Json
          values_metadata?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "product_options_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_options_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_order_bumps: {
        Row: {
          bump_product_id: string
          created_at: string
          description: string | null
          discount_percentage: number
          display_order: number
          ends_at: string | null
          fixed_price: number | null
          headline: string | null
          id: string
          is_active: boolean
          loss_confirmed_at: string | null
          product_id: string
          starts_at: string | null
          tenant_id: string | null
        }
        Insert: {
          bump_product_id: string
          created_at?: string
          description?: string | null
          discount_percentage?: number
          display_order?: number
          ends_at?: string | null
          fixed_price?: number | null
          headline?: string | null
          id?: string
          is_active?: boolean
          loss_confirmed_at?: string | null
          product_id: string
          starts_at?: string | null
          tenant_id?: string | null
        }
        Update: {
          bump_product_id?: string
          created_at?: string
          description?: string | null
          discount_percentage?: number
          display_order?: number
          ends_at?: string | null
          fixed_price?: number | null
          headline?: string | null
          id?: string
          is_active?: boolean
          loss_confirmed_at?: string | null
          product_id?: string
          starts_at?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_order_bumps_bump_product_id_fkey"
            columns: ["bump_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_order_bumps_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_order_bumps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_page_parts: {
        Row: {
          body: string | null
          category_ids: string[] | null
          hidden_category_ids: string[]
          created_at: string
          id: string
          kind: string
          name: string | null
          position: number
          removed_at: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          body?: string | null
          category_ids?: string[] | null
          hidden_category_ids?: string[]
          created_at?: string
          id?: string
          kind: string
          name?: string | null
          position?: number
          removed_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          category_ids?: string[] | null
          hidden_category_ids?: string[]
          created_at?: string
          id?: string
          kind?: string
          name?: string | null
          position?: number
          removed_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_page_parts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_shop_looks: {
        Row: {
          background: string
          feel: string
          place: string
          tenant_id: string
          turn: number
          updated_at: string
          updated_by: string | null
          words: string | null
        }
        Insert: {
          background: string
          feel?: string
          place: string
          tenant_id: string
          turn?: number
          updated_at?: string
          updated_by?: string | null
          words?: string | null
        }
        Update: {
          background?: string
          feel?: string
          place?: string
          tenant_id?: string
          turn?: number
          updated_at?: string
          updated_by?: string | null
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "photo_shop_looks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_photo_changes: {
        Row: {
          before_ends_at: string
          edit_id: string
          ended_at: string | null
          id: string
          new_url: string
          old_url: string
          product_id: string
          started_at: string
          tenant_id: string
          test_ended_at: string | null
          test_started_at: string | null
          winner: string | null
        }
        Insert: {
          before_ends_at: string
          edit_id: string
          ended_at?: string | null
          id?: string
          new_url: string
          old_url: string
          product_id: string
          started_at?: string
          tenant_id: string
          test_ended_at?: string | null
          test_started_at?: string | null
          winner?: string | null
        }
        Update: {
          before_ends_at?: string
          edit_id?: string
          ended_at?: string | null
          id?: string
          new_url?: string
          old_url?: string
          product_id?: string
          started_at?: string
          tenant_id?: string
          test_ended_at?: string | null
          test_started_at?: string | null
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_photo_changes_edit_id_fkey"
            columns: ["edit_id"]
            isOneToOne: false
            referencedRelation: "product_photo_edits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_photo_changes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_photo_changes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_photo_edits: {
        Row: {
          background: string
          created_at: string
          created_by: string | null
          decided_at: string | null
          failure: string | null
          fee_iqd: number
          finished_at: string | null
          fix: string | null
          id: string
          in_set: boolean
          kept_at: string | null
          look: string
          paid_with: string | null
          price_iqd: number
          product_id: string | null
          replaces_url: string
          result_url: string | null
          season_ends: string | null
          set_id: string | null
          side_url: string | null
          source_url: string
          status: string
          tenant_id: string
          with_photos: Json | null
          words: string | null
        }
        Insert: {
          background: string
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          failure?: string | null
          fee_iqd?: number
          finished_at?: string | null
          fix?: string | null
          id: string
          in_set?: boolean
          kept_at?: string | null
          look?: string
          paid_with?: string | null
          price_iqd?: number
          product_id?: string | null
          replaces_url: string
          result_url?: string | null
          season_ends?: string | null
          set_id?: string | null
          side_url?: string | null
          source_url: string
          status?: string
          tenant_id: string
          with_photos?: Json | null
          words?: string | null
        }
        Update: {
          background?: string
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          failure?: string | null
          fee_iqd?: number
          finished_at?: string | null
          fix?: string | null
          id?: string
          in_set?: boolean
          kept_at?: string | null
          look?: string
          paid_with?: string | null
          price_iqd?: number
          product_id?: string | null
          replaces_url?: string
          result_url?: string | null
          season_ends?: string | null
          set_id?: string | null
          side_url?: string | null
          source_url?: string
          status?: string
          tenant_id?: string
          with_photos?: Json | null
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_photo_edits_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_photo_edits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_price_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_price: number
          old_price: number | null
          product_id: string
          reason: string | null
          tenant_id: string | null
          variant_id: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price: number
          old_price?: number | null
          product_id: string
          reason?: string | null
          tenant_id?: string | null
          variant_id?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price?: number
          old_price?: number | null
          product_id?: string
          reason?: string | null
          tenant_id?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_price_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_price_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_price_history_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          created_at: string
          id: string
          is_public: boolean
          phone: string | null
          product_id: string
          question: string
          tenant_id: string
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          created_at?: string
          id?: string
          is_public?: boolean
          phone?: string | null
          product_id: string
          question: string
          tenant_id: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          created_at?: string
          id?: string
          is_public?: boolean
          phone?: string | null
          product_id?: string
          question?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_questions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_questions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_related: {
        Row: {
          created_at: string
          display_order: number
          id: string
          product_id: string
          related_product_id: string
          relation_type: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          product_id: string
          related_product_id: string
          relation_type?: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          product_id?: string
          related_product_id?: string
          relation_type?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_related_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_related_related_product_id_fkey"
            columns: ["related_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_related_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          author_name: string | null
          body: string | null
          created_at: string
          id: string
          photo_paths: string[]
          photo_urls: string[]
          product_id: string
          rating: number
          status: string
          tenant_id: string
          title: string | null
        }
        Insert: {
          author_name?: string | null
          body?: string | null
          created_at?: string
          id?: string
          photo_paths?: string[]
          photo_urls?: string[]
          product_id: string
          rating: number
          status?: string
          tenant_id: string
          title?: string | null
        }
        Update: {
          author_name?: string | null
          body?: string | null
          created_at?: string
          id?: string
          photo_paths?: string[]
          photo_urls?: string[]
          product_id?: string
          rating?: number
          status?: string
          tenant_id?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_storage: {
        Row: {
          id: string
          location_id: string
          product_id: string
          quantity: number
          tenant_id: string
          updated_at: string | null
          variant_id: string | null
        }
        Insert: {
          id?: string
          location_id: string
          product_id: string
          quantity?: number
          tenant_id: string
          updated_at?: string | null
          variant_id?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          product_id?: string
          quantity?: number
          tenant_id?: string
          updated_at?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_storage_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "storage_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_storage_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_storage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_storage_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_suppliers: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          lead_time_days: number | null
          minimum_order_quantity: number | null
          notes: string | null
          product_id: string
          supplier_contact: string | null
          supplier_email: string | null
          supplier_name: string
          tenant_id: string | null
          unit_cost: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          lead_time_days?: number | null
          minimum_order_quantity?: number | null
          notes?: string | null
          product_id: string
          supplier_contact?: string | null
          supplier_email?: string | null
          supplier_name: string
          tenant_id?: string | null
          unit_cost?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          lead_time_days?: number | null
          minimum_order_quantity?: number | null
          notes?: string | null
          product_id?: string
          supplier_contact?: string | null
          supplier_email?: string | null
          supplier_name?: string
          tenant_id?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_suppliers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_suppliers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_tag_assignments: {
        Row: {
          product_id: string
          tag_id: string
        }
        Insert: {
          product_id: string
          tag_id: string
        }
        Update: {
          product_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_tag_assignments_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_tag_assignments_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "product_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      product_tags: {
        Row: {
          color: string | null
          created_at: string | null
          id: string
          name: string
          tenant_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string | null
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_tiered_pricing: {
        Row: {
          created_at: string
          id: string
          max_quantity: number | null
          min_quantity: number
          price: number
          product_id: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          max_quantity?: number | null
          min_quantity: number
          price: number
          product_id: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          max_quantity?: number | null
          min_quantity?: number
          price?: number
          product_id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_tiered_pricing_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_tiered_pricing_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          barcode: string | null
          compare_at_price: number | null
          cost: number | null
          created_at: string
          dimensions_json: Json | null
          display_order: number | null
          id: string
          image_url: string | null
          is_enabled: boolean | null
          low_stock_threshold: number | null
          name: string
          open_box_quantity: number
          option_values: Json | null
          price: number | null
          product_id: string
          reserved_quantity: number | null
          sku: string | null
          stock_quantity: number | null
          tenant_id: string | null
          updated_at: string | null
          weight: number | null
        }
        Insert: {
          barcode?: string | null
          compare_at_price?: number | null
          cost?: number | null
          created_at?: string
          dimensions_json?: Json | null
          display_order?: number | null
          id?: string
          image_url?: string | null
          is_enabled?: boolean | null
          low_stock_threshold?: number | null
          name: string
          open_box_quantity?: number
          option_values?: Json | null
          price?: number | null
          product_id: string
          reserved_quantity?: number | null
          sku?: string | null
          stock_quantity?: number | null
          tenant_id?: string | null
          updated_at?: string | null
          weight?: number | null
        }
        Update: {
          barcode?: string | null
          compare_at_price?: number | null
          cost?: number | null
          created_at?: string
          dimensions_json?: Json | null
          display_order?: number | null
          id?: string
          image_url?: string | null
          is_enabled?: boolean | null
          low_stock_threshold?: number | null
          name?: string
          open_box_quantity?: number
          option_values?: Json | null
          price?: number | null
          product_id?: string
          reserved_quantity?: number | null
          sku?: string | null
          stock_quantity?: number | null
          tenant_id?: string | null
          updated_at?: string | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      prime_link_requests: {
        Row: {
          created_at: string
          id: string
          linked_at: string | null
          linked_by: string | null
          prime_phone: string
          requested_by: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          linked_at?: string | null
          linked_by?: string | null
          prime_phone: string
          requested_by?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          linked_at?: string | null
          linked_by?: string | null
          prime_phone?: string
          requested_by?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prime_link_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_wishes: {
        Row: {
          created_at: string
          handled_at: string | null
          id: string
          phone: string | null
          searched: string | null
          tenant_id: string
          wanted: string
        }
        Insert: {
          created_at?: string
          handled_at?: string | null
          id?: string
          phone?: string | null
          searched?: string | null
          tenant_id: string
          wanted: string
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          id?: string
          phone?: string | null
          searched?: string | null
          tenant_id?: string
          wanted?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_wishes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          bestseller_rank: number | null
          booking_enabled: boolean
          box_category_id: string | null
          box_slots: number | null
          age_max_years: number | null
          age_min_years: number | null
          lead_days_max: number | null
          lead_days_min: number | null
          made_to_order: boolean
          occasions: string[]
          gift_addon: boolean
          clip: Json | null
          brand: string | null
          category_id: string | null
          check_by: string | null
          compare_at_price: number | null
          cost: number | null
          cost_breakdown_json: Json | null
          created_at: string
          description: string | null
          dimensions_json: Json | null
          display_name: string | null
          display_order: number
          download_url: string | null
          duration_minutes: number | null
          feature_cards: Json
          part_values: Json
          label_warnings: string[] | null
          label_rule: string | null
          gender: string | null
          file_size: string | null
          gallery_urls: Json
          id: string
          image_url: string | null
          is_archived: boolean | null
          is_filler: boolean
          sell_unit: string | null
          unit_step: number | null
          track_serials: boolean
          is_supply: boolean
          is_visible: boolean
          license_key_pattern: string | null
          lightfunnels_aliases: string[] | null
          low_stock_threshold: number | null
          name: string
          open_box_quantity: number
          price: number
          product_type: string
          reorder_point: number | null
          reserved_quantity: number
          scent_notes: string[]
          short_description: string | null
          short_name: string | null
          size_ml: number | null
          sku: string | null
          slug: string | null
          status: string
          stock_quantity: number | null
          storefront_sold_out: boolean
          storefront_stock: number | null
          tag_color: string | null
          tenant_id: string | null
          updated_at: string | null
          website_price: number | null
          weight: number | null
        }
        Insert: {
          barcode?: string | null
          bestseller_rank?: number | null
          booking_enabled?: boolean
          box_category_id?: string | null
          box_slots?: number | null
          age_max_years?: number | null
          age_min_years?: number | null
          lead_days_max?: number | null
          lead_days_min?: number | null
          made_to_order?: boolean
          occasions?: string[]
          gift_addon?: boolean
          clip?: Json | null
          brand?: string | null
          category_id?: string | null
          check_by?: string | null
          compare_at_price?: number | null
          cost?: number | null
          cost_breakdown_json?: Json | null
          created_at?: string
          description?: string | null
          dimensions_json?: Json | null
          display_name?: string | null
          display_order?: number
          download_url?: string | null
          duration_minutes?: number | null
          feature_cards?: Json
          part_values?: Json
          label_warnings?: string[] | null
          label_rule?: string | null
          gender?: string | null
          file_size?: string | null
          gallery_urls?: Json
          id?: string
          image_url?: string | null
          is_archived?: boolean | null
          is_filler?: boolean
          sell_unit?: string | null
          unit_step?: number | null
          track_serials?: boolean
          is_supply?: boolean
          is_visible?: boolean
          license_key_pattern?: string | null
          lightfunnels_aliases?: string[] | null
          low_stock_threshold?: number | null
          name: string
          open_box_quantity?: number
          price?: number
          product_type?: string
          reorder_point?: number | null
          reserved_quantity?: number
          scent_notes?: string[]
          short_description?: string | null
          short_name?: string | null
          size_ml?: number | null
          sku?: string | null
          slug?: string | null
          status?: string
          stock_quantity?: number | null
          storefront_sold_out?: boolean
          storefront_stock?: number | null
          tag_color?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          website_price?: number | null
          weight?: number | null
        }
        Update: {
          barcode?: string | null
          bestseller_rank?: number | null
          booking_enabled?: boolean
          box_category_id?: string | null
          box_slots?: number | null
          age_max_years?: number | null
          age_min_years?: number | null
          lead_days_max?: number | null
          lead_days_min?: number | null
          made_to_order?: boolean
          occasions?: string[]
          gift_addon?: boolean
          clip?: Json | null
          brand?: string | null
          category_id?: string | null
          check_by?: string | null
          compare_at_price?: number | null
          cost?: number | null
          cost_breakdown_json?: Json | null
          created_at?: string
          description?: string | null
          dimensions_json?: Json | null
          display_name?: string | null
          display_order?: number
          download_url?: string | null
          duration_minutes?: number | null
          feature_cards?: Json
          part_values?: Json
          label_warnings?: string[] | null
          label_rule?: string | null
          gender?: string | null
          file_size?: string | null
          gallery_urls?: Json
          id?: string
          image_url?: string | null
          is_archived?: boolean | null
          is_filler?: boolean
          sell_unit?: string | null
          unit_step?: number | null
          track_serials?: boolean
          is_supply?: boolean
          is_visible?: boolean
          license_key_pattern?: string | null
          lightfunnels_aliases?: string[] | null
          low_stock_threshold?: number | null
          name?: string
          open_box_quantity?: number
          price?: number
          product_type?: string
          reorder_point?: number | null
          reserved_quantity?: number
          scent_notes?: string[]
          short_description?: string | null
          short_name?: string | null
          size_ml?: number | null
          sku?: string | null
          slug?: string | null
          status?: string
          stock_quantity?: number | null
          storefront_sold_out?: boolean
          storefront_stock?: number | null
          tag_color?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          website_price?: number | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          created_at: string | null
          id: string
          notes: string | null
          po_id: string
          product_id: string
          product_name: string
          quantity_ordered: number
          quantity_received: number | null
          sku: string | null
          unit_cost: number
          variant_id: string | null
          variant_name: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          notes?: string | null
          po_id: string
          product_id: string
          product_name: string
          quantity_ordered: number
          quantity_received?: number | null
          sku?: string | null
          unit_cost?: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          notes?: string | null
          po_id?: string
          product_id?: string
          product_name?: string
          quantity_ordered?: number
          quantity_received?: number | null
          sku?: string | null
          unit_cost?: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string | null
          created_by: string | null
          expected_date: string | null
          id: string
          notes: string | null
          po_number: string
          received_at: string | null
          sent_at: string | null
          status: string
          supplier_contact: string | null
          supplier_email: string | null
          supplier_name: string
          tenant_id: string
          total_cost: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          expected_date?: string | null
          id?: string
          notes?: string | null
          po_number: string
          received_at?: string | null
          sent_at?: string | null
          status?: string
          supplier_contact?: string | null
          supplier_email?: string | null
          supplier_name: string
          tenant_id: string
          total_cost?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          expected_date?: string | null
          id?: string
          notes?: string | null
          po_number?: string
          received_at?: string | null
          sent_at?: string | null
          status?: string
          supplier_contact?: string | null
          supplier_email?: string | null
          supplier_name?: string
          tenant_id?: string
          total_cost?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      qc_quarantine: {
        Row: {
          assigned_to: string | null
          created_at: string
          credit_expected: number | null
          id: string
          inspection_checklist: Json | null
          notes: string | null
          order_id: string | null
          photos: Json
          product_id: string | null
          quantity: number
          reason: string
          reason_category: string | null
          resolved_at: string | null
          resolved_by: string | null
          rma_number: string | null
          status: string
          tenant_id: string | null
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          credit_expected?: number | null
          id?: string
          inspection_checklist?: Json | null
          notes?: string | null
          order_id?: string | null
          photos?: Json
          product_id?: string | null
          quantity: number
          reason: string
          reason_category?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          rma_number?: string | null
          status: string
          tenant_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          credit_expected?: number | null
          id?: string
          inspection_checklist?: Json | null
          notes?: string | null
          order_id?: string | null
          photos?: Json
          product_id?: string | null
          quantity?: number
          reason?: string
          reason_category?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          rma_number?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qc_quarantine_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "qc_quarantine_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "qc_quarantine_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qc_quarantine_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "qc_quarantine_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qc_quarantine_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qc_quarantine_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      qc_quarantine_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          id: string
          payload: Json | null
          qc_item_id: string
          tenant_id: string | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          payload?: Json | null
          qc_item_id: string
          tenant_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json | null
          qc_item_id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qc_quarantine_events_qc_item_id_fkey"
            columns: ["qc_item_id"]
            isOneToOne: false
            referencedRelation: "qc_quarantine"
            referencedColumns: ["id"]
          },
        ]
      }
      qi_payments: {
        Row: {
          amount_iqd: number
          card_saved: boolean | null
          created_at: string
          id: string
          kind: string
          masked_pan: string | null
          qi_payment_id: string | null
          requested_by: string | null
          save_card: boolean
          settled_at: string | null
          status: string
          tenant_id: string
        }
        Insert: {
          amount_iqd: number
          card_saved?: boolean | null
          created_at?: string
          id?: string
          kind?: string
          masked_pan?: string | null
          qi_payment_id?: string | null
          requested_by?: string | null
          save_card?: boolean
          settled_at?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          amount_iqd?: number
          card_saved?: boolean | null
          created_at?: string
          id?: string
          kind?: string
          masked_pan?: string | null
          qi_payment_id?: string | null
          requested_by?: string | null
          save_card?: boolean
          settled_at?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qi_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      qi_saved_cards: {
        Row: {
          auto_refill: boolean
          created_at: string
          failures: number
          last_attempt_at: string | null
          masked_pan: string | null
          payment_system: string | null
          refill_amount_iqd: number
          refill_below_iqd: number
          saved_at: string
          saved_by: string | null
          tenant_id: string
          token: string
          token_type: string
          updated_at: string
          valid_to: string | null
        }
        Insert: {
          auto_refill?: boolean
          created_at?: string
          failures?: number
          last_attempt_at?: string | null
          masked_pan?: string | null
          payment_system?: string | null
          refill_amount_iqd?: number
          refill_below_iqd?: number
          saved_at?: string
          saved_by?: string | null
          tenant_id: string
          token: string
          token_type: string
          updated_at?: string
          valid_to?: string | null
        }
        Update: {
          auto_refill?: boolean
          created_at?: string
          failures?: number
          last_attempt_at?: string | null
          masked_pan?: string | null
          payment_system?: string | null
          refill_amount_iqd?: number
          refill_below_iqd?: number
          saved_at?: string
          saved_by?: string | null
          tenant_id?: string
          token?: string
          token_type?: string
          updated_at?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qi_saved_cards_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          phone: string
          tenant_id: string
        }
        Insert: {
          code: string
          created_at?: string
          phone: string
          tenant_id: string
        }
        Update: {
          code?: string
          created_at?: string
          phone?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_codes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          discount_iqd: number
          id: string
          order_id: string
          referee_phone: string
          referrer_phone: string
          reversed_points: number
          rewarded_points: number
          tenant_id: string
        }
        Insert: {
          code: string
          created_at?: string
          discount_iqd?: number
          id?: string
          order_id: string
          referee_phone: string
          referrer_phone: string
          reversed_points?: number
          rewarded_points?: number
          tenant_id: string
        }
        Update: {
          code?: string
          created_at?: string
          discount_iqd?: number
          id?: string
          order_id?: string
          referee_phone?: string
          referrer_phone?: string
          reversed_points?: number
          rewarded_points?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          permission: string
          role: string
        }
        Insert: {
          created_at?: string
          permission: string
          role: string
        }
        Update: {
          created_at?: string
          permission?: string
          role?: string
        }
        Relationships: []
      }
      role_salary_defaults: {
        Row: {
          base_monthly_salary: number
          created_at: string
          id: string
          per_order_bonus: number
          role: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          base_monthly_salary?: number
          created_at?: string
          id?: string
          per_order_bonus?: number
          role: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          base_monthly_salary?: number
          created_at?: string
          id?: string
          per_order_bonus?: number
          role?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_salary_defaults_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_advances: {
        Row: {
          amount: number
          carried_from_payroll_id: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          is_deducted: boolean
          payroll_id: string | null
          reason: string | null
          tenant_id: string | null
        }
        Insert: {
          amount: number
          carried_from_payroll_id?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          is_deducted?: boolean
          payroll_id?: string | null
          reason?: string | null
          tenant_id?: string | null
        }
        Update: {
          amount?: number
          carried_from_payroll_id?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          is_deducted?: boolean
          payroll_id?: string | null
          reason?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_advances_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_advances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_advances_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_advances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_config_history: {
        Row: {
          changed_by: string | null
          created_at: string
          employee_id: string
          id: string
          new_base_salary: number | null
          new_per_order: number | null
          note: string | null
          old_base_salary: number | null
          old_per_order: number | null
          tenant_id: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          employee_id: string
          id?: string
          new_base_salary?: number | null
          new_per_order?: number | null
          note?: string | null
          old_base_salary?: number | null
          old_per_order?: number | null
          tenant_id?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          new_base_salary?: number | null
          new_per_order?: number | null
          note?: string | null
          old_base_salary?: number | null
          old_per_order?: number | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_config_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_config_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_config_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_penalties: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          is_applied: boolean
          payroll_id: string | null
          reason: string
          tenant_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          is_applied?: boolean
          payroll_id?: string | null
          reason: string
          tenant_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          is_applied?: boolean
          payroll_id?: string | null
          reason?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_penalties_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_penalties_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_penalties_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_penalties_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      security_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      seed_customers: {
        Row: {
          address_details: string
          city: string
          governorate_code: string
          id: number
          name: string
          phone: string
        }
        Insert: {
          address_details: string
          city: string
          governorate_code: string
          id?: number
          name: string
          phone: string
        }
        Update: {
          address_details?: string
          city?: string
          governorate_code?: string
          id?: number
          name?: string
          phone?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          key: string
          tenant_id: string | null
          updated_at: string
          value: string
        }
        Insert: {
          key: string
          tenant_id?: string | null
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          tenant_id?: string | null
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_export_log: {
        Row: {
          company: string
          courier_name: string | null
          created_at: string
          error_message: string | null
          exported_by: string | null
          failure_stage: string | null
          id: string
          order_count: number
          order_ids: string[] | null
          succeeded: boolean
          tenant_id: string
        }
        Insert: {
          company: string
          courier_name?: string | null
          created_at?: string
          error_message?: string | null
          exported_by?: string | null
          failure_stage?: string | null
          id?: string
          order_count: number
          order_ids: string[] | null
          succeeded: boolean
          tenant_id: string
        }
        Update: {
          company?: string
          courier_name?: string | null
          created_at?: string
          error_message?: string | null
          exported_by?: string | null
          failure_stage?: string | null
          id?: string
          order_count?: number
          order_ids?: string[] | null
          succeeded?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_export_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_export_templates: {
        Row: {
          columns: Json
          created_at: string
          created_by: string | null
          file_format: string
          id: string
          name: string
          phone_format: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          columns: Json
          created_at?: string
          created_by?: string | null
          file_format?: string
          id?: string
          name: string
          phone_format?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          columns?: Json
          created_at?: string
          created_by?: string | null
          file_format?: string
          id?: string
          name?: string
          phone_format?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_export_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_phone_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          ip: string | null
          message_id: string | null
          phone: string
          tenant_id: string | null
          used_at: string | null
          verified_at: string | null
          welcome_error: string | null
          welcome_message_id: string | null
          welcome_sent_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          ip?: string | null
          message_id?: string | null
          phone: string
          tenant_id?: string | null
          used_at?: string | null
          verified_at?: string | null
          welcome_error?: string | null
          welcome_message_id?: string | null
          welcome_sent_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          ip?: string | null
          message_id?: string | null
          phone?: string
          tenant_id?: string | null
          used_at?: string | null
          verified_at?: string | null
          welcome_error?: string | null
          welcome_message_id?: string | null
          welcome_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signup_phone_codes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_starts: {
        Row: {
          city: string | null
          dismissed_at: string | null
          finished_at: string | null
          id: string
          last_seen_at: string
          messaged_at: string | null
          messaged_by: string | null
          messaged_by_email: string | null
          phone: string
          sells: string[]
          shop_name: string
          slug: string | null
          started_at: string
          tenant_id: string | null
        }
        Insert: {
          city?: string | null
          dismissed_at?: string | null
          finished_at?: string | null
          id: string
          last_seen_at?: string
          messaged_at?: string | null
          messaged_by?: string | null
          messaged_by_email?: string | null
          phone: string
          sells?: string[]
          shop_name?: string
          slug?: string | null
          started_at?: string
          tenant_id?: string | null
        }
        Update: {
          city?: string | null
          dismissed_at?: string | null
          finished_at?: string | null
          id?: string
          last_seen_at?: string
          messaged_at?: string | null
          messaged_by?: string | null
          messaged_by_email?: string | null
          phone?: string
          sells?: string[]
          shop_name?: string
          slug?: string | null
          started_at?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signup_starts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      smart_collections: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          rules_json: Json
          tenant_id: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          rules_json: Json
          tenant_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          rules_json?: Json
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "smart_collections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_take_items: {
        Row: {
          counted_at: string | null
          counted_quantity: number | null
          created_at: string | null
          expected_quantity: number
          id: string
          location_id: string | null
          product_id: string
          reason: string | null
          stock_take_id: string
          variance: number | null
          variant_id: string | null
        }
        Insert: {
          counted_at?: string | null
          counted_quantity?: number | null
          created_at?: string | null
          expected_quantity?: number
          id?: string
          location_id?: string | null
          product_id: string
          reason?: string | null
          stock_take_id: string
          variance?: number | null
          variant_id?: string | null
        }
        Update: {
          counted_at?: string | null
          counted_quantity?: number | null
          created_at?: string | null
          expected_quantity?: number
          id?: string
          location_id?: string | null
          product_id?: string
          reason?: string | null
          stock_take_id?: string
          variance?: number | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_take_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "storage_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_take_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_take_items_stock_take_id_fkey"
            columns: ["stock_take_id"]
            isOneToOne: false
            referencedRelation: "stock_takes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_take_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_takes: {
        Row: {
          completed_at: string | null
          created_at: string | null
          id: string
          name: string
          notes: string | null
          started_by: string | null
          status: string
          tenant_id: string
          total_counted: number | null
          total_variance: number | null
          updated_at: string | null
          variance_value: number | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          id?: string
          name: string
          notes?: string | null
          started_by?: string | null
          status?: string
          tenant_id: string
          total_counted?: number | null
          total_variance?: number | null
          updated_at?: string | null
          variance_value?: number | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          id?: string
          name?: string
          notes?: string | null
          started_by?: string | null
          status?: string
          tenant_id?: string
          total_counted?: number | null
          total_variance?: number | null
          updated_at?: string | null
          variance_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_takes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_locations: {
        Row: {
          capacity: number | null
          code: string
          created_at: string | null
          description: string | null
          id: string
          name: string
          parent_id: string | null
          tenant_id: string
          type: string
        }
        Insert: {
          capacity?: number | null
          code: string
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          parent_id?: string | null
          tenant_id: string
          type?: string
        }
        Update: {
          capacity?: number | null
          code?: string
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          tenant_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "storage_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "storage_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_ad_products: {
        Row: {
          position: number
          product_id: string
          synced_at: string
          tenant_id: string
        }
        Insert: {
          position: number
          product_id: string
          synced_at?: string
          tenant_id: string
        }
        Update: {
          position?: number
          product_id?: string
          synced_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_ad_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_ad_products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_config_experiment_events: {
        Row: {
          arm_id: string
          created_at: string
          event_type: string
          experiment_id: string
          id: string
          revenue_iqd: number | null
          tenant_id: string
          visitor_key: string
        }
        Insert: {
          arm_id: string
          created_at?: string
          event_type: string
          experiment_id: string
          id?: string
          revenue_iqd?: number | null
          tenant_id: string
          visitor_key: string
        }
        Update: {
          arm_id?: string
          created_at?: string
          event_type?: string
          experiment_id?: string
          id?: string
          revenue_iqd?: number | null
          tenant_id?: string
          visitor_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_config_experiment_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_config_schedules: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          label: string
          starts_at: string
          status: string
          targets: Json
          tenant_id: string
          timezone: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          label: string
          starts_at: string
          status?: string
          targets?: Json
          tenant_id: string
          timezone?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          label?: string
          starts_at?: string
          status?: string
          targets?: Json
          tenant_id?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_config_schedules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_config_versions: {
        Row: {
          author_name: string | null
          config: Json
          created_at: string
          created_by: string | null
          diff_summary: Json | null
          id: string
          is_named: boolean
          label: string | null
          tenant_id: string
        }
        Insert: {
          author_name?: string | null
          config: Json
          created_at?: string
          created_by?: string | null
          diff_summary?: Json | null
          id?: string
          is_named?: boolean
          label?: string | null
          tenant_id: string
        }
        Update: {
          author_name?: string | null
          config?: Json
          created_at?: string
          created_by?: string | null
          diff_summary?: Json | null
          id?: string
          is_named?: boolean
          label?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_config_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_goals: {
        Row: {
          created_at: string
          daily_orders: number
          tenant_id: string
        }
        Insert: {
          created_at?: string
          daily_orders: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          daily_orders?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_goals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_looks: {
        Row: {
          changed_at: string | null
          previous_draft: Json | null
          previous_live: Json | null
          tenant_id: string
          tried_at: string | null
          tried_config: Json | null
          tried_look: string | null
        }
        Insert: {
          changed_at?: string | null
          previous_draft?: Json | null
          previous_live?: Json | null
          tenant_id: string
          tried_at?: string | null
          tried_config?: Json | null
          tried_look?: string | null
        }
        Update: {
          changed_at?: string | null
          previous_draft?: Json | null
          previous_live?: Json | null
          tenant_id?: string
          tried_at?: string | null
          tried_config?: Json | null
          tried_look?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_looks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_month_goals: {
        Row: {
          amount: number
          created_at: string
          kind: string
          tenant_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          kind: string
          tenant_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          kind?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_month_goals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_pages: {
        Row: {
          body: string | null
          created_at: string
          display_order: number
          id: string
          is_visible: boolean
          slug: string
          tenant_id: string
          title: string
          updated_at: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          slug: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          slug?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_performance_audits: {
        Row: {
          breakpoint: string
          cls: number | null
          created_at: string
          fid_ms: number | null
          font_bytes: number | null
          id: string
          image_bytes: number | null
          js_bytes: number | null
          lcp_ms: number | null
          network_profile: string
          page_id: string
          raw: Json | null
          score_a11y: number | null
          score_best_practices: number | null
          score_perf: number | null
          score_seo: number | null
          tenant_id: string
          total_bytes: number | null
          tti_ms: number | null
        }
        Insert: {
          breakpoint: string
          cls?: number | null
          created_at?: string
          fid_ms?: number | null
          font_bytes?: number | null
          id?: string
          image_bytes?: number | null
          js_bytes?: number | null
          lcp_ms?: number | null
          network_profile?: string
          page_id: string
          raw?: Json | null
          score_a11y?: number | null
          score_best_practices?: number | null
          score_perf?: number | null
          score_seo?: number | null
          tenant_id: string
          total_bytes?: number | null
          tti_ms?: number | null
        }
        Update: {
          breakpoint?: string
          cls?: number | null
          created_at?: string
          fid_ms?: number | null
          font_bytes?: number | null
          id?: string
          image_bytes?: number | null
          js_bytes?: number | null
          lcp_ms?: number | null
          network_profile?: string
          page_id?: string
          raw?: Json | null
          score_a11y?: number | null
          score_best_practices?: number | null
          score_perf?: number | null
          score_seo?: number | null
          tenant_id?: string
          total_bytes?: number | null
          tti_ms?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "store_performance_audits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_section_presets: {
        Row: {
          created_at: string
          id: string
          instance: Json
          name: string
          section_type: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          instance: Json
          name: string
          section_type: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          instance?: Json
          name?: string
          section_type?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_section_presets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storefront_block_days: {
        Row: {
          block_id: string
          day: string
          page: string
          reached: number
          tapped: number
          tenant_id: string
        }
        Insert: {
          block_id: string
          day: string
          page: string
          reached?: number
          tapped?: number
          tenant_id: string
        }
        Update: {
          block_id?: string
          day?: string
          page?: string
          reached?: number
          tapped?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storefront_block_days_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_speed_daily: {
        Row: {
          day: string
          loads: number
          measure: string
          page: string
          phone: string
          step: number
        }
        Insert: {
          day: string
          loads?: number
          measure: string
          page: string
          phone: string
          step: number
        }
        Update: {
          day?: string
          loads?: number
          measure?: string
          page?: string
          phone?: string
          step?: number
        }
        Relationships: []
      }
      store_stages: {
        Row: {
          noticed_at: string
          reached_at: string
          stage: number
          tenant_id: string
        }
        Insert: {
          noticed_at?: string
          reached_at: string
          stage: number
          tenant_id: string
        }
        Update: {
          noticed_at?: string
          reached_at?: string
          stage?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_stages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_visual_baselines: {
        Row: {
          breakpoint: string
          config_version_id: string | null
          created_at: string
          id: string
          page_id: string
          screenshot_path: string
          tenant_id: string
        }
        Insert: {
          breakpoint: string
          config_version_id?: string | null
          created_at?: string
          id?: string
          page_id: string
          screenshot_path: string
          tenant_id: string
        }
        Update: {
          breakpoint?: string
          config_version_id?: string | null
          created_at?: string
          id?: string
          page_id?: string
          screenshot_path?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_visual_baselines_config_version_id_fkey"
            columns: ["config_version_id"]
            isOneToOne: false
            referencedRelation: "store_config_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_visual_baselines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      storefront_events: {
        Row: {
          created_at: string
          event_type: string
          id: number
          order_id: string | null
          page_id: string | null
          product_id: string | null
          tenant_id: string
          value_iqd: number | null
          visitor_key: string
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: never
          order_id?: string | null
          page_id?: string | null
          product_id?: string | null
          tenant_id: string
          value_iqd?: number | null
          visitor_key: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: never
          order_id?: string | null
          page_id?: string | null
          product_id?: string | null
          tenant_id?: string
          value_iqd?: number | null
          visitor_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "storefront_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          auto_renew: boolean
          cancel_at: string | null
          cancellation_feedback: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          created_at: string
          current_period_end: string
          current_period_start: string
          id: string
          pending_plan: Database["public"]["Enums"]["plan_tier"] | null
          plan: Database["public"]["Enums"]["plan_tier"]
          plan_change_at: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          auto_renew?: boolean
          cancel_at?: string | null
          cancellation_feedback?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          current_period_end: string
          current_period_start: string
          id?: string
          pending_plan?: Database["public"]["Enums"]["plan_tier"] | null
          plan: Database["public"]["Enums"]["plan_tier"]
          plan_change_at?: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          auto_renew?: boolean
          cancel_at?: string | null
          cancellation_feedback?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          id?: string
          pending_plan?: Database["public"]["Enums"]["plan_tier"] | null
          plan?: Database["public"]["Enums"]["plan_tier"]
          plan_change_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      system_health_checks: {
        Row: {
          check_name: string
          detail: string | null
          failing_since: string | null
          observed_at: string
          status: string
        }
        Insert: {
          check_name: string
          detail?: string | null
          failing_since?: string | null
          observed_at?: string
          status: string
        }
        Update: {
          check_name?: string
          detail?: string | null
          failing_since?: string | null
          observed_at?: string
          status?: string
        }
        Relationships: []
      }
      team_admin_grants: {
        Row: {
          created_at: string
          expires_at: string
          granted_by: string
          id: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          granted_by: string
          id?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          granted_by?: string
          id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_admin_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_admin_grants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_admin_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_goals: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          metric: string
          target: number
          tenant_id: string
          type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          metric: string
          target: number
          tenant_id: string
          type: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          metric?: string
          target?: number
          tenant_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_goals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invites: {
        Row: {
          accepted_at: string | null
          accepted_user_id: string | null
          created_at: string
          display_name: string | null
          email: string
          id: string
          invited_by: string | null
          role: string
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          created_at?: string
          display_name?: string | null
          email: string
          id?: string
          invited_by?: string | null
          role?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string
          id?: string
          invited_by?: string | null
          role?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invites_accepted_user_id_fkey"
            columns: ["accepted_user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_employee_link: {
        Row: {
          linked_at: string
          telegram_user_id: number
          telegram_username: string | null
          tenant_id: string
          user_profile_id: string
        }
        Insert: {
          linked_at?: string
          telegram_user_id: number
          telegram_username?: string | null
          tenant_id: string
          user_profile_id: string
        }
        Update: {
          linked_at?: string
          telegram_user_id?: number
          telegram_username?: string | null
          tenant_id?: string
          user_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_employee_link_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_employee_link_user_profile_id_fkey"
            columns: ["user_profile_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_link_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          tenant_id: string
          used_at: string | null
          used_by_tg_id: number | null
          user_profile_id: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          tenant_id: string
          used_at?: string | null
          used_by_tg_id?: number | null
          user_profile_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          tenant_id?: string
          used_at?: string | null
          used_by_tg_id?: number | null
          user_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_link_codes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_link_codes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_link_codes_user_profile_id_fkey"
            columns: ["user_profile_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_pending_orders: {
        Row: {
          cancelled_at: string | null
          chat_id: number
          confirmed_at: string | null
          confirmed_order_id: string | null
          created_at: string
          extracted: Json
          id: number
          message_id: number
          state: string
          telegram_user_id: number
          tenant_id: string
          user_profile_id: string
        }
        Insert: {
          cancelled_at?: string | null
          chat_id: number
          confirmed_at?: string | null
          confirmed_order_id?: string | null
          created_at?: string
          extracted: Json
          id?: number
          message_id: number
          state?: string
          telegram_user_id: number
          tenant_id: string
          user_profile_id: string
        }
        Update: {
          cancelled_at?: string | null
          chat_id?: number
          confirmed_at?: string | null
          confirmed_order_id?: string | null
          created_at?: string
          extracted?: Json
          id?: number
          message_id?: number
          state?: string
          telegram_user_id?: number
          tenant_id?: string
          user_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_pending_orders_confirmed_order_id_fkey"
            columns: ["confirmed_order_id"]
            isOneToOne: false
            referencedRelation: "customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "telegram_pending_orders_confirmed_order_id_fkey"
            columns: ["confirmed_order_id"]
            isOneToOne: false
            referencedRelation: "mv_customer_aggregates"
            referencedColumns: ["last_order_id"]
          },
          {
            foreignKeyName: "telegram_pending_orders_confirmed_order_id_fkey"
            columns: ["confirmed_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_pending_orders_confirmed_order_id_fkey"
            columns: ["confirmed_order_id"]
            isOneToOne: false
            referencedRelation: "v_order_time_to_confirm"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "telegram_pending_orders_confirmed_order_id_fkey"
            columns: ["confirmed_order_id"]
            isOneToOne: false
            referencedRelation: "v_orders_with_risk"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_pending_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_pending_orders_user_profile_id_fkey"
            columns: ["user_profile_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_addons: {
        Row: {
          kind: string
          quantity: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          kind: string
          quantity?: number
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          kind?: string
          quantity?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_addons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_capi_secrets: {
        Row: {
          meta_capi_token: string | null
          tenant_id: string
          tiktok_capi_token: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          meta_capi_token?: string | null
          tenant_id: string
          tiktok_capi_token?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          meta_capi_token?: string | null
          tenant_id?: string
          tiktok_capi_token?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_capi_secrets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_domains: {
        Row: {
          created_at: string
          domain: string
          id: string
          tenant_id: string
          verification_token: string
          verified: boolean
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          domain: string
          id?: string
          tenant_id: string
          verification_token?: string
          verified?: boolean
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          domain?: string
          id?: string
          tenant_id?: string
          verification_token?: string
          verified?: boolean
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_domains_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_integrations: {
        Row: {
          connected_at: string | null
          created_at: string | null
          credentials: Json
          id: string
          is_active: boolean | null
          provider: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          connected_at?: string | null
          created_at?: string | null
          credentials?: Json
          id?: string
          is_active?: boolean | null
          provider: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          connected_at?: string | null
          created_at?: string | null
          credentials?: Json
          id?: string
          is_active?: boolean | null
          provider?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_integrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          id: string
          invited_at: string
          invited_by: string | null
          joined_at: string | null
          role: string
          status: Database["public"]["Enums"]["member_status"]
          tenant_id: string
          user_id: string
        }
        Insert: {
          id?: string
          invited_at?: string
          invited_by?: string | null
          joined_at?: string | null
          role: string
          status?: Database["public"]["Enums"]["member_status"]
          tenant_id: string
          user_id: string
        }
        Update: {
          id?: string
          invited_at?: string
          invited_by?: string | null
          joined_at?: string | null
          role?: string
          status?: Database["public"]["Enums"]["member_status"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_public_stats: {
        Row: {
          completed_orders: number
          counts_refreshed_at: string | null
          customers: number
          first_order_at: string | null
          governorates_served: number
          orders_7d: number
          refreshed_at: string
          tenant_id: string
        }
        Insert: {
          completed_orders?: number
          counts_refreshed_at?: string | null
          customers?: number
          first_order_at?: string | null
          governorates_served?: number
          orders_7d?: number
          refreshed_at?: string
          tenant_id: string
        }
        Update: {
          completed_orders?: number
          counts_refreshed_at?: string | null
          customers?: number
          first_order_at?: string | null
          governorates_served?: number
          orders_7d?: number
          refreshed_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_public_stats_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_slug_history: {
        Row: {
          created_at: string
          old_slug: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          old_slug: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          old_slug?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_slug_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          branding: Json
          business_name: string
          business_types: string[]
          city: string | null
          config_version: number
          contact_email: string | null
          contact_phone: string | null
          contact_phone_verified_at: string | null
          created_at: string
          display_id: number
          id: string
          is_demo: boolean
          is_prospect: boolean
          metadata: Json
          plan: Database["public"]["Enums"]["plan_tier"]
          prospect_lead_id: string | null
          restrictions: Json
          settings: Json
          signup_detail: string | null
          signup_source: string | null
          slug: string
          status: Database["public"]["Enums"]["tenant_status"]
          store_config: Json | null
          store_config_draft: Json | null
          store_config_rev: number
          store_config_sync_rev: number
          store_config_v2: Json | null
          store_config_v2_draft: Json | null
          trial_ends_at: string | null
          updated_at: string
          wholesale_on: boolean
        }
        Insert: {
          address?: string | null
          branding?: Json
          business_name: string
          business_types?: string[]
          city?: string | null
          config_version?: number
          contact_email?: string | null
          contact_phone?: string | null
          contact_phone_verified_at?: string | null
          created_at?: string
          display_id?: number
          id?: string
          is_demo?: boolean
          is_prospect?: boolean
          metadata?: Json
          plan?: Database["public"]["Enums"]["plan_tier"]
          prospect_lead_id?: string | null
          restrictions?: Json
          settings?: Json
          signup_detail?: string | null
          signup_source?: string | null
          slug: string
          status?: Database["public"]["Enums"]["tenant_status"]
          store_config?: Json | null
          store_config_draft?: Json | null
          store_config_rev?: number
          store_config_sync_rev?: number
          store_config_v2?: Json | null
          store_config_v2_draft?: Json | null
          trial_ends_at?: string | null
          updated_at?: string
          wholesale_on?: boolean
        }
        Update: {
          address?: string | null
          branding?: Json
          business_name?: string
          business_types?: string[]
          city?: string | null
          config_version?: number
          contact_email?: string | null
          contact_phone?: string | null
          contact_phone_verified_at?: string | null
          created_at?: string
          display_id?: number
          id?: string
          is_demo?: boolean
          is_prospect?: boolean
          metadata?: Json
          plan?: Database["public"]["Enums"]["plan_tier"]
          prospect_lead_id?: string | null
          restrictions?: Json
          settings?: Json
          signup_detail?: string | null
          signup_source?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["tenant_status"]
          store_config?: Json | null
          store_config_draft?: Json | null
          store_config_rev?: number
          store_config_sync_rev?: number
          store_config_v2?: Json | null
          store_config_v2_draft?: Json | null
          trial_ends_at?: string | null
          updated_at?: string
          wholesale_on?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tenants_prospect_lead_id_fkey"
            columns: ["prospect_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_tracking: {
        Row: {
          id: string
          last_updated_at: string
          month: number
          orders_charged: number
          orders_count: number
          team_members_count: number
          tenant_id: string
          year: number
        }
        Insert: {
          id?: string
          last_updated_at?: string
          month: number
          orders_charged?: number
          orders_count?: number
          team_members_count?: number
          tenant_id: string
          year: number
        }
        Update: {
          id?: string
          last_updated_at?: string
          month?: number
          orders_charged?: number
          orders_count?: number
          team_members_count?: number
          tenant_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "usage_tracking_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          created_at: string
          id: string
          is_granted: boolean
          permission: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_granted?: boolean
          permission: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_granted?: boolean
          permission?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          current_tenant_id: string | null
          display_name: string | null
          email: string
          id: string
          is_active: boolean | null
          last_login_at: string | null
          monthly_actions_count: number | null
          role: string | null
          total_actions_count: number | null
          updated_at: string | null
          weekly_actions_count: number | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          current_tenant_id?: string | null
          display_name?: string | null
          email: string
          id: string
          is_active?: boolean | null
          last_login_at?: string | null
          monthly_actions_count?: number | null
          role?: string | null
          total_actions_count?: number | null
          updated_at?: string | null
          weekly_actions_count?: number | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          current_tenant_id?: string | null
          display_name?: string | null
          email?: string
          id?: string
          is_active?: boolean | null
          last_login_at?: string | null
          monthly_actions_count?: number | null
          role?: string | null
          total_actions_count?: number | null
          updated_at?: string | null
          weekly_actions_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_current_tenant_id_fkey"
            columns: ["current_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet: {
        Row: {
          balance_iqd: number
          id: string
          tenant_id: string
          threshold_iqd: number
          total_charged_iqd: number
          total_topped_up_iqd: number
          updated_at: string
        }
        Insert: {
          balance_iqd?: number
          id?: string
          tenant_id: string
          threshold_iqd?: number
          total_charged_iqd?: number
          total_topped_up_iqd?: number
          updated_at?: string
        }
        Update: {
          balance_iqd?: number
          id?: string
          tenant_id?: string
          threshold_iqd?: number
          total_charged_iqd?: number
          total_topped_up_iqd?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_topup_checks: {
        Row: {
          alerted_at: string | null
          claimed_at: string | null
          claimed_by: string | null
          claimed_name: string | null
          request_id: string
          transfer_no: string | null
          transfer_no_at: string | null
          transfer_no_by: string | null
        }
        Insert: {
          alerted_at?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_name?: string | null
          request_id: string
          transfer_no?: string | null
          transfer_no_at?: string | null
          transfer_no_by?: string | null
        }
        Update: {
          alerted_at?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_name?: string | null
          request_id?: string
          transfer_no?: string | null
          transfer_no_at?: string | null
          transfer_no_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_topup_checks_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "wallet_topup_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_topup_notes: {
        Row: {
          admin_name: string
          admin_user_id: string | null
          body: string
          client_request_id: string
          created_at: string
          id: string
          request_id: string
        }
        Insert: {
          admin_name: string
          admin_user_id?: string | null
          body: string
          client_request_id: string
          created_at?: string
          id?: string
          request_id: string
        }
        Update: {
          admin_name?: string
          admin_user_id?: string | null
          body?: string
          client_request_id?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_topup_notes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "wallet_topup_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_topup_requests: {
        Row: {
          amount_iqd: number
          created_at: string
          credited_iqd: number | null
          decided_at: string | null
          decided_by: string | null
          file_sha256: string | null
          id: string
          method: string
          outcome: string | null
          receipt_no: number | null
          receipt_path: string
          receipt_sha256: string | null
          reject_reason: string | null
          requested_by: string
          tenant_id: string
        }
        Insert: {
          amount_iqd: number
          created_at?: string
          credited_iqd?: number | null
          decided_at?: string | null
          decided_by?: string | null
          file_sha256?: string | null
          id?: string
          method: string
          outcome?: string | null
          receipt_no?: number | null
          receipt_path: string
          receipt_sha256?: string | null
          reject_reason?: string | null
          requested_by?: string
          tenant_id: string
        }
        Update: {
          amount_iqd?: number
          created_at?: string
          credited_iqd?: number | null
          decided_at?: string | null
          decided_by?: string | null
          file_sha256?: string | null
          id?: string
          method?: string
          outcome?: string | null
          receipt_no?: number | null
          receipt_path?: string
          receipt_sha256?: string | null
          reject_reason?: string | null
          requested_by?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_topup_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          amount_iqd: number
          balance_after_iqd: number
          created_at: string
          created_by: string | null
          description: string | null
          gift_days: number | null
          gift_kind: string | null
          gift_until: string | null
          gift_worth_iqd: number | null
          id: string
          payment_method: string | null
          reference_id: string | null
          tenant_id: string
          type: string
        }
        Insert: {
          amount_iqd: number
          balance_after_iqd: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          gift_days?: number | null
          gift_kind?: string | null
          gift_until?: string | null
          gift_worth_iqd?: number | null
          id?: string
          payment_method?: string | null
          reference_id?: string | null
          tenant_id: string
          type: string
        }
        Update: {
          amount_iqd?: number
          balance_after_iqd?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          gift_days?: number | null
          gift_kind?: string | null
          gift_until?: string | null
          gift_worth_iqd?: number | null
          id?: string
          payment_method?: string | null
          reference_id?: string | null
          tenant_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      waseet_api_logs: {
        Row: {
          created_at: string
          duration_ms: number | null
          endpoint: string
          error_message: string | null
          http_status: number | null
          id: string
          method: string
          order_id: string | null
          request_data: Json | null
          response_data: Json | null
          success: boolean
          tenant_id: string | null
          triggered_by: string | null
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          endpoint: string
          error_message?: string | null
          http_status?: number | null
          id?: string
          method: string
          order_id?: string | null
          request_data?: Json | null
          response_data?: Json | null
          success?: boolean
          tenant_id?: string | null
          triggered_by?: string | null
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          endpoint?: string
          error_message?: string | null
          http_status?: number | null
          id?: string
          method?: string
          order_id?: string | null
          request_data?: Json | null
          response_data?: Json | null
          success?: boolean
          tenant_id?: string | null
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "waseet_api_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      waseet_city_mappings: {
        Row: {
          created_at: string
          governorate_code: string
          governorate_name_ar: string
          id: string
          is_active: boolean | null
          tenant_id: string | null
          updated_at: string
          waseet_city_id: number
          waseet_city_name: string
          waseet_default_region_id: number | null
          waseet_default_region_name: string | null
        }
        Insert: {
          created_at?: string
          governorate_code: string
          governorate_name_ar: string
          id?: string
          is_active?: boolean | null
          tenant_id?: string | null
          updated_at?: string
          waseet_city_id: number
          waseet_city_name: string
          waseet_default_region_id?: number | null
          waseet_default_region_name?: string | null
        }
        Update: {
          created_at?: string
          governorate_code?: string
          governorate_name_ar?: string
          id?: string
          is_active?: boolean | null
          tenant_id?: string | null
          updated_at?: string
          waseet_city_id?: number
          waseet_city_name?: string
          waseet_default_region_id?: number | null
          waseet_default_region_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "waseet_city_mappings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_custom_templates: {
        Row: {
          body: string
          category: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          in_use: boolean
          price_iqd: number
          purpose: string
          reason: string | null
          refunded_at: string | null
          requested_by: string | null
          sent_to_meta_at: string | null
          sent_to_meta_by: string | null
          status: string
          template_name: string
          tenant_id: string
        }
        Insert: {
          body: string
          category?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          in_use?: boolean
          price_iqd: number
          purpose: string
          reason?: string | null
          refunded_at?: string | null
          requested_by?: string | null
          sent_to_meta_at?: string | null
          sent_to_meta_by?: string | null
          status?: string
          template_name: string
          tenant_id: string
        }
        Update: {
          body?: string
          category?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          in_use?: boolean
          price_iqd?: number
          purpose?: string
          reason?: string | null
          refunded_at?: string | null
          requested_by?: string | null
          sent_to_meta_at?: string | null
          sent_to_meta_by?: string | null
          status?: string
          template_name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_custom_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_logs: {
        Row: {
          created_at: string | null
          direction: string
          id: string
          interakt_message_id: string | null
          order_id: string
          order_uuid: string | null
          payload: Json | null
          phone: string
          recipient_type: string | null
          status: string
          template_name: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string | null
          direction?: string
          id?: string
          interakt_message_id?: string | null
          order_id: string
          order_uuid?: string | null
          payload?: Json | null
          phone: string
          recipient_type?: string | null
          status?: string
          template_name: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string | null
          direction?: string
          id?: string
          interakt_message_id?: string | null
          order_id?: string
          order_uuid?: string | null
          payload?: Json | null
          phone?: string
          recipient_type?: string | null
          status?: string
          template_name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_message_charges: {
        Row: {
          category: string
          charged_iqd: number
          created_at: string
          interakt_message_id: string
          order_id: string | null
          paid_by: string
          template_name: string | null
          tenant_id: string
        }
        Insert: {
          category: string
          charged_iqd?: number
          created_at?: string
          interakt_message_id: string
          order_id?: string | null
          paid_by: string
          template_name?: string | null
          tenant_id: string
        }
        Update: {
          category?: string
          charged_iqd?: number
          created_at?: string
          interakt_message_id?: string
          order_id?: string | null
          paid_by?: string
          template_name?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_message_charges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_outreach_templates: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          message_template: string
          name: string
          stage: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          message_template: string
          name: string
          stage: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          message_template?: string
          name?: string
          stage?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_outreach_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_sender_pauses: {
        Row: {
          detail: Json
          paused_at: string
          paused_by: string | null
          reason: string
          resumed_at: string | null
          resumed_by: string | null
          tenant_id: string
        }
        Insert: {
          detail?: Json
          paused_at?: string
          paused_by?: string | null
          reason: string
          resumed_at?: string | null
          resumed_by?: string | null
          tenant_id: string
        }
        Update: {
          detail?: Json
          paused_at?: string
          paused_by?: string | null
          reason?: string
          resumed_at?: string | null
          resumed_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_sender_pauses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_asks: {
        Row: {
          at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          lines: Json
          move_id: string | null
          note: string | null
          shop_id: string
          status: string
          tenant_id: string
        }
        Insert: {
          at?: string
          decided_at?: string | null
          decided_by?: string | null
          id: string
          lines: Json
          move_id?: string | null
          note?: string | null
          shop_id: string
          status?: string
          tenant_id: string
        }
        Update: {
          at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          lines?: Json
          move_id?: string | null
          note?: string | null
          shop_id?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_asks_move_id_fkey"
            columns: ["move_id"]
            isOneToOne: false
            referencedRelation: "wholesale_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_asks_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "wholesale_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_asks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_bill_lines: {
        Row: {
          bill_id: string
          id: number
          landed: number
          made: boolean
          name: string
          product_id: string | null
          qty: number
          tenant_id: string
          unit: number
          variant_id: string | null
        }
        Insert: {
          bill_id: string
          id?: never
          landed: number
          made?: boolean
          name: string
          product_id?: string | null
          qty: number
          tenant_id: string
          unit: number
          variant_id?: string | null
        }
        Update: {
          bill_id?: string
          id?: never
          landed?: number
          made?: boolean
          name?: string
          product_id?: string | null
          qty?: number
          tenant_id?: string
          unit?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_bill_lines_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "wholesale_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_bill_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_bill_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_bill_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_bill_pays: {
        Row: {
          amount: number
          at: string
          bill_id: string
          created_by: string | null
          day: string
          dinars: number
          id: string
          seq: number
          tenant_id: string
          voided_at: string | null
        }
        Insert: {
          amount: number
          at?: string
          bill_id: string
          created_by?: string | null
          day: string
          dinars: number
          id: string
          seq?: number
          tenant_id: string
          voided_at?: string | null
        }
        Update: {
          amount?: number
          at?: string
          bill_id?: string
          created_by?: string | null
          day?: string
          dinars?: number
          id?: string
          seq?: number
          tenant_id?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_bill_pays_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "wholesale_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_bill_pays_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_bills: {
        Row: {
          at: string
          costs: Json
          created_by: string | null
          currency: string
          customs: number
          day: string
          due_on: string | null
          id: string
          note: string | null
          rate: number | null
          replaced_by: string | null
          rev: number
          seq: number
          shipping: number
          spread: string
          supplier_id: string
          tenant_id: string
          total: number
          voided_at: string | null
          work: number
        }
        Insert: {
          at?: string
          costs?: Json
          created_by?: string | null
          currency: string
          customs?: number
          day: string
          due_on?: string | null
          id: string
          note?: string | null
          rate?: number | null
          replaced_by?: string | null
          rev?: number
          seq?: number
          shipping?: number
          spread?: string
          supplier_id: string
          tenant_id: string
          total: number
          voided_at?: string | null
          work?: number
        }
        Update: {
          at?: string
          costs?: Json
          created_by?: string | null
          currency?: string
          customs?: number
          day?: string
          due_on?: string | null
          id?: string
          note?: string | null
          rate?: number | null
          replaced_by?: string | null
          rev?: number
          seq?: number
          shipping?: number
          spread?: string
          supplier_id?: string
          tenant_id?: string
          total?: number
          voided_at?: string | null
          work?: number
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_bills_replaced_by_fkey"
            columns: ["replaced_by"]
            isOneToOne: false
            referencedRelation: "wholesale_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_bills_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "wholesale_suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_bills_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_fresh: {
        Row: {
          at: string
          created_by: string | null
          goods: Json
          id: string
          taken_back_at: string | null
          tenant_id: string
        }
        Insert: {
          at?: string
          created_by?: string | null
          goods: Json
          id: string
          taken_back_at?: string | null
          tenant_id: string
        }
        Update: {
          at?: string
          created_by?: string | null
          goods?: Json
          id?: string
          taken_back_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_fresh_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_fresh_shops: {
        Row: {
          fresh_id: string
          sent_on: string | null
          shop_id: string
        }
        Insert: {
          fresh_id: string
          sent_on?: string | null
          shop_id: string
        }
        Update: {
          fresh_id?: string
          sent_on?: string | null
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_fresh_shops_fresh_id_fkey"
            columns: ["fresh_id"]
            isOneToOne: false
            referencedRelation: "wholesale_fresh"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_fresh_shops_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "wholesale_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_goal_shops: {
        Row: {
          amount: number
          goal_id: string
          sent_on: string | null
          shop_id: string
        }
        Insert: {
          amount: number
          goal_id: string
          sent_on?: string | null
          shop_id: string
        }
        Update: {
          amount?: number
          goal_id?: string
          sent_on?: string | null
          shop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_goal_shops_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "wholesale_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_goal_shops_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "wholesale_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_goals: {
        Row: {
          amount: number
          at: string
          by_on: string
          closed_at: string | null
          created_by: string | null
          id: string
          seq: number
          tenant_id: string
        }
        Insert: {
          amount: number
          at?: string
          by_on: string
          closed_at?: string | null
          created_by?: string | null
          id: string
          seq?: number
          tenant_id: string
        }
        Update: {
          amount?: number
          at?: string
          by_on?: string
          closed_at?: string | null
          created_by?: string | null
          id?: string
          seq?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_goals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_lines: {
        Row: {
          cost: number | null
          id: number
          item_ref: string | null
          keep: string | null
          keep_seq: number | null
          move_id: string
          name: string
          off: number
          price: number
          product_id: string | null
          qty: number
          source_id: string | null
          tenant_id: string
          variant_id: string | null
        }
        Insert: {
          cost?: number | null
          id?: never
          item_ref?: string | null
          keep?: string | null
          keep_seq?: number | null
          move_id: string
          name: string
          off?: number
          price: number
          product_id?: string | null
          qty: number
          source_id?: string | null
          tenant_id: string
          variant_id?: string | null
        }
        Update: {
          cost?: number | null
          id?: never
          item_ref?: string | null
          keep?: string | null
          keep_seq?: number | null
          move_id?: string
          name?: string
          off?: number
          price?: number
          product_id?: string | null
          qty?: number
          source_id?: string | null
          tenant_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_lines_move_id_fkey"
            columns: ["move_id"]
            isOneToOne: false
            referencedRelation: "wholesale_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_lines_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "wholesale_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_moves: {
        Row: {
          amount: number
          at: string
          carrier: string | null
          cartons: number | null
          count_id: string | null
          created_by: string | null
          day: string
          due_on: string | null
          hidden: boolean
          id: string
          kind: string
          list_no: number | null
          method: string | null
          moved_from: string | null
          moved_to: string | null
          note: string | null
          off: number
          paid_with: string | null
          promise_amount: number | null
          promise_on: string | null
          rev: number
          seq: number
          shop_id: string
          stage: string | null
          tenant_id: string
          updated_at: string
          voided_at: string | null
          voided_by: string | null
          was_amount: number | null
        }
        Insert: {
          amount: number
          at?: string
          carrier?: string | null
          cartons?: number | null
          count_id?: string | null
          created_by?: string | null
          day: string
          due_on?: string | null
          hidden?: boolean
          id: string
          kind: string
          list_no?: number | null
          method?: string | null
          moved_from?: string | null
          moved_to?: string | null
          note?: string | null
          off?: number
          paid_with?: string | null
          promise_amount?: number | null
          promise_on?: string | null
          rev?: number
          seq?: number
          shop_id: string
          stage?: string | null
          tenant_id: string
          updated_at?: string
          voided_at?: string | null
          voided_by?: string | null
          was_amount?: number | null
        }
        Update: {
          amount?: number
          at?: string
          carrier?: string | null
          cartons?: number | null
          count_id?: string | null
          created_by?: string | null
          day?: string
          due_on?: string | null
          hidden?: boolean
          id?: string
          kind?: string
          list_no?: number | null
          method?: string | null
          moved_from?: string | null
          moved_to?: string | null
          note?: string | null
          off?: number
          paid_with?: string | null
          promise_amount?: number | null
          promise_on?: string | null
          rev?: number
          seq?: number
          shop_id?: string
          stage?: string | null
          tenant_id?: string
          updated_at?: string
          voided_at?: string | null
          voided_by?: string | null
          was_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_moves_moved_from_fkey"
            columns: ["moved_from"]
            isOneToOne: false
            referencedRelation: "wholesale_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_moves_moved_to_fkey"
            columns: ["moved_to"]
            isOneToOne: false
            referencedRelation: "wholesale_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_moves_paid_with_fkey"
            columns: ["paid_with"]
            isOneToOne: false
            referencedRelation: "wholesale_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_moves_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "wholesale_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_moves_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_plans: {
        Row: {
          agreed_at: string | null
          agreed_by: string | null
          at: string
          closed_at: string | null
          created_by: string | null
          first_on: string
          id: string
          seq: number
          shop_id: string
          step: number
          tenant_id: string
          total: number
        }
        Insert: {
          agreed_at?: string | null
          agreed_by?: string | null
          at?: string
          closed_at?: string | null
          created_by?: string | null
          first_on: string
          id: string
          seq?: number
          shop_id: string
          step: number
          tenant_id: string
          total: number
        }
        Update: {
          agreed_at?: string | null
          agreed_by?: string | null
          at?: string
          closed_at?: string | null
          created_by?: string | null
          first_on?: string
          id?: string
          seq?: number
          shop_id?: string
          step?: number
          tenant_id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_plans_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "wholesale_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_prices: {
        Row: {
          at_rate: number | null
          id: number
          keep_online: number
          price: number | null
          product_id: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
          variant_id: string | null
        }
        Insert: {
          at_rate?: number | null
          id?: never
          keep_online?: number
          price?: number | null
          product_id: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          variant_id?: string | null
        }
        Update: {
          at_rate?: number | null
          id?: never
          keep_online?: number
          price?: number | null
          product_id?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_prices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_prices_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_rates: {
        Row: {
          at: string
          before: Json
          costs: Json
          created_by: string | null
          id: string
          rate: number
          seq: number
          tenant_id: string
          undone_at: string | null
        }
        Insert: {
          at?: string
          before: Json
          costs?: Json
          created_by?: string | null
          id: string
          rate: number
          seq?: number
          tenant_id: string
          undone_at?: string | null
        }
        Update: {
          at?: string
          before?: Json
          costs?: Json
          created_by?: string | null
          id?: string
          rate?: number
          seq?: number
          tenant_id?: string
          undone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_rates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_settings: {
        Row: {
          big_off: number
          bulk_dozens: number
          bulk_off: number
          cash_amount: number | null
          cash_daily: number
          cash_day: string | null
          cash_seq: number | null
          last_list_no: number
          percent_rate: number | null
          price_percent: number
          price_rate: number | null
          shut_at: string | null
          shut_until: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
          usd_at: string | null
          usd_costs: boolean
          usd_follow: boolean
          usd_rate: number | null
        }
        Insert: {
          big_off?: number
          bulk_dozens?: number
          bulk_off?: number
          cash_amount?: number | null
          cash_daily?: number
          cash_day?: string | null
          cash_seq?: number | null
          last_list_no?: number
          percent_rate?: number | null
          price_percent?: number
          price_rate?: number | null
          shut_at?: string | null
          shut_until?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          usd_at?: string | null
          usd_costs?: boolean
          usd_follow?: boolean
          usd_rate?: number | null
        }
        Update: {
          big_off?: number
          bulk_dozens?: number
          bulk_off?: number
          cash_amount?: number | null
          cash_daily?: number
          cash_day?: string | null
          cash_seq?: number | null
          last_list_no?: number
          percent_rate?: number | null
          price_percent?: number
          price_rate?: number | null
          shut_at?: string | null
          shut_until?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          usd_at?: string | null
          usd_costs?: boolean
          usd_follow?: boolean
          usd_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_shop_prices: {
        Row: {
          id: number
          price: number | null
          product_id: string
          seq: number
          set_by: string | null
          shop_id: string
          tenant_id: string
          variant_id: string | null
        }
        Insert: {
          id?: never
          price?: number | null
          product_id: string
          seq?: number
          set_by?: string | null
          shop_id: string
          tenant_id: string
          variant_id?: string | null
        }
        Update: {
          id?: never
          price?: number | null
          product_id?: string
          seq?: number
          set_by?: string | null
          shop_id?: string
          tenant_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_shop_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_shop_prices_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "wholesale_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_shop_prices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wholesale_shop_prices_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_shops: {
        Row: {
          archived_at: string | null
          area: string | null
          city: string | null
          contact: string | null
          created_at: string
          created_by: string | null
          debt_limit: number
          differs_at: string | null
          greeted_on: string | null
          id: string
          level: string
          link_closed_at: string | null
          link_code: string | null
          link_seen_at: string | null
          link_sent_on: string | null
          name: string
          phone: string | null
          promise_amount: number | null
          promise_on: string | null
          reminded_on: string | null
          settled_balance: number | null
          settled_by: string | null
          settled_on: string | null
          settled_seq: number | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          area?: string | null
          city?: string | null
          contact?: string | null
          created_at?: string
          created_by?: string | null
          debt_limit?: number
          differs_at?: string | null
          greeted_on?: string | null
          id: string
          level?: string
          link_closed_at?: string | null
          link_code?: string | null
          link_seen_at?: string | null
          link_sent_on?: string | null
          name: string
          phone?: string | null
          promise_amount?: number | null
          promise_on?: string | null
          reminded_on?: string | null
          settled_balance?: number | null
          settled_by?: string | null
          settled_on?: string | null
          settled_seq?: number | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          area?: string | null
          city?: string | null
          contact?: string | null
          created_at?: string
          created_by?: string | null
          debt_limit?: number
          differs_at?: string | null
          greeted_on?: string | null
          id?: string
          level?: string
          link_closed_at?: string | null
          link_code?: string | null
          link_seen_at?: string | null
          link_sent_on?: string | null
          name?: string
          phone?: string | null
          promise_amount?: number | null
          promise_on?: string | null
          reminded_on?: string | null
          settled_balance?: number | null
          settled_by?: string | null
          settled_on?: string | null
          settled_seq?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_shops_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wholesale_suppliers: {
        Row: {
          created_at: string
          id: string
          name: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wholesale_suppliers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      win_back_messages: {
        Row: {
          action: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customer_phone: string
          id: string
          tenant_id: string
        }
        Insert: {
          action: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_phone: string
          id?: string
          tenant_id: string
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_phone?: string
          id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "win_back_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      win_back_wording: {
        Row: {
          message: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          message: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          message?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "win_back_wording_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      customer_aggregates: {
        Row: {
          customer_phone: string | null
          first_order_date: string | null
          last_order_date: string | null
          last_order_id: string | null
          last_order_status: string | null
          latest_address_details: string | null
          latest_city: string | null
          latest_governorate: string | null
          latest_name: string | null
          latest_secondary_phone: string | null
          tenant_id: string | null
          total_items: number | null
          total_orders: number | null
          total_spent: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_customer_aggregates: {
        Row: {
          customer_phone: string | null
          first_order_date: string | null
          last_order_date: string | null
          last_order_id: string | null
          last_order_status: string | null
          latest_address_details: string | null
          latest_city: string | null
          latest_governorate: string | null
          latest_name: string | null
          latest_secondary_phone: string | null
          tenant_id: string | null
          total_items: number | null
          total_orders: number | null
          total_spent: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_order_confirmations_by_agent: {
        Row: {
          agent: string | null
          day: string | null
          orders_confirmed: number | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_order_time_to_confirm: {
        Row: {
          confirmed_at: string | null
          created_at: string | null
          hours_to_confirm: number | null
          order_id: string | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_orders_with_risk: {
        Row: {
          abandoned_cart_at: string | null
          abandoned_cart_order_id: string | null
          abandoned_cart_outcome: string | null
          abandoned_cart_resolved_at: string | null
          abandoned_cart_resolved_by_name: string | null
          address_details: string | null
          address_issues: string[] | null
          address_status: string | null
          assigned_at: string | null
          assigned_to: string | null
          attention_reasons: string[] | null
          cancelled_at: string | null
          city: string | null
          completed_at: string | null
          contact_count: number | null
          created_at: string | null
          customer_name: string | null
          deleted_at: string | null
          delivered_at: string | null
          delivered_source: string | null
          delivery_company: string | null
          delivery_fee: number | null
          delivery_note: string | null
          delivery_order_id: string | null
          delivery_slot: string | null
          discount_amount: number | null
          governorate_code: string | null
          id: string | null
          internal_notes: string | null
          is_archived: boolean | null
          is_gift: boolean | null
          is_pinned: boolean | null
          is_replacement: boolean | null
          is_return: boolean | null
          is_reviewed: boolean | null
          is_shop_order: boolean | null
          is_test: boolean | null
          is_verified_customer: boolean | null
          items: Json | null
          last_batch_id: string | null
          last_contacted_at: string | null
          last_status_changed_by_avatar: string | null
          last_status_changed_by_name: string | null
          needs_attention: boolean | null
          net_profit: number | null
          notes: string | null
          order_id: string | null
          original_created_at: string | null
          original_order_id: string | null
          payment_status: string | null
          phone: string | null
          price: number | null
          print_count: number | null
          printed_at: string | null
          priority: string | null
          product_cost: number | null
          reason_id: string | null
          refund_status: Database["public"]["Enums"]["refund_status"] | null
          refunded_at: string | null
          rejection_reason: string | null
          risk_data: Json | null
          risk_metadata: Json | null
          scheduled_date: string | null
          secondary_phone: string | null
          sequence_number: number | null
          source: string | null
          status: string | null
          tag_color: string | null
          tenant_id: string | null
          updated_at: string | null
          validated_governorate_code: string | null
          version: number | null
          waseet_company_price: number | null
          waseet_invoice_id: string | null
          waseet_merchant_price: number | null
          waseet_qr_id: string | null
          waseet_qr_link: string | null
          waseet_status_id: number | null
          waseet_status_text: string | null
          waseet_submitted_at: string | null
          whatsapp_link: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_reason_id_fkey"
            columns: ["reason_id"]
            isOneToOne: false
            referencedRelation: "order_reasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_shipping_export_outcomes: {
        Row: {
          attempts: number | null
          company: string | null
          day: string | null
          failed: number | null
          failed_producing_file: number | null
          failed_recording_batch: number | null
          orders_exported: number | null
          succeeded: number | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shipping_export_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_whatsapp_delivery_rate: {
        Row: {
          day: string | null
          delivered: number | null
          failed: number | null
          last_receipt_at: string | null
          read: number | null
          sent: number | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_whatsapp_message_outcomes: {
        Row: {
          delivered_at: string | null
          failed_at: string | null
          message_id: string | null
          order_id: string | null
          order_uuid: string | null
          read_at: string | null
          sent_at: string | null
          template_name: string | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      adjust_customer_points: {
        Args: {
          _delta: number
          _order_id?: string
          _phone: string
          _reason: string
          _tenant_id: string
        }
        Returns: number
      }
      admin_custom_whatsapp_template_step: {
        Args: {
          p_admin_id: string
          p_category?: string
          p_id: string
          p_reason?: string
          p_refund?: boolean
          p_step: string
        }
        Returns: Json
      }
      admin_gift_desk: {
        Args: { _display_id?: number; _limit?: number }
        Returns: Json
      }
      admin_given_away_months: { Args: { _now?: string }; Returns: Json }
      admin_money_in_day: { Args: { _day?: string }; Returns: Json }
      admin_shops_needing_money: { Args: { _now?: string }; Returns: Json }
      admin_signup_start_mark: {
        Args: { _admin_user_id: string; _id: string; _mark: string }
        Returns: Json
      }
      admin_signup_starts: { Args: never; Returns: Json }
      admin_topup_add_note: {
        Args: {
          _admin_id: string
          _admin_name: string
          _body: string
          _client_request_id: string
          _request_id: string
        }
        Returns: Json
      }
      admin_topup_claim: {
        Args: {
          _admin_id: string
          _admin_name: string
          _request_id: string
          _take_over?: boolean
        }
        Returns: Json
      }
      admin_topup_queue: { Args: never; Returns: Json }
      admin_topup_set_transfer_no: {
        Args: { _admin_id: string; _request_id: string; _transfer_no: string }
        Returns: Json
      }
      admin_topup_wallet: {
        Args: {
          _amount: number
          _created_by?: string
          _description?: string
          _payment_method?: string
          _tenant_id: string
        }
        Returns: Json
      }
      admin_whatsapp_pause: {
        Args: { p_admin_id: string; p_pause: boolean; p_tenant_id: string }
        Returns: Json
      }
      admin_whatsapp_report: { Args: { p_month: string }; Returns: Json }
      ads_live_products: {
        Args: { p_tenant_id: string }
        Returns: {
          ad_ids: string[]
          closed: boolean
          free: number
          product_id: string
        }[]
      }
      ads_low_stock: {
        Args: { p_tenant_id: string }
        Returns: {
          ad_ids: string[]
          closed: boolean
          coming: number
          coming_on: string
          days_left: number
          image_url: string
          name: string
          pieces: number
          product_id: string
          sell_unit: string
          unit_step: number
        }[]
      }
      ads_low_stock_rows: {
        Args: { p_days?: number; p_tenant_id: string }
        Returns: {
          ad_ids: string[]
          closed: boolean
          coming: number
          coming_on: string
          days_left: number
          image_url: string
          name: string
          pieces: number
          product_id: string
          sell_unit: string
          unit_step: number
        }[]
      }
      aggregate_experiment_stats: {
        Args: { p_experiment_id: string; p_tenant_id: string }
        Returns: {
          add_to_cart: number
          arm_id: string
          checkout_start: number
          orders: number
          revenue_iqd: number
          visitors: number
        }[]
      }
      alert_ads_low_stock: { Args: never; Returns: number }
      alert_delivery_problems: { Args: { p_now?: string }; Returns: Json }
      apply_store_config_v2_patch: {
        Args: {
          p_is_draft: boolean
          p_path: string[]
          p_tenant_id: string
          p_value: Json
        }
        Returns: number
      }
      auth_claim_unproven_account: {
        Args: { p_session_id: string; p_user_id: string }
        Returns: boolean
      }
      auth_close_unproven_account: {
        Args: { p_new_address: boolean; p_user_id: string }
        Returns: boolean
      }
      auth_invite_link_is_fresh: { Args: { p_token_hash: string }; Returns: boolean }
      auth_mailbox_proven: { Args: { p_user_id: string }; Returns: boolean }
      auth_open_unproven_account: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      auth_prove_email_by_link: { Args: { p_token: string }; Returns: Json }
      basket_link_opened: {
        Args: { p_code: string; p_tenant_id: string }
        Returns: undefined
      }
      book_slot: {
        Args: {
          _booking: Json
          _buffer_minutes: number
          _ends_at: string
          _staff_ids: string[]
          _starts_at: string
          _tenant_id: string
        }
        Returns: Json
      }
      calculate_customer_trust: {
        Args: { target_phone: string }
        Returns: undefined
      }
      calculate_lead_score: { Args: { p_lead_id: string }; Returns: number }
      capi_token_status: {
        Args: { p_tenant_id: string }
        Returns: {
          last4: string
          network: string
          saved: boolean
          updated_at: string
        }[]
      }
      capture_abandoned_cart: {
        Args: {
          _consent_text_version?: string
          _governorate?: string
          _items: Json
          _locale?: string
          _phone: string
          _reopen_after_seconds: number
          _subtotal_iqd: number
          _tenant_id: string
        }
        Returns: boolean
      }
      capture_storefront_cart: {
        Args: {
          _address?: string
          _city?: string
          _consent_text_version?: string
          _customer_name?: string
          _delivery_fee_iqd?: number
          _discount_iqd?: number
          _governorate?: string
          _items: Json
          _locale?: string
          _phone: string
          _reopen_after_seconds: number
          _subtotal_iqd: number
          _tenant_id: string
          _visitor_key?: string
        }
        Returns: boolean
      }
      change_plan: {
        Args: {
          p_apply?: boolean
          p_plan: Database["public"]["Enums"]["plan_tier"]
          p_tenant_id: string
        }
        Returns: Json
      }
      change_price_list_link: {
        Args: { p_kind: string; p_tenant_id: string }
        Returns: string
      }
      change_store_look: {
        Args: {
          p_draft: Json
          p_expected_sync_rev: number
          p_keep_earlier?: boolean
          p_live: Json
          p_old_label?: string
          p_tenant_id: string
        }
        Returns: number
      }
      charge_wallet_atomic: {
        Args: {
          _amount: number
          _description?: string
          _order_id?: string
          _tenant_id: string
        }
        Returns: Json
      }
      chat_add_members: {
        Args: { p_conversation_id: string; p_user_ids: string[] }
        Returns: undefined
      }
      chat_archive_conversation: {
        Args: { p_archived?: boolean; p_conversation_id: string }
        Returns: undefined
      }
      chat_assign_order: {
        Args: { p_order_id: string; p_user_id: string }
        Returns: undefined
      }
      chat_auto_archive_threads: { Args: { p_limit?: number }; Returns: number }
      chat_auto_resolve_threads: { Args: { p_limit?: number }; Returns: number }
      chat_create_channel: {
        Args: {
          p_icon?: string
          p_is_private: boolean
          p_name: string
          p_topic: string
        }
        Returns: string
      }
      chat_create_group: {
        Args: { p_name: string; p_user_ids: string[] }
        Returns: string
      }
      chat_delete_conversation: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      chat_find_or_create_dm: {
        Args: { p_other_user_id: string }
        Returns: string
      }
      chat_find_or_create_order_conversation: {
        Args: { p_order_id: string }
        Returns: string
      }
      chat_is_conversation_admin: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      chat_is_member: { Args: { p_conversation_id: string }; Returns: boolean }
      chat_leave_conversation: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      chat_mark_all_read: { Args: never; Returns: undefined }
      chat_mark_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      chat_post_order_event: {
        Args: { p_event: Json; p_order_id: string }
        Returns: undefined
      }
      chat_remove_member: {
        Args: { p_conversation_id: string; p_user_id: string }
        Returns: undefined
      }
      chat_rename_conversation: {
        Args: { p_conversation_id: string; p_name: string; p_topic?: string }
        Returns: undefined
      }
      chat_search_messages: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          body: string
          conversation_id: string
          conversation_kind: string
          conversation_name: string
          created_at: string
          message_id: string
          sender_id: string
          snippet: string
        }[]
      }
      chat_send_message: {
        Args: {
          p_attachments?: Json
          p_body: string
          p_client_msg_id?: string
          p_conversation_id: string
          p_mentions?: string[]
          p_references?: Json
          p_reply_to_id?: string
        }
        Returns: {
          body: string
          client_msg_id: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_system: boolean
          reply_to_id: string | null
          sender_id: string | null
          system_event: Json | null
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "chat_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      chat_set_conversation_icon: {
        Args: { p_conversation_id: string; p_icon: string }
        Returns: undefined
      }
      chat_set_conversation_resolved: {
        Args: { p_conversation_id: string; p_resolved: boolean }
        Returns: undefined
      }
      chat_thread_lifecycle_policy: {
        Args: { p_tenant_id: string }
        Returns: Json
      }
      chat_topic_conv_id: { Args: { p_topic: string }; Returns: string }
      chat_topic_conversation: {
        Args: { p_conversation_id: string }
        Returns: string
      }
      chat_topic_user: { Args: { p_user_id: string }; Returns: string }
      chat_unread_counts: {
        Args: never
        Returns: {
          conversation_id: string
          unread: number
        }[]
      }
      check_notification_pipeline: { Args: never; Returns: string }
      check_order_sla: {
        Args: {
          p_hours?: number
          p_quiet_hours?: number
          p_window_hours?: number
        }
        Returns: number
      }
      clear_notification_feed: { Args: never; Returns: undefined }
      close_unopened_qi_payment: {
        Args: { _id: string; _outcome: string }
        Returns: Json
      }
      cod_risk_signals: {
        Args: { _address: string; _phone: string; _tenant_id: string }
        Returns: Json
      }
      compute_lead_predictions: {
        Args: {
          p_avg_order_count?: number
          p_avg_view_count: number
          p_industry_id: string
        }
        Returns: {
          daily_orders: number
          monthly_revenue: number
        }[]
      }
      compute_lead_tier: {
        Args: { p_follower_count: number }
        Returns: Database["public"]["Enums"]["lead_tier"]
      }
      confirm_helper_add_line: {
        Args: {
          _offer_id: string
          _order_id: string
          _source: string
          _version: number
        }
        Returns: Json
      }
      confirm_helper_note: {
        Args: {
          _event: string
          _offer_id: string
          _order_id: string
          _source: string
        }
        Returns: undefined
      }
      consume_rate_limit: {
        Args: { _key: string; _limit: number; _window_seconds: number }
        Returns: {
          allowed: boolean
          remaining: number
          reset_at: string
        }[]
      }
      copied_pieces: {
        Args: { p_tenant_id: string }
        Returns: {
          last_at: string
          order_id: string
          order_number: string
          phones: number
          product_id: string
          serial: string
          sold_at: string
          times: number
        }[]
      }
      cost_rises: {
        Args: { p_tenant_id: string }
        Returns: {
          new_cost: number
          old_cost: number
          price: number
          product_id: string
          since: string
          website_price: number
        }[]
      }
      count_piece_check: {
        Args: {
          _address: string
          _code: string
          _tenant_id: string
          _visitor: string
        }
        Returns: undefined
      }
      count_price_list_open: {
        Args: { _code: string; _tenant_id: string }
        Returns: undefined
      }
      count_price_list_order: {
        Args: {
          _code: string
          _order_id: string
          _tenant_id: string
        }
        Returns: undefined
      }
      coupon_usage_counts: {
        Args: { p_tenant_id: string }
        Returns: {
          code_lower: string
          used: number
        }[]
      }
      create_demo_store: {
        Args: { _owner_email: string; _owner_id: string; _storefront: Json }
        Returns: Json
      }
      create_order_atomic: {
        Args: { _order_data: Json; _tenant_id?: string }
        Returns: Json
      }
      create_order_with_credit: {
        Args: { _order_data: Json; _tenant_id: string }
        Returns: Json
      }
      create_storefront_order: {
        Args: {
          _duplicate_window_minutes: number
          _order_data: Json
          _paid_product_ids: string[]
          _tenant_id: string
        }
        Returns: Json
      }
      create_storefront_order_with_credit: {
        Args: {
          _duplicate_window_minutes: number
          _order_data: Json
          _paid_product_ids: string[]
          _tenant_id: string
        }
        Returns: Json
      }
      custom_whatsapp_template_price: {
        Args: { _tenant_id: string }
        Returns: number
      }
      custom_whatsapp_template_problem: {
        Args: { _body: string; _purpose: string }
        Returns: string
      }
      custom_whatsapp_templates: {
        Args: { p_tenant_id: string }
        Returns: Json
      }
      customer_credit_book: { Args: { p_tenant_id: string }; Returns: Json }
      customer_credit_by_link: {
        Args: { _code: string; _phone: string; _tenant_id: string }
        Returns: {
          last_day: string
          left_iqd: number
          same_phone: boolean
        }[]
      }
      customer_credit_card: {
        Args: { p_phone: string; p_tenant_id: string }
        Returns: Json
      }
      customer_credit_left: {
        Args: { _phone: string; _tenant_id: string }
        Returns: number
      }
      decide_wallet_topup_request: {
        Args: {
          _admin_id: string
          _amount?: number
          _approve: boolean
          _file_sha256?: string
          _may_add_more?: boolean
          _override_reason?: string
          _reason?: string
          _request_id: string
        }
        Returns: Json
      }
      demo_store_quiet_guide: {
        Args: { _owner_id: string; _tenant_id: string }
        Returns: undefined
      }
      drop_visit_carts: {
        Args: {
          _keep_phone: string
          _tenant_id: string
          _visitor_key: string
        }
        Returns: number
      }
      generate_seed_orders: { Args: never; Returns: undefined }
      get_current_tenant_id: { Args: never; Returns: string }
      get_abandoned_cart_recovery: {
        Args: { _days?: number; _tenant_id: string }
        Returns: Json
      }
      get_customer_dashboard_stats: {
        Args: never
        Returns: {
          avg_trust_score: number
          first_delivery_pending_count: number
          new_this_month: number
          repeat_customer_count: number
          risk_blocked: number
          risk_caution: number
          risk_clean: number
          risk_high: number
          top_governorate: string
          top_governorate_count: number
          total_customers: number
          total_revenue: number
          val_good: number
          val_newcomer: number
          val_vip: number
          vips_quiet_count: number
        }[]
      }
      get_customer_order_counts: {
        Args: { _phones: string[]; _tenant_id: string }
        Returns: {
          normalized_phone: string
          order_count: number
        }[]
      }
      get_customer_percentile: {
        Args: { target_city?: string; target_phone: string }
        Returns: {
          city_name: string
          percentile: number
          total_in_group: number
        }[]
      }
      get_customer_order_history: {
        Args: { p_phone: string }
        Returns: {
          address_details: string
          city: string
          created_at: string
          customer_name: string
          delivery_fee: number
          discount_amount: number
          governorate_code: string
          id: string
          is_return: boolean
          items: Json
          notes: string
          order_id: string
          payment_status: string
          price: number
          secondary_phone: string
          status: string
        }[]
      }
      get_customer_reliability: {
        Args: { p_phone: string }
        Returns: {
          cancelled_count: number
          completed_count: number
          customer_phone: string
          is_blacklisted: boolean
          moderate_count: number
          no_response_count: number
          recent_moderate_count: number
          recent_severe_count: number
          refund_count: number
          rejected_count: number
          returned_count: number
          risk_level: string
          severe_count: number
          total_orders: number
          total_spent: number
          value_tier: string
        }[]
      }
      get_customer_score_audit_log: {
        Args: { log_limit?: number; log_offset?: number; target_phone: string }
        Returns: {
          edited_at: string
          edited_by: string
          edited_reason: string
          event_date: string
          event_type: string
          id: string
          order_id: string
          original_reason: string
          reason: string
          score_after: number
          score_before: number
          score_change: number
          source: string
          total_count: number
        }[]
      }
      get_customer_trust_history: {
        Args: { months?: number; target_phone: string }
        Returns: {
          avg_score: number
          event_count: number
          month: string
        }[]
      }
      day_brief_facts: {
        Args: { p_now?: string; p_tenant_id: string }
        Returns: Json
      }
      get_day_brief: { Args: { p_tenant_id: string }; Returns: Json }
      mark_day_brief_seen: { Args: { p_tenant_id: string }; Returns: undefined }
      get_dashboard_metrics:
        | { Args: { p_range?: string }; Returns: Json }
        | { Args: { p_range: string; p_tenant_id: string }; Returns: Json }
      get_cash_on_the_road: { Args: { _tenant_id: string }; Returns: Json }
      get_finance_summary: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: Json
      }
      get_dashboard_monthly_sales: {
        Args: { p_months?: number; p_tenant_id: string }
        Returns: Json
      }
      get_order_activity: { Args: { p_order_id: string }; Returns: Json }
      get_order_duplicate_flags: {
        Args: { _order_ids: string[]; _tenant_id: string }
        Returns: {
          has_duplicates: boolean
          order_id: string
          previous_order: Json
        }[]
      }
      fermi_caught: {
        Args: { p_from: string; p_tenant_id: string }
        Returns: {
          at: string
          customer_name: string
          id: string
          kind: string
          order_id: string
          total: number
        }[]
      }
      finance_order_costs: {
        Args: { p_from?: string; p_tenant_id: string }
        Returns: {
          item_unit_costs: number[]
          order_id: string
        }[]
      }
      get_orders_aggregates: {
        Args: {
          _city?: string
          _date_from?: string
          _date_to?: string
          _is_return?: boolean
          _order_type?: string
          _payment_status?: string
          _priority?: string
          _product?: string
          _tenant_id: string
        }
        Returns: Json
      }
      get_paginated_customers: {
        Args: {
          city_filter?: string
          first_delivery_pending?: boolean
          first_order_within_days?: number
          last_order_before_days?: number
          last_order_within_days?: number
          max_ltv?: number
          max_trust_score?: number
          min_ltv?: number
          min_trust_score?: number
          page_limit?: number
          page_offset?: number
          risk_filter?: string
          search_query?: string
          sort_by?: string
          sort_desc?: boolean
          status_filter?: string
          tag_id_filter?: string
          trust_tier_filter?: string
          value_filter?: string
        }
        Returns: {
          address_details: string
          calculated_status: string
          cancelled_count: number
          city: string
          community_avg_rating: number
          completed_count: number
          delivery_success_rate: number
          first_order_date: string
          governorate: string
          is_blacklisted: boolean
          last_order_date: string
          last_order_id: string
          last_order_status: string
          moderate_count: number
          name: string
          no_response_count: number
          phone: string
          recent_moderate_count: number
          recent_severe_count: number
          refund_count: number
          rejected_count: number
          returned_count: number
          risk_level: string
          secondary_phone: string
          severe_count: number
          total_count: number
          total_items: number
          total_orders: number
          total_spent: number
          trust_score: number
          trust_tier: string
          value_tier: string
        }[]
      }
      adjust_product_stock: {
        Args: {
          p_delta: number
          p_notes?: string
          p_product_id: string
          p_reason: string
          p_variant_id?: string
        }
        Returns: number
      }
      get_product_sales: {
        Args: { p_tenant_id: string }
        Returns: {
          order_count: number
          product_id: string
          revenue: number
          revenue_30d: number
          units_sold: number
          units_sold_30d: number
        }[]
      }
      get_seed_automation_status: { Args: never; Returns: Json }
      get_shop_day: { Args: { p_tenant_id: string }; Returns: Json }
      get_shop_records: { Args: { p_tenant_id: string }; Returns: Json }
      get_shop_road: { Args: { p_tenant_id: string }; Returns: Json }
      get_stock_today: {
        Args: { p_tenant_id: string }
        Returns: {
          image_url: string
          is_filler: boolean
          low_stock_threshold: number
          name: string
          short_name: string | null
          ob_left: number
          ob_reserved: number
          on_hand: number
          product_id: string
          reserved: number
          sku: string
          today_new: number
          today_ob: number
          variant_id: string
          variant_name: string
          waiting_new: number
          waiting_ob: number
        }[]
      }
      get_orders_panel_stats: {
        Args: {
          _city?: string
          _from?: string
          _is_return?: boolean
          _order_type?: string
          _payment_status?: string
          _priority?: string
          _product?: string
          _tenant_id: string
          _to?: string
          _until_time?: string
        }
        Returns: Json
      }
      get_orders_list_days: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: Json
      }
      get_orders_per_day: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: Json
      }
      get_store_overview: {
        Args: { _days?: number; _tenant_id: string }
        Returns: Json
      }
      get_topup_payment_details: { Args: never; Returns: Json }
      get_user_tenant_ids: { Args: never; Returns: string[] }
      give_customer_credit: {
        Args: {
          p_amount_iqd: number
          p_customer_name: string
          p_id: string
          p_note?: string
          p_order_id?: string
          p_phone: string
          p_reason: string
          p_tenant_id: string
        }
        Returns: Json
      }
      guide_end_practice_orders: {
        Args: { _store_orders_since?: string; _tenant_id: string }
        Returns: number
      }
      guide_start_practice_orders: {
        Args: { _tenant_id: string }
        Returns: string[]
      }
      in_quiet_hours: {
        Args: { p_tenant_id: string; p_user_id: string }
        Returns: boolean
      }
      increment_order_usage: {
        Args: { p_tenant_id: string }
        Returns: undefined
      }
      increment_usage_tracking: {
        Args: { _month: number; _tenant_id: string; _year: number }
        Returns: undefined
      }
      inv_apply: {
        Args: {
          p_items: Json
          p_order_id: string
          p_sign: number
          p_status: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      inv_phase: { Args: { p_status: string }; Returns: string }
      iraq_find_address: {
        Args: { p_street?: string; p_text: string }
        Returns: {
          aside: boolean
          chars: number
          common: boolean
          confidence: string
          district: string
          first_word: number
          governorate_code: string
          place: string
          words: number
        }[]
      }
      is_tenant_admin: { Args: { p_tenant_id: string }; Returns: boolean }
      keep_prices_after_cost_rise: {
        Args: { p_product_ids: string[]; p_tenant_id: string }
        Returns: number
      }
      link_ads: {
        Args: { p_links: Json; p_tenant_id: string }
        Returns: number
      }
      log_shipping_export: {
        Args: {
          p_company: string
          p_courier_name?: string
          p_error_message?: string
          p_failure_stage?: string
          p_order_count: number
          p_order_ids?: string[]
          p_succeeded: boolean
          p_tenant_id: string
        }
        Returns: string
      }
      lookup_order: {
        Args: { p_order_number: string; p_phone: string; p_tenant_id: string }
        Returns: {
          customer_name: string
          governorate: string
          order_number: string
          review_product_slug: string
          stage: string
          status: string
        }[]
      }
      lookup_orders_by_phone: {
        Args: { p_phone: string; p_tenant_id: string }
        Returns: {
          item_count: number
          order_number: string
          placed_at: string
          stage: string
        }[]
      }
      loyalty_phone_key: { Args: { _phone: string }; Returns: string }
      loyalty_points_for_order: {
        Args: { _subtotal: number; _tenant_id: string }
        Returns: number
      }
      make_piece_stickers: {
        Args: { p_count: number; p_product_id: string; p_tenant_id: string }
        Returns: string[]
      }
      mark_notifications_read: { Args: never; Returns: undefined }
      mark_orders_sent_with_courier: {
        Args: { p_courier_name: string; p_order_ids: string[]; p_tenant_id: string }
        Returns: number
      }
      merge_orders_atomic: {
        Args: {
          _archive_order_id: string
          _changed_by?: string
          _keep_order_id: string
          _tenant_id?: string
        }
        Returns: Json
      }
      mint_referral_code: {
        Args: { _phone: string; _tenant_id: string }
        Returns: string
      }
      normalize_arabic_text_for_search: {
        Args: { _text: string }
        Returns: string
      }
      normalize_phone: { Args: { input_phone: string }; Returns: string }
      normalize_phone_for_search: { Args: { _phone: string }; Returns: string }
      note_qi_auto_refill: {
        Args: {
          _outcome: string
          _row: Database["public"]["Tables"]["qi_payments"]["Row"]
        }
        Returns: undefined
      }
      notification_channel_enabled: {
        Args: {
          p_category: string
          p_channel: string
          p_tenant_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      notification_attention: {
        Args: never
        Returns: {
          created_at: string
          entity_id: string
          entity_label: string
          entity_type: string
          id: string
          key: string
          payload: Json
          priority: string
          type: string
        }[]
      }
      notification_facets: {
        Args: { p_since?: string }
        Returns: {
          amount: number
          facet: string
          key: string
          total: number
          unread: number
        }[]
      }
      notification_feed: {
        Args: {
          p_actor?: string
          p_before?: string
          p_filter?: string
          p_limit?: number
          p_search?: string
          p_since?: string
          p_unread?: boolean
        }
        Returns: {
          actor_avatar: string
          actor_name: string
          category: string
          created_at: string
          entity_id: string
          entity_label: string
          entity_type: string
          group_key: string
          id: string
          is_read: boolean
          kind: string
          order_city: string
          order_customer: string
          order_edit: Json
          order_item: string
          order_item_image: string
          order_item_lines: number
          order_item_qty: number
          order_source: string
          order_status: string
          order_total: number
          payload: Json
          priority: string
          type: string
        }[]
      }
      notification_kind: {
        Args: { p_category: string; p_type: string }
        Returns: string
      }
      notification_stats: {
        Args: { p_days?: number }
        Returns: {
          category: string
          day: string
          notifications: number
          push_failed: number
          push_sent: number
        }[]
      }
      notification_unread_count: { Args: never; Returns: number }
      offer_code_flags: {
        Args: { _tenant_id: string }
        Returns: {
          code_id: string
          flag: string
          n: number
          of_total: number
          phone: string
          shop_percent: number
        }[]
      }
      offer_code_stats: {
        Args: { _tenant_id: string }
        Returns: {
          cancelled: number
          code_id: string
          delivered: number
          open: number
          orders: number
          returned: number
          sales: number
          saved: number
          used: number
          visits: number
        }[]
      }
      offer_in_dates: {
        Args: { p_ends_at: string; p_starts_at: string }
        Returns: boolean
      }
      offer_insights: { Args: { _tenant_id: string }; Returns: Json }
      offer_limit_counts: {
        Args: { _tenant_id: string }
        Returns: {
          offer_id: string
          used: number
        }[]
      }
      offer_result_detail: {
        Args: {
          _from: string
          _ids: string[]
          _kind: string
          _tenant_id: string
          _to: string
        }
        Returns: Json
      }
      offer_results: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: Json
      }
      offer_stats: {
        Args: { _since: string; _tenant_id: string }
        Returns: Json
      }
      offers_left: {
        Args: { _tenant_id: string }
        Returns: {
          offer_id: string
          orders_left: number
        }[]
      }
      order_base_id: { Args: { _order_id: string }; Returns: string }
      order_code_marks: { Args: { _tenant_id: string }; Returns: Json }
      order_search_matches: {
        Args: {
          _address_details: string
          _city: string
          _customer_name: string
          _delivery_order_id: string
          _notes: string
          _order_id: string
          _phone: string
          _secondary_phone: string
          _sequence_number: number
          _term: string
        }
        Returns: boolean
      }
      order_source_actor_label: { Args: { p_source: string }; Returns: string }
      payroll_order_facts: {
        Args: { p_from: string; p_tenant_id: string; p_to: string }
        Returns: Json
      }
      buy_photo_pack: { Args: { p_id: string; p_photos: number; p_tenant: string; p_user: string }; Returns: Json }
      photo_edit_allowance: { Args: { p_tenant: string }; Returns: Json }
      start_photo_edits: {
        Args: {
          p_background: string
          p_look: string
          p_photos: Json
          p_season_ends?: string
          p_tenant: string
          p_user: string
        }
        Returns: Json
      }
      start_photo_edit: {
        Args: {
          p_background: string
          p_fix?: string
          p_id: string
          p_in_set?: boolean
          p_look?: string
          p_photo: string
          p_product: string
          p_season_ends?: string
          p_set?: string
          p_side?: string
          p_tenant: string
          p_user: string
          p_words?: string
        }
        Returns: Json
      }
      finish_photo_edit: {
        Args: { p_failure: string | null; p_id: string; p_result: string | null }
        Returns: Json
      }
      keep_photo_edits: { Args: { p_ids: string[]; p_on_offer?: boolean; p_tenant: string }; Returns: Json }
      start_offer_photo: {
        Args: { p_background: string; p_fix?: string; p_id: string; p_photos: Json; p_set: string; p_tenant: string; p_user: string }
        Returns: Json
      }
      keep_offer_photo: { Args: { p_id: string; p_offer: string | null; p_price: number | null; p_tenant: string }; Returns: Json }
      clear_offer_photo: { Args: { p_offer: string; p_tenant: string }; Returns: Json }
      photo_results: { Args: { p_tenant: string }; Returns: Json }
      decide_photo_change: { Args: { p_action: string; p_id: string; p_tenant: string }; Returns: Json }
      finish_photo_tests: { Args: never; Returns: number }
      keep_photo_edit: { Args: { p_id: string; p_tenant: string }; Returns: Json }
      dismiss_photo_edit: { Args: { p_id: string; p_tenant: string }; Returns: Json }
      restore_photo_edit: { Args: { p_id: string; p_tenant: string }; Returns: Json }
      piece_by_code: {
        Args: { _code: string; _tenant_id: string; _visitor: string }
        Returns: Json
      }
      piece_check_mark: {
        Args: { _serial_key: string; _tenant_id: string; _who: string }
        Returns: string
      }
      piece_check_most_phones: {
        Args: never
        Returns: number
      }
      piece_product: {
        Args: { _product_id: string; _variant_id: string }
        Returns: Json
      }
      piece_sale: {
        Args: { _serial_key: string; _tenant_id: string }
        Returns: {
          is_out: boolean
          order_id: string
          order_number: string
          product_id: string
          serial: string
          sold_at: string
          variant_id: string
          written_at: string
        }[]
      }
      post_purchase_append_line: {
        Args: {
          _delivery_fee: number
          _line: Json
          _order_id: string
          _price: number
          _tenant_id: string
          _version: number
        }
        Returns: {
          delivery_fee: number
          price: number
        }[]
      }
      price_list_by_link: {
        Args: { _code: string; _tenant_id: string }
        Returns: Json
      }
      price_test_report: { Args: { p_test_id: string }; Returns: Json }
      process_return: {
        Args: {
          _changed_by_avatar: string
          _changed_by_name: string
          _destinations: Json
          _order_id: string
          _reason_label: string
          _tenant_id: string
        }
        Returns: undefined
      }
      product_ad_limits: {
        Args: { p_product_ids: string[]; p_tenant_id: string }
        Returns: {
          cancelled: number
          ended: number
          kept: number
          paid: number
          product_id: string
          refused: number
          uncosted: number
        }[]
      }
      product_report: {
        Args: { p_days?: number; p_product_id: string; p_tenant_id: string }
        Returns: Json
      }
      progress_seed_orders: { Args: never; Returns: undefined }
      promote_abandoned_carts: {
        Args: { _idle_minutes?: number }
        Returns: number
      }
      prune_notification_deliveries: {
        Args: { p_keep_days?: number }
        Returns: number
      }
      prune_order_notifications: {
        Args: { p_keep_days?: number }
        Returns: number
      }
      publish_store_config_v2: {
        Args: {
          p_config: Json
          p_diff_summary?: Json
          p_expected_rev?: number
          p_expected_sync_rev?: number
          p_tenant_id: string
        }
        Returns: {
          author_name: string | null
          config: Json
          created_at: string
          created_by: string | null
          diff_summary: Json | null
          id: string
          is_named: boolean
          label: string | null
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "store_config_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      product_batch_costs: {
        Args: { p_product_id: string }
        Returns: {
          cost_per_unit: number | null
          id: string
        }[]
      }
      product_costs: {
        Args: { p_tenant_id: string }
        Returns: {
          cost: number | null
          cost_breakdown_json: Json | null
          product_id: string
          variant_id: string | null
        }[]
      }
      product_costs_for: {
        Args: { p_product_ids: string[]; p_tenant_id: string }
        Returns: {
          cost: number | null
          cost_breakdown_json: Json | null
          product_id: string
          variant_id: string | null
        }[]
      }
      product_supplier_costs: {
        Args: { p_product_id: string }
        Returns: {
          id: string
          unit_cost: number | null
        }[]
      }
      purchase_order_costs: {
        Args: { p_tenant_id: string }
        Returns: {
          id: string
          total_cost: number | null
        }[]
      }
      qi_auto_refill_due: {
        Args: never
        Returns: {
          amount_iqd: number
          requested_by: string
          tenant_id: string
          token: string
        }[]
      }
      resolve_shopper_request: {
        Args: {
          p_done: boolean
          p_reply?: string
          p_request_id: string
          p_result_order_id?: string
        }
        Returns: boolean
      }
      rollback_delivery_import: {
        Args: { p_import_id: string; p_tenant_id: string }
        Returns: Json
      }
      run_payroll: {
        Args: {
          p_absence_days: number
          p_absence_deduction: number
          p_amount_paid?: number
          p_base_salary: number
          p_completed_orders_count: number
          p_employee_id: string
          p_notes?: string
          p_order_bonus: number
          p_order_ids?: string[]
          p_orders_counted?: string
          p_payment_method?: string
          p_period_end: string
          p_period_start: string
        }
        Returns: Database["public"]["Tables"]["payroll_records"]["Row"]
      }
      save_price_list: {
        Args: {
          p_items: Json
          p_kind: string
          p_look: string
          p_seen: string | null
          p_tenant_id: string
        }
        Returns: Json
      }
      save_product_children: {
        Args: { p_children: Json; p_product_id: string }
        Returns: undefined
      }
      save_product_sheet: {
        Args: { p_reason: string; p_rows: Json; p_tenant_id: string }
        Returns: number
      }
      save_quantity_ladder: {
        Args: { _confirm_loss?: boolean; _product_id: string; _rows: Json }
        Returns: undefined
      }
      set_capi_token: {
        Args: { p_network: string; p_tenant_id: string; p_token: string }
        Returns: undefined
      }
      set_counted_open_box: {
        Args: {
          p_counted: number
          p_notes?: string
          p_product_id: string
          p_variant_id?: string
        }
        Returns: number
      }
      set_counted_stock: {
        Args: {
          p_counted: number
          p_notes?: string
          p_product_id: string
          p_variant_id?: string
        }
        Returns: number
      }
      recompute_inventory: {
        Args: { p_tenant_id?: string }
        Returns: undefined
      }
      partner_balances: {
        Args: { _tenant_id: string }
        Returns: {
          cancelled: number
          delivered: number
          earned: number
          open: number
          owed: number
          paid: number
          partner_id: string
          returned: number
          sales: number
          visits: number
          waiting: number
        }[]
      }
      partner_statement_orders: {
        Args: { _partner_id: string; _tenant_id: string }
        Returns: {
          base: number
          code_id: string
          commission: number
          delivered_at: string
          order_id: string
          order_no: string
          outcome: string
          own_order: boolean
          placed_at: string
        }[]
      }
      record_free_days_gift: {
        Args: {
          _admin_user_id: string
          _days: number
          _kind: string
          _log_id: string
          _plan: Database["public"]["Enums"]["plan_tier"]
          _tenant_id: string
          _until: string
        }
        Returns: number
      }
      record_partner_payment: {
        Args: { _amount_iqd: number; _id: string; _note?: string; _paid_on: string; _partner_id: string; _tenant_id: string }
        Returns: string
      }
      record_store_speed: {
        Args: {
          _ip_key?: string
          _page: string
          _phone: string
          _steps: Json
        }
        Returns: string
      }
      record_storefront_beacon: {
        Args: {
          _events: Json
          _ip_key?: string
          _ip_limit: number
          _tenant_id: string
          _visitor_key: string
          _visitor_key_limit_key: string
          _visitor_limit: number
          _window_seconds: number
        }
        Returns: string
      }
      record_storefront_blocks: {
        Args: {
          _ip_key?: string
          _page: string
          _reached: string[]
          _tapped: string[]
          _tenant_id: string
          _visit: boolean
          _visitor_limit_key: string
        }
        Returns: string
      }
      sticker_product: {
        Args: { p_code: string; p_tenant_id: string }
        Returns: string
      }
      storefront_block_numbers: {
        Args: { _days: number; _page: string; _tenant_id: string }
        Returns: {
          block_id: string
          reached: number
          tapped: number
        }[]
      }
      record_storefront_events: {
        Args: {
          _events: Json
          _ip_key: string
          _ip_limit: number
          _tenant_id: string
          _visitor_key: string
          _visitor_key_limit_key: string
          _visitor_limit: number
          _window_seconds: number
        }
        Returns: string
      }
      referral_check: {
        Args: { _code: string; _phone: string; _tenant_id: string }
        Returns: {
          ok: boolean
          reason: string
          referrer_phone: string
        }[]
      }
      refresh_bestseller_ranks: {
        Args: { p_top_n?: number; p_window_days?: number }
        Returns: number
      }
      refresh_customer_aggregates: { Args: never; Returns: undefined }
      refresh_tenant_public_stats: { Args: never; Returns: undefined }
      renew_subscription_atomic: {
        Args: { _expected_period_end: string; _subscription_id: string }
        Returns: Json
      }
      request_custom_whatsapp_template: {
        Args: { p_body: string; p_purpose: string; p_tenant_id: string }
        Returns: Json
      }
      resolve_order_creation_actor: {
        Args: { p_order: Database["public"]["Tables"]["orders"]["Row"] }
        Returns: Record<string, unknown>
      }
      resolve_status_actor: {
        Args: { p_changed_by: string }
        Returns: Record<string, unknown>
      }
      risk_level_calc: {
        Args: {
          p_blocked: boolean
          p_moderate: number
          p_recent_moderate: number
          p_recent_severe: number
          p_severe: number
        }
        Returns: string
      }
      search_orders: {
        Args: { p_limit?: number; p_term: string }
        Returns: {
          city: string
          created_at: string
          customer_name: string
          governorate_code: string
          id: string
          order_id: string
          phone: string
          price: number
          status: string
        }[]
      }
      save_store_config_v2_draft: {
        Args: {
          p_config: Json
          p_expected_sync_rev?: number
          p_tenant_id: string
        }
        Returns: Json
      }
      seed_demo_store: {
        Args: { _owner_id: string; _storefront: Json; _tenant_id: string }
        Returns: Json
      }
      seed_store_config_v2_draft: {
        Args: { p_config: Json; p_tenant_id: string }
        Returns: boolean
      }
      set_addon_quantity: {
        Args: {
          p_apply?: boolean
          p_kind: string
          p_quantity: number
          p_tenant_id: string
        }
        Returns: Json
      }
      send_app_test_ring: { Args: { p_device_id: string }; Returns: boolean }
      send_notification_digests: { Args: { p_mode: string }; Returns: number }
      send_renewal_reminders: { Args: never; Returns: number }
      set_customer_credit_rules: {
        Args: { p_days: number; p_staff_max_iqd: number; p_tenant_id: string }
        Returns: undefined
      }
      settle_qi_payment: {
        Args: {
          _amount: number
          _canceled: boolean
          _card: Json
          _confirmed_amount: number
          _id: string
          _masked_pan: string
          _qi_payment_id: string
          _qi_status: string
        }
        Returns: Json
      }
      shopper_cancel_order: {
        Args: { _order_id: string; _reason: string; _tenant_id: string }
        Returns: boolean
      }
      shopper_confirm_order: {
        Args: { _order_id: string; _tenant_id: string }
        Returns: string
      }
      shopper_edit_order: {
        Args: {
          _order_id: string
          _patch: Json
          _tenant_id: string
          _version: number
        }
        Returns: number
      }
      shopper_order_editable: {
        Args: { _order_id: string; _tenant_id: string }
        Returns: boolean
      }
      shopper_send_request: {
        Args: {
          _details: Json
          _kind: string
          _order_id: string
          _tenant_id: string
        }
        Returns: string
      }
      signup_phone_code_check: {
        Args: { p_code_hash: string; p_phone: string }
        Returns: {
          proof: string | null
          result: string
        }[]
      }
      signup_start_save: {
        Args: {
          _city: string
          _id: string
          _phone: string
          _sells: string[]
          _shop_name: string
          _slug: string
        }
        Returns: undefined
      }
      shipping_export_history: {
        Args: { p_order_ids: string[]; p_tenant_id: string }
        Returns: {
          courier: string
          order_id: string
          sent_at: string
        }[]
      }
      shield_impact: {
        Args: { p_from: string; p_to: string }
        Returns: {
          flagged_decided: number
          shipped: number
          shipped_delivered: number
          shipped_refused: number
          stopped: number
          stopped_value: number
        }[]
      }
      shield_lookup: {
        Args: { p_phones: string[] }
        Returns: {
          bad: Json
          band: string
          confidence: string
          delivered: number
          delivered_stores: number
          last_bad_orders_ago: number
          outcomes: number
          phone: string
          score: number
          sequence: string[]
          stores: number
          trend: string
          trust: number
          trust_new: boolean
          trust_steps: Json
        }[]
      }
      shield_report_wrong: {
        Args: { p_note: string; p_phone: string }
        Returns: undefined
      }
      shield_own_bad_orders: {
        Args: { p_phone: string }
        Returns: {
          created_at: string
          excused: boolean
          id: string
          points: number
          reason: string | null
          sequence_number: number | null
          status: string
        }[]
      }
      shield_reasons_that_count: {
        Args: { p_labels: string[]; p_status: string }
        Returns: string[]
      }
      shield_set_excused: {
        Args: { p_excused: boolean; p_order_id: string }
        Returns: undefined
      }
      shield_customer_trust: {
        Args: never
        Returns: {
          phone: string
          trust: number
        }[]
      }
      shield_risky_open_orders: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          customer_name: string
          id: string
          network_band: string
          order_id: string
          own_tier: string
          status: string
          trust: number
          worst_kind: string
          worst_src: string
        }[]
      }
      shield_store_score: {
        Args: { p_days?: number }
        Returns: {
          network_rate: number
          network_stores: number
          own_delivered: number
          own_finished: number
        }[]
      }
      set_team_member_active: {
        Args: { p_is_active: boolean; p_user_id: string }
        Returns: undefined
      }
      split_order_atomic: {
        Args: {
          _kept_items: Json
          _original_order_id: string
          _returned_items: Json
          _tenant_id?: string
        }
        Returns: Json
      }
      staff_actor_email: {
        Args: { _admin_user_id: string; _roles: string[] }
        Returns: string
      }
      start_qi_auto_refill: { Args: { _tenant_id: string }; Returns: Json }
      storage_object_readable: {
        Args: { p_bucket: string; p_name: string; p_owner_id: string }
        Returns: boolean
      }
      storage_object_writable: {
        Args: { p_bucket: string; p_name: string; p_owner_id: string }
        Returns: boolean
      }
      storefront_funnel: {
        Args: { _from: string; _tenant_id: string; _to: string }
        Returns: Json
      }
      support_request_begin: {
        Args: {
          p_admin_id: string
          p_request_id: string
          p_step: string
          p_target_id?: string
        }
        Returns: Json
      }
      sweep_abandoned_carts: {
        Args: { _expire_after?: unknown }
        Returns: {
          outcome: string
          removed: number
          tenant_id: string
        }[]
      }
      take_back_customer_credit: {
        Args: { p_id: string; p_tenant_id: string }
        Returns: boolean
      }
      team_leaderboard: {
        Args: { p_since?: string }
        Returns: {
          logins: number
          orders_created: number
          orders_edited: number
          orders_printed: number
          status_changes: number
          total_actions: number
          user_email: string
          user_id: string
        }[]
      }
      team_activity_rollup: {
        Args: { p_end: string; p_start: string }
        Returns: Json
      }
      team_member_activity_rollup: {
        Args: { p_end: string; p_start: string; p_user_id: string }
        Returns: Json
      }
      team_period_totals: {
        Args: { p_end: string; p_start: string }
        Returns: {
          orders_created: number
          orders_printed: number
          status_changes: number
          total_actions: number
        }[]
      }
      tell_photos_ready: { Args: { p_id: string }; Returns: boolean }
      tenant_block_active: {
        Args: { p_block: string; p_tenant_id: string }
        Returns: boolean
      }
      tenant_has_feature: {
        Args: { p_key: string; p_tenant_id: string }
        Returns: boolean
      }
      tenant_offers_allowed: { Args: { p_tenant_id: string }; Returns: boolean }
      tenants_with_feature: {
        Args: { p_key: string; p_tenant_ids: string[] }
        Returns: string[]
      }
      my_plan_switches: { Args: { p_tenant_id: string }; Returns: Json }
      my_price_lists: { Args: { p_tenant_id: string }; Returns: Json }
      toggle_seed_automation: { Args: { _active: boolean }; Returns: Json }
      topup_alert_recipients: { Args: never; Returns: string[] }
      topup_alert_waiting: { Args: { p_now?: string }; Returns: number }
      topup_transfer_no_clean: { Args: { _raw: string }; Returns: string }
      topup_transfer_no_repeats: {
        Args: { _request_id: string; _transfer_no: string }
        Returns: Json
      }
      trial_order_count: { Args: { p_tenant_id: string }; Returns: number }
      undo_return: {
        Args: { _order_id: string; _tenant_id: string }
        Returns: undefined
      }
      unmerge_orders_atomic: {
        Args: { _merge_log_id: string; _tenant_id?: string }
        Returns: Json
      }
      unsplit_order_atomic: {
        Args: { _split_log_id: string; _tenant_id?: string }
        Returns: Json
      }
      use_custom_whatsapp_template: {
        Args: { p_id: string; p_use: boolean }
        Returns: Json
      }
      store_offer_key: {
        Args: { _code: string; _tenant_id: string }
        Returns: Json
      }
      void_partner_payment: {
        Args: { _id: string; _tenant_id: string }
        Returns: undefined
      }
      void_payroll: { Args: { p_record_id: string }; Returns: undefined }
      uuid_generate_v4: { Args: never; Returns: string }
      value_tier_calc: { Args: { p_completed: number }; Returns: string }
      wallet_daily_spend_iqd: { Args: { _tenant_id: string }; Returns: number }
      whatsapp_auto_send_stats: {
        Args: { _days?: number; _tenant_id: string }
        Returns: Json
      }
      whatsapp_message_price: {
        Args: { _marketing: boolean; _tenant_id: string }
        Returns: number
      }
      whatsapp_send_check: {
        Args: { _marketing: boolean; _tenant_id: string }
        Returns: string
      }
      whatsapp_shop_health: {
        Args: { _window: unknown }
        Returns: {
          bad: number
          failed: number
          reached: number
          tenant_id: string
        }[]
      }
      whatsapp_usage: { Args: { p_tenant_id: string }; Returns: Json }
      whatsapp_watch: { Args: never; Returns: Json }
      wholesale_account: {
        Args: { p_limit?: number; p_shop_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_adds: {
        Args: { p_amount: number; p_kind: string }
        Returns: number
      }
      wholesale_answer_ask: {
        Args: { p_ask_id: string; p_tenant_id: string; p_what: string }
        Returns: Json
      }
      wholesale_asks_waiting: { Args: { p_tenant_id: string }; Returns: number }
      wholesale_bill: {
        Args: { p_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_bill_goods: {
        Args: { p_bill_id: string; p_sign: number }
        Returns: Json
      }
      wholesale_bill_in: {
        Args: { p_bill_id: string; p_note: string; p_tenant_id: string }
        Returns: undefined
      }
      wholesale_bill_made: {
        Args: { p_away: boolean; p_bill_id: string; p_tenant_id: string }
        Returns: undefined
      }
      wholesale_bill_out: {
        Args: { p_bill_id: string; p_note: string; p_tenant_id: string }
        Returns: undefined
      }
      wholesale_book: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          adds: number
          balance: number
          day: string
          kind: string
          late: boolean
          move_id: string
          owed: number
          seq: number
          shop_id: string
        }[]
      }
      wholesale_correct_payment: {
        Args: {
          p_amount: number
          p_move_id: string
          p_rev: number
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_counted_after: { Args: { p_move_id: string }; Returns: boolean }
      wholesale_discount_share: {
        Args: { p_source_id: string; p_value: number; p_without: string }
        Returns: number
      }
      wholesale_fresh_open: {
        Args: { p_products?: string[]; p_tenant_id: string }
        Returns: Json
      }
      wholesale_goods: {
        Args: { p_tenant_id: string; p_with_sales?: boolean }
        Returns: Json
      }
      wholesale_goods_of: {
        Args: { p_move_id: string; p_sign: number }
        Returns: Json
      }
      wholesale_home: { Args: { p_tenant_id: string }; Returns: Json }
      wholesale_is_open: { Args: { p_tenant_id: string }; Returns: boolean }
      wholesale_items: {
        Args: { p_tenant_id: string }
        Returns: {
          at_rate: number
          cost: number
          created_at: string
          free: number
          hand: number
          image: string
          keep_online: number
          name: string
          online: number
          place: number
          price: number
          product_id: string
          short_name: string
          variant_id: string
          variant_name: string
        }[]
      }
      wholesale_link_ask: {
        Args: {
          p_code: string
          p_id: string
          p_items: Json
          p_note?: string
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_link_drop_ask: {
        Args: { p_ask_id: string; p_code: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_link_goods: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          bulk_price: number
          dozens: number
          full_name: string
          had: boolean
          image: string
          in_stock: boolean
          name: string
          place: number
          price: number
          product_id: string
          variant_id: string
        }[]
      }
      wholesale_link_open: {
        Args: { p_code: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_link_plan: {
        Args: { p_code: string; p_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_link_say: {
        Args: {
          p_balance?: number
          p_code: string
          p_tenant_id: string
          p_what: string
        }
        Returns: Json
      }
      wholesale_link_shop: {
        Args: { p_code: string; p_tenant_id: string }
        Returns: Database["public"]["Tables"]["wholesale_shops"]["Row"][]
      }
      wholesale_lists: { Args: { p_tenant_id: string }; Returns: Json }
      wholesale_lots: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          cost: number
          day: string
          list_no: number
          name: string
          pieces: number
          price: number
          product_id: string
          seq: number
          source_id: string
          variant_id: string
        }[]
      }
      wholesale_mark_fresh: {
        Args: {
          p_id: string
          p_shop_id?: string
          p_tenant_id: string
          p_what: string
        }
        Returns: Json
      }
      wholesale_mark_goal: {
        Args: {
          p_id: string
          p_shop_id?: string
          p_tenant_id: string
          p_what: string
        }
        Returns: Json
      }
      wholesale_mark_plan: {
        Args: { p_id: string; p_tenant_id: string; p_what: string }
        Returns: Json
      }
      wholesale_mark_shop: {
        Args: {
          p_amount?: number
          p_day?: string
          p_shop_id: string
          p_tenant_id: string
          p_what: string
        }
        Returns: Json
      }
      wholesale_melt: { Args: { p_tenant_id: string }; Returns: Json }
      wholesale_money: { Args: { p_tenant_id: string }; Returns: Json }
      wholesale_move_payment: {
        Args: {
          p_move_id: string
          p_new_id: string
          p_rev: number
          p_tenant_id: string
          p_to_shop_id: string
        }
        Returns: Json
      }
      wholesale_paper: {
        Args: { p_move_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_pay_bill: {
        Args: {
          p_amount: number
          p_bill_id: string
          p_id: string
          p_rate?: number
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_plain_price: {
        Args: {
          p_at_rate: number
          p_cost: number
          p_online: number
          p_price: number
          p_rules: Database["public"]["Tables"]["wholesale_settings"]["Row"]
        }
        Returns: number
      }
      wholesale_plan_card: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_plan_state: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          agreed_by: string
          agreed_on: string
          first_on: string
          id: string
          late: number
          next_amount: number
          next_on: string
          paid_on: string
          seq: number
          shop_id: string
          step: number
          still: number
          total: number
        }[]
      }
      wholesale_price_for: {
        Args: {
          p_cost: number
          p_level: string
          p_pieces: number
          p_plain: number
          p_rules: Database["public"]["Tables"]["wholesale_settings"]["Row"]
          p_special: number
        }
        Returns: number
      }
      wholesale_put_costs: {
        Args: { p_back: boolean; p_costs: Json; p_tenant_id: string }
        Returns: undefined
      }
      wholesale_report: {
        Args: { p_from: string; p_tenant_id: string; p_to: string }
        Returns: Json
      }
      wholesale_rules: {
        Args: { p_tenant_id: string }
        Returns: Database["public"]["Tables"]["wholesale_settings"]["Row"]
      }
      wholesale_save_bill: {
        Args: { p_bill: Json; p_tenant_id: string }
        Returns: Json
      }
      wholesale_save_count: {
        Args: {
          p_id: string
          p_items: Json
          p_shop_id: string
          p_take_back?: boolean
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_save_fresh: {
        Args: {
          p_goods: Json
          p_id: string
          p_shops: string[]
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_save_goal: {
        Args: {
          p_amount: number
          p_by_on: string
          p_id: string
          p_shops: Json
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_save_list: {
        Args: { p_list: Json; p_tenant_id: string }
        Returns: Json
      }
      wholesale_save_payment: {
        Args: {
          p_amount: number
          p_id: string
          p_method?: string
          p_shop_id: string
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_save_plan: {
        Args: {
          p_agreed?: boolean
          p_first_on: string
          p_id: string
          p_shop_id: string
          p_step: number
          p_tenant_id: string
          p_total: number
        }
        Returns: Json
      }
      wholesale_save_prices: {
        Args: { p_items: Json; p_settings: Json; p_tenant_id: string }
        Returns: Json
      }
      wholesale_save_rate: {
        Args: {
          p_costs?: boolean
          p_follow?: boolean
          p_from?: number
          p_id: string
          p_rate: number
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_save_return: {
        Args: {
          p_id: string
          p_lines: Json
          p_shop_id: string
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_save_shop: {
        Args: { p_shop: Json; p_tenant_id: string }
        Returns: Json
      }
      wholesale_set_bill_due: {
        Args: { p_due_on?: string; p_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_set_cash: {
        Args: { p_amount: number; p_daily?: number; p_tenant_id: string }
        Returns: Json
      }
      wholesale_set_link: {
        Args: { p_shop_id: string; p_tenant_id: string; p_what: string }
        Returns: Json
      }
      wholesale_set_shutter: {
        Args: { p_tenant_id: string; p_until?: string }
        Returns: Json
      }
      wholesale_set_special: {
        Args: {
          p_price?: number
          p_product_id: string
          p_shop_id: string
          p_tenant_id: string
          p_variant_id?: string
        }
        Returns: Json
      }
      wholesale_set_stage: {
        Args: {
          p_carrier?: string
          p_cartons?: number
          p_move_id: string
          p_stage?: string
          p_tenant_id: string
        }
        Returns: Json
      }
      wholesale_sides: { Args: { p_tenant_id: string }; Returns: Json }
      wholesale_specials: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          price: number
          product_id: string
          variant_id: string
        }[]
      }
      wholesale_stock_move: {
        Args: {
          p_changes: Json
          p_move_id: string
          p_note: string
          p_reason: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      wholesale_stock_short: {
        Args: { p_changes: Json; p_tenant_id: string }
        Returns: Json
      }
      wholesale_tell: {
        Args: {
          p_entity_id: string
          p_entity_type: string
          p_payload: Json
          p_shop: Database["public"]["Tables"]["wholesale_shops"]["Row"]
          p_type: string
        }
        Returns: undefined
      }
      wholesale_today: { Args: never; Returns: string }
      wholesale_trial: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          cost: number
          item_ref: string
          name: string
          pieces: number
          price: number
          product_id: string
          shop_id: string
          variant_id: string
        }[]
      }
      wholesale_trial_since: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: {
          counted: boolean
          shop_id: string
          since: string
        }[]
      }
      wholesale_undo_rate: {
        Args: { p_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_unmove_payment: {
        Args: { p_new_id: string; p_tenant_id: string }
        Returns: Json
      }
      wholesale_void: {
        Args: { p_move_id: string; p_tenant_id: string; p_void: boolean }
        Returns: Json
      }
      wholesale_void_bill: {
        Args: { p_id: string; p_tenant_id: string; p_void: boolean }
        Returns: Json
      }
      wholesale_void_bill_pay: {
        Args: { p_id: string; p_tenant_id: string; p_void: boolean }
        Returns: Json
      }
      wholesale_void_count: {
        Args: {
          p_count_id: string
          p_shop_id: string
          p_tenant_id: string
          p_void: boolean
        }
        Returns: Json
      }
      wholesale_waiting_asks: {
        Args: { p_shop_id: string; p_tenant_id: string }
        Returns: Json
      }
      withdraw_custom_whatsapp_template: {
        Args: { p_id: string }
        Returns: Json
      }
      win_back_allow_again: { Args: { p_phone: string }; Returns: boolean }
      win_back_allowed: { Args: { p_tenant: string }; Returns: undefined }
      win_back_contacts: { Args: { p_search?: string }; Returns: Json }
      win_back_mark: { Args: { p_action: string; p_phone: string }; Returns: Json }
      win_back_save_message: { Args: { p_message: string }; Returns: undefined }
      win_back_stopped: { Args: { p_phones: string[] }; Returns: string[] }
      win_back_today: { Args: never; Returns: Json }
      win_back_undo: { Args: { p_phone: string }; Returns: boolean }
    }
    Enums: {
      commission_status: "pending" | "approved" | "paid"
      commission_type: "per_order" | "percentage" | "tiered_bonus" | "custom"
      competitor_relationship: "direct" | "indirect" | "substitute"
      customer_status: "new" | "regular" | "vip"
      lead_activity_type:
        | "note"
        | "call"
        | "whatsapp"
        | "email"
        | "meeting"
        | "status_change"
        | "assignment_change"
        | "store_created"
        | "follow_up"
        | "conversion"
        | "score_change"
        | "tag_change"
      lead_priority: "low" | "medium" | "high" | "urgent"
      lead_source_platform:
        | "instagram"
        | "facebook"
        | "tiktok"
        | "snapchat"
        | "youtube"
        | "twitter"
        | "linkedin"
        | "website"
        | "referral"
        | "cold_call"
        | "other"
      lead_status:
        | "new"
        | "contacted"
        | "interested"
        | "store_built"
        | "converted"
        | "lost"
      lead_tier: "bronze" | "silver" | "gold" | "diamond" | "legendary"
      member_status: "pending" | "active" | "suspended"
      plan_tier:
        | "starter"
        | "growth"
        | "professional"
        | "enterprise"
        | "internal"
      refund_status: "none" | "pending" | "refunded" | "failed"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "cancelled"
        | "incomplete"
      tag_color:
        | "yellow"
        | "green"
        | "blue"
        | "pink"
        | "purple"
        | "orange"
        | "red"
        | "gray"
      tenant_status: "trial" | "active" | "suspended" | "cancelled" | "limited"
    }
    CompositeTypes: {
      [_ in never]: never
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
    Enums: {
      commission_status: ["pending", "approved", "paid"],
      commission_type: ["per_order", "percentage", "tiered_bonus", "custom"],
      competitor_relationship: ["direct", "indirect", "substitute"],
      customer_status: ["new", "regular", "vip"],
      lead_activity_type: [
        "note",
        "call",
        "whatsapp",
        "email",
        "meeting",
        "status_change",
        "assignment_change",
        "store_created",
        "follow_up",
        "conversion",
        "score_change",
        "tag_change",
      ],
      lead_priority: ["low", "medium", "high", "urgent"],
      lead_source_platform: [
        "instagram",
        "facebook",
        "tiktok",
        "snapchat",
        "youtube",
        "twitter",
        "linkedin",
        "website",
        "referral",
        "cold_call",
        "other",
      ],
      lead_status: [
        "new",
        "contacted",
        "interested",
        "store_built",
        "converted",
        "lost",
      ],
      lead_tier: ["bronze", "silver", "gold", "diamond", "legendary"],
      member_status: ["pending", "active", "suspended"],
      plan_tier: [
        "starter",
        "growth",
        "professional",
        "enterprise",
        "internal",
      ],
      refund_status: ["none", "pending", "refunded", "failed"],
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "cancelled",
        "incomplete",
      ],
      tag_color: [
        "yellow",
        "green",
        "blue",
        "pink",
        "purple",
        "orange",
        "red",
        "gray",
      ],
      tenant_status: ["trial", "active", "suspended", "cancelled", "limited"],
    },
  },
} as const
