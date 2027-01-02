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
      comandas_access: {
        Row: {
          role: string
          store: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role: string
          store?: string | null
          user_id: string
        }
        Update: {
          role?: string
          store?: string | null
          user_id?: string
        }
        Relationships: []
      }
      comandas_kv: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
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
      order_access_attempts: {
        Row: {
          created_at: string
          fingerprint: string
          id: number
          shop_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fingerprint: string
          id?: never
          shop_id?: string | null
        }
        Update: {
          created_at?: string
          fingerprint?: string
          id?: never
          shop_id?: string | null
        }
        Relationships: []
      }
      order_categories: {
        Row: {
          active: boolean
          id: string
          name: string
          position: number
          provider: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: string
          name: string
          position?: number
          provider: string
        }
        Update: {
          active?: boolean
          id?: string
          name?: string
          position?: number
          provider?: string
        }
        Relationships: []
      }
      order_devices: {
        Row: {
          created_at: string
          expires_at: string
          pin_version: number
          revoked_at: string | null
          session_id: string
          shop_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          pin_version: number
          revoked_at?: string | null
          session_id: string
          shop_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          pin_version?: number
          revoked_at?: string | null
          session_id?: string
          shop_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_devices_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "order_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      order_history_lines: {
        Row: {
          category_name: string
          format: string
          id: string
          out_of_stock: boolean
          pending: number
          product_id: string
          product_name: string
          purchase_id: string
          purchased: number
          quantity: number
          shop_id: string
          shop_name: string
        }
        ComputedFields: never
        Insert: {
          category_name: string
          format: string
          id?: string
          out_of_stock: boolean
          pending: number
          product_id: string
          product_name: string
          purchase_id: string
          purchased: number
          quantity: number
          shop_id: string
          shop_name: string
        }
        Update: {
          category_name?: string
          format?: string
          id?: string
          out_of_stock?: boolean
          pending?: number
          product_id?: string
          product_name?: string
          purchase_id?: string
          purchased?: number
          quantity?: number
          shop_id?: string
          shop_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_history_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "order_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_history_lines_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "order_purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_history_lines_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "order_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      order_lines: {
        Row: {
          out_of_stock: boolean
          product_id: string
          purchased: number
          quantity: number
          revision: number
          shop_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          out_of_stock?: boolean
          product_id: string
          purchased?: number
          quantity?: number
          revision?: number
          shop_id: string
          updated_at?: string
        }
        Update: {
          out_of_stock?: boolean
          product_id?: string
          purchased?: number
          quantity?: number
          revision?: number
          shop_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "order_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_lines_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "order_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      order_operations: {
        Row: {
          action: string
          created_at: string
          id: string
          result: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id: string
          result: NonNullable<Json>
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          result?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      order_products: {
        Row: {
          active: boolean
          archived: boolean
          category_id: string
          format: string
          id: string
          name: string
          notes: string
          position: number
          promotion: string
          provider: string
          seed_key: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          archived?: boolean
          category_id: string
          format?: string
          id?: string
          name: string
          notes?: string
          position?: number
          promotion?: string
          provider: string
          seed_key?: string | null
        }
        Update: {
          active?: boolean
          archived?: boolean
          category_id?: string
          format?: string
          id?: string
          name?: string
          notes?: string
          position?: number
          promotion?: string
          provider?: string
          seed_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "order_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      order_purchases: {
        Row: {
          created_by: string
          finished_at: string | null
          id: string
          observations: string
          prepared_snapshot: Json | null
          provider: string
          shop_id: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          finished_at?: string | null
          id?: string
          observations?: string
          prepared_snapshot?: Json | null
          provider: string
          shop_id?: string | null
          started_at?: string
          status?: string
        }
        Update: {
          created_by?: string
          finished_at?: string | null
          id?: string
          observations?: string
          prepared_snapshot?: Json | null
          provider?: string
          shop_id?: string | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_purchases_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "order_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      order_roles: {
        Row: {
          role: string
          shop_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role: string
          shop_id?: string | null
          user_id: string
        }
        Update: {
          role?: string
          shop_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_roles_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "order_shops"
            referencedColumns: ["id"]
          },
        ]
      }
      order_settings: {
        Row: {
          drinks_phone: string
          id: string
        }
        ComputedFields: never
        Insert: {
          drinks_phone?: string
          id?: string
        }
        Update: {
          drinks_phone?: string
          id?: string
        }
        Relationships: []
      }
      order_shops: {
        Row: {
          active: boolean
          auth_user_id: string | null
          id: string
          last_drinks_at: string | null
          last_market_at: string | null
          name: string
          pin_hash: string | null
          pin_version: number
          position: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auth_user_id?: string | null
          id?: string
          last_drinks_at?: string | null
          last_market_at?: string | null
          name: string
          pin_hash?: string | null
          pin_version?: number
          position?: number
          slug: string
        }
        Update: {
          active?: boolean
          auth_user_id?: string | null
          id?: string
          last_drinks_at?: string | null
          last_market_at?: string | null
          name?: string
          pin_hash?: string | null
          pin_version?: number
          position?: number
          slug?: string
        }
        Relationships: []
      }
      payroll_import_batches: {
        Row: {
          created_at: string
          created_by: string
          page_count: number
          period: string
          source_sha256: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          page_count: number
          period: string
          source_sha256: string
        }
        Update: {
          created_at?: string
          created_by?: string
          page_count?: number
          period?: string
          source_sha256?: string
        }
        Relationships: []
      }
      payroll_verified_access: {
        Row: {
          factor_id: string
          manage_payrolls: boolean
          user_id: string
          verified_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          factor_id: string
          manage_payrolls?: boolean
          user_id: string
          verified_at?: string
          worker_id: string
        }
        Update: {
          factor_id?: string
          manage_payrolls?: boolean
          user_id?: string
          verified_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_verified_access_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: true
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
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
      vacation_audit: {
        Row: {
          action: string
          actor_id: string | null
          at: string
          id: number
          next: Json | null
          previous: Json | null
          worker_id: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          at?: string
          id?: never
          next?: Json | null
          previous?: Json | null
          worker_id?: string | null
          year: number
        }
        Update: {
          action?: string
          actor_id?: string | null
          at?: string
          id?: never
          next?: Json | null
          previous?: Json | null
          worker_id?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "vacation_audit_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      vacation_blocks: {
        Row: {
          day: string
        }
        ComputedFields: never
        Insert: {
          day: string
        }
        Update: {
          day?: string
        }
        Relationships: []
      }
      vacation_company: {
        Row: {
          end_date: string | null
          start_date: string
          worker_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          end_date?: never
          start_date: string
          worker_id: string
          year: number
        }
        Update: {
          end_date?: never
          start_date?: string
          worker_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "vacation_company_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      vacation_requests: {
        Row: {
          end_date: string | null
          note: string | null
          start_date: string
          status: string
          updated_at: string
          updated_by: string | null
          version: number
          worker_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          end_date?: never
          note?: string | null
          start_date: string
          status: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          worker_id: string
          year: number
        }
        Update: {
          end_date?: never
          note?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          worker_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "vacation_requests_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      vacation_settings: {
        Row: {
          enabled: boolean
          id: boolean
          manager_worker_id: string | null
          overlap_mode: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: boolean
          manager_worker_id?: string | null
          overlap_mode?: string | null
        }
        Update: {
          enabled?: boolean
          id?: boolean
          manager_worker_id?: string | null
          overlap_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vacation_settings_manager_worker_id_fkey"
            columns: ["manager_worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      work_schedule_versions: {
        Row: {
          contract_basis: string | null
          contract_minutes: number | null
          created_at: string
          created_by: string
          effective_from: string
          home_store: string | null
          planned_minutes: number
          revision: number
          shifts: NonNullable<Json>
          state: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          contract_basis?: string | null
          contract_minutes?: number | null
          created_at?: string
          created_by: string
          effective_from: string
          home_store?: string | null
          planned_minutes: number
          revision: number
          shifts?: NonNullable<Json>
          state: string
          worker_id: string
        }
        Update: {
          contract_basis?: string | null
          contract_minutes?: number | null
          created_at?: string
          created_by?: string
          effective_from?: string
          home_store?: string | null
          planned_minutes?: number
          revision?: number
          shifts?: NonNullable<Json>
          state?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_schedule_versions_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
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
      worker_payrolls: {
        Row: {
          file_sha256: string
          id: string
          pages: number[]
          period: string
          published_at: string
          source_sha256: string
          storage_path: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          file_sha256: string
          id?: string
          pages: number[]
          period: string
          published_at?: string
          source_sha256: string
          storage_path: string
          worker_id: string
        }
        Update: {
          file_sha256?: string
          id?: string
          pages?: number[]
          period?: string
          published_at?: string
          source_sha256?: string
          storage_path?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_payrolls_source_sha256_fkey"
            columns: ["source_sha256"]
            isOneToOne: false
            referencedRelation: "payroll_import_batches"
            referencedColumns: ["source_sha256"]
          },
          {
            foreignKeyName: "worker_payrolls_worker_id_fkey"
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
      can_access_payrolls: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_medical: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_manage_payrolls: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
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
      order_change_quantity: {
        Args: {
          p_delta: number
          p_operation: string
          p_product: string
          p_revision: number
          p_shop: string
          p_user: string
          p_value: number
        }
        Returns: Json
      }
      order_check_pin: {
        Args: { p_fingerprint: string; p_pin: string; p_shop: string }
        Returns: boolean
      }
      order_current_shop: { Args: Record<PropertyKey, never>; Returns: string }
      order_finish_drinks: {
        Args: { p_purchase: string; p_user: string }
        Returns: string
      }
      order_finish_market: {
        Args: { p_purchase: string; p_user: string }
        Returns: string
      }
      order_is_master: { Args: Record<PropertyKey, never>; Returns: boolean }
      order_mark_market: {
        Args: {
          p_mark: string
          p_operation: string
          p_product: string
          p_purchase: string
          p_user: string
        }
        Returns: undefined
      }
      order_prepare_drinks: {
        Args: { p_shop: string; p_user: string }
        Returns: string
      }
      order_set_shop_pin: {
        Args: { p_pin: string; p_shop: string; p_user: string }
        Returns: undefined
      }
      order_start_market: { Args: { p_user: string }; Returns: string }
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
      publish_payroll_batch: {
        Args: {
          p_items: Json
          p_page_count: number
          p_period: string
          p_source_sha256: string
        }
        Returns: number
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
      vacation_admin_calendar: { Args: { p_year: number }; Returns: Json }
      vacation_calendar: { Args: { p_year: number }; Returns: Json }
      vacation_can_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      vacation_command: { Args: { p_command: Json }; Returns: Json }
      vacation_is_manager: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      vacation_today: { Args: Record<PropertyKey, never>; Returns: string }
      vacation_worker_id: { Args: Record<PropertyKey, never>; Returns: string }
      work_schedule_admin_list: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      work_schedule_can_manage: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      work_schedule_save: { Args: { p: Json }; Returns: Json }
      work_schedule_total: { Args: { p_shifts: Json }; Returns: number }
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
