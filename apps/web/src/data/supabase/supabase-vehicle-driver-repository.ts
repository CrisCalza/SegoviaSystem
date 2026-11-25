// TODO (phase F): SupabaseVehicleDriverRepository implements VehicleDriverRepository.
// Table public.vehicle_drivers is read-only through the API (data.read); writes go through RPCs.
// - listByVehicle: select * where vehicle_id order by assigned_from desc.
// - listCurrentByEmployee: select * where employee_id and assigned_to is null
//   (or the view vehicle_current_driver).
// - assign: rpc assign_vehicle_driver(p_vehicle_id, p_employee_id, p_assigned_from).
//   Errors (message = code): invalid_driver, vehicle_out_of_service, invalid_date,
//   already_assigned -> RuleError(code); not_authorized (42501) -> ForbiddenError('vehicles.edit');
//   not_found (P0002) -> NotFoundError('Vehicle').
// - end: rpc end_vehicle_driver(p_vehicle_id); no_active_assignment -> RuleError.
export {};
