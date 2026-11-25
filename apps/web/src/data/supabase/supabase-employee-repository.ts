// TODO (phase F): SupabaseEmployeeRepository implements EmployeeRepository.
// Tables: public.employees (+ employee_roles for roleCode), docs/spec/01-modelo-de-datos.md.
// - listRoles: select id, code, name from employee_roles (read-only for everyone).
// - list / getById: select *, employee_roles(code); map to Employee (roleCode from the join).
// - create / update: insert / update without profile_id. The trigger employees_prevent_cycle
//   raises 'supervisor_cycle': map to RuleError('supervisor_cycle').
// - remove: delete; 23503 (foreign key, e.g. vehicle_drivers) -> RuleError('in_use').
// - linkAccount: update profile_id only. Needs users.manage: the trigger employees_guard_profile
//   raises not_authorized (42501) -> ForbiddenError('users.manage'); 23505 on
//   employees_profile_id_key -> RuleError('account_taken').
export {};
