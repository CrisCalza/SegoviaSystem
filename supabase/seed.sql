-- =============================================================================
-- Sample data for the DEVELOPMENT project only (TSGDEV). Never load it in production.
--
-- GENERATED from apps/web/src/data/seed.ts by apps/web/src/data/supabase/seed-sql.ts.
-- Do not edit by hand; regenerate with:
--   pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u
--
-- Same content as mock mode: "Flota 1" with 19 vehicles and "Flota 2" with 6, their
-- 6 vehicle models, parts, maintenances and driver assignments, 12 employees with
-- their supervisors, and the catalogs (8 categories, 6 units, 4 maintenance types).
-- Dates are relative to today in El Salvador (sv_today()).
--
-- Catalog rows are matched by their natural key (brand + model ignoring case, name,
-- code), never by a fixed id, so models and catalogs that already exist are reused.
-- Fleets, vehicles, employees, assignments, parts and maintenances use fixed uuids +
-- "on conflict do nothing": running it again adds nothing, but it DOES bring back
-- sample vehicles that were deleted. To reload the sample vehicles, follow
-- docs/supabase-setup.md, "Reponer los vehículos de ejemplo".
-- =============================================================================

begin;

insert into public.fleets (id, name, owner_name, description) values
  ('10000000-0000-4000-8000-000000000001', 'Flota 1', 'Transportes Ejemplo Uno, S.A. de C.V.', 'Dueño ficticio (datos de ejemplo)'),
  ('10000000-0000-4000-8000-000000000002', 'Flota 2', 'Logística Demo Dos, S.A. de C.V.', 'Dueño ficticio (datos de ejemplo)')
on conflict do nothing;

-- Vehicle models: unique on (lower(brand), lower(model)).
insert into public.vehicle_models (brand, model) values
  ('Hino', 'Serie 300'),
  ('Isuzu', 'NPR'),
  ('Isuzu', 'NQR'),
  ('Freightliner', 'M2 106'),
  ('Toyota', 'Hiace'),
  ('Toyota', 'Hilux')
on conflict do nothing;

-- Vehicles find their model by brand and model, ignoring case.
insert into public.vehicles (
  id, fleet_id, internal_code, plate, vin, model_id, year, color, type, fuel_type,
  mileage_km, status, notes, is_demo, circulation_card_expires_on
)
select
  v.id::uuid, v.fleet_id::uuid, v.internal_code, v.plate, v.vin, m.id, v.year, v.color,
  v.type, v.fuel_type, v.mileage_km, v.status, v.notes, v.is_demo,
  v.circulation_card_expires_on::date
