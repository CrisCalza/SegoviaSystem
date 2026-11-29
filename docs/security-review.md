# Revisión de seguridad de las migraciones

Generado con `pnpm security:summary` (PGlite, sin red). No se edita a mano: se regenera con cada migración, y una prueba de Vitest falla si quedó desactualizado.

Por migración: tablas con RLS, permisos para `authenticated`, funciones (security definer y quién las ejecuta), políticas con las capacidades que validan y capacidades por rol. `anon` y `PUBLIC` no reciben nada: lo exige `src/data/supabase/invariants.test.ts`.

## 20261124120000_base_profiles.sql

**RLS activado**

- `public.profiles`

**Permisos de tabla para authenticated**

- `public.profiles`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `handle_new_user()`: security definer, sin EXECUTE para authenticated
- nueva `is_fleet_admin()`: security definer, authenticated la ejecuta
- nueva `normalize_code(text)`: security invoker, authenticated la ejecuta
- nueva `set_updated_at()`: security invoker, sin EXECUTE para authenticated
- nueva `sv_today()`: security invoker, authenticated la ejecuta

**Políticas**

- nueva `public.profiles / profiles_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.profiles / profiles_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.profiles / profiles_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.profiles / profiles_admin_update` (UPDATE, authenticated): sin has_capability
- nueva `public.profiles / profiles_select_own` (SELECT, authenticated): sin has_capability

## 20261124120100_fleet_tables.sql

**RLS activado**

- `public.fleets`
- `public.maintenances`
- `public.part_attachments`
- `public.parts`
- `public.storage_deletions`
- `public.vehicle_photos`
- `public.vehicles`

**Permisos de tabla para authenticated**

- `public.fleets`: DELETE, INSERT, SELECT, UPDATE
- `public.maintenances`: DELETE, INSERT, SELECT, UPDATE
- `public.part_attachments`: DELETE, INSERT, SELECT, UPDATE
- `public.parts`: DELETE, INSERT, SELECT, UPDATE
- `public.storage_deletions`: DELETE, SELECT
- `public.vehicle_photos`: DELETE, INSERT, SELECT, UPDATE
- `public.vehicles`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `maintenances_guard_update()`: security invoker, sin EXECUTE para authenticated
- nueva `normalize_vehicle_codes()`: security invoker, sin EXECUTE para authenticated
- nueva `queue_storage_deletion_from_row()`: security definer, sin EXECUTE para authenticated
- nueva `queue_vehicle_file_deletions()`: security definer, sin EXECUTE para authenticated
- nueva `vehicle_photos_before_insert()`: security invoker, sin EXECUTE para authenticated

**Políticas**

- nueva `public.fleets / fleets_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.fleets / fleets_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.fleets / fleets_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.fleets / fleets_admin_update` (UPDATE, authenticated): sin has_capability
- nueva `public.maintenances / maintenances_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.maintenances / maintenances_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.maintenances / maintenances_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.maintenances / maintenances_admin_update` (UPDATE, authenticated): sin has_capability
- nueva `public.part_attachments / part_attachments_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.part_attachments / part_attachments_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.part_attachments / part_attachments_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.part_attachments / part_attachments_admin_update` (UPDATE, authenticated): sin has_capability
- nueva `public.parts / parts_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.parts / parts_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.parts / parts_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.parts / parts_admin_update` (UPDATE, authenticated): sin has_capability
- nueva `public.storage_deletions / storage_deletions_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.storage_deletions / storage_deletions_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.vehicle_photos / vehicle_photos_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.vehicle_photos / vehicle_photos_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.vehicle_photos / vehicle_photos_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.vehicle_photos / vehicle_photos_admin_update` (UPDATE, authenticated): sin has_capability
- nueva `public.vehicles / vehicles_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `public.vehicles / vehicles_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `public.vehicles / vehicles_admin_select` (SELECT, authenticated): sin has_capability
- nueva `public.vehicles / vehicles_admin_update` (UPDATE, authenticated): sin has_capability

## 20261124120200_functions_views.sql

**Permisos de tabla para authenticated**

- `public.fleet_maintenance_alerts`: SELECT
- `public.fleets_with_stats`: SELECT
- `public.vehicle_next_maintenance`: SELECT

**Funciones**

- nueva `assert_fleet_admin()`: security invoker, authenticated la ejecuta
- nueva `complete_maintenance(uuid,date,integer,numeric,text,date)`: security invoker, authenticated la ejecuta
- nueva `delete_demo_vehicles()`: security invoker, authenticated la ejecuta
- nueva `demo_vehicle_count()`: security invoker, authenticated la ejecuta
- nueva `remove_vehicle_photo(uuid)`: security invoker, authenticated la ejecuta
- nueva `set_primary_vehicle_photo(uuid)`: security invoker, authenticated la ejecuta

## 20261124120300_storage_vehicle_files.sql

**Funciones**

- nueva `is_valid_vehicle_file_path(text)`: security invoker, authenticated la ejecuta

**Políticas**

- nueva `storage.objects / vehicle_files_admin_delete` (DELETE, authenticated): sin has_capability
- nueva `storage.objects / vehicle_files_admin_insert` (INSERT, authenticated): sin has_capability
- nueva `storage.objects / vehicle_files_admin_select` (SELECT, authenticated): sin has_capability
- nueva `storage.objects / vehicle_files_admin_update` (UPDATE, authenticated): sin has_capability

## 20261124130000_revoke_rls_auto_enable.sql

Sin cambios de seguridad.

## 20261125120000_roles_capabilities.sql

**RLS activado**

- `public.role_capabilities`
- `public.role_changes`

