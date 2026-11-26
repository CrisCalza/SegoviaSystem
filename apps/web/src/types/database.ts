export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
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
            foreignKeyName: 'maintenances_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
        ];
      };
      part_attachments: {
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
            foreignKeyName: 'part_attachments_part_id_fkey';
            columns: ['part_id'];
            isOneToOne: false;
            referencedRelation: 'parts';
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
      parts: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          notes: string | null;
          part_number: string | null;
          purchase_date: string | null;
          purchased_from: string;
          quantity: number;
          unit_cost: number | null;
          updated_at: string;
          vehicle_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          notes?: string | null;
          part_number?: string | null;
          purchase_date?: string | null;
          purchased_from: string;
          quantity: number;
          unit_cost?: number | null;
          updated_at?: string;
          vehicle_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          part_number?: string | null;
          purchase_date?: string | null;
          purchased_from?: string;
          quantity?: number;
          unit_cost?: number | null;
          updated_at?: string;
          vehicle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'parts_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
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
    };
    Functions: {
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
      my_capabilities: { Args: never; Returns: string[] };
      normalize_code: { Args: { value: string }; Returns: string };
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