from (values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'F1-001', 'C-100137', 'JDEM1000000007919', 'Isuzu', 'NPR', 2014, 'Blanco', 'truck', 'diesel', 230659, 'available', null, true, date '2027-03-11'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'F1-002', 'C-100174', 'JDEM1000000015838', 'Hino', 'Serie 300', 2021, 'Blanco perla', 'truck', 'diesel', 98344, 'in_shop', null, true, date '2027-07-04'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'F1-003', 'P-100211', 'JDEM1000000023757', 'Toyota', 'Hilux', 2018, 'Rojo', 'pickup', 'diesel', 151029, 'available', null, true, date '2027-10-27'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'F1-004', 'C-100248', 'JDEM1000000031676', 'Toyota', 'Hiace', 2015, 'Gris plata', 'van', 'gasoline', 203714, 'available', null, true, date '2026-12-26'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'F1-005', 'C-100285', 'JDEM1000000039595', 'Freightliner', 'M2 106', 2022, 'Verde', 'refrigerated_truck', 'diesel', 80399, 'out_of_service', 'Pendiente de evaluación de motor (dato de ejemplo).', true, date '2027-04-20'),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'F1-006', 'C-100322', 'JDEM1000000047514', 'Isuzu', 'NQR', 2019, 'Negro', 'refrigerated_truck', 'diesel', 133084, 'available', null, true, date '2027-08-13'),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 'F1-007', 'C-100359', 'JDEM1000000055433', 'Isuzu', 'NPR', 2016, 'Azul', 'truck', 'diesel', 185769, 'in_shop', null, true, date '2026-10-12'),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', 'F1-008', 'C-100396', 'JDEM1000000063352', 'Hino', 'Serie 300', 2023, 'Blanco', 'truck', 'diesel', 62454, 'available', null, true, date '2027-02-04'),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 'F1-009', 'P-100433', 'JDEM1000000071271', 'Toyota', 'Hilux', 2020, 'Blanco perla', 'pickup', 'diesel', 115139, 'available', null, true, date '2027-05-30'),
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001', 'F1-010', 'C-100470', 'JDEM1000000079190', 'Toyota', 'Hiace', 2017, 'Rojo', 'van', 'gasoline', 167824, 'in_shop', null, true, date '2027-09-22'),
  ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-000000000001', 'F1-011', 'C-100507', 'JDEM1000000087109', 'Freightliner', 'M2 106', 2014, 'Gris plata', 'refrigerated_truck', 'diesel', 229509, 'available', null, true, date '2026-11-21'),
  ('20000000-0000-4000-8000-00000000000c', '10000000-0000-4000-8000-000000000001', 'F1-012', 'C-100544', 'JDEM1000000095028', 'Isuzu', 'NQR', 2021, 'Verde', 'refrigerated_truck', 'diesel', 97194, 'available', null, true, date '2027-03-16'),
  ('20000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-000000000001', 'F1-013', 'C-100581', 'JDEM1000000102947', 'Isuzu', 'NPR', 2018, 'Negro', 'truck', 'diesel', 149879, 'out_of_service', 'Pendiente de evaluación de motor (dato de ejemplo).', true, date '2027-07-09'),
  ('20000000-0000-4000-8000-00000000000e', '10000000-0000-4000-8000-000000000001', 'F1-014', 'C-100618', 'JDEM1000000110866', 'Hino', 'Serie 300', 2015, 'Azul', 'truck', 'diesel', 211564, 'available', null, true, date '2027-11-01'),
  ('20000000-0000-4000-8000-00000000000f', '10000000-0000-4000-8000-000000000001', 'F1-015', 'P-100655', 'JDEM1000000118785', 'Toyota', 'Hilux', 2022, 'Blanco', 'pickup', 'diesel', 79249, 'in_shop', null, true, date '2026-12-31'),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'F1-016', 'C-100692', 'JDEM1000000126704', 'Toyota', 'Hiace', 2019, 'Blanco perla', 'van', 'gasoline', 131934, 'available', null, true, date '2027-04-25'),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', 'F1-017', 'C-100729', 'JDEM1000000134623', 'Freightliner', 'M2 106', 2016, 'Rojo', 'refrigerated_truck', 'diesel', 193619, 'available', null, true, date '2027-08-18'),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', 'F1-018', 'C-100766', 'JDEM1000000142542', 'Isuzu', 'NQR', 2023, 'Gris plata', 'refrigerated_truck', 'diesel', 61304, 'in_shop', null, true, date '2026-10-17'),
  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000001', 'F1-019', 'C-100803', 'JDEM1000000150461', 'Isuzu', 'NPR', 2020, 'Verde', 'truck', 'diesel', 113989, 'available', null, true, date '2027-02-09'),
  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000002', 'F2-001', 'C-200137', 'JDEM2000000007919', 'Isuzu', 'NQR', 2017, 'Blanco', 'refrigerated_truck', 'diesel', 174818, 'in_shop', null, true, date '2027-08-19'),
  ('20000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000002', 'F2-002', 'C-200174', 'JDEM2000000015838', 'Isuzu', 'NPR', 2014, 'Blanco perla', 'truck', 'diesel', 227503, 'available', null, true, date '2026-10-18'),
  ('20000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000002', 'F2-003', 'C-200211', 'JDEM2000000023757', 'Hino', 'Serie 300', 2021, 'Rojo', 'truck', 'diesel', 95188, 'available', null, true, date '2027-02-10'),
  ('20000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000002', 'F2-004', 'P-200248', 'JDEM2000000031676', 'Toyota', 'Hilux', 2018, 'Gris plata', 'pickup', 'diesel', 156873, 'out_of_service', 'Pendiente de evaluación de motor (dato de ejemplo).', true, date '2027-06-05'),
  ('20000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000002', 'F2-005', 'C-200285', 'JDEM2000000039595', 'Toyota', 'Hiace', 2015, 'Verde', 'van', 'gasoline', 209558, 'available', null, true, date '2027-09-28'),
  ('20000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000002', 'F2-006', 'C-200322', 'JDEM2000000047514', 'Freightliner', 'M2 106', 2022, 'Negro', 'refrigerated_truck', 'diesel', 77243, 'in_shop', null, true, date '2026-11-27')
) as v (
  id, fleet_id, internal_code, plate, vin, brand, model, year, color, type, fuel_type,
  mileage_km, status, notes, is_demo, circulation_card_expires_on
)
join public.vehicle_models m
  on lower(m.brand) = lower(v.brand) and lower(m.model) = lower(v.model)
on conflict do nothing;