**Permisos de tabla para authenticated**

- `public.role_capabilities`: SELECT
- `public.role_changes`: SELECT
- `public.part_attachments`: DELETE, INSERT, SELECT, UPDATE → DELETE, INSERT, SELECT
- `public.profiles`: DELETE, INSERT, SELECT, UPDATE → SELECT
- `public.vehicle_photos`: DELETE, INSERT, SELECT, UPDATE → DELETE, INSERT, SELECT

**Permisos de columna para authenticated**

- `public.part_attachments.kind`: UPDATE
- `public.vehicle_photos.is_primary`: UPDATE

**Funciones**

- nueva `assert_capability(text)`: security invoker, authenticated la ejecuta
- nueva `assign_role(uuid,text)`: security definer, authenticated la ejecuta
- nueva `change_user_access(uuid,text,boolean,text)`: security definer, sin EXECUTE para authenticated
- nueva `has_capability(text)`: security definer, authenticated la ejecuta
- nueva `list_users()`: security definer, authenticated la ejecuta
- nueva `my_capabilities()`: security definer, authenticated la ejecuta
- nueva `part_attachments_check_file()`: security invoker, sin EXECUTE para authenticated
- nueva `private.private.assert_file_reference(text,text)`: security invoker, authenticated la ejecuta
- nueva `private.private.bump_vehicle_odometer(uuid,integer)`: security definer, authenticated la ejecuta
- nueva `set_user_active(uuid,boolean)`: security definer, authenticated la ejecuta
- nueva `vehicle_photos_check_file()`: security invoker, sin EXECUTE para authenticated
- nueva `vehicles_check_files()`: security invoker, sin EXECUTE para authenticated
- nueva `vehicles_guard_update()`: security invoker, sin EXECUTE para authenticated
- cambia `complete_maintenance(uuid,date,integer,numeric,text,date)`: cuerpo nuevo
- cambia `delete_demo_vehicles()`: cuerpo nuevo
- cambia `demo_vehicle_count()`: cuerpo nuevo
- cambia `remove_vehicle_photo(uuid)`: cuerpo nuevo
- cambia `set_primary_vehicle_photo(uuid)`: cuerpo nuevo
- cambia `vehicle_photos_before_insert()`: cuerpo nuevo
- borrada `assert_fleet_admin()`

**Políticas**

- nueva `public.fleets / fleets_delete` (DELETE, authenticated): fleets.manage
- nueva `public.fleets / fleets_insert` (INSERT, authenticated): fleets.manage
- nueva `public.fleets / fleets_select` (SELECT, authenticated): data.read
- nueva `public.fleets / fleets_update` (UPDATE, authenticated): fleets.manage
- nueva `public.maintenances / maintenances_delete` (DELETE, authenticated): maintenances.delete
- nueva `public.maintenances / maintenances_insert` (INSERT, authenticated): maintenances.create
- nueva `public.maintenances / maintenances_select` (SELECT, authenticated): data.read
- nueva `public.maintenances / maintenances_update` (UPDATE, authenticated): maintenances.edit
- nueva `public.part_attachments / part_attachments_delete` (DELETE, authenticated): files.delete
- nueva `public.part_attachments / part_attachments_insert` (INSERT, authenticated): files.upload
- nueva `public.part_attachments / part_attachments_select` (SELECT, authenticated): data.read
- nueva `public.part_attachments / part_attachments_update` (UPDATE, authenticated): parts.edit
- nueva `public.parts / parts_delete` (DELETE, authenticated): parts.delete
- nueva `public.parts / parts_insert` (INSERT, authenticated): parts.create
- nueva `public.parts / parts_select` (SELECT, authenticated): data.read
- nueva `public.parts / parts_update` (UPDATE, authenticated): parts.edit
- nueva `public.role_capabilities / role_capabilities_select` (SELECT, authenticated): data.read
- nueva `public.role_changes / role_changes_select` (SELECT, authenticated): users.manage
- nueva `public.storage_deletions / storage_deletions_delete` (DELETE, authenticated): data.read
- nueva `public.storage_deletions / storage_deletions_select` (SELECT, authenticated): data.read
- nueva `public.vehicle_photos / vehicle_photos_delete` (DELETE, authenticated): files.delete
- nueva `public.vehicle_photos / vehicle_photos_insert` (INSERT, authenticated): files.upload
- nueva `public.vehicle_photos / vehicle_photos_select` (SELECT, authenticated): data.read
- nueva `public.vehicle_photos / vehicle_photos_update` (UPDATE, authenticated): files.upload
- nueva `public.vehicles / vehicles_delete` (DELETE, authenticated): vehicles.delete
- nueva `public.vehicles / vehicles_insert` (INSERT, authenticated): vehicles.create
- nueva `public.vehicles / vehicles_select` (SELECT, authenticated): data.read
- nueva `public.vehicles / vehicles_update` (UPDATE, authenticated): files.upload, vehicles.edit
- nueva `storage.objects / vehicle_files_delete` (DELETE, authenticated): data.read, files.delete
- nueva `storage.objects / vehicle_files_insert` (INSERT, authenticated): files.upload
- nueva `storage.objects / vehicle_files_select` (SELECT, authenticated): data.read
- nueva `storage.objects / vehicle_files_update` (UPDATE, authenticated): files.delete
- borrada `public.fleets / fleets_admin_delete`
- borrada `public.fleets / fleets_admin_insert`
- borrada `public.fleets / fleets_admin_select`
- borrada `public.fleets / fleets_admin_update`
- borrada `public.maintenances / maintenances_admin_delete`
- borrada `public.maintenances / maintenances_admin_insert`
- borrada `public.maintenances / maintenances_admin_select`
- borrada `public.maintenances / maintenances_admin_update`
- borrada `public.part_attachments / part_attachments_admin_delete`
- borrada `public.part_attachments / part_attachments_admin_insert`
- borrada `public.part_attachments / part_attachments_admin_select`
- borrada `public.part_attachments / part_attachments_admin_update`
- borrada `public.parts / parts_admin_delete`
- borrada `public.parts / parts_admin_insert`
- borrada `public.parts / parts_admin_select`
- borrada `public.parts / parts_admin_update`
- borrada `public.profiles / profiles_admin_delete`
- borrada `public.profiles / profiles_admin_insert`
- borrada `public.profiles / profiles_admin_select`
- borrada `public.profiles / profiles_admin_update`
- borrada `public.storage_deletions / storage_deletions_admin_delete`
- borrada `public.storage_deletions / storage_deletions_admin_select`
- borrada `public.vehicle_photos / vehicle_photos_admin_delete`
- borrada `public.vehicle_photos / vehicle_photos_admin_insert`
- borrada `public.vehicle_photos / vehicle_photos_admin_select`
- borrada `public.vehicle_photos / vehicle_photos_admin_update`
- borrada `public.vehicles / vehicles_admin_delete`
- borrada `public.vehicles / vehicles_admin_insert`
- borrada `public.vehicles / vehicles_admin_select`
- borrada `public.vehicles / vehicles_admin_update`
- borrada `storage.objects / vehicle_files_admin_delete`
- borrada `storage.objects / vehicle_files_admin_insert`
- borrada `storage.objects / vehicle_files_admin_select`
- borrada `storage.objects / vehicle_files_admin_update`

