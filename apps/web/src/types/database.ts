export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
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
          brand: string;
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
          model: string;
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
          brand: string;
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
          model: string;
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
          brand?: string;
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
          model?: string;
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
      assert_fleet_admin: { Args: never; Returns: undefined };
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
      is_fleet_admin: { Args: never; Returns: boolean };
      is_valid_vehicle_file_path: {
        Args: { object_name: string };
        Returns: boolean;
      };
      normalize_code: { Args: { value: string }; Returns: string };
      remove_vehicle_photo: { Args: { p_photo_id: string }; Returns: string };
      set_primary_vehicle_photo: {
        Args: { p_photo_id: string };
        Returns: string;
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
