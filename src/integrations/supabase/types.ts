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
      corporate_settings: {
        Row: {
          address: string
          certificate_max_mb: number
          company_name: string
          document_retention_years: number | null
          id: string
          medical_cycle_day: number
          medical_cycle_month: number
          reminder_interval_days: number
          representative_name: string
          tax_id: string
          territory: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string
          certificate_max_mb?: number
          company_name?: string
          document_retention_years?: number | null
          id?: string
          medical_cycle_day?: number
          medical_cycle_month?: number
          reminder_interval_days?: number
          representative_name?: string
          tax_id?: string
          territory?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string
          certificate_max_mb?: number
          company_name?: string
          document_retention_years?: number | null
          id?: string
          medical_cycle_day?: number
          medical_cycle_month?: number
          reminder_interval_days?: number
          representative_name?: string
          tax_id?: string
          territory?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      document_operations: {
        Row: {
          choice: string | null
          confirmed_at: string | null
          corporate_snapshot: NonNullable<Json>
          created_at: string
          error_code: string | null
          expires_at: string
          id: string
          presented_hash: string
          preview_path: string
          previous_signature_id: string | null
          request_id: string
          signature_hash: string | null
          status: string
          template_id: string
          worker_id: string
          worker_snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          choice?: string | null
          confirmed_at?: string | null
          corporate_snapshot: NonNullable<Json>
          created_at?: string
          error_code?: string | null
          expires_at?: string
          id?: string
          presented_hash: string
          preview_path: string
          previous_signature_id?: string | null
          request_id: string
          signature_hash?: string | null
          status?: string
          template_id: string
          worker_id: string
          worker_snapshot: NonNullable<Json>
        }
        Update: {
          choice?: string | null
          confirmed_at?: string | null
          corporate_snapshot?: NonNullable<Json>
          created_at?: string
          error_code?: string | null
          expires_at?: string
          id?: string
          presented_hash?: string
          preview_path?: string
          previous_signature_id?: string | null
          request_id?: string
          signature_hash?: string | null
          status?: string
          template_id?: string
          worker_id?: string
          worker_snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "document_operations_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_operations_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "document_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_operations_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      document_requests: {
        Row: {
          assigned_at: string
          choice: string | null
          doc_type: string
          exercise_year: number | null
          id: string
          is_legally_mandatory: boolean
          last_reminder_at: string | null
          reminder_count: number
          signed_at: string | null
          signed_document_hash: string | null
          signed_document_path: string | null
          status: string
          template_id: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          choice?: string | null
          doc_type: string
          exercise_year?: number | null
          id?: string
          is_legally_mandatory?: boolean
          last_reminder_at?: string | null
          reminder_count?: number
          signed_at?: string | null
          signed_document_hash?: string | null
          signed_document_path?: string | null
          status: string
          template_id?: string | null
          worker_id: string
        }
        Update: {
          assigned_at?: string
          choice?: string | null
          doc_type?: string
          exercise_year?: number | null
          id?: string
          is_legally_mandatory?: boolean
          last_reminder_at?: string | null
          reminder_count?: number
          signed_at?: string | null
          signed_document_hash?: string | null
          signed_document_path?: string | null
          status?: string
          template_id?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_requests_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "document_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_requests_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      document_templates: {
        Row: {
          created_at: string
          created_by: string | null
          doc_type: string
          file_name: string | null
          file_path: string | null
          id: string
          is_active: boolean
          sha256: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          doc_type: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          is_active?: boolean
          sha256: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          doc_type?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          is_active?: boolean
          sha256?: string
          version?: number
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          created_at: string
          dni: string
          id: string
          success: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dni: string
          id?: string
          success: boolean
        }
        Update: {
          created_at?: string
          dni?: string
          id?: string
          success?: boolean
        }
        Relationships: []
      }
      medical_authorizations: {
        Row: {
          authorized_by: string | null
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          authorized_by?: string | null
          created_at?: string
          user_id: string
        }
        Update: {
          authorized_by?: string | null
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      portal_documents: {
        Row: {
          doc_key: string
          file_name: string
          file_path: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          doc_key: string
          file_name: string
          file_path: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          doc_key?: string
          file_name?: string
          file_path?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      portal_notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          read_at: string | null
          request_id: string | null
          title: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          read_at?: string | null
          request_id?: string | null
          title: string
          worker_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          read_at?: string | null
          request_id?: string | null
          title?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_notifications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      signature_audit: {
        Row: {
          auth_method: string | null
          choice: string | null
          declaration_text: string | null
          doc_type: string | null
          error_code: string | null
          file_path: string | null
          id: string
          operation_id: string
          presented_hash: string | null
          request_id: string | null
          result: string
          server_at: string
          signed_pdf_hash: string | null
          template_hash: string | null
          template_version: number | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth_method?: string | null
          choice?: string | null
          declaration_text?: string | null
          doc_type?: string | null
          error_code?: string | null
          file_path?: string | null
          id?: string
          operation_id: string
          presented_hash?: string | null
          request_id?: string | null
          result: string
          server_at?: string
          signed_pdf_hash?: string | null
          template_hash?: string | null
          template_version?: number | null
          worker_id?: string | null
        }
        Update: {
          auth_method?: string | null
          choice?: string | null
          declaration_text?: string | null
          doc_type?: string | null
          error_code?: string | null
          file_path?: string | null
          id?: string
          operation_id?: string
          presented_hash?: string | null
          request_id?: string | null
          result?: string
          server_at?: string
          signed_pdf_hash?: string | null
          template_hash?: string | null
          template_version?: number | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signature_audit_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signature_audit_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      signatures: {
        Row: {
          auth_method: string | null
          choice: string | null
          content_hash: string
          corporate_snapshot: Json | null
          declaration_text: string | null
          doc_key: string
          doc_version: string
          id: string
          operation_id: string | null
          presented_hash: string | null
          request_id: string | null
          result: string
          signature_path: string
          signed_at: string
          signed_pdf_hash: string | null
          signed_pdf_path: string | null
          signer_name: string
          template_hash: string | null
          user_agent: string | null
          worker_id: string
          worker_snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          auth_method?: string | null
          choice?: string | null
          content_hash: string
          corporate_snapshot?: Json | null
          declaration_text?: string | null
          doc_key: string
          doc_version: string
          id?: string
          operation_id?: string | null
          presented_hash?: string | null
          request_id?: string | null
          result?: string
          signature_path: string
          signed_at?: string
          signed_pdf_hash?: string | null
          signed_pdf_path?: string | null
          signer_name: string
          template_hash?: string | null
          user_agent?: string | null
          worker_id: string
          worker_snapshot?: Json | null
        }
        Update: {
          auth_method?: string | null
          choice?: string | null
          content_hash?: string
          corporate_snapshot?: Json | null
          declaration_text?: string | null
          doc_key?: string
          doc_version?: string
          id?: string
          operation_id?: string | null
          presented_hash?: string | null
          request_id?: string | null
          result?: string
          signature_path?: string
          signed_at?: string
          signed_pdf_hash?: string | null
          signed_pdf_path?: string | null
          signer_name?: string
          template_hash?: string | null
          user_agent?: string | null
          worker_id?: string
          worker_snapshot?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "signatures_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signatures_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      worker_files: {
        Row: {
          created_at: string
          detected_mime: string | null
          file_name: string
          file_size: number | null
          id: string
          kind: string
          path: string
          rejection_reason: string | null
          replaced_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sha256: string | null
          validation_status: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detected_mime?: string | null
          file_name: string
          file_size?: number | null
          id?: string
          kind: string
          path: string
          rejection_reason?: string | null
          replaced_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sha256?: string | null
          validation_status?: string | null
          worker_id: string
        }
        Update: {
          created_at?: string
          detected_mime?: string | null
          file_name?: string
          file_size?: number | null
          id?: string
          kind?: string
          path?: string
          rejection_reason?: string | null
          replaced_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sha256?: string | null
          validation_status?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_files_replaced_by_fkey"
            columns: ["replaced_by"]
            isOneToOne: false
            referencedRelation: "worker_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_files_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      workers: {
        Row: {
          active: boolean
          birth_code: string
          contract_path: string | null
          created_at: string
          dni: string
          establishment: string | null
          full_name: string
          id: string
          is_master: boolean
          medical_surveillance_mandatory: boolean
          requires_food_certificate: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          birth_code: string
          contract_path?: string | null
          created_at?: string
          dni: string
          establishment?: string | null
          full_name: string
          id?: string
          is_master?: boolean
          medical_surveillance_mandatory?: boolean
          requires_food_certificate?: boolean
          user_id?: string | null
        }
        Update: {
          active?: boolean
          birth_code?: string
          contract_path?: string | null
          created_at?: string
          dni?: string
          establishment?: string | null
          full_name?: string
          id?: string
          is_master?: boolean
          medical_surveillance_mandatory?: boolean
          requires_food_certificate?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_medical: { Args: Record<PropertyKey, never>; Returns: boolean }
      claim_document_operation: {
        Args: { p_id: string; p_signature_hash: string; p_worker_id: string }
        Returns: string
      }
      current_worker_id: { Args: Record<PropertyKey, never>; Returns: string }
      ensure_worker_documents: {
        Args: { p_worker_id: string }
        Returns: undefined
      }
      finalize_document_signature: {
        Args: { p_payload: Json }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      process_document_calendar: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      publish_document_template: {
        Args: {
          p_created_by: string
          p_doc_type: string
          p_file_name: string
          p_file_path: string
          p_sha256: string
        }
        Returns: string
      }
      register_worker_certificate: {
        Args: {
          p_detected_mime: string
          p_file_name: string
          p_file_size: number
          p_path: string
          p_request_id: string
          p_sha256: string
          p_worker_id: string
        }
        Returns: string
      }
      review_worker_certificate: {
        Args: {
          p_decision: string
          p_file_id: string
          p_reason: string
          p_reviewed_by: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