**Capacidades por rol**

- agrega fleet_admin: data.read
- agrega fleet_admin: demo.delete
- agrega fleet_admin: files.delete
- agrega fleet_admin: files.upload
- agrega fleet_admin: fleets.manage
- agrega fleet_admin: maintenances.create
- agrega fleet_admin: maintenances.delete
- agrega fleet_admin: maintenances.edit
- agrega fleet_admin: parts.create
- agrega fleet_admin: parts.delete
- agrega fleet_admin: parts.edit
- agrega fleet_admin: users.manage
- agrega fleet_admin: vehicles.create
- agrega fleet_admin: vehicles.delete
- agrega fleet_admin: vehicles.edit
- agrega manager: data.read
- agrega manager: files.delete
- agrega manager: files.upload
- agrega manager: maintenances.create
- agrega manager: maintenances.delete
- agrega manager: maintenances.edit
- agrega manager: parts.create
- agrega manager: parts.delete
- agrega manager: parts.edit
- agrega manager: vehicles.create
- agrega manager: vehicles.delete
- agrega manager: vehicles.edit
- agrega operator: data.read
- agrega operator: files.upload
- agrega operator: maintenances.create
- agrega operator: maintenances.edit
- agrega operator: parts.create
- agrega operator: parts.edit

## 20261125140000_catalogs_and_people.sql

**RLS activado**

- `public.employee_roles`
- `public.employees`
- `public.maintenance_types`
- `public.part_categories`
- `public.units_of_measure`
- `public.vehicle_models`

**Permisos de tabla para authenticated**

- `public.employee_roles`: SELECT
- `public.employees`: DELETE, INSERT, SELECT, UPDATE
- `public.maintenance_types`: DELETE, INSERT, SELECT, UPDATE
- `public.part_categories`: DELETE, INSERT, SELECT, UPDATE
- `public.units_of_measure`: DELETE, INSERT, SELECT, UPDATE
- `public.vehicle_models`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `employees_guard_profile()`: security invoker, sin EXECUTE para authenticated
- nueva `employees_prevent_cycle()`: security invoker, sin EXECUTE para authenticated

**Políticas**

- nueva `public.employee_roles / employee_roles_select` (SELECT, authenticated): data.read
- nueva `public.employees / employees_delete` (DELETE, authenticated): employees.manage
- nueva `public.employees / employees_insert` (INSERT, authenticated): employees.manage
- nueva `public.employees / employees_select` (SELECT, authenticated): data.read
- nueva `public.employees / employees_update` (UPDATE, authenticated): employees.manage
- nueva `public.maintenance_types / maintenance_types_delete` (DELETE, authenticated): catalogs.manage
- nueva `public.maintenance_types / maintenance_types_insert` (INSERT, authenticated): catalogs.manage
- nueva `public.maintenance_types / maintenance_types_select` (SELECT, authenticated): data.read
- nueva `public.maintenance_types / maintenance_types_update` (UPDATE, authenticated): catalogs.manage
- nueva `public.part_categories / part_categories_delete` (DELETE, authenticated): catalogs.manage
- nueva `public.part_categories / part_categories_insert` (INSERT, authenticated): catalogs.manage
- nueva `public.part_categories / part_categories_select` (SELECT, authenticated): data.read
- nueva `public.part_categories / part_categories_update` (UPDATE, authenticated): catalogs.manage
- nueva `public.units_of_measure / units_of_measure_delete` (DELETE, authenticated): catalogs.manage
- nueva `public.units_of_measure / units_of_measure_insert` (INSERT, authenticated): catalogs.manage
- nueva `public.units_of_measure / units_of_measure_select` (SELECT, authenticated): data.read
- nueva `public.units_of_measure / units_of_measure_update` (UPDATE, authenticated): catalogs.manage
- nueva `public.vehicle_models / vehicle_models_delete` (DELETE, authenticated): catalogs.manage
- nueva `public.vehicle_models / vehicle_models_insert` (INSERT, authenticated): catalogs.manage
- nueva `public.vehicle_models / vehicle_models_select` (SELECT, authenticated): data.read
- nueva `public.vehicle_models / vehicle_models_update` (UPDATE, authenticated): catalogs.manage