-- Employees find their role by code (employee_roles is filled by the migration).
insert into public.employees (id, full_name, phone, role_id, supervisor_id, is_active)
select e.id::uuid, e.full_name, e.phone, r.id, e.supervisor_id::uuid, e.is_active
from (values
  ('60000000-0000-4000-8000-000000000001', 'Andrea Ejemplo Rivas', '0000-1001', 'administrator', null, true),
  ('60000000-0000-4000-8000-000000000002', 'Bruno Muestra Castillo', '0000-1008', 'buyer', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-000000000003', 'Carla Demo Henríquez', '0000-1015', 'buyer', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-000000000004', 'Diego Ficticio Aguilar', '0000-1022', 'mechanic', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-000000000005', 'Elena Prueba Mejía', '0000-1029', 'mechanic', '60000000-0000-4000-8000-000000000004', true),
  ('60000000-0000-4000-8000-000000000006', 'Fernando Ejemplo Portillo', '0000-1036', 'mechanic', '60000000-0000-4000-8000-000000000004', true),
  ('60000000-0000-4000-8000-000000000007', 'Gabriel Muestra Rosales', '0000-1043', 'driver', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-000000000008', 'Héctor Demo Alvarado', '0000-1050', 'driver', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-000000000009', 'Irene Ficticia Marroquín', '0000-1057', 'driver', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-00000000000a', 'Jorge Prueba Escobar', '0000-1064', 'driver', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-00000000000b', 'Karla Ejemplo Guardado', '0000-1071', 'driver', '60000000-0000-4000-8000-000000000001', true),
  ('60000000-0000-4000-8000-00000000000c', 'Luis Muestra Orellana', '0000-1078', 'driver', '60000000-0000-4000-8000-000000000001', false)
) as e (id, full_name, phone, role_code, supervisor_id, is_active)
join public.employee_roles r on r.code = e.role_code
on conflict do nothing;

insert into public.part_categories (name) values
  ('Filtros'),
  ('Aceites y lubricantes'),
  ('Frenos'),
  ('Llantas'),
  ('Eléctrico'),
  ('Suspensión'),
  ('Refrigeración'),
  ('Carrocería')
on conflict do nothing;

insert into public.units_of_measure (code, name) values
  ('unidad', 'Unidad'),
  ('l', 'Litro'),
  ('gal', 'Galón'),
  ('juego', 'Juego'),
  ('kit', 'Kit'),
  ('m', 'Metro')
on conflict do nothing;

insert into public.maintenance_types (name, description, frequency_months) values
  ('Cambio de aceite', 'Aceite de motor y filtro de aceite.', 3),
  ('Aceite de caja', 'Cambio del aceite de la caja de velocidades.', 12),
  ('Filtro de aire', 'Cambio del filtro de aire del motor.', 6),
  ('Revisión de frenos', 'Pastillas, discos y líquido de frenos.', 6)
on conflict do nothing;

-- Driver assignments (the exclusion constraint also counts as a conflict).
insert into public.vehicle_drivers (id, vehicle_id, employee_id, assigned_from, assigned_to) values
  ('70000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 220, public.sv_today() - 21),
  ('70000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', public.sv_today() - 20, null),
  ('70000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000008', public.sv_today() - 33, null),
  ('70000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000009', public.sv_today() - 46, null),
  ('70000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-00000000000b', public.sv_today() - 268, public.sv_today() - 60),
  ('70000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-00000000000a', public.sv_today() - 59, null),
  ('70000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 284, public.sv_today() - 73),
  ('70000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000006', '60000000-0000-4000-8000-000000000007', public.sv_today() - 85, null),
  ('70000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000007', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 316, public.sv_today() - 99),
  ('70000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000007', '60000000-0000-4000-8000-000000000008', public.sv_today() - 98, null),
  ('70000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000008', '60000000-0000-4000-8000-000000000009', public.sv_today() - 111, null),
  ('70000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-000000000009', '60000000-0000-4000-8000-00000000000a', public.sv_today() - 124, null),
  ('70000000-0000-4000-8000-00000000000d', '20000000-0000-4000-8000-00000000000a', '60000000-0000-4000-8000-000000000007', public.sv_today() - 364, public.sv_today() - 138),
  ('70000000-0000-4000-8000-00000000000e', '20000000-0000-4000-8000-00000000000a', '60000000-0000-4000-8000-00000000000b', public.sv_today() - 137, null),
  ('70000000-0000-4000-8000-00000000000f', '20000000-0000-4000-8000-00000000000b', '60000000-0000-4000-8000-000000000007', public.sv_today() - 150, null),
  ('70000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-00000000000c', '60000000-0000-4000-8000-000000000008', public.sv_today() - 163, null),
  ('70000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-00000000000d', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 262, public.sv_today() - 27),
  ('70000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-00000000000e', '60000000-0000-4000-8000-00000000000a', public.sv_today() - 39, null),
  ('70000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-00000000000f', '60000000-0000-4000-8000-00000000000b', public.sv_today() - 52, null),
  ('70000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000010', '60000000-0000-4000-8000-000000000008', public.sv_today() - 310, public.sv_today() - 66),
  ('70000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000010', '60000000-0000-4000-8000-000000000007', public.sv_today() - 65, null),
  ('70000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-000000000011', '60000000-0000-4000-8000-000000000008', public.sv_today() - 78, null),
  ('70000000-0000-4000-8000-000000000017', '20000000-0000-4000-8000-000000000012', '60000000-0000-4000-8000-000000000009', public.sv_today() - 91, null),
  ('70000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-000000000013', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 358, public.sv_today() - 105),
  ('70000000-0000-4000-8000-000000000019', '20000000-0000-4000-8000-000000000014', '60000000-0000-4000-8000-00000000000b', public.sv_today() - 117, null),
  ('70000000-0000-4000-8000-00000000001a', '20000000-0000-4000-8000-000000000015', '60000000-0000-4000-8000-000000000007', public.sv_today() - 130, null),
  ('70000000-0000-4000-8000-00000000001b', '20000000-0000-4000-8000-000000000016', '60000000-0000-4000-8000-000000000009', public.sv_today() - 406, public.sv_today() - 144),
  ('70000000-0000-4000-8000-00000000001c', '20000000-0000-4000-8000-000000000016', '60000000-0000-4000-8000-000000000008', public.sv_today() - 143, null),
  ('70000000-0000-4000-8000-00000000001d', '20000000-0000-4000-8000-000000000017', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 422, public.sv_today() - 157),
  ('70000000-0000-4000-8000-00000000001e', '20000000-0000-4000-8000-000000000018', '60000000-0000-4000-8000-00000000000a', public.sv_today() - 169, null),
  ('70000000-0000-4000-8000-00000000001f', '20000000-0000-4000-8000-000000000019', '60000000-0000-4000-8000-00000000000c', public.sv_today() - 304, public.sv_today() - 33)
on conflict do nothing;

insert into public.parts (
  id, vehicle_id, name, part_number, purchased_from, purchase_date, quantity, unit_cost, notes
) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Aceite de motor 15W-40 (galón)', 'AC-15W40', 'Repuestos Ejemplo Norte', public.sv_today() - 5, 4, 28.5, 'Compra de ejemplo con garantía de 6 meses.'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Refrigerante (galón)', 'RF-050', 'Llantera Ficticia Express', public.sv_today() - 48, 2, 11.25, null),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'Filtro de aire', 'FA-310', 'Autopartes Muestra Centro', public.sv_today() - 91, 1, 24.9, null),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', 'Aceite hidráulico (litros)', 'AH-068', 'Distribuidora Demo Diésel', public.sv_today() - 134, 2.5, 7.4, null),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001', 'Pastillas de freno delanteras (juego)', 'PF-450', 'Baterías de Prueba, S.A.', public.sv_today() - 177, 1, 64, null),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000001', 'Escobillas limpiaparabrisas', 'EL-022', 'Repuestos Ejemplo Norte', public.sv_today() - 220, 2, 9.95, null),
  ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000001', 'Batería 12 V 100 Ah', 'BT-100', 'Llantera Ficticia Express', public.sv_today() - 263, 1, 142, null),
  ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000001', 'Filtro de aceite', 'FO-221', 'Autopartes Muestra Centro', public.sv_today() - 306, 1, 12.75, null),
  ('30000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000002', 'Llanta 215/75 R17.5', 'LL-2157', 'Distribuidora Demo Diésel', public.sv_today() - 42, 2, 185, null),
  ('30000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000002', 'Aceite de motor 15W-40 (galón)', 'AC-15W40', 'Baterías de Prueba, S.A.', public.sv_today() - 85, 4, 28.5, null),
  ('30000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000002', 'Refrigerante (galón)', 'RF-050', 'Repuestos Ejemplo Norte', public.sv_today() - 128, 2, 11.25, null),
  ('30000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-000000000002', 'Filtro de aire', 'FA-310', 'Llantera Ficticia Express', public.sv_today() - 171, 1, 24.9, null),
  ('30000000-0000-4000-8000-00000000000d', '20000000-0000-4000-8000-000000000003', 'Bujías', 'BJ-004', 'Llantera Ficticia Express', public.sv_today() - 79, 4, 6.8, null),
  ('30000000-0000-4000-8000-00000000000e', '20000000-0000-4000-8000-000000000003', 'Llanta 215/75 R17.5', 'LL-2157', 'Autopartes Muestra Centro', public.sv_today() - 122, 2, 185, null),
  ('30000000-0000-4000-8000-00000000000f', '20000000-0000-4000-8000-000000000005', 'Banda de alternador', 'BA-090', 'Autopartes Muestra Centro', public.sv_today() - 153, 1, 21.6, 'Compra de ejemplo con garantía de 6 meses.'),
  ('30000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000005', 'Filtro de combustible', 'FC-118', 'Distribuidora Demo Diésel', public.sv_today() - 196, 1, 18.4, null),
  ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000005', 'Bujías', 'BJ-004', 'Baterías de Prueba, S.A.', public.sv_today() - 239, 4, 6.8, null),
  ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000006', 'Filtro de aceite', 'FO-221', 'Repuestos Ejemplo Norte', public.sv_today() - 190, 1, 12.75, null),
  ('30000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000007', 'Batería 12 V 100 Ah', 'BT-100', 'Distribuidora Demo Diésel', public.sv_today() - 227, 1, 142, null),
  ('30000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000007', 'Filtro de aceite', 'FO-221', 'Baterías de Prueba, S.A.', public.sv_today() - 270, 1, 12.75, null),
  ('30000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000007', 'Banda de alternador', 'BA-090', 'Repuestos Ejemplo Norte', public.sv_today() - 313, 1, 21.6, null),
  ('30000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-000000000007', 'Filtro de combustible', 'FC-118', 'Llantera Ficticia Express', public.sv_today() - 356, 1, 18.4, null),
  ('30000000-0000-4000-8000-000000000017', '20000000-0000-4000-8000-000000000008', 'Escobillas limpiaparabrisas', 'EL-022', 'Llantera Ficticia Express', public.sv_today() - 264, 2, 9.95, null),
  ('30000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-000000000008', 'Batería 12 V 100 Ah', 'BT-100', 'Autopartes Muestra Centro', public.sv_today() - 307, 1, 142, null),
  ('30000000-0000-4000-8000-000000000019', '20000000-0000-4000-8000-00000000000a', 'Aceite hidráulico (litros)', 'AH-068', 'Autopartes Muestra Centro', public.sv_today() - 338, 2.5, 7.4, null),
  ('30000000-0000-4000-8000-00000000001a', '20000000-0000-4000-8000-00000000000a', 'Pastillas de freno delanteras (juego)', 'PF-450', 'Distribuidora Demo Diésel', public.sv_today() - 21, 1, 64, null),
  ('30000000-0000-4000-8000-00000000001b', '20000000-0000-4000-8000-00000000000a', 'Escobillas limpiaparabrisas', 'EL-022', 'Baterías de Prueba, S.A.', public.sv_today() - 64, 2, 9.95, null),
  ('30000000-0000-4000-8000-00000000001c', '20000000-0000-4000-8000-00000000000b', 'Filtro de aire', 'FA-310', 'Repuestos Ejemplo Norte', public.sv_today() - 15, 1, 24.9, null),
  ('30000000-0000-4000-8000-00000000001d', '20000000-0000-4000-8000-00000000000c', 'Refrigerante (galón)', 'RF-050', 'Distribuidora Demo Diésel', public.sv_today() - 52, 2, 11.25, null),
  ('30000000-0000-4000-8000-00000000001e', '20000000-0000-4000-8000-00000000000c', 'Filtro de aire', 'FA-310', 'Baterías de Prueba, S.A.', public.sv_today() - 95, 1, 24.9, null),
  ('30000000-0000-4000-8000-00000000001f', '20000000-0000-4000-8000-00000000000c', 'Aceite hidráulico (litros)', 'AH-068', 'Repuestos Ejemplo Norte', public.sv_today() - 138, 2.5, 7.4, null),
  ('30000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-00000000000c', 'Pastillas de freno delanteras (juego)', 'PF-450', 'Llantera Ficticia Express', public.sv_today() - 181, 1, 64, null),
  ('30000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-00000000000d', 'Aceite de motor 15W-40 (galón)', 'AC-15W40', 'Llantera Ficticia Express', public.sv_today() - 89, 4, 28.5, 'Compra de ejemplo con garantía de 6 meses.'),
  ('30000000-0000-4000-8000-000000000022', '20000000-0000-4000-8000-00000000000d', 'Refrigerante (galón)', 'RF-050', 'Autopartes Muestra Centro', public.sv_today() - 132, 2, 11.25, null),
  ('30000000-0000-4000-8000-000000000023', '20000000-0000-4000-8000-00000000000f', 'Bujías', 'BJ-004', 'Autopartes Muestra Centro', public.sv_today() - 163, 4, 6.8, null),
  ('30000000-0000-4000-8000-000000000024', '20000000-0000-4000-8000-00000000000f', 'Llanta 215/75 R17.5', 'LL-2157', 'Distribuidora Demo Diésel', public.sv_today() - 206, 2, 185, null),
  ('30000000-0000-4000-8000-000000000025', '20000000-0000-4000-8000-00000000000f', 'Aceite de motor 15W-40 (galón)', 'AC-15W40', 'Baterías de Prueba, S.A.', public.sv_today() - 249, 4, 28.5, null),
  ('30000000-0000-4000-8000-000000000026', '20000000-0000-4000-8000-000000000010', 'Filtro de combustible', 'FC-118', 'Repuestos Ejemplo Norte', public.sv_today() - 200, 1, 18.4, null),
  ('30000000-0000-4000-8000-000000000027', '20000000-0000-4000-8000-000000000011', 'Banda de alternador', 'BA-090', 'Distribuidora Demo Diésel', public.sv_today() - 237, 1, 21.6, 'Compra de ejemplo con garantía de 6 meses.'),
  ('30000000-0000-4000-8000-000000000028', '20000000-0000-4000-8000-000000000011', 'Filtro de combustible', 'FC-118', 'Baterías de Prueba, S.A.', public.sv_today() - 280, 1, 18.4, null),
  ('30000000-0000-4000-8000-000000000029', '20000000-0000-4000-8000-000000000011', 'Bujías', 'BJ-004', 'Repuestos Ejemplo Norte', public.sv_today() - 323, 4, 6.8, null),
  ('30000000-0000-4000-8000-00000000002a', '20000000-0000-4000-8000-000000000011', 'Llanta 215/75 R17.5', 'LL-2157', 'Llantera Ficticia Express', public.sv_today() - 6, 2, 185, null),
  ('30000000-0000-4000-8000-00000000002b', '20000000-0000-4000-8000-000000000012', 'Filtro de aceite', 'FO-221', 'Llantera Ficticia Express', public.sv_today() - 274, 1, 12.75, null),
  ('30000000-0000-4000-8000-00000000002c', '20000000-0000-4000-8000-000000000012', 'Banda de alternador', 'BA-090', 'Autopartes Muestra Centro', public.sv_today() - 317, 1, 21.6, null),
  ('30000000-0000-4000-8000-00000000002d', '20000000-0000-4000-8000-000000000014', 'Escobillas limpiaparabrisas', 'EL-022', 'Autopartes Muestra Centro', public.sv_today() - 348, 2, 9.95, null),
  ('30000000-0000-4000-8000-00000000002e', '20000000-0000-4000-8000-000000000014', 'Batería 12 V 100 Ah', 'BT-100', 'Distribuidora Demo Diésel', public.sv_today() - 31, 1, 142, null),
  ('30000000-0000-4000-8000-00000000002f', '20000000-0000-4000-8000-000000000014', 'Filtro de aceite', 'FO-221', 'Baterías de Prueba, S.A.', public.sv_today() - 74, 1, 12.75, null),
  ('30000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000015', 'Pastillas de freno delanteras (juego)', 'PF-450', 'Repuestos Ejemplo Norte', public.sv_today() - 25, 1, 64, 'Compra de ejemplo con garantía de 6 meses.'),
  ('30000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000016', 'Aceite hidráulico (litros)', 'AH-068', 'Distribuidora Demo Diésel', public.sv_today() - 62, 2.5, 7.4, null),
  ('30000000-0000-4000-8000-000000000032', '20000000-0000-4000-8000-000000000016', 'Pastillas de freno delanteras (juego)', 'PF-450', 'Baterías de Prueba, S.A.', public.sv_today() - 105, 1, 64, null),
  ('30000000-0000-4000-8000-000000000033', '20000000-0000-4000-8000-000000000016', 'Escobillas limpiaparabrisas', 'EL-022', 'Repuestos Ejemplo Norte', public.sv_today() - 148, 2, 9.95, null),
  ('30000000-0000-4000-8000-000000000034', '20000000-0000-4000-8000-000000000016', 'Batería 12 V 100 Ah', 'BT-100', 'Llantera Ficticia Express', public.sv_today() - 191, 1, 142, null),
  ('30000000-0000-4000-8000-000000000035', '20000000-0000-4000-8000-000000000017', 'Filtro de aire', 'FA-310', 'Llantera Ficticia Express', public.sv_today() - 99, 1, 24.9, null),
  ('30000000-0000-4000-8000-000000000036', '20000000-0000-4000-8000-000000000017', 'Aceite hidráulico (litros)', 'AH-068', 'Autopartes Muestra Centro', public.sv_today() - 142, 2.5, 7.4, null),
  ('30000000-0000-4000-8000-000000000037', '20000000-0000-4000-8000-000000000019', 'Aceite de motor 15W-40 (galón)', 'AC-15W40', 'Autopartes Muestra Centro', public.sv_today() - 173, 4, 28.5, 'Compra de ejemplo con garantía de 6 meses.'),
  ('30000000-0000-4000-8000-000000000038', '20000000-0000-4000-8000-000000000019', 'Refrigerante (galón)', 'RF-050', 'Distribuidora Demo Diésel', public.sv_today() - 216, 2, 11.25, null),
  ('30000000-0000-4000-8000-000000000039', '20000000-0000-4000-8000-000000000019', 'Filtro de aire', 'FA-310', 'Baterías de Prueba, S.A.', public.sv_today() - 259, 1, 24.9, null)
