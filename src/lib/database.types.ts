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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor: Database["public"]["Enums"]["staff_role"] | null
          actor_name: string
          at: string
          detail: string
          folio: number | null
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: Database["public"]["Enums"]["staff_role"] | null
          actor_name?: string
          at?: string
          detail?: string
          folio?: number | null
          id?: never
        }
        Update: {
          action?: string
          actor?: Database["public"]["Enums"]["staff_role"] | null
          actor_name?: string
          at?: string
          detail?: string
          folio?: number | null
          id?: never
        }
        Relationships: []
      }
      cash_movements: {
        Row: {
          amount: number
          created_at: string
          created_by_member: string | null
          created_by_name: string
          id: string
          kind: Database["public"]["Enums"]["cash_movement_kind"]
          reason: string
          session_id: string
          voided_at: string | null
          voided_by_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by_member?: string | null
          created_by_name?: string
          id?: string
          kind: Database["public"]["Enums"]["cash_movement_kind"]
          reason?: string
          session_id: string
          voided_at?: string | null
          voided_by_name?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by_member?: string | null
          created_by_name?: string
          id?: string
          kind?: Database["public"]["Enums"]["cash_movement_kind"]
          reason?: string
          session_id?: string
          voided_at?: string | null
          voided_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_sessions: {
        Row: {
          business_date: string
          cash_out: number | null
          cash_sales: number | null
          closed_at: string | null
          closed_by_member: string | null
          closed_by_name: string
          counted_amount: number | null
          difference: number | null
          expected_amount: number | null
          id: string
          notes: string
          opened_at: string
          opened_by_member: string | null
          opened_by_name: string
          opening_amount: number
        }
        ComputedFields: never
        Insert: {
          business_date: string
          cash_out?: number | null
          cash_sales?: number | null
          closed_at?: string | null
          closed_by_member?: string | null
          closed_by_name?: string
          counted_amount?: number | null
          difference?: number | null
          expected_amount?: number | null
          id?: string
          notes?: string
          opened_at?: string
          opened_by_member?: string | null
          opened_by_name?: string
          opening_amount: number
        }
        Update: {
          business_date?: string
          cash_out?: number | null
          cash_sales?: number | null
          closed_at?: string | null
          closed_by_member?: string | null
          closed_by_name?: string
          counted_amount?: number | null
          difference?: number | null
          expected_amount?: number | null
          id?: string
          notes?: string
          opened_at?: string
          opened_by_member?: string | null
          opened_by_name?: string
          opening_amount?: number
        }
        Relationships: []
      }
      client_errors: {
        Row: {
          actor_name: string
          at: string
          id: number
          member_id: string | null
          message: string
          stack: string
          url: string
          user_agent: string
          version: string
        }
        ComputedFields: never
        Insert: {
          actor_name?: string
          at?: string
          id?: never
          member_id?: string | null
          message: string
          stack?: string
          url?: string
          user_agent?: string
          version?: string
        }
        Update: {
          actor_name?: string
          at?: string
          id?: never
          member_id?: string | null
          message?: string
          stack?: string
          url?: string
          user_agent?: string
          version?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          id: string
          last_order_at: string | null
          name: string
          notes: string
          orders_count: number
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_order_at?: string | null
          name: string
          notes?: string
          orders_count?: number
          phone: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_order_at?: string | null
          name?: string
          notes?: string
          orders_count?: number
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          breakdown: string
          extra_100g: number | null
          id: number
          name: string
          order_id: string
          position: number
          qty: number
          service_id: string | null
          subtotal: number
          unit: Database["public"]["Enums"]["service_unit"]
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          breakdown: string
          extra_100g?: number | null
          id?: never
          name: string
          order_id: string
          position: number
          qty: number
          service_id?: string | null
          subtotal: number
          unit: Database["public"]["Enums"]["service_unit"]
          unit_price: number
        }
        Update: {
          breakdown?: string
          extra_100g?: number | null
          id?: never
          name?: string
          order_id?: string
          position?: number
          qty?: number
          service_id?: string | null
          subtotal?: number
          unit?: Database["public"]["Enums"]["service_unit"]
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          amount: number
          id: string
          method: Database["public"]["Enums"]["payment_method"] | null
          order_id: string
          received_at: string
          received_by_member: string | null
          received_by_name: string
          voided_at: string | null
          voided_by_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          method?: Database["public"]["Enums"]["payment_method"] | null
          order_id: string
          received_at?: string
          received_by_member?: string | null
          received_by_name?: string
          voided_at?: string | null
          voided_by_name?: string
        }
        Update: {
          amount?: number
          id?: string
          method?: Database["public"]["Enums"]["payment_method"] | null
          order_id?: string
          received_at?: string
          received_by_member?: string | null
          received_by_name?: string
          voided_at?: string | null
          voided_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_photos: {
        Row: {
          created_at: string
          created_by_member: string | null
          created_by_name: string
          id: string
          order_id: string
          path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_member?: string | null
          created_by_name?: string
          id?: string
          order_id: string
          path: string
        }
        Update: {
          created_at?: string
          created_by_member?: string | null
          created_by_name?: string
          id?: string
          order_id?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_photos_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_events: {
        Row: {
          at: string
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          at?: string
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          at?: string
          order_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          advance_paid: number
          cancel_reason: string
          cancelled_at: string | null
          cancelled_by_name: string
          code: string
          created_at: string
          created_by: Database["public"]["Enums"]["staff_role"] | null
          created_by_member: string | null
          created_by_name: string
          customer_id: string | null
          customer_name: string
          customer_notes: string
          customer_phone: string
          delivery_date: string | null
          delivery_fee: number
          delivery_time: string | null
          discount_amount: number
          discount_key: Database["public"]["Enums"]["discount_key"]
          discount_pct: number
          folio: number
          id: string
          internal_notes: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          service_type: Database["public"]["Enums"]["service_type"]
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advance_paid?: number
          cancel_reason?: string
          cancelled_at?: string | null
          cancelled_by_name?: string
          code: string
          created_at?: string
          created_by?: Database["public"]["Enums"]["staff_role"] | null
          created_by_member?: string | null
          created_by_name?: string
          customer_id?: string | null
          customer_name: string
          customer_notes?: string
          customer_phone?: string
          delivery_date?: string | null
          delivery_fee?: number
          delivery_time?: string | null
          discount_amount?: number
          discount_key?: Database["public"]["Enums"]["discount_key"]
          discount_pct?: number
          folio: number
          id?: string
          internal_notes?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          service_type?: Database["public"]["Enums"]["service_type"]
          status?: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          updated_at?: string
        }
        Update: {
          advance_paid?: number
          cancel_reason?: string
          cancelled_at?: string | null
          cancelled_by_name?: string
          code?: string
          created_at?: string
          created_by?: Database["public"]["Enums"]["staff_role"] | null
          created_by_member?: string | null
          created_by_name?: string
          customer_id?: string | null
          customer_name?: string
          customer_notes?: string
          customer_phone?: string
          delivery_date?: string | null
          delivery_fee?: number
          delivery_time?: string | null
          discount_amount?: number
          discount_key?: Database["public"]["Enums"]["discount_key"]
          discount_pct?: number
          folio?: number
          id?: string
          internal_notes?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          service_type?: Database["public"]["Enums"]["service_type"]
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          member_id: string
          p256dh: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          member_id: string
          p256dh: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          member_id?: string
          p256dh?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          category: string
          created_at: string
          extra_100g: number | null
          id: string
          name: string
          price: number
          sort_order: number
          unit: Database["public"]["Enums"]["service_unit"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          extra_100g?: number | null
          id?: string
          name: string
          price: number
          sort_order?: number
          unit?: Database["public"]["Enums"]["service_unit"]
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          extra_100g?: number | null
          id?: string
          name?: string
          price?: number
          sort_order?: number
          unit?: Database["public"]["Enums"]["service_unit"]
          updated_at?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          address: string
          bank_clabe: string
          bank_holder: string
          bank_name: string
          business_name: string
          catalog_url: string
          hours: string
          id: number
          logo_data_url: string
          loyalty_policy: string
          next_folio: number
          pin_login_enabled: boolean
          short_name: string
          updated_at: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          bank_clabe?: string
          bank_holder?: string
          bank_name?: string
          business_name: string
          catalog_url?: string
          hours?: string
          id?: number
          logo_data_url?: string
          loyalty_policy?: string
          next_folio?: number
          pin_login_enabled?: boolean
          short_name: string
          updated_at?: string
          whatsapp?: string
        }
        Update: {
          address?: string
          bank_clabe?: string
          bank_holder?: string
          bank_name?: string
          business_name?: string
          catalog_url?: string
          hours?: string
          id?: number
          logo_data_url?: string
          loyalty_policy?: string
          next_folio?: number
          pin_login_enabled?: boolean
          short_name?: string
          updated_at?: string
          whatsapp?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_cash_movement: {
        Args: {
          p_amount: number
          p_kind: Database["public"]["Enums"]["cash_movement_kind"]
          p_reason: string
        }
        Returns: undefined
      }
      add_order_payment: {
        Args: {
          p_amount: number
          p_method: Database["public"]["Enums"]["payment_method"]
          p_order_id: string
        }
        Returns: undefined
      }
      cancel_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: undefined
      }
      cash_status: { Args: Record<PropertyKey, never>; Returns: Json }
      add_order_photo: {
        Args: { p_order_id: string; p_path: string }
        Returns: undefined
      }
      claim_daily_alerts: { Args: Record<PropertyKey, never>; Returns: Json }
      close_cash: {
        Args: { p_counted: number; p_notes: string }
        Returns: Json
      }
      create_order: { Args: { p_input: Json }; Returns: Json }
      delete_customer: { Args: { p_id: string }; Returns: undefined }
      delete_order_photo: { Args: { p_id: string }; Returns: undefined }
      expired_photo_paths: { Args: Record<PropertyKey, never>; Returns: string[] }
      forget_expired_photos: { Args: Record<PropertyKey, never>; Returns: number }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      generate_recovery_codes: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_public_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      import_customers: { Args: { p_rows: Json }; Returns: Json }
      log_client_error: {
        Args: {
          p_message: string
          p_stack: string
          p_url: string
          p_user_agent: string
          p_version: string
        }
        Returns: undefined
      }
      open_cash: { Args: { p_amount: number }; Returns: undefined }
      restore_default_catalog: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sales_summary: { Args: { p_from: string; p_to: string }; Returns: Json }
      save_customer: {
        Args: { p_id: string; p_name: string; p_notes: string; p_phone: string }
        Returns: string
      }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      set_order_status: {
        Args: {
          p_order_id: string
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      set_pin_login: { Args: { p_enabled: boolean }; Returns: undefined }
      set_staff_pins: {
        Args: { p_admin_pin: string; p_employee_pin: string }
        Returns: undefined
      }
      staff_end_session: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      staff_enrollment_create: { Args: { p_member_id: string }; Returns: Json }
      staff_member_create: {
        Args: {
          p_display_name: string
          p_role: Database["public"]["Enums"]["staff_role"]
        }
        Returns: string
      }
      staff_member_update: {
        Args: { p_active: boolean; p_display_name: string; p_member_id: string }
        Returns: undefined
      }
      staff_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      staff_passkey_revoke: {
        Args: { p_passkey_id: string }
        Returns: undefined
      }
      staff_pin_login_check: {
        Args: {
          p_ip: string
          p_pin: string
          p_role: Database["public"]["Enums"]["staff_role"]
        }
        Returns: Json
      }
      staff_recovery_check: {
        Args: { p_code: string; p_ip: string }
        Returns: Json
      }
      staff_whoami: { Args: Record<PropertyKey, never>; Returns: Json }
      svc_challenge_put: {
        Args: {
          p_challenge: string
          p_enrollment_id: string
          p_purpose: string
        }
        Returns: string
      }
      svc_challenge_take: {
        Args: { p_id: string; p_purpose: string }
        Returns: Json
      }
      svc_enrollment_complete: {
        Args: {
          p_counter: number
          p_credential_id: string
          p_enrollment_id: string
          p_label: string
          p_public_key: string
          p_transports: string[]
        }
        Returns: string
      }
      svc_enrollment_lookup: { Args: { p_token: string }; Returns: Json }
      svc_member: { Args: { p_member_id: string }; Returns: Json }
      svc_member_link_user: {
        Args: { p_auth_user_id: string; p_member_id: string }
        Returns: undefined
      }
      svc_passkey_lookup: { Args: { p_credential_id: string }; Returns: Json }
      svc_passkey_touch: {
        Args: { p_counter: number; p_credential_id: string }
        Returns: undefined
      }
      svc_rate_check: {
        Args: { p_ip: string; p_kind: string }
        Returns: boolean
      }
      svc_rate_record: {
        Args: { p_ip: string; p_kind: string; p_success: boolean }
        Returns: undefined
      }
      svc_session_open: {
        Args: {
          p_member_id: string
          p_method: string
          p_passkey_id: string
          p_session_id: string
        }
        Returns: undefined
      }
      track_order: { Args: { p_code: string; p_folio: number }; Returns: Json }
      set_order_discount: {
        Args: { p_order_id: string; p_type: string; p_value: number }
        Returns: Json
      }
      void_cash_movement: { Args: { p_id: string }; Returns: undefined }
      void_order_payment: { Args: { p_payment_id: string }; Returns: undefined }
    }
    Enums: {
      cash_movement_kind: "gasto" | "retiro"
      discount_key: "none" | "loyalty3" | "loyalty5"
      order_status:
        | "recibido"
        | "en_proceso"
        | "listo"
        | "entregado"
      payment_method: "efectivo" | "tarjeta" | "transferencia"
      payment_status: "pendiente" | "anticipo" | "pagado"
      service_type: "mostrador" | "domicilio"
      service_unit: "kg" | "pza"
      staff_role: "employee" | "admin" | "owner"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      cash_movement_kind: ["gasto", "retiro"],
      discount_key: ["none", "loyalty3", "loyalty5"],
      order_status: ["recibido", "en_proceso", "listo", "entregado"],
      payment_method: ["efectivo", "tarjeta", "transferencia"],
      payment_status: ["pendiente", "anticipo", "pagado"],
      service_type: ["mostrador", "domicilio"],
      service_unit: ["kg", "pza"],
      staff_role: ["employee", "admin", "owner"],
    },
  },
} as const