**Capacidades por rol**

- agrega fleet_admin: catalogs.manage
- agrega fleet_admin: employees.manage
- agrega manager: catalogs.manage
- agrega manager: employees.manage

## 20261125140100_vehicles_model_and_drivers.sql

**RLS activado**

- `public.vehicle_drivers`

**Permisos de tabla para authenticated**

- `public.vehicle_current_driver`: SELECT
- `public.vehicle_drivers`: SELECT

**Funciones**

- nueva `assign_vehicle_driver(uuid,uuid,date)`: security definer, authenticated la ejecuta
- nueva `end_vehicle_driver(uuid)`: security definer, authenticated la ejecuta
- nueva `vehicle_drivers_check_driver()`: security invoker, sin EXECUTE para authenticated

**Políticas**

- nueva `public.vehicle_drivers / vehicle_drivers_select` (SELECT, authenticated): data.read

## 20261127120000_storage_rollback_own_upload.sql

**Funciones**

- nueva `private.private.is_file_referenced(text)`: security definer, authenticated la ejecuta

**Políticas**

- nueva `storage.objects / vehicle_files_delete_own_unreferenced` (DELETE, authenticated): files.upload

## 20261127130000_parts_and_suppliers.sql

**RLS activado**

- `public.part_attachments_legacy`
- `public.part_compatibility`
- `public.part_files`
- `public.parts_legacy`
- `public.salespeople`
- `public.salesperson_assignments`
- `public.supplier_branches`
- `public.supplier_parts`
- `public.suppliers`

**Permisos de tabla para authenticated**

- `public.part_attachments_legacy`: DELETE, INSERT, SELECT
- `public.part_compatibility`: DELETE, INSERT, SELECT, UPDATE
- `public.part_files`: DELETE, INSERT, SELECT
- `public.parts_legacy`: DELETE, INSERT, SELECT, UPDATE
- `public.salespeople`: DELETE, INSERT, SELECT, UPDATE
- `public.salesperson_assignments`: SELECT
- `public.salesperson_current_branch`: SELECT
- `public.supplier_branches`: DELETE, INSERT, SELECT, UPDATE
- `public.supplier_parts`: DELETE, INSERT, SELECT, UPDATE
- `public.suppliers`: DELETE, INSERT, SELECT, UPDATE
- `public.part_attachments`: quitado (DELETE, INSERT, SELECT)

**Permisos de columna para authenticated**

- `public.part_attachments_legacy.kind`: UPDATE
- `public.part_files.kind`: UPDATE
- `public.part_attachments.kind`: quitado

**Funciones**

- nueva `move_salesperson(uuid,uuid,date)`: security definer, authenticated la ejecuta
- nueva `normalize_part_code()`: security invoker, sin EXECUTE para authenticated
- nueva `part_files_check_file()`: security invoker, sin EXECUTE para authenticated
- nueva `salespeople_end_assignment_on_deactivate()`: security definer, sin EXECUTE para authenticated
- cambia `is_valid_vehicle_file_path(text)`: cuerpo nuevo
- cambia `part_attachments_check_file()`: cuerpo nuevo
- cambia `private.private.is_file_referenced(text)`: cuerpo nuevo
- cambia `queue_storage_deletion_from_row()`: cuerpo nuevo

**Políticas**

- nueva `public.part_attachments_legacy / part_attachments_delete` (DELETE, authenticated): files.delete
- nueva `public.part_attachments_legacy / part_attachments_insert` (INSERT, authenticated): files.upload
- nueva `public.part_attachments_legacy / part_attachments_select` (SELECT, authenticated): data.read
- nueva `public.part_attachments_legacy / part_attachments_update` (UPDATE, authenticated): parts.edit
- nueva `public.part_compatibility / part_compatibility_delete` (DELETE, authenticated): parts.delete
- nueva `public.part_compatibility / part_compatibility_insert` (INSERT, authenticated): parts.create
- nueva `public.part_compatibility / part_compatibility_select` (SELECT, authenticated): data.read
- nueva `public.part_compatibility / part_compatibility_update` (UPDATE, authenticated): parts.edit
- nueva `public.part_files / part_files_delete` (DELETE, authenticated): files.delete
- nueva `public.part_files / part_files_insert` (INSERT, authenticated): files.upload
- nueva `public.part_files / part_files_select` (SELECT, authenticated): data.read
- nueva `public.part_files / part_files_update` (UPDATE, authenticated): files.upload
- nueva `public.parts_legacy / parts_delete` (DELETE, authenticated): parts.delete
- nueva `public.parts_legacy / parts_insert` (INSERT, authenticated): parts.create
- nueva `public.parts_legacy / parts_select` (SELECT, authenticated): data.read
- nueva `public.parts_legacy / parts_update` (UPDATE, authenticated): parts.edit
- nueva `public.salespeople / salespeople_delete` (DELETE, authenticated): suppliers.manage
- nueva `public.salespeople / salespeople_insert` (INSERT, authenticated): suppliers.manage
- nueva `public.salespeople / salespeople_select` (SELECT, authenticated): data.read
- nueva `public.salespeople / salespeople_update` (UPDATE, authenticated): suppliers.manage
- nueva `public.salesperson_assignments / salesperson_assignments_select` (SELECT, authenticated): data.read
- nueva `public.supplier_branches / supplier_branches_delete` (DELETE, authenticated): suppliers.manage
- nueva `public.supplier_branches / supplier_branches_insert` (INSERT, authenticated): suppliers.manage
- nueva `public.supplier_branches / supplier_branches_select` (SELECT, authenticated): data.read
- nueva `public.supplier_branches / supplier_branches_update` (UPDATE, authenticated): suppliers.manage
- nueva `public.supplier_parts / supplier_parts_delete` (DELETE, authenticated): suppliers.manage
- nueva `public.supplier_parts / supplier_parts_insert` (INSERT, authenticated): suppliers.manage
- nueva `public.supplier_parts / supplier_parts_select` (SELECT, authenticated): data.read
- nueva `public.supplier_parts / supplier_parts_update` (UPDATE, authenticated): suppliers.manage
- nueva `public.suppliers / suppliers_delete` (DELETE, authenticated): suppliers.manage
- nueva `public.suppliers / suppliers_insert` (INSERT, authenticated): suppliers.manage
- nueva `public.suppliers / suppliers_select` (SELECT, authenticated): data.read
- nueva `public.suppliers / suppliers_update` (UPDATE, authenticated): suppliers.manage
- borrada `public.part_attachments / part_attachments_delete`
- borrada `public.part_attachments / part_attachments_insert`
- borrada `public.part_attachments / part_attachments_select`
- borrada `public.part_attachments / part_attachments_update`

