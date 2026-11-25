// TODO (phase F): Supabase catalogs implementing CatalogRepositories.
// Tables: vehicle_models, part_categories, units_of_measure, maintenance_types
// (docs/spec/01-modelo-de-datos.md). Read: data.read. Write: catalogs.manage (RLS).
// - vehicleModels.list: select *, vehicles(count) -> VehicleModelWithStats.vehicleCount.
// - create / update: 23505 (vehicle_models_brand_model_key, part_categories_name_key,
//   units_of_measure_code_key, maintenance_types_name_key) -> RuleError('duplicate').
// - remove: 23503 (a vehicle still uses the model) -> RuleError('in_use').
// - maintenanceTypes: frequency_months between 1 and 24 or null; deactivate with is_active.
export {};