on conflict do nothing;

insert into public.maintenances (
  id, vehicle_id, series_id, title, description, status, scheduled_on,
  recurrence_unit, recurrence_every, notes, completed_on, mileage_km, cost, completion_notes
) values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 89, 'months', 3, null, public.sv_today() - 89, 226159, 108, 'Se cambió también el filtro de combustible.'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 181, 'months', 3, null, public.sv_today() - 181, 221659, 131, null),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 3, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 101, 'months', 3, null, public.sv_today() - 101, 93844, 125, null),
  ('40000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() - 9, 'months', 3, 'Pendiente de cupo en el taller.', null, null, null, null),
  ('40000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000003', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 83, 'months', 3, null, public.sv_today() - 83, 146529, 142, null),
  ('40000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000003', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 8, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000004', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 39, 'months', 3, null, public.sv_today() - 39, 199214, 159, null),
  ('40000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000004', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 131, 'months', 3, null, public.sv_today() - 131, 194714, 107, null),
  ('40000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000004', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 53, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000005', '50000000-0000-4000-8000-000000000005', 'Revisión de frenos', null, 'scheduled', public.sv_today() - 24, null, null, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-000000000006', '50000000-0000-4000-8000-000000000006', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 17, 'months', 3, null, public.sv_today() - 17, 128584, 118, null),
  ('40000000-0000-4000-8000-00000000000d', '20000000-0000-4000-8000-000000000006', '50000000-0000-4000-8000-000000000006', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 75, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000000e', '20000000-0000-4000-8000-000000000007', '50000000-0000-4000-8000-000000000007', 'Alineación y balanceo', null, 'scheduled', public.sv_today() + 14, null, null, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000000f', '20000000-0000-4000-8000-000000000008', '50000000-0000-4000-8000-000000000008', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 55, 'months', 3, null, public.sv_today() - 55, 57954, 152, null),
  ('40000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000008', '50000000-0000-4000-8000-000000000008', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 37, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000009', '50000000-0000-4000-8000-000000000009', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 44, 'months', 3, null, public.sv_today() - 44, 110639, 94, 'Se cambió también el filtro de combustible.'),
  ('40000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000009', '50000000-0000-4000-8000-000000000009', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 48, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-00000000000a', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 33, 'months', 3, null, public.sv_today() - 33, 163324, 111, null),
  ('40000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-00000000000a', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 125, 'months', 3, null, public.sv_today() - 125, 158824, 134, null),
  ('40000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-00000000000a', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 59, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-00000000000b', '50000000-0000-4000-8000-00000000000b', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 22, 'months', 3, null, public.sv_today() - 22, 225009, 128, null),
  ('40000000-0000-4000-8000-000000000017', '20000000-0000-4000-8000-00000000000b', '50000000-0000-4000-8000-00000000000b', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 70, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-00000000000c', '50000000-0000-4000-8000-00000000000c', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 70, 'months', 3, null, public.sv_today() - 70, 92694, 145, null),
  ('40000000-0000-4000-8000-000000000019', '20000000-0000-4000-8000-00000000000c', '50000000-0000-4000-8000-00000000000c', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 21, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000001a', '20000000-0000-4000-8000-00000000000d', '50000000-0000-4000-8000-00000000000d', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 59, 'months', 3, null, public.sv_today() - 59, 145379, 87, 'Se cambió también el filtro de combustible.'),
  ('40000000-0000-4000-8000-00000000001b', '20000000-0000-4000-8000-00000000000d', '50000000-0000-4000-8000-00000000000d', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 151, 'months', 3, null, public.sv_today() - 151, 140879, 110, null),
  ('40000000-0000-4000-8000-00000000001c', '20000000-0000-4000-8000-00000000000d', '50000000-0000-4000-8000-00000000000d', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 32, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000001d', '20000000-0000-4000-8000-00000000000e', '50000000-0000-4000-8000-00000000000e', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 49, 'months', 3, null, public.sv_today() - 49, 207064, 104, null),
  ('40000000-0000-4000-8000-00000000001e', '20000000-0000-4000-8000-00000000000e', '50000000-0000-4000-8000-00000000000e', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 43, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000001f', '20000000-0000-4000-8000-00000000000f', '50000000-0000-4000-8000-00000000000f', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 38, 'months', 3, null, public.sv_today() - 38, 74749, 121, null),
  ('40000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-00000000000f', '50000000-0000-4000-8000-00000000000f', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 54, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000010', '50000000-0000-4000-8000-000000000010', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 27, 'months', 3, null, public.sv_today() - 27, 127434, 138, null),
  ('40000000-0000-4000-8000-000000000022', '20000000-0000-4000-8000-000000000010', '50000000-0000-4000-8000-000000000010', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 119, 'months', 3, null, public.sv_today() - 119, 122934, 86, null),
  ('40000000-0000-4000-8000-000000000023', '20000000-0000-4000-8000-000000000010', '50000000-0000-4000-8000-000000000010', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 65, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000024', '20000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000011', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 16, 'months', 3, null, public.sv_today() - 16, 189119, 155, 'Se cambió también el filtro de combustible.'),
  ('40000000-0000-4000-8000-000000000025', '20000000-0000-4000-8000-000000000011', '50000000-0000-4000-8000-000000000011', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 76, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000026', '20000000-0000-4000-8000-000000000012', '50000000-0000-4000-8000-000000000012', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 64, 'months', 3, null, public.sv_today() - 64, 56804, 97, null),
  ('40000000-0000-4000-8000-000000000027', '20000000-0000-4000-8000-000000000012', '50000000-0000-4000-8000-000000000012', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 27, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000028', '20000000-0000-4000-8000-000000000013', '50000000-0000-4000-8000-000000000013', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 54, 'months', 3, null, public.sv_today() - 54, 109489, 114, null),
  ('40000000-0000-4000-8000-000000000029', '20000000-0000-4000-8000-000000000013', '50000000-0000-4000-8000-000000000013', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 146, 'months', 3, null, public.sv_today() - 146, 104989, 137, null),
  ('40000000-0000-4000-8000-00000000002a', '20000000-0000-4000-8000-000000000013', '50000000-0000-4000-8000-000000000013', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 38, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000002b', '20000000-0000-4000-8000-000000000014', '50000000-0000-4000-8000-000000000014', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 43, 'months', 3, null, public.sv_today() - 43, 170318, 131, null),
  ('40000000-0000-4000-8000-00000000002c', '20000000-0000-4000-8000-000000000014', '50000000-0000-4000-8000-000000000014', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 49, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000002d', '20000000-0000-4000-8000-000000000015', '50000000-0000-4000-8000-000000000015', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 32, 'months', 3, null, public.sv_today() - 32, 223003, 148, 'Se cambió también el filtro de combustible.'),
  ('40000000-0000-4000-8000-00000000002e', '20000000-0000-4000-8000-000000000015', '50000000-0000-4000-8000-000000000015', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 60, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-00000000002f', '20000000-0000-4000-8000-000000000016', '50000000-0000-4000-8000-000000000016', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 21, 'months', 3, null, public.sv_today() - 21, 90688, 90, null),
  ('40000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000016', '50000000-0000-4000-8000-000000000016', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 113, 'months', 3, null, public.sv_today() - 113, 86188, 113, null),
  ('40000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000016', '50000000-0000-4000-8000-000000000016', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 71, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000032', '20000000-0000-4000-8000-000000000017', '50000000-0000-4000-8000-000000000017', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 69, 'months', 3, null, public.sv_today() - 69, 152373, 107, null),
  ('40000000-0000-4000-8000-000000000033', '20000000-0000-4000-8000-000000000017', '50000000-0000-4000-8000-000000000017', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 22, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000034', '20000000-0000-4000-8000-000000000018', '50000000-0000-4000-8000-000000000018', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 58, 'months', 3, null, public.sv_today() - 58, 205058, 124, null),
  ('40000000-0000-4000-8000-000000000035', '20000000-0000-4000-8000-000000000018', '50000000-0000-4000-8000-000000000018', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 33, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000036', '20000000-0000-4000-8000-000000000019', '50000000-0000-4000-8000-000000000019', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 48, 'months', 3, null, public.sv_today() - 48, 72743, 141, 'Se cambió también el filtro de combustible.'),
  ('40000000-0000-4000-8000-000000000037', '20000000-0000-4000-8000-000000000019', '50000000-0000-4000-8000-000000000019', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'completed', public.sv_today() - 140, 'months', 3, null, public.sv_today() - 140, 68243, 89, null),
  ('40000000-0000-4000-8000-000000000038', '20000000-0000-4000-8000-000000000019', '50000000-0000-4000-8000-000000000019', 'Servicio trimestral: aceite y filtros', 'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.', 'scheduled', public.sv_today() + 44, 'months', 3, null, null, null, null, null),
  ('40000000-0000-4000-8000-000000000039', '20000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-00000000001a', 'Cambio de llantas traseras', null, 'cancelled', public.sv_today() - 40, null, null, 'Se pospuso: las llantas aún tienen vida útil.', null, null, null, null)
on conflict do nothing;

commit;