**Capacidades por rol**

- agrega fleet_admin: suppliers.manage
- agrega manager: suppliers.manage

## 20261127140000_purchasing.sql

**RLS activado**

- `public.purchase_order_files`
- `public.purchase_order_items`
- `public.purchase_orders`

**Permisos de tabla para authenticated**

- `public.purchase_order_files`: DELETE, INSERT, SELECT
- `public.purchase_order_items`: DELETE, INSERT, SELECT, UPDATE
- `public.purchase_order_number_seq`: USAGE
- `public.purchase_orders`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `private.private.purchase_order_is_draft(uuid)`: security invoker, authenticated la ejecuta
- nueva `purchase_order_files_check_file()`: security invoker, sin EXECUTE para authenticated
- nueva `purchase_orders_guard()`: security invoker, sin EXECUTE para authenticated
- cambia `is_valid_vehicle_file_path(text)`: cuerpo nuevo
- cambia `private.private.is_file_referenced(text)`: cuerpo nuevo
- cambia `queue_storage_deletion_from_row()`: cuerpo nuevo

**Políticas**

- nueva `public.purchase_order_files / purchase_order_files_delete` (DELETE, authenticated): files.delete
- nueva `public.purchase_order_files / purchase_order_files_insert` (INSERT, authenticated): files.upload
- nueva `public.purchase_order_files / purchase_order_files_select` (SELECT, authenticated): data.read
- nueva `public.purchase_order_items / purchase_order_items_delete` (DELETE, authenticated): purchases.edit
- nueva `public.purchase_order_items / purchase_order_items_insert` (INSERT, authenticated): purchases.edit
- nueva `public.purchase_order_items / purchase_order_items_select` (SELECT, authenticated): data.read
- nueva `public.purchase_order_items / purchase_order_items_update` (UPDATE, authenticated): purchases.edit
- nueva `public.purchase_orders / purchase_orders_delete` (DELETE, authenticated): purchases.delete
- nueva `public.purchase_orders / purchase_orders_insert` (INSERT, authenticated): purchases.create
- nueva `public.purchase_orders / purchase_orders_select` (SELECT, authenticated): data.read
- nueva `public.purchase_orders / purchase_orders_update` (UPDATE, authenticated): purchases.cancel, purchases.edit

**Capacidades por rol**

- agrega fleet_admin: inventory.adjust
- agrega fleet_admin: purchases.cancel
- agrega fleet_admin: purchases.create
- agrega fleet_admin: purchases.delete
- agrega fleet_admin: purchases.edit
- agrega fleet_admin: purchases.receive
- agrega manager: inventory.adjust
- agrega manager: purchases.cancel
- agrega manager: purchases.create
- agrega manager: purchases.delete
- agrega manager: purchases.edit
- agrega manager: purchases.receive
- agrega operator: purchases.create
- agrega operator: purchases.edit
- agrega operator: purchases.receive

## 20261127150000_inventory_core.sql

**RLS activado**

- `public.inventory_movements`

**Permisos de tabla para authenticated**

- `public.inventory_movements`: SELECT
- `public.inventory_stock`: SELECT
- `public.part_last_purchase_price`: SELECT
- `public.purchase_order_totals`: SELECT

**Funciones**

- nueva `adjust_inventory(uuid,numeric,text)`: security definer, authenticated la ejecuta
- nueva `inventory_movements_append_only()`: security invoker, sin EXECUTE para authenticated
- nueva `receive_purchase_order(uuid,text,date)`: security definer, authenticated la ejecuta

**Políticas**

- nueva `public.inventory_movements / inventory_movements_select` (SELECT, authenticated): data.read

## 20261127160000_diagnoses.sql

**RLS activado**

- `public.diagnoses`
- `public.diagnosis_items`

**Permisos de tabla para authenticated**

- `public.diagnoses`: DELETE, INSERT, SELECT, UPDATE
- `public.diagnosis_items`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `diagnoses_guard()`: security invoker, sin EXECUTE para authenticated
- nueva `document_item_active_part()`: security invoker, sin EXECUTE para authenticated
- nueva `private.private.diagnosis_is_open(uuid)`: security invoker, authenticated la ejecuta

**Políticas**

