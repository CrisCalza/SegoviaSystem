export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string;
          changed_at: string;
          changed_by: string | null;
          details: Json;
          id: string;
          record_id: string;
          table_name: string;
        };
        Insert: {
          action: string;
          changed_at?: string;
          changed_by?: string | null;
          details?: Json;
          id?: string;
          record_id: string;
          table_name: string;
        };
        Update: {
          action?: string;
          changed_at?: string;
          changed_by?: string | null;
          details?: Json;
          id?: string;
          record_id?: string;
          table_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_log_changed_by_fkey';
            columns: ['changed_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      diagnoses: {
        Row: {
          created_at: string;
          diagnosed_on: string;
          findings: string;
          id: string;
          mileage_km: number | null;
          notes: string | null;
          reported_by: string;
          status: string;
          updated_at: string;
          vehicle_id: string;
        };
        Insert: {
          created_at?: string;
          diagnosed_on?: string;
          findings: string;
          id?: string;
          mileage_km?: number | null;
          notes?: string | null;
          reported_by: string;
          status?: string;
          updated_at?: string;
          vehicle_id: string;
        };
        Update: {
          created_at?: string;
          diagnosed_on?: string;
          findings?: string;
          id?: string;
          mileage_km?: number | null;
          notes?: string | null;
          reported_by?: string;
          status?: string;
          updated_at?: string;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'diagnoses_reported_by_fkey';
            columns: ['reported_by'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'diagnoses_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      diagnosis_items: {
        Row: {
          created_at: string;
          diagnosis_id: string;
          part_id: string;
          quantity: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          diagnosis_id: string;
          part_id: string;
          quantity: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          diagnosis_id?: string;
          part_id?: string;
          quantity?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'diagnosis_items_diagnosis_id_fkey';
            columns: ['diagnosis_id'];
            isOneToOne: false;
            referencedRelation: 'diagnoses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'diagnosis_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'diagnosis_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
        ];
      };
      employee_roles: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      employees: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          phone: string | null;
          profile_id: string | null;
          role_id: string;
          supervisor_id: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          full_name: string;
          id?: string;
          is_active?: boolean;
          phone?: string | null;
          profile_id?: string | null;
          role_id: string;
          supervisor_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          phone?: string | null;
          profile_id?: string | null;
          role_id?: string;
          supervisor_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'employees_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'employees_role_id_fkey';
            columns: ['role_id'];
            isOneToOne: false;
            referencedRelation: 'employee_roles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'employees_supervisor_id_fkey';
            columns: ['supervisor_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      fleets: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          owner_name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          owner_name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          owner_name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      inventory_movements: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          moved_on: string;
          part_id: string;
          purchase_order_item_id: string | null;
          quantity_delta: number;
          reason: string | null;
          work_order_item_id: string | null;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          kind: string;
          moved_on?: string;
          part_id: string;
          purchase_order_item_id?: string | null;
          quantity_delta: number;
          reason?: string | null;
          work_order_item_id?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          moved_on?: string;
          part_id?: string;
          purchase_order_item_id?: string | null;
          quantity_delta?: number;
          reason?: string | null;
          work_order_item_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'inventory_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inventory_movements_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'inventory_movements_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inventory_movements_purchase_order_item_id_fkey';
            columns: ['purchase_order_item_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_order_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inventory_movements_work_order_item_id_fkey';
            columns: ['work_order_item_id'];
            isOneToOne: false;
            referencedRelation: 'work_order_items';
            referencedColumns: ['id'];
          },
        ];
      };
      maintenance_type_parts: {
        Row: {
          created_at: string;
          maintenance_type_id: string;
          part_id: string;
          quantity: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          maintenance_type_id: string;
          part_id: string;
          quantity: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          maintenance_type_id?: string;
          part_id?: string;
          quantity?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'maintenance_type_parts_maintenance_type_id_fkey';
            columns: ['maintenance_type_id'];
            isOneToOne: false;
            referencedRelation: 'maintenance_types';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'maintenance_type_parts_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'maintenance_type_parts_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
        ];
      };
      maintenance_types: {
        Row: {
          created_at: string;
          description: string | null;
          frequency_months: number | null;
          id: string;
          is_active: boolean;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          frequency_months?: number | null;
          id?: string;
          is_active?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          frequency_months?: number | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      maintenances: {
        Row: {
          completed_on: string | null;
          completion_notes: string | null;
          cost: number | null;
          created_at: string;
          description: string | null;
          id: string;
          maintenance_type_id: string | null;
          mileage_km: number | null;
          notes: string | null;
          recurrence_every: number | null;
          recurrence_unit: string | null;
          scheduled_on: string;
          series_id: string;
          status: string;
          title: string;
          updated_at: string;
          vehicle_id: string;
        };
        Insert: {
          completed_on?: string | null;
          completion_notes?: string | null;
          cost?: number | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          maintenance_type_id?: string | null;
          mileage_km?: number | null;
          notes?: string | null;
          recurrence_every?: number | null;
          recurrence_unit?: string | null;
          scheduled_on: string;
          series_id?: string;
          status?: string;
          title: string;
          updated_at?: string;
          vehicle_id: string;
        };
        Update: {
          completed_on?: string | null;
          completion_notes?: string | null;
          cost?: number | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          maintenance_type_id?: string | null;
          mileage_km?: number | null;
          notes?: string | null;
          recurrence_every?: number | null;
          recurrence_unit?: string | null;
          scheduled_on?: string;
          series_id?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'maintenances_maintenance_type_id_fkey';
            columns: ['maintenance_type_id'];
            isOneToOne: false;
            referencedRelation: 'maintenance_types';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'maintenances_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      part_categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      part_compatibility: {
        Row: {
          created_at: string;
          part_id: string;
          updated_at: string;
          vehicle_model_id: string;
          year_from: number | null;
          year_to: number | null;
        };
        Insert: {
          created_at?: string;
          part_id: string;
          updated_at?: string;
          vehicle_model_id: string;
          year_from?: number | null;
          year_to?: number | null;
        };
        Update: {
          created_at?: string;
          part_id?: string;
          updated_at?: string;
          vehicle_model_id?: string;
          year_from?: number | null;
          year_to?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'part_compatibility_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'part_compatibility_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'part_compatibility_vehicle_model_id_fkey';
            columns: ['vehicle_model_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_models';
            referencedColumns: ['id'];
          },
        ];
      };
      part_files: {
        Row: {
          created_at: string;
          file_name: string;
          id: string;
          kind: string;
          mime_type: string;
          part_id: string;
          size_bytes: number;
          storage_path: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          file_name: string;
          id?: string;
          kind: string;
          mime_type: string;
          part_id: string;
          size_bytes: number;
          storage_path: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          id?: string;
          kind?: string;
          mime_type?: string;
          part_id?: string;
          size_bytes?: number;
          storage_path?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'part_files_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'part_files_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
        ];
      };
      parts: {
        Row: {
          category_id: string;
          created_at: string;
          description: string | null;
          id: string;
          internal_code: string;
          is_active: boolean;
          min_stock: number;
          name: string;
          notes: string | null;
          unit_id: string;
          updated_at: string;
        };
        Insert: {
          category_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          internal_code: string;
          is_active?: boolean;
          min_stock?: number;
          name: string;
          notes?: string | null;
          unit_id: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          internal_code?: string;
          is_active?: boolean;
          min_stock?: number;
          name?: string;
          notes?: string | null;
          unit_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'parts_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'part_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'parts_unit_id_fkey';
            columns: ['unit_id'];
            isOneToOne: false;
            referencedRelation: 'units_of_measure';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_order_files: {
        Row: {
          created_at: string;
          file_name: string;
          id: string;
          kind: string;
          mime_type: string;
          purchase_order_id: string;
          size_bytes: number;
          storage_path: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          file_name: string;
          id?: string;
          kind: string;
          mime_type: string;
          purchase_order_id: string;
          size_bytes: number;
          storage_path: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          id?: string;
          kind?: string;
          mime_type?: string;
          purchase_order_id?: string;
          size_bytes?: number;
          storage_path?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_order_files_purchase_order_id_fkey';
            columns: ['purchase_order_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_order_totals';
            referencedColumns: ['purchase_order_id'];
          },
          {
            foreignKeyName: 'purchase_order_files_purchase_order_id_fkey';
            columns: ['purchase_order_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_orders';
            referencedColumns: ['id'];
          },
        ];
      };
      purchase_order_items: {
        Row: {
          created_at: string;
          id: string;
          part_id: string;
          purchase_order_id: string;
          quantity: number;
          unit_price: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          part_id: string;
          purchase_order_id: string;
          quantity: number;
          unit_price: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          part_id?: string;
          purchase_order_id?: string;
          quantity?: number;
          unit_price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'purchase_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_order_items_purchase_order_id_fkey';
            columns: ['purchase_order_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_order_totals';
            referencedColumns: ['purchase_order_id'];
          },
          {
            foreignKeyName: 'purchase_order_items_purchase_order_id_fkey';
            columns: ['purchase_order_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_orders';
            referencedColumns: ['id'];
          },
        ];
      };
      purchase_orders: {
        Row: {
          buyer_id: string;
          created_at: string;
          created_by: string;
          diagnosis_id: string | null;
          id: string;
          invoice_date: string | null;
          invoice_number: string | null;
          maintenance_id: string | null;
          notes: string | null;
          number: number;
          ordered_on: string | null;
          received_on: string | null;
          status: string;
          supplier_id: string;
          updated_at: string;
          vehicle_id: string | null;
        };
        Insert: {
          buyer_id: string;
          created_at?: string;
          created_by?: string;
          diagnosis_id?: string | null;
          id?: string;
          invoice_date?: string | null;
          invoice_number?: string | null;
          maintenance_id?: string | null;
          notes?: string | null;
          number?: number;
          ordered_on?: string | null;
          received_on?: string | null;
          status?: string;
          supplier_id: string;
          updated_at?: string;
          vehicle_id?: string | null;
        };
        Update: {
          buyer_id?: string;
          created_at?: string;
          created_by?: string;
          diagnosis_id?: string | null;
          id?: string;
          invoice_date?: string | null;
          invoice_number?: string | null;
          maintenance_id?: string | null;
          notes?: string | null;
          number?: number;
          ordered_on?: string | null;
          received_on?: string | null;
          status?: string;
          supplier_id?: string;
          updated_at?: string;
          vehicle_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_orders_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_orders_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_orders_diagnosis_id_fkey';
            columns: ['diagnosis_id'];
            isOneToOne: false;
            referencedRelation: 'diagnoses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_orders_maintenance_id_fkey';
            columns: ['maintenance_id'];
            isOneToOne: false;
            referencedRelation: 'maintenances';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_orders_maintenance_id_fkey';
            columns: ['maintenance_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_next_maintenance';
            referencedColumns: ['maintenance_id'];
          },
          {
            foreignKeyName: 'purchase_orders_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_orders_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      role_capabilities: {
        Row: {
          capability: string;
          role: string;
        };
        Insert: {
          capability: string;
          role: string;
        };
        Update: {
          capability?: string;
          role?: string;
        };
        Relationships: [];
      };
      role_changes: {
        Row: {
          action: string;
          active_after: boolean;
          active_before: boolean;
          changed_at: string;
          changed_by: string;
          id: string;
          role_after: string;
          role_before: string;
          target_user: string;
        };
        Insert: {
          action: string;
          active_after: boolean;
          active_before: boolean;
          changed_at?: string;
          changed_by: string;
          id?: string;
          role_after: string;
          role_before: string;
          target_user: string;
        };
        Update: {
          action?: string;
          active_after?: boolean;
          active_before?: boolean;
          changed_at?: string;
          changed_by?: string;
          id?: string;
          role_after?: string;
          role_before?: string;
          target_user?: string;
        };
        Relationships: [];
      };
      salespeople: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          phone: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name: string;
          id?: string;
          is_active?: boolean;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      salesperson_assignments: {
        Row: {
          assigned_from: string;
          assigned_to: string | null;
          branch_id: string;
          created_at: string;
          id: string;
          salesperson_id: string;
          updated_at: string;
        };
        Insert: {
          assigned_from: string;
          assigned_to?: string | null;
          branch_id: string;
          created_at?: string;
          id?: string;
          salesperson_id: string;
          updated_at?: string;
        };
        Update: {
          assigned_from?: string;
          assigned_to?: string | null;
          branch_id?: string;
          created_at?: string;
          id?: string;
          salesperson_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'salesperson_assignments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'supplier_branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'salesperson_assignments_salesperson_id_fkey';
            columns: ['salesperson_id'];
            isOneToOne: false;
            referencedRelation: 'salespeople';
            referencedColumns: ['id'];
          },
        ];
      };
      storage_deletions: {
        Row: {
          created_at: string;
          id: string;
          storage_path: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          storage_path: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          storage_path?: string;
        };
        Relationships: [];
      };
      supplier_branches: {
        Row: {
          address: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          phone: string | null;
          supplier_id: string;
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          phone?: string | null;
          supplier_id: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          phone?: string | null;
          supplier_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'supplier_branches_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      supplier_parts: {
        Row: {
          created_at: string;
          lead_time_days: number | null;
          list_price: number | null;
          list_price_on: string | null;
          part_id: string;
          supplier_id: string;
          supplier_part_code: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          lead_time_days?: number | null;
          list_price?: number | null;
          list_price_on?: string | null;
          part_id: string;
          supplier_id: string;
          supplier_part_code?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          lead_time_days?: number | null;
          list_price?: number | null;
          list_price_on?: string | null;
          part_id?: string;
          supplier_id?: string;
          supplier_part_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'supplier_parts_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'supplier_parts_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'supplier_parts_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      suppliers: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          is_active: boolean;
          name: string;
          notes: string | null;
          phone: string | null;
          tax_id: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          notes?: string | null;
          phone?: string | null;
          tax_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          notes?: string | null;
          phone?: string | null;
          tax_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      units_of_measure: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      vehicle_drivers: {
        Row: {
          assigned_from: string;
          assigned_to: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          updated_at: string;
          vehicle_id: string;
        };
        Insert: {
          assigned_from: string;
          assigned_to?: string | null;
          created_at?: string;
          employee_id: string;
          id?: string;
          updated_at?: string;
          vehicle_id: string;
        };
        Update: {
          assigned_from?: string;
          assigned_to?: string | null;
          created_at?: string;
          employee_id?: string;
          id?: string;
          updated_at?: string;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vehicle_drivers_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vehicle_drivers_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicle_models: {
        Row: {
          brand: string;
          created_at: string;
          id: string;
          model: string;
          updated_at: string;
        };
        Insert: {
          brand: string;
          created_at?: string;
          id?: string;
          model: string;
          updated_at?: string;
        };
        Update: {
          brand?: string;
          created_at?: string;
          id?: string;
          model?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      vehicle_photos: {
        Row: {
          created_at: string;
          file_name: string;
          id: string;
          is_primary: boolean;
          mime_type: string;
          size_bytes: number;
          storage_path: string;
          updated_at: string;
          vehicle_id: string;
        };
        Insert: {
          created_at?: string;
          file_name: string;
          id?: string;
          is_primary?: boolean;
          mime_type: string;
          size_bytes: number;
          storage_path: string;
          updated_at?: string;
          vehicle_id: string;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          id?: string;
          is_primary?: boolean;
          mime_type?: string;
          size_bytes?: number;
          storage_path?: string;
          updated_at?: string;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vehicle_photos_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicles: {
        Row: {
          circulation_card_expires_on: string | null;
          circulation_card_file_name: string | null;
          circulation_card_mime_type: string | null;
          circulation_card_path: string | null;
          circulation_card_size_bytes: number | null;
          circulation_card_uploaded_at: string | null;
          color: string | null;
          created_at: string;
          fleet_id: string;
          fuel_type: string;
          id: string;
          internal_code: string;
          is_demo: boolean;
          mileage_km: number;
          model_id: string;
          notes: string | null;
          plate: string;
          plate_image_file_name: string | null;
          plate_image_mime_type: string | null;
          plate_image_path: string | null;
          plate_image_size_bytes: number | null;
          plate_image_uploaded_at: string | null;
          status: string;
          type: string;
          updated_at: string;
          vin: string | null;
          year: number;
        };
        Insert: {
          circulation_card_expires_on?: string | null;
          circulation_card_file_name?: string | null;
          circulation_card_mime_type?: string | null;
          circulation_card_path?: string | null;
          circulation_card_size_bytes?: number | null;
          circulation_card_uploaded_at?: string | null;
          color?: string | null;
          created_at?: string;
          fleet_id: string;
          fuel_type: string;
          id?: string;
          internal_code: string;
          is_demo?: boolean;
          mileage_km?: number;
          model_id: string;
          notes?: string | null;
          plate: string;
          plate_image_file_name?: string | null;
          plate_image_mime_type?: string | null;
          plate_image_path?: string | null;
          plate_image_size_bytes?: number | null;
          plate_image_uploaded_at?: string | null;
          status?: string;
          type: string;
          updated_at?: string;
          vin?: string | null;
          year: number;
        };
        Update: {
          circulation_card_expires_on?: string | null;
          circulation_card_file_name?: string | null;
          circulation_card_mime_type?: string | null;
          circulation_card_path?: string | null;
          circulation_card_size_bytes?: number | null;
          circulation_card_uploaded_at?: string | null;
          color?: string | null;
          created_at?: string;
          fleet_id?: string;
          fuel_type?: string;
          id?: string;
          internal_code?: string;
          is_demo?: boolean;
          mileage_km?: number;
          model_id?: string;
          notes?: string | null;
          plate?: string;
          plate_image_file_name?: string | null;
          plate_image_mime_type?: string | null;
          plate_image_path?: string | null;
          plate_image_size_bytes?: number | null;
          plate_image_uploaded_at?: string | null;
          status?: string;
          type?: string;
          updated_at?: string;
          vin?: string | null;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'vehicles_fleet_id_fkey';
            columns: ['fleet_id'];
            isOneToOne: false;
            referencedRelation: 'fleet_maintenance_alerts';
            referencedColumns: ['fleet_id'];
          },
          {
            foreignKeyName: 'vehicles_fleet_id_fkey';
            columns: ['fleet_id'];
            isOneToOne: false;
            referencedRelation: 'fleets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vehicles_fleet_id_fkey';
            columns: ['fleet_id'];
            isOneToOne: false;
            referencedRelation: 'fleets_with_stats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vehicles_model_id_fkey';
            columns: ['model_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_models';
            referencedColumns: ['id'];
          },
        ];
      };
      work_order_items: {
        Row: {
          created_at: string;
          id: string;
          part_id: string;
          quantity: number;
          unit_cost: number;
          updated_at: string;
          work_order_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          part_id: string;
          quantity: number;
          unit_cost: number;
          updated_at?: string;
          work_order_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          part_id?: string;
          quantity?: number;
          unit_cost?: number;
          updated_at?: string;
          work_order_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'work_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'work_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_order_items_work_order_id_fkey';
            columns: ['work_order_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_part_history';
            referencedColumns: ['work_order_id'];
          },
          {
            foreignKeyName: 'work_order_items_work_order_id_fkey';
            columns: ['work_order_id'];
            isOneToOne: false;
            referencedRelation: 'work_order_totals';
            referencedColumns: ['work_order_id'];
          },
          {
            foreignKeyName: 'work_order_items_work_order_id_fkey';
            columns: ['work_order_id'];
            isOneToOne: false;
            referencedRelation: 'work_orders';
            referencedColumns: ['id'];
          },
        ];
      };
      work_orders: {
        Row: {
          closed_on: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          diagnosis_id: string | null;
          id: string;
          maintenance_id: string | null;
          mechanic_id: string;
          mileage_km: number | null;
          notes: string | null;
          number: number;
          opened_on: string;
          status: string;
          updated_at: string;
          vehicle_id: string;
        };
        Insert: {
          closed_on?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          diagnosis_id?: string | null;
          id?: string;
          maintenance_id?: string | null;
          mechanic_id: string;
          mileage_km?: number | null;
          notes?: string | null;
          number?: number;
          opened_on?: string;
          status?: string;
          updated_at?: string;
          vehicle_id: string;
        };
        Update: {
          closed_on?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          diagnosis_id?: string | null;
          id?: string;
          maintenance_id?: string | null;
          mechanic_id?: string;
          mileage_km?: number | null;
          notes?: string | null;
          number?: number;
          opened_on?: string;
          status?: string;
          updated_at?: string;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'work_orders_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_orders_diagnosis_id_fkey';
            columns: ['diagnosis_id'];
            isOneToOne: false;
            referencedRelation: 'diagnoses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_orders_maintenance_id_fkey';
            columns: ['maintenance_id'];
            isOneToOne: false;
            referencedRelation: 'maintenances';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_orders_maintenance_id_fkey';
            columns: ['maintenance_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_next_maintenance';
            referencedColumns: ['maintenance_id'];
          },
          {
            foreignKeyName: 'work_orders_mechanic_id_fkey';
            columns: ['mechanic_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_orders_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      fleet_maintenance_alerts: {
        Row: {
          due_soon_count: number | null;
          fleet_id: string | null;
          overdue_count: number | null;
        };
        Relationships: [];
      };
      fleets_with_stats: {
        Row: {
          created_at: string | null;
          description: string | null;
          id: string | null;
          name: string | null;
          owner_name: string | null;
          updated_at: string | null;
          vehicle_count: number | null;
        };
        Relationships: [];
      };
      inventory_stock: {
        Row: {
          below_min: boolean | null;
          min_stock: number | null;
          part_id: string | null;
          stock: number | null;
        };
        Relationships: [];
      };
      part_last_purchase_price: {
        Row: {
          part_id: string | null;
          received_on: string | null;
          unit_price: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'purchase_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
        ];
      };
      purchase_order_totals: {
        Row: {
          items_count: number | null;
          purchase_order_id: string | null;
          total: number | null;
        };
        Relationships: [];
      };
      salesperson_current_branch: {
        Row: {
          assigned_from: string | null;
          branch_id: string | null;
          salesperson_id: string | null;
        };
        Insert: {
          assigned_from?: string | null;
          branch_id?: string | null;
          salesperson_id?: string | null;
        };
        Update: {
          assigned_from?: string | null;
          branch_id?: string | null;
          salesperson_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'salesperson_assignments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'supplier_branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'salesperson_assignments_salesperson_id_fkey';
            columns: ['salesperson_id'];
            isOneToOne: false;
            referencedRelation: 'salespeople';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicle_current_driver: {
        Row: {
          assigned_from: string | null;
          employee_id: string | null;
          vehicle_id: string | null;
        };
        Insert: {
          assigned_from?: string | null;
          employee_id?: string | null;
          vehicle_id?: string | null;
        };
        Update: {
          assigned_from?: string | null;
          employee_id?: string | null;
          vehicle_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'vehicle_drivers_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vehicle_drivers_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicle_next_maintenance: {
        Row: {
          days_until: number | null;
          fleet_id: string | null;
          maintenance_id: string | null;
          scheduled_on: string | null;
          state: string | null;
          title: string | null;
          vehicle_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'maintenances_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vehicles_fleet_id_fkey';
            columns: ['fleet_id'];
            isOneToOne: false;
            referencedRelation: 'fleet_maintenance_alerts';
            referencedColumns: ['fleet_id'];
          },
          {
            foreignKeyName: 'vehicles_fleet_id_fkey';
            columns: ['fleet_id'];
            isOneToOne: false;
            referencedRelation: 'fleets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vehicles_fleet_id_fkey';
            columns: ['fleet_id'];
            isOneToOne: false;
            referencedRelation: 'fleets_with_stats';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicle_part_history: {
        Row: {
          closed_on: string | null;
          part_id: string | null;
          quantity: number | null;
          unit_cost: number | null;
          vehicle_id: string | null;
          work_order_id: string | null;
          work_order_number: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'work_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_stock';
            referencedColumns: ['part_id'];
          },
          {
            foreignKeyName: 'work_order_items_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_orders_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      work_order_totals: {
        Row: {
          items_count: number | null;
          total_cost: number | null;
          work_order_id: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      adjust_inventory: {
        Args: { p_part_id: string; p_quantity_delta: number; p_reason: string };
        Returns: {
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          moved_on: string;
          part_id: string;
          purchase_order_item_id: string | null;
          quantity_delta: number;
          reason: string | null;
          work_order_item_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'inventory_movements';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      approve_diagnosis: {
        Args: { p_diagnosis_id: string; p_mechanic_id: string };
        Returns: Json;
      };
      assert_capability: { Args: { p_capability: string }; Returns: undefined };
      assign_role: {
        Args: { p_role: string; p_user_id: string };
        Returns: undefined;
      };
      assign_vehicle_driver: {
        Args: {
          p_assigned_from: string;
          p_employee_id: string;
          p_vehicle_id: string;
        };
        Returns: {
          assigned_from: string;
          assigned_to: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          updated_at: string;
          vehicle_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'vehicle_drivers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      change_user_access: {
        Args: {
          p_action: string;
          p_active: boolean;
          p_role: string;
          p_user_id: string;
        };
        Returns: {
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      close_work_order: {
        Args: { p_mileage_km: number; p_notes: string; p_work_order_id: string };
        Returns: Json;
      };
      complete_maintenance: {
        Args: {
          p_completed_on: string;
          p_cost?: number;
          p_maintenance_id: string;
          p_mileage_km?: number;
          p_next_scheduled_on?: string;
          p_notes?: string;
        };
        Returns: Json;
      };
      create_work_order_for_maintenance: {
        Args: { p_maintenance_id: string; p_mechanic_id: string };
        Returns: Json;
      };
      delete_demo_vehicles: { Args: never; Returns: number };
      demo_vehicle_count: { Args: never; Returns: number };
      end_vehicle_driver: {
        Args: { p_vehicle_id: string };
        Returns: {
          assigned_from: string;
          assigned_to: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          updated_at: string;
          vehicle_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'vehicle_drivers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      has_capability: { Args: { p_capability: string }; Returns: boolean };
      is_fleet_admin: { Args: never; Returns: boolean };
      is_valid_vehicle_file_path: {
        Args: { object_name: string };
        Returns: boolean;
      };
      list_users: {
        Args: never;
        Returns: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: string;
        }[];
      };
      move_salesperson: {
        Args: {
          p_assigned_from: string;
          p_branch_id: string;
          p_salesperson_id: string;
        };
        Returns: {
          assigned_from: string;
          assigned_to: string | null;
          branch_id: string;
          created_at: string;
          id: string;
          salesperson_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'salesperson_assignments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_capabilities: { Args: never; Returns: string[] };
      normalize_code: { Args: { value: string }; Returns: string };
      receive_purchase_order: {
        Args: {
          p_invoice_date: string;
          p_invoice_number: string;
          p_order_id: string;
        };
        Returns: number;
      };
      remove_vehicle_photo: { Args: { p_photo_id: string }; Returns: string };
      set_primary_vehicle_photo: {
        Args: { p_photo_id: string };
        Returns: string;
      };
      set_user_active: {
        Args: { p_active: boolean; p_user_id: string };
        Returns: undefined;
      };
      sv_today: { Args: never; Returns: string };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