- nueva `public.diagnoses / diagnoses_delete` (DELETE, authenticated): diagnoses.delete
- nueva `public.diagnoses / diagnoses_insert` (INSERT, authenticated): diagnoses.create
- nueva `public.diagnoses / diagnoses_select` (SELECT, authenticated): data.read
- nueva `public.diagnoses / diagnoses_update` (UPDATE, authenticated): diagnoses.approve, diagnoses.edit
- nueva `public.diagnosis_items / diagnosis_items_delete` (DELETE, authenticated): diagnoses.edit
- nueva `public.diagnosis_items / diagnosis_items_insert` (INSERT, authenticated): diagnoses.edit
- nueva `public.diagnosis_items / diagnosis_items_select` (SELECT, authenticated): data.read
- nueva `public.diagnosis_items / diagnosis_items_update` (UPDATE, authenticated): diagnoses.edit

**Capacidades por rol**

- agrega fleet_admin: diagnoses.approve
- agrega fleet_admin: diagnoses.create
- agrega fleet_admin: diagnoses.delete
- agrega fleet_admin: diagnoses.edit
- agrega fleet_admin: workorders.cancel
- agrega fleet_admin: workorders.close
- agrega fleet_admin: workorders.create
- agrega fleet_admin: workorders.delete
- agrega fleet_admin: workorders.edit
- agrega manager: diagnoses.approve
- agrega manager: diagnoses.create
- agrega manager: diagnoses.delete
- agrega manager: diagnoses.edit
- agrega manager: workorders.cancel
- agrega manager: workorders.close
- agrega manager: workorders.create
- agrega manager: workorders.delete
- agrega manager: workorders.edit
- agrega operator: diagnoses.create
- agrega operator: diagnoses.edit
- agrega operator: workorders.close
- agrega operator: workorders.edit

## 20261127170000_work_orders.sql

**RLS activado**

- `public.work_order_items`
- `public.work_orders`

**Permisos de tabla para authenticated**

- `public.work_order_items`: DELETE, INSERT, SELECT, UPDATE
- `public.work_order_number_seq`: USAGE
- `public.work_orders`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `private.private.work_order_is_editable(uuid)`: security invoker, authenticated la ejecuta
- nueva `work_order_items_default_cost()`: security invoker, sin EXECUTE para authenticated
- nueva `work_orders_guard()`: security invoker, sin EXECUTE para authenticated

**Políticas**

- nueva `public.work_order_items / work_order_items_delete` (DELETE, authenticated): workorders.edit
- nueva `public.work_order_items / work_order_items_insert` (INSERT, authenticated): workorders.edit
- nueva `public.work_order_items / work_order_items_select` (SELECT, authenticated): data.read
- nueva `public.work_order_items / work_order_items_update` (UPDATE, authenticated): workorders.edit
- nueva `public.work_orders / work_orders_delete` (DELETE, authenticated): workorders.delete
- nueva `public.work_orders / work_orders_insert` (INSERT, authenticated): workorders.create
- nueva `public.work_orders / work_orders_select` (SELECT, authenticated): data.read
- nueva `public.work_orders / work_orders_update` (UPDATE, authenticated): workorders.cancel, workorders.edit

## 20261127180000_work_inventory_and_closing.sql

**Permisos de tabla para authenticated**

- `public.vehicle_part_history`: SELECT
- `public.work_order_totals`: SELECT

**Funciones**

- nueva `approve_diagnosis(uuid,uuid)`: security definer, authenticated la ejecuta
- nueva `close_work_order(uuid,integer,text)`: security definer, authenticated la ejecuta

## 20261127190000_phase_d_review.sql

**Funciones**

- cambia `approve_diagnosis(uuid,uuid)`: cuerpo nuevo
- cambia `diagnoses_guard()`: cuerpo nuevo

## 20261127200000_maintenance_types_link.sql

**RLS activado**

- `public.maintenance_type_parts`

**Permisos de tabla para authenticated**

- `public.maintenance_type_parts`: DELETE, INSERT, SELECT, UPDATE

**Funciones**

- nueva `create_work_order_for_maintenance(uuid,uuid)`: security definer, authenticated la ejecuta
- nueva `private.private.buy_shortages(uuid,uuid,uuid,uuid)`: security definer, sin EXECUTE para authenticated
- cambia `complete_maintenance(uuid,date,integer,numeric,text,date)`: cuerpo nuevo

**Políticas**

- nueva `public.maintenance_type_parts / maintenance_type_parts_delete` (DELETE, authenticated): catalogs.manage
- nueva `public.maintenance_type_parts / maintenance_type_parts_insert` (INSERT, authenticated): catalogs.manage
- nueva `public.maintenance_type_parts / maintenance_type_parts_select` (SELECT, authenticated): data.read
- nueva `public.maintenance_type_parts / maintenance_type_parts_update` (UPDATE, authenticated): catalogs.manage

## 20261127210000_audit_log.sql

**RLS activado**

- `public.audit_log`

**Permisos de tabla para authenticated**

- `public.audit_log`: SELECT

**Funciones**

- nueva `audit_log_append_only()`: security invoker, sin EXECUTE para authenticated
- nueva `private.private.audit_row()`: security definer, sin EXECUTE para authenticated

**Políticas**

- nueva `public.audit_log / audit_log_select` (SELECT, authenticated): audit.read

**Capacidades por rol**

- agrega fleet_admin: audit.read

## 20261127220000_vehicle_retention.sql

**Funciones**

- nueva `private.private.vehicle_has_history(uuid)`: security definer, sin EXECUTE para authenticated
- nueva `vehicles_keep_history()`: security definer, sin EXECUTE para authenticated
- cambia `delete_demo_vehicles()`: cuerpo nuevo
- cambia `work_orders_guard()`: cuerpo nuevo

## 20261128900000_drop_legacy_parts.sql

**Permisos de tabla para authenticated**

- `public.part_attachments_legacy`: quitado (DELETE, INSERT, SELECT)
- `public.parts_legacy`: quitado (DELETE, INSERT, SELECT, UPDATE)

**Permisos de columna para authenticated**

- `public.part_attachments_legacy.kind`: quitado

**Funciones**

- cambia `is_valid_vehicle_file_path(text)`: cuerpo nuevo
- cambia `private.private.is_file_referenced(text)`: cuerpo nuevo
- cambia `queue_storage_deletion_from_row()`: cuerpo nuevo
- borrada `part_attachments_check_file()`

**Políticas**

- borrada `public.part_attachments_legacy / part_attachments_delete`
- borrada `public.part_attachments_legacy / part_attachments_insert`
- borrada `public.part_attachments_legacy / part_attachments_select`
- borrada `public.part_attachments_legacy / part_attachments_update`
- borrada `public.parts_legacy / parts_delete`
- borrada `public.parts_legacy / parts_insert`
- borrada `public.parts_legacy / parts_select`
- borrada `public.parts_legacy / parts_update`

## 20261129000000_reject_diagnosis.sql

**Funciones**

- nueva `reject_diagnosis(uuid,text)`: security definer, authenticated la ejecuta
- cambia `diagnoses_guard()`: cuerpo nuevo

## Estado final

**Funciones que authenticated puede ejecutar**

- `adjust_inventory(uuid,numeric,text)` (security definer)
- `approve_diagnosis(uuid,uuid)` (security definer)
- `assert_capability(text)`
- `assign_role(uuid,text)` (security definer)
- `assign_vehicle_driver(uuid,uuid,date)` (security definer)
- `close_work_order(uuid,integer,text)` (security definer)
- `complete_maintenance(uuid,date,integer,numeric,text,date)`
- `create_work_order_for_maintenance(uuid,uuid)` (security definer)
- `delete_demo_vehicles()`
- `demo_vehicle_count()`
- `end_vehicle_driver(uuid)` (security definer)
- `has_capability(text)` (security definer)
- `is_fleet_admin()` (security definer)
- `is_valid_vehicle_file_path(text)`
- `list_users()` (security definer)
- `move_salesperson(uuid,uuid,date)` (security definer)
- `my_capabilities()` (security definer)
- `normalize_code(text)`
- `private.private.assert_file_reference(text,text)`
- `private.private.bump_vehicle_odometer(uuid,integer)` (security definer)
- `private.private.diagnosis_is_open(uuid)`
- `private.private.is_file_referenced(text)` (security definer)
- `private.private.purchase_order_is_draft(uuid)`
- `private.private.work_order_is_editable(uuid)`
- `receive_purchase_order(uuid,text,date)` (security definer)
- `reject_diagnosis(uuid,text)` (security definer)
- `remove_vehicle_photo(uuid)`
- `set_primary_vehicle_photo(uuid)`
- `set_user_active(uuid,boolean)` (security definer)
- `sv_today()`

**Políticas por tabla**

| Tabla | Operación | Capacidades |
| --- | --- | --- |
| `public.audit_log` | SELECT | audit.read |
| `public.diagnoses` | DELETE | diagnoses.delete |
| `public.diagnoses` | INSERT | diagnoses.create |
| `public.diagnoses` | SELECT | data.read |
| `public.diagnoses` | UPDATE | diagnoses.approve, diagnoses.edit |
| `public.diagnosis_items` | DELETE | diagnoses.edit |
| `public.diagnosis_items` | INSERT | diagnoses.edit |
| `public.diagnosis_items` | SELECT | data.read |
| `public.diagnosis_items` | UPDATE | diagnoses.edit |
| `public.employee_roles` | SELECT | data.read |
| `public.employees` | DELETE | employees.manage |
| `public.employees` | INSERT | employees.manage |
| `public.employees` | SELECT | data.read |
| `public.employees` | UPDATE | employees.manage |
| `public.fleets` | DELETE | fleets.manage |
| `public.fleets` | INSERT | fleets.manage |
| `public.fleets` | SELECT | data.read |
| `public.fleets` | UPDATE | fleets.manage |
| `public.inventory_movements` | SELECT | data.read |
| `public.maintenance_type_parts` | DELETE | catalogs.manage |
| `public.maintenance_type_parts` | INSERT | catalogs.manage |
| `public.maintenance_type_parts` | SELECT | data.read |
| `public.maintenance_type_parts` | UPDATE | catalogs.manage |
| `public.maintenance_types` | DELETE | catalogs.manage |
| `public.maintenance_types` | INSERT | catalogs.manage |
| `public.maintenance_types` | SELECT | data.read |
| `public.maintenance_types` | UPDATE | catalogs.manage |
| `public.maintenances` | DELETE | maintenances.delete |
| `public.maintenances` | INSERT | maintenances.create |
| `public.maintenances` | SELECT | data.read |
| `public.maintenances` | UPDATE | maintenances.edit |
| `public.part_categories` | DELETE | catalogs.manage |
| `public.part_categories` | INSERT | catalogs.manage |
| `public.part_categories` | SELECT | data.read |
| `public.part_categories` | UPDATE | catalogs.manage |
| `public.part_compatibility` | DELETE | parts.delete |
| `public.part_compatibility` | INSERT | parts.create |
| `public.part_compatibility` | SELECT | data.read |
| `public.part_compatibility` | UPDATE | parts.edit |
| `public.part_files` | DELETE | files.delete |
| `public.part_files` | INSERT | files.upload |
| `public.part_files` | SELECT | data.read |
| `public.part_files` | UPDATE | files.upload |
| `public.parts` | DELETE | parts.delete |
| `public.parts` | INSERT | parts.create |
| `public.parts` | SELECT | data.read |
| `public.parts` | UPDATE | parts.edit |
| `public.profiles` | SELECT | — |
| `public.purchase_order_files` | DELETE | files.delete |
| `public.purchase_order_files` | INSERT | files.upload |
| `public.purchase_order_files` | SELECT | data.read |
| `public.purchase_order_items` | DELETE | purchases.edit |
| `public.purchase_order_items` | INSERT | purchases.edit |
| `public.purchase_order_items` | SELECT | data.read |
| `public.purchase_order_items` | UPDATE | purchases.edit |
| `public.purchase_orders` | DELETE | purchases.delete |
| `public.purchase_orders` | INSERT | purchases.create |
| `public.purchase_orders` | SELECT | data.read |
| `public.purchase_orders` | UPDATE | purchases.cancel, purchases.edit |
| `public.role_capabilities` | SELECT | data.read |
| `public.role_changes` | SELECT | users.manage |
| `public.salespeople` | DELETE | suppliers.manage |
| `public.salespeople` | INSERT | suppliers.manage |
| `public.salespeople` | SELECT | data.read |
| `public.salespeople` | UPDATE | suppliers.manage |
| `public.salesperson_assignments` | SELECT | data.read |
| `public.storage_deletions` | DELETE | data.read |
| `public.storage_deletions` | SELECT | data.read |
| `public.supplier_branches` | DELETE | suppliers.manage |
| `public.supplier_branches` | INSERT | suppliers.manage |
| `public.supplier_branches` | SELECT | data.read |
| `public.supplier_branches` | UPDATE | suppliers.manage |
| `public.supplier_parts` | DELETE | suppliers.manage |
| `public.supplier_parts` | INSERT | suppliers.manage |
| `public.supplier_parts` | SELECT | data.read |
| `public.supplier_parts` | UPDATE | suppliers.manage |
| `public.suppliers` | DELETE | suppliers.manage |
| `public.suppliers` | INSERT | suppliers.manage |
| `public.suppliers` | SELECT | data.read |
| `public.suppliers` | UPDATE | suppliers.manage |
| `public.units_of_measure` | DELETE | catalogs.manage |
| `public.units_of_measure` | INSERT | catalogs.manage |
| `public.units_of_measure` | SELECT | data.read |
| `public.units_of_measure` | UPDATE | catalogs.manage |
| `public.vehicle_drivers` | SELECT | data.read |
| `public.vehicle_models` | DELETE | catalogs.manage |
| `public.vehicle_models` | INSERT | catalogs.manage |
| `public.vehicle_models` | SELECT | data.read |
| `public.vehicle_models` | UPDATE | catalogs.manage |
| `public.vehicle_photos` | DELETE | files.delete |
| `public.vehicle_photos` | INSERT | files.upload |
| `public.vehicle_photos` | SELECT | data.read |
| `public.vehicle_photos` | UPDATE | files.upload |
| `public.vehicles` | DELETE | vehicles.delete |
| `public.vehicles` | INSERT | vehicles.create |
| `public.vehicles` | SELECT | data.read |
| `public.vehicles` | UPDATE | files.upload, vehicles.edit |
| `public.work_order_items` | DELETE | workorders.edit |
| `public.work_order_items` | INSERT | workorders.edit |
| `public.work_order_items` | SELECT | data.read |
| `public.work_order_items` | UPDATE | workorders.edit |
| `public.work_orders` | DELETE | workorders.delete |
| `public.work_orders` | INSERT | workorders.create |
| `public.work_orders` | SELECT | data.read |
| `public.work_orders` | UPDATE | workorders.cancel, workorders.edit |
| `storage.objects` | DELETE | data.read, files.delete |
| `storage.objects` | DELETE | files.upload |
| `storage.objects` | INSERT | files.upload |
| `storage.objects` | SELECT | data.read |
| `storage.objects` | UPDATE | files.delete |

**Capacidades por rol**

- **fleet_admin** (34): audit.read, catalogs.manage, data.read, demo.delete, diagnoses.approve, diagnoses.create, diagnoses.delete, diagnoses.edit, employees.manage, files.delete, files.upload, fleets.manage, inventory.adjust, maintenances.create, maintenances.delete, maintenances.edit, parts.create, parts.delete, parts.edit, purchases.cancel, purchases.create, purchases.delete, purchases.edit, purchases.receive, suppliers.manage, users.manage, vehicles.create, vehicles.delete, vehicles.edit, workorders.cancel, workorders.close, workorders.create, workorders.delete, workorders.edit
- **manager** (30): catalogs.manage, data.read, diagnoses.approve, diagnoses.create, diagnoses.delete, diagnoses.edit, employees.manage, files.delete, files.upload, inventory.adjust, maintenances.create, maintenances.delete, maintenances.edit, parts.create, parts.delete, parts.edit, purchases.cancel, purchases.create, purchases.delete, purchases.edit, purchases.receive, suppliers.manage, vehicles.create, vehicles.delete, vehicles.edit, workorders.cancel, workorders.close, workorders.create, workorders.delete, workorders.edit
- **operator** (13): data.read, diagnoses.create, diagnoses.edit, files.upload, maintenances.create, maintenances.edit, parts.create, parts.edit, purchases.create, purchases.edit, purchases.receive, workorders.close, workorders.edit
