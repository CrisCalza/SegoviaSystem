-- =============================================================================
-- Sample data for the DEVELOPMENT project only (TSGDEV). Never load it in production.
--
-- GENERATED from apps/web/src/data/seed.ts by apps/web/src/data/supabase/seed-sql.ts.
-- Do not edit by hand; regenerate with:
--   pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u
--
-- Same content as mock mode: "Flota 1" with 19 vehicles and "Flota 2" with 6, their
-- 6 vehicle models, maintenances and driver assignments, 12 employees with their
-- supervisors, the catalogs (8 categories, 6 units, 4 maintenance types), 40 catalog
-- parts with their compatible models, 3 suppliers with 2 branches each, 6 salespeople
-- with their rotation and the parts each supplier sells.
-- Dates are relative to today in El Salvador (sv_today()).
--
-- Catalog rows are matched by their natural key (brand + model ignoring case, name,
-- code), never by a fixed id, so models and catalogs that already exist are reused.
-- Fleets, vehicles, employees, assignments, parts, suppliers and maintenances use fixed uuids +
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
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 'F1-007', 'C-100359', 'JDEM1000000055433', 'Isuzu', 'NPR', 2016, 'Azul', 'truck', 'diesel', 185769, 'available', null, true, date '2026-10-12'),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', 'F1-008', 'C-100396', 'JDEM1000000063352', 'Hino', 'Serie 300', 2023, 'Blanco', 'truck', 'diesel', 62454, 'available', null, true, date '2027-02-04'),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 'F1-009', 'P-100433', 'JDEM1000000071271', 'Toyota', 'Hilux', 2020, 'Blanco perla', 'pickup', 'diesel', 115139, 'available', null, true, date '2027-05-30'),
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001', 'F1-010', 'C-100470', 'JDEM1000000079190', 'Toyota', 'Hiace', 2017, 'Rojo', 'van', 'gasoline', 167824, 'in_shop', null, true, date '2027-09-22'),
  ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-000000000001', 'F1-011', 'C-100507', 'JDEM1000000087109', 'Freightliner', 'M2 106', 2014, 'Gris plata', 'refrigerated_truck', 'diesel', 229509, 'available', null, true, date '2026-11-21'),
  ('20000000-0000-4000-8000-00000000000c', '10000000-0000-4000-8000-000000000001', 'F1-012', 'C-100544', 'JDEM1000000095028', 'Isuzu', 'NQR', 2021, 'Verde', 'refrigerated_truck', 'diesel', 97194, 'available', null, true, date '2027-03-16'),
  ('20000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-000000000001', 'F1-013', 'C-100581', 'JDEM1000000102947', 'Isuzu', 'NPR', 2018, 'Negro', 'truck', 'diesel', 149879, 'out_of_service', 'Pendiente de evaluación de motor (dato de ejemplo).', true, date '2027-07-09'),
  ('20000000-0000-4000-8000-00000000000e', '10000000-0000-4000-8000-000000000001', 'F1-014', 'C-100618', 'JDEM1000000110866', 'Hino', 'Serie 300', 2015, 'Azul', 'truck', 'diesel', 211564, 'available', null, true, date '2027-11-01'),
  ('20000000-0000-4000-8000-00000000000f', '10000000-0000-4000-8000-000000000001', 'F1-015', 'P-100655', 'JDEM1000000118785', 'Toyota', 'Hilux', 2022, 'Blanco', 'pickup', 'diesel', 79249, 'available', null, true, date '2026-12-31'),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'F1-016', 'C-100692', 'JDEM1000000126704', 'Toyota', 'Hiace', 2019, 'Blanco perla', 'van', 'gasoline', 131934, 'available', null, true, date '2027-04-25'),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', 'F1-017', 'C-100729', 'JDEM1000000134623', 'Freightliner', 'M2 106', 2016, 'Rojo', 'refrigerated_truck', 'diesel', 193619, 'available', null, true, date '2027-08-18'),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', 'F1-018', 'C-100766', 'JDEM1000000142542', 'Isuzu', 'NQR', 2023, 'Gris plata', 'refrigerated_truck', 'diesel', 61304, 'in_shop', null, true, date '2026-10-17'),
  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000001', 'F1-019', 'C-100803', 'JDEM1000000150461', 'Isuzu', 'NPR', 2020, 'Verde', 'truck', 'diesel', 113989, 'available', null, true, date '2027-02-09'),
  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000002', 'F2-001', 'C-200137', 'JDEM2000000007919', 'Isuzu', 'NQR', 2017, 'Blanco', 'refrigerated_truck', 'diesel', 174818, 'available', null, true, date '2027-08-19'),
  ('20000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000002', 'F2-002', 'C-200174', 'JDEM2000000015838', 'Isuzu', 'NPR', 2014, 'Blanco perla', 'truck', 'diesel', 227503, 'available', null, true, date '2026-10-18'),
  ('20000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000002', 'F2-003', 'C-200211', 'JDEM2000000023757', 'Hino', 'Serie 300', 2021, 'Rojo', 'truck', 'diesel', 95188, 'available', null, true, date '2027-02-10'),
  ('20000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000002', 'F2-004', 'P-200248', 'JDEM2000000031676', 'Toyota', 'Hilux', 2018, 'Gris plata', 'pickup', 'diesel', 156873, 'out_of_service', 'Pendiente de evaluación de motor (dato de ejemplo).', true, date '2027-06-05'),
  ('20000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000002', 'F2-005', 'C-200285', 'JDEM2000000039595', 'Toyota', 'Hiace', 2015, 'Verde', 'van', 'gasoline', 209558, 'available', null, true, date '2027-09-28'),
  ('20000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000002', 'F2-006', 'C-200322', 'JDEM2000000047514', 'Freightliner', 'M2 106', 2022, 'Negro', 'refrigerated_truck', 'diesel', 77243, 'available', null, true, date '2026-11-27')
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

-- Parts catalog: category by name and unit by code.
insert into public.parts (
  id, internal_code, name, description, category_id, unit_id, min_stock, notes, is_active
)
select p.id::uuid, p.internal_code, p.name, p.description, c.id, u.id, p.min_stock, p.notes,
  p.is_active
from (values
  ('30000000-0000-4000-8000-000000000001', 'FIL-ACE-001', 'Filtro de aceite Isuzu', null, 'Filtros', 'unidad', 6, 'Repuesto de ejemplo: el más usado en los servicios trimestrales.', true),
  ('30000000-0000-4000-8000-000000000002', 'FIL-ACE-002', 'Filtro de aceite Hino', null, 'Filtros', 'unidad', 3, null, true),
  ('30000000-0000-4000-8000-000000000003', 'FIL-ACE-003', 'Filtro de aceite Freightliner', null, 'Filtros', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000004', 'FIL-ACE-004', 'Filtro de aceite Toyota', null, 'Filtros', 'unidad', 4, null, true),
  ('30000000-0000-4000-8000-000000000005', 'FIL-AIR-001', 'Filtro de aire Isuzu', null, 'Filtros', 'unidad', 4, null, true),
  ('30000000-0000-4000-8000-000000000006', 'FIL-AIR-002', 'Filtro de aire Hino', null, 'Filtros', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000007', 'FIL-AIR-003', 'Filtro de aire Toyota', null, 'Filtros', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000008', 'FIL-COM-001', 'Filtro de combustible diésel', null, 'Filtros', 'unidad', 4, null, true),
  ('30000000-0000-4000-8000-000000000009', 'FIL-CAB-001', 'Filtro de cabina', null, 'Filtros', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-00000000000a', 'ACE-MOT-15W40', 'Aceite de motor 15W-40', null, 'Aceites y lubricantes', 'gal', 20, null, true),
  ('30000000-0000-4000-8000-00000000000b', 'ACE-MOT-5W30', 'Aceite de motor 5W-30', null, 'Aceites y lubricantes', 'l', 12, null, true),
  ('30000000-0000-4000-8000-00000000000c', 'ACE-CAJ-80W90', 'Aceite de caja 80W-90', null, 'Aceites y lubricantes', 'gal', 6, null, true),
  ('30000000-0000-4000-8000-00000000000d', 'ACE-HID-068', 'Aceite hidráulico ISO 68', null, 'Aceites y lubricantes', 'l', 10, null, true),
  ('30000000-0000-4000-8000-00000000000e', 'GRA-CHA-001', 'Grasa para chasis', null, 'Aceites y lubricantes', 'unidad', 4, null, true),
  ('30000000-0000-4000-8000-00000000000f', 'FRE-PAS-001', 'Pastillas de freno delanteras Isuzu', null, 'Frenos', 'juego', 2, null, true),
  ('30000000-0000-4000-8000-000000000010', 'FRE-PAS-002', 'Pastillas de freno delanteras Toyota', null, 'Frenos', 'juego', 2, null, true),
  ('30000000-0000-4000-8000-000000000011', 'FRE-ZAP-001', 'Zapatas de freno traseras', null, 'Frenos', 'juego', 2, null, true),
  ('30000000-0000-4000-8000-000000000012', 'FRE-LIQ-DOT4', 'Líquido de frenos DOT 4', null, 'Frenos', 'l', 4, null, true),
  ('30000000-0000-4000-8000-000000000013', 'FRE-DIS-001', 'Disco de freno delantero', null, 'Frenos', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000014', 'LLA-215-75', 'Llanta 215/75 R17.5', null, 'Llantas', 'unidad', 6, null, true),
  ('30000000-0000-4000-8000-000000000015', 'LLA-225-70', 'Llanta 225/70 R19.5', null, 'Llantas', 'unidad', 4, null, true),
  ('30000000-0000-4000-8000-000000000016', 'LLA-195-R15', 'Llanta 195 R15', null, 'Llantas', 'unidad', 4, null, true),
  ('30000000-0000-4000-8000-000000000017', 'LLA-VAL-001', 'Válvula para llanta', null, 'Llantas', 'unidad', 10, null, true),
  ('30000000-0000-4000-8000-000000000018', 'ELE-BAT-100', 'Batería 12 V 100 Ah', null, 'Eléctrico', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000019', 'ELE-BAT-060', 'Batería 12 V 60 Ah', null, 'Eléctrico', 'unidad', 1, null, true),
  ('30000000-0000-4000-8000-00000000001a', 'ELE-ALT-BAN', 'Banda de alternador', null, 'Eléctrico', 'unidad', 3, null, true),
  ('30000000-0000-4000-8000-00000000001b', 'ELE-FOC-H4', 'Foco H4 12 V', null, 'Eléctrico', 'unidad', 6, null, true),
  ('30000000-0000-4000-8000-00000000001c', 'ELE-FUS-KIT', 'Juego de fusibles', null, 'Eléctrico', 'kit', 2, null, true),
  ('30000000-0000-4000-8000-00000000001d', 'ELE-CAB-001', 'Cable de batería', null, 'Eléctrico', 'm', 5, null, true),
  ('30000000-0000-4000-8000-00000000001e', 'SUS-AMO-001', 'Amortiguador delantero Isuzu', null, 'Suspensión', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-00000000001f', 'SUS-AMO-002', 'Amortiguador trasero Hino', null, 'Suspensión', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000020', 'SUS-BUJ-001', 'Bujes de barra estabilizadora', null, 'Suspensión', 'juego', 2, null, true),
  ('30000000-0000-4000-8000-000000000021', 'SUS-TER-001', 'Terminal de dirección', null, 'Suspensión', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000022', 'REF-ANT-001', 'Refrigerante concentrado', null, 'Refrigeración', 'gal', 8, null, true),
  ('30000000-0000-4000-8000-000000000023', 'REF-TER-001', 'Termostato', null, 'Refrigeración', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000024', 'REF-MAN-001', 'Manguera superior de radiador', null, 'Refrigeración', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000025', 'REF-COM-001', 'Compresor de refrigeración del furgón', null, 'Refrigeración', 'unidad', 1, null, true),
  ('30000000-0000-4000-8000-000000000026', 'CAR-ESP-001', 'Espejo retrovisor lateral', null, 'Carrocería', 'unidad', 2, null, true),
  ('30000000-0000-4000-8000-000000000027', 'CAR-ESC-001', 'Escobillas limpiaparabrisas', null, 'Carrocería', 'juego', 4, null, true),
  ('30000000-0000-4000-8000-000000000028', 'CAR-CIN-001', 'Cinta reflectiva', null, 'Carrocería', 'm', 20, null, true)
) as p (id, internal_code, name, description, category, unit, min_stock, notes, is_active)
join public.part_categories c on lower(c.name) = lower(p.category)
join public.units_of_measure u on u.code = p.unit
on conflict do nothing;

-- Compatible models, by brand and model.
insert into public.part_compatibility (part_id, vehicle_model_id, year_from, year_to)
select c.part_id::uuid, m.id, c.year_from::int, c.year_to::int
from (values
  ('30000000-0000-4000-8000-000000000001', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000001', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000002', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000003', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000004', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000004', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-000000000005', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000005', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000006', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000007', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000007', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-000000000008', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000008', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000008', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000008', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000009', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000009', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000009', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000009', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000009', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000009', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-00000000000a', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-00000000000a', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-00000000000a', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-00000000000a', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-00000000000b', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-00000000000b', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-00000000000c', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-00000000000c', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-00000000000c', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-00000000000c', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-00000000000d', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-00000000000e', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-00000000000e', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-00000000000e', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-00000000000e', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-00000000000f', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-00000000000f', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000010', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000010', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-000000000011', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000011', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000011', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000011', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000012', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000012', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000012', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000012', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000012', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000012', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-000000000013', 'Isuzu', 'NPR', 2018, null),
  ('30000000-0000-4000-8000-000000000014', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000014', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000015', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000015', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000016', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000016', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-000000000018', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000018', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000018', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000018', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000019', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000019', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-00000000001a', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-00000000001a', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-00000000001b', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-00000000001b', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-00000000001c', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-00000000001c', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-00000000001c', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-00000000001c', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-00000000001c', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-00000000001c', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-00000000001e', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-00000000001e', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-00000000001f', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000020', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000020', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000021', 'Isuzu', 'NPR', null, 2019),
  ('30000000-0000-4000-8000-000000000022', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000022', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000022', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000022', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000022', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000022', 'Toyota', 'Hilux', null, null),
  ('30000000-0000-4000-8000-000000000023', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000024', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000024', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000024', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000024', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000025', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000025', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000026', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000026', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000026', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000026', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000027', 'Hino', 'Serie 300', null, null),
  ('30000000-0000-4000-8000-000000000027', 'Isuzu', 'NPR', null, null),
  ('30000000-0000-4000-8000-000000000027', 'Isuzu', 'NQR', null, null),
  ('30000000-0000-4000-8000-000000000027', 'Freightliner', 'M2 106', null, null),
  ('30000000-0000-4000-8000-000000000027', 'Toyota', 'Hiace', null, null),
  ('30000000-0000-4000-8000-000000000027', 'Toyota', 'Hilux', null, null)
) as c (part_id, brand, model, year_from, year_to)
join public.vehicle_models m
  on lower(m.brand) = lower(c.brand) and lower(m.model) = lower(c.model)
join public.parts p on p.id = c.part_id::uuid
on conflict do nothing;

insert into public.suppliers (id, name, tax_id, phone, email, notes) values
  ('80000000-0000-4000-8000-000000000001', 'Repuestos Ejemplo, S.A. de C.V.', '0614-010101-101-1', '2200-0001', null, 'Proveedor ficticio (datos de ejemplo)'),
  ('80000000-0000-4000-8000-000000000002', 'Distribuidora Demo Diésel', '0614-020202-102-2', '2200-0002', null, 'Proveedor ficticio (datos de ejemplo)'),
  ('80000000-0000-4000-8000-000000000003', 'Llantas y Baterías Ficticias', '0614-030303-103-3', '2200-0003', null, 'Proveedor ficticio (datos de ejemplo)')
on conflict do nothing;

insert into public.supplier_branches (id, supplier_id, name, address, phone) values
  ('81000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'Casa matriz', 'Bulevar Ficticio 100, San Salvador', '2200-0001'),
  ('81000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000001', 'Sucursal Santa Ana', 'Calle de Prueba 12, Santa Ana', '2200-0001'),
  ('81000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000002', 'Bodega central', 'Carretera Ejemplo km 10, Soyapango', '2200-0002'),
  ('81000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000002', 'Sucursal San Miguel', 'Avenida Demo 5, San Miguel', '2200-0002'),
  ('81000000-0000-4000-8000-000000000005', '80000000-0000-4000-8000-000000000003', 'Local Escalón', 'Paseo de Muestra 300, San Salvador', '2200-0003'),
  ('81000000-0000-4000-8000-000000000006', '80000000-0000-4000-8000-000000000003', 'Local Merliot', 'Calle Inventada 8, Santa Tecla', '2200-0003')
on conflict do nothing;

insert into public.salespeople (id, full_name, phone, email) values
  ('82000000-0000-4000-8000-000000000001', 'Andrea Ficticia Mejía', '7100-0001', null),
  ('82000000-0000-4000-8000-000000000002', 'Bruno Ejemplo Castro', '7100-0002', null),
  ('82000000-0000-4000-8000-000000000003', 'Carla Demo Ramírez', '7100-0003', null),
  ('82000000-0000-4000-8000-000000000004', 'Daniel Prueba Flores', '7100-0004', null),
  ('82000000-0000-4000-8000-000000000005', 'Elisa Muestra Herrera', '7100-0005', null),
  ('82000000-0000-4000-8000-000000000006', 'Fabio Inventado Rivas', '7100-0006', null)
on conflict do nothing;

-- Rotation history (the exclusion constraint also counts as a conflict).
insert into public.salesperson_assignments (id, salesperson_id, branch_id, assigned_from, assigned_to) values
  ('83000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000002', public.sv_today() - 400, public.sv_today() - 121),
  ('83000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', public.sv_today() - 120, null),
  ('83000000-0000-4000-8000-000000000003', '82000000-0000-4000-8000-000000000002', '81000000-0000-4000-8000-000000000002', public.sv_today() - 300, null),
  ('83000000-0000-4000-8000-000000000004', '82000000-0000-4000-8000-000000000003', '81000000-0000-4000-8000-000000000003', public.sv_today() - 500, public.sv_today() - 201),
  ('83000000-0000-4000-8000-000000000005', '82000000-0000-4000-8000-000000000003', '81000000-0000-4000-8000-000000000004', public.sv_today() - 200, public.sv_today() - 31),
  ('83000000-0000-4000-8000-000000000006', '82000000-0000-4000-8000-000000000003', '81000000-0000-4000-8000-000000000003', public.sv_today() - 30, null),
  ('83000000-0000-4000-8000-000000000007', '82000000-0000-4000-8000-000000000004', '81000000-0000-4000-8000-000000000004', public.sv_today() - 250, null),
  ('83000000-0000-4000-8000-000000000008', '82000000-0000-4000-8000-000000000005', '81000000-0000-4000-8000-000000000006', public.sv_today() - 180, public.sv_today() - 61),
  ('83000000-0000-4000-8000-000000000009', '82000000-0000-4000-8000-000000000005', '81000000-0000-4000-8000-000000000005', public.sv_today() - 60, null),
  ('83000000-0000-4000-8000-00000000000a', '82000000-0000-4000-8000-000000000006', '81000000-0000-4000-8000-000000000006', public.sv_today() - 90, null)
on conflict do nothing;

insert into public.supplier_parts (
  supplier_id, part_id, supplier_part_code, list_price, list_price_on, lead_time_days
)
select sp.supplier_id::uuid, sp.part_id::uuid, sp.code, sp.list_price, sp.list_price_on,
  sp.lead_time_days
from (values
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'SUP-1-FIL-ACE-001', 8, public.sv_today(), 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'SUP-2-FIL-ACE-001', 7.36, public.sv_today(), 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'SUP-1-FIL-ACE-002', 15, public.sv_today() - 11, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'SUP-2-FIL-ACE-002', 13.8, public.sv_today() - 11, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 'SUP-1-FIL-ACE-003', 22, public.sv_today() - 22, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'SUP-2-FIL-ACE-003', 20.24, public.sv_today() - 22, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004', 'SUP-1-FIL-ACE-004', 29, public.sv_today() - 33, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004', 'SUP-2-FIL-ACE-004', 26.68, public.sv_today() - 33, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', 'SUP-1-FIL-AIR-001', 36, public.sv_today() - 44, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', 'SUP-2-FIL-AIR-001', 33.12, public.sv_today() - 44, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000006', 'SUP-1-FIL-AIR-002', 43, public.sv_today() - 55, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000006', 'SUP-2-FIL-AIR-002', 39.56, public.sv_today() - 55, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000007', 'SUP-1-FIL-AIR-003', 10, public.sv_today() - 66, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000007', 'SUP-2-FIL-AIR-003', 9.2, public.sv_today() - 66, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000008', 'SUP-1-FIL-COM-001', 17, public.sv_today() - 77, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000008', 'SUP-2-FIL-COM-001', 15.64, public.sv_today() - 77, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000009', 'SUP-1-FIL-CAB-001', 24, public.sv_today() - 88, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000009', 'SUP-2-FIL-CAB-001', 22.08, public.sv_today() - 88, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000a', 'SUP-1-ACE-MOT-15W40', 34, public.sv_today() - 9, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000a', 'SUP-2-ACE-MOT-15W40', 31.28, public.sv_today() - 9, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000b', 'SUP-1-ACE-MOT-5W30', 41, public.sv_today() - 20, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000b', 'SUP-2-ACE-MOT-5W30', 37.72, public.sv_today() - 20, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000c', 'SUP-1-ACE-CAJ-80W90', 48, public.sv_today() - 31, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000c', 'SUP-2-ACE-CAJ-80W90', 44.16, public.sv_today() - 31, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000d', 'SUP-1-ACE-HID-068', 15, public.sv_today() - 42, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000d', 'SUP-2-ACE-HID-068', 13.8, public.sv_today() - 42, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000e', 'SUP-1-GRA-CHA-001', 22, public.sv_today() - 53, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000e', 'SUP-2-GRA-CHA-001', 20.24, public.sv_today() - 53, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000f', 'SUP-1-FRE-PAS-001', 32, public.sv_today() - 64, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000f', 'SUP-2-FRE-PAS-001', 29.44, public.sv_today() - 64, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000010', 'SUP-1-FRE-PAS-002', 39, public.sv_today() - 75, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000010', 'SUP-2-FRE-PAS-002', 35.88, public.sv_today() - 75, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000011', 'SUP-1-FRE-ZAP-001', 46, public.sv_today() - 86, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000011', 'SUP-2-FRE-ZAP-001', 42.32, public.sv_today() - 86, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000012', 'SUP-1-FRE-LIQ-DOT4', 53, public.sv_today() - 7, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000012', 'SUP-2-FRE-LIQ-DOT4', 48.76, public.sv_today() - 7, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000013', 'SUP-1-FRE-DIS-001', 20, public.sv_today() - 18, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000013', 'SUP-2-FRE-DIS-001', 18.4, public.sv_today() - 18, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000014', 'SUP-3-LLA-215-75', 31.5, public.sv_today() - 29, 1),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000015', 'SUP-3-LLA-225-70', 38.85, public.sv_today() - 40, 1),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000016', 'SUP-3-LLA-195-R15', 46.2, public.sv_today() - 51, 1),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000017', 'SUP-3-LLA-VAL-001', 53.55, public.sv_today() - 62, 1),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000018', 'SUP-2-ELE-BAT-100', 19.32, public.sv_today() - 73, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000018', 'SUP-3-ELE-BAT-100', 22.05, public.sv_today() - 73, 1),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000019', 'SUP-2-ELE-BAT-060', 25.76, public.sv_today() - 84, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000019', 'SUP-3-ELE-BAT-060', 29.4, public.sv_today() - 84, 1),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000001a', 'SUP-2-ELE-ALT-BAN', 32.2, public.sv_today() - 5, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-00000000001a', 'SUP-3-ELE-ALT-BAN', 36.75, public.sv_today() - 5, 1),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000001b', 'SUP-2-ELE-FOC-H4', 38.64, public.sv_today() - 16, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-00000000001b', 'SUP-3-ELE-FOC-H4', 44.1, public.sv_today() - 16, 1),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000001c', 'SUP-2-ELE-FUS-KIT', 45.08, public.sv_today() - 27, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-00000000001c', 'SUP-3-ELE-FUS-KIT', 51.45, public.sv_today() - 27, 1),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000001d', 'SUP-2-ELE-CAB-001', 51.52, public.sv_today() - 38, 3),
  ('80000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-00000000001d', 'SUP-3-ELE-CAB-001', 58.8, public.sv_today() - 38, 1),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000001e', 'SUP-1-SUS-AMO-001', 26, public.sv_today() - 49, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000001f', 'SUP-1-SUS-AMO-002', 33, public.sv_today() - 60, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000020', 'SUP-1-SUS-BUJ-001', 40, public.sv_today() - 71, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000021', 'SUP-1-SUS-TER-001', 47, public.sv_today() - 82, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000022', 'SUP-1-REF-ANT-001', 57, public.sv_today() - 3, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000022', 'SUP-2-REF-ANT-001', 52.44, public.sv_today() - 3, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000023', 'SUP-1-REF-TER-001', 64, public.sv_today() - 14, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000023', 'SUP-2-REF-TER-001', 58.88, public.sv_today() - 14, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000024', 'SUP-1-REF-MAN-001', 31, public.sv_today() - 25, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000024', 'SUP-2-REF-MAN-001', 28.52, public.sv_today() - 25, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000025', 'SUP-1-REF-COM-001', 38, public.sv_today() - 36, 3),
  ('80000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000025', 'SUP-2-REF-COM-001', 34.96, public.sv_today() - 36, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000026', 'SUP-1-CAR-ESP-001', 48, public.sv_today() - 47, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000027', 'SUP-1-CAR-ESC-001', 55, public.sv_today() - 58, 3),
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000028', 'SUP-1-CAR-CIN-001', 62, public.sv_today() - 69, 3)
) as sp (supplier_id, part_id, code, list_price, list_price_on, lead_time_days)
join public.parts p on p.id = sp.part_id::uuid
on conflict do nothing;

-- Purchases and the inventory ledger (phase C). The author is the first active Admin; with
-- no Admin these rows are skipped and a notice says so. Received orders and their movements
-- are inserted as the database owner (the guard and the append-only rule apply to the API).
do $seed$
declare
  author uuid := (
    select p.id from public.profiles p
    where p.role = 'fleet_admin' and p.is_active order by p.created_at, p.id limit 1
  );
begin
  if to_regclass('public.purchase_orders') is null then
    return;
  end if;
  if author is null then
    raise notice 'seed: no active fleet_admin; purchases and inventory movements skipped';
    return;
  end if;

  insert into public.purchase_orders (
    id, number, supplier_id, buyer_id, status, ordered_on, received_on, invoice_number,
    invoice_date, notes, created_by
  )
  select o.id::uuid, o.number, o.supplier_id::uuid, o.buyer_id::uuid, o.status, o.ordered_on,
    o.received_on, o.invoice_number, o.invoice_date, o.notes, author
  from (values
  ('90000000-0000-4000-8000-000000000001', 1, '80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'received', public.sv_today() - 60, public.sv_today() - 55, 'F-1001', public.sv_today() - 55, 'Compra inicial de filtros y aceite.'),
  ('90000000-0000-4000-8000-000000000002', 2, '80000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000003', 'received', public.sv_today() - 40, public.sv_today() - 36, 'D-554', public.sv_today() - 36, null),
  ('90000000-0000-4000-8000-000000000003', 3, '80000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000002', 'received', public.sv_today() - 20, public.sv_today() - 18, 'LL-77', public.sv_today() - 18, null),
  ('90000000-0000-4000-8000-000000000004', 4, '80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', 'sent', public.sv_today() - 3, null, null, null, 'Pendiente de entrega.'),
  ('90000000-0000-4000-8000-000000000005', 5, '80000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', 'draft', null, null, null, null, null),
  ('90000000-0000-4000-8000-000000000006', 6, '80000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003', 'cancelled', public.sv_today() - 10, null, null, null, 'Motivo de anulación: el proveedor no tenía existencia.')
  ) as o (id, number, supplier_id, buyer_id, status, ordered_on, received_on, invoice_number,
    invoice_date, notes)
  on conflict do nothing;
  perform setval(
    'public.purchase_order_number_seq',
    greatest((select max(number) from public.purchase_orders), 1)
  );

  insert into public.purchase_order_items (id, purchase_order_id, part_id, quantity, unit_price)
  select i.id::uuid, i.order_id::uuid, i.part_id::uuid, i.quantity, i.unit_price
  from (values
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 12, 8),
  ('91000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 6, 15),
  ('91000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', 6, 36),
  ('91000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000a', 40, 34),
  ('91000000-0000-4000-8000-000000000005', '90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-00000000000c', 8, 48),
  ('91000000-0000-4000-8000-000000000006', '90000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000008', 10, 15.64),
  ('91000000-0000-4000-8000-000000000007', '90000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000000f', 4, 29.44),
  ('91000000-0000-4000-8000-000000000008', '90000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000011', 3, 42.32),
  ('91000000-0000-4000-8000-000000000009', '90000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000018', 2, 19.32),
  ('91000000-0000-4000-8000-00000000000a', '90000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-00000000001a', 4, 32.2),
  ('91000000-0000-4000-8000-00000000000b', '90000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000014', 8, 31.5),
  ('91000000-0000-4000-8000-00000000000c', '90000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000015', 4, 38.85),
  ('91000000-0000-4000-8000-00000000000d', '90000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000018', 1, 22.05),
  ('91000000-0000-4000-8000-00000000000e', '90000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000003', 2, 22),
  ('91000000-0000-4000-8000-00000000000f', '90000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000006', 2, 43),
  ('91000000-0000-4000-8000-000000000010', '90000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-00000000000d', 10, 13.8),
  ('91000000-0000-4000-8000-000000000011', '90000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000016', 4, 46.2)
  ) as i (id, order_id, part_id, quantity, unit_price)
  join public.purchase_orders o on o.id = i.order_id::uuid
  on conflict do nothing;

  insert into public.inventory_movements (
    id, part_id, quantity_delta, kind, purchase_order_item_id, reason, moved_on, created_by
  )
  select m.id::uuid, m.part_id::uuid, m.delta, m.kind, m.item_id::uuid, m.reason, m.moved_on, author
  from (values
  ('92000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 12, 'purchase', '91000000-0000-4000-8000-000000000001', null, public.sv_today() - 55),
  ('92000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 6, 'purchase', '91000000-0000-4000-8000-000000000002', null, public.sv_today() - 55),
  ('92000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000005', 6, 'purchase', '91000000-0000-4000-8000-000000000003', null, public.sv_today() - 55),
  ('92000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-00000000000a', 40, 'purchase', '91000000-0000-4000-8000-000000000004', null, public.sv_today() - 55),
  ('92000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-00000000000c', 8, 'purchase', '91000000-0000-4000-8000-000000000005', null, public.sv_today() - 55),
  ('92000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000008', 10, 'purchase', '91000000-0000-4000-8000-000000000006', null, public.sv_today() - 36),
  ('92000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-00000000000f', 4, 'purchase', '91000000-0000-4000-8000-000000000007', null, public.sv_today() - 36),
  ('92000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000011', 3, 'purchase', '91000000-0000-4000-8000-000000000008', null, public.sv_today() - 36),
  ('92000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000018', 2, 'purchase', '91000000-0000-4000-8000-000000000009', null, public.sv_today() - 36),
  ('92000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-00000000001a', 4, 'purchase', '91000000-0000-4000-8000-00000000000a', null, public.sv_today() - 36),
  ('92000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-000000000014', 8, 'purchase', '91000000-0000-4000-8000-00000000000b', null, public.sv_today() - 18),
  ('92000000-0000-4000-8000-00000000000c', '30000000-0000-4000-8000-000000000015', 4, 'purchase', '91000000-0000-4000-8000-00000000000c', null, public.sv_today() - 18),
  ('92000000-0000-4000-8000-00000000000d', '30000000-0000-4000-8000-000000000018', 1, 'purchase', '91000000-0000-4000-8000-00000000000d', null, public.sv_today() - 18),
  ('92000000-0000-4000-8000-00000000000e', '30000000-0000-4000-8000-000000000004', 3, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000000f', '30000000-0000-4000-8000-00000000000b', 8, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000022', 5, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-00000000001e', 1, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-00000000000a', -2, 'adjustment', null, 'Derrame durante el traslado a bodega', public.sv_today() - 30),
  ('92000000-0000-4000-8000-000000000013', '30000000-0000-4000-8000-000000000001', -1, 'adjustment', null, 'Filtro dañado al recibir', public.sv_today() - 50),
  ('92000000-0000-4000-8000-000000000014', '30000000-0000-4000-8000-000000000003', 6, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000015', '30000000-0000-4000-8000-000000000006', 6, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000016', '30000000-0000-4000-8000-000000000007', 4, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000017', '30000000-0000-4000-8000-000000000009', 6, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000018', '30000000-0000-4000-8000-00000000000d', 12, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000019', '30000000-0000-4000-8000-00000000000e', 7, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000001a', '30000000-0000-4000-8000-000000000010', 4, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000001b', '30000000-0000-4000-8000-000000000011', 2, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000001c', '30000000-0000-4000-8000-000000000012', 8, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000001d', '30000000-0000-4000-8000-000000000015', 4, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000001e', '30000000-0000-4000-8000-000000000016', 6, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000001f', '30000000-0000-4000-8000-000000000017', 13, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000020', '30000000-0000-4000-8000-000000000018', 3, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000021', '30000000-0000-4000-8000-000000000019', 3, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000022', '30000000-0000-4000-8000-00000000001a', 2, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000023', '30000000-0000-4000-8000-00000000001b', 10, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000024', '30000000-0000-4000-8000-00000000001c', 4, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000025', '30000000-0000-4000-8000-00000000001d', 8, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000026', '30000000-0000-4000-8000-00000000001f', 4, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000027', '30000000-0000-4000-8000-000000000020', 5, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000028', '30000000-0000-4000-8000-000000000021', 6, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-000000000029', '30000000-0000-4000-8000-000000000023', 5, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000002a', '30000000-0000-4000-8000-000000000025', 3, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000002b', '30000000-0000-4000-8000-000000000026', 5, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000002c', '30000000-0000-4000-8000-000000000027', 8, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70),
  ('92000000-0000-4000-8000-00000000002d', '30000000-0000-4000-8000-000000000028', 22, 'adjustment', null, 'Inventario inicial contado en bodega', public.sv_today() - 70)
  ) as m (id, part_id, delta, kind, item_id, reason, moved_on)
  join public.parts p on p.id = m.part_id::uuid
  on conflict do nothing;
end;
$seed$;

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

-- Suggested parts of the maintenance types (phase E), by type name.
do $seed$
begin
  if to_regclass('public.maintenance_type_parts') is null then
    return;
  end if;
  insert into public.maintenance_type_parts (maintenance_type_id, part_id, quantity)
  select mt.id, tp.part_id::uuid, tp.quantity
  from (values
  ('Cambio de aceite', '30000000-0000-4000-8000-00000000000a', 2),
  ('Cambio de aceite', '30000000-0000-4000-8000-000000000001', 1),
  ('Aceite de caja', '30000000-0000-4000-8000-00000000000c', 1),
  ('Filtro de aire', '30000000-0000-4000-8000-000000000005', 1),
  ('Revisión de frenos', '30000000-0000-4000-8000-00000000000f', 1)
  ) as tp (type_name, part_id, quantity)
  join public.maintenance_types mt on lower(mt.name) = lower(tp.type_name)
  join public.parts p on p.id = tp.part_id::uuid
  on conflict do nothing;
end;
$seed$;

-- Diagnoses and work orders (phase D), in every state. Same author as the purchases; inserted
-- as the database owner (the guards apply to the API). The closed order's exits enter the
-- ledger as work movements.
do $seed$
declare
  author uuid := (
    select p.id from public.profiles p
    where p.role = 'fleet_admin' and p.is_active order by p.created_at, p.id limit 1
  );
begin
  if to_regclass('public.work_orders') is null or author is null then
    return;
  end if;

  insert into public.diagnoses (
    id, vehicle_id, reported_by, diagnosed_on, mileage_km, findings, status, notes
  )
  select d.id::uuid, d.vehicle_id::uuid, d.reported_by::uuid, d.diagnosed_on::date, d.mileage_km::int,
    d.findings, d.status, d.notes
  from (values
  ('93000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000f', '60000000-0000-4000-8000-000000000004', public.sv_today() - 2, null, 'Ruido en frenos traseros al detenerse', 'open', null),
  ('93000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000010', '60000000-0000-4000-8000-000000000004', public.sv_today() - 6, null, 'Fuga de aceite en el cárter', 'approved', null),
  ('93000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000011', '60000000-0000-4000-8000-000000000004', public.sv_today() - 9, null, 'Vibración leve en la cabina', 'rejected', 'Motivo de rechazo: revisado en ruta, no requiere repuestos'),
  ('93000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000015', '60000000-0000-4000-8000-000000000004', public.sv_today() - 20, null, 'Filtro de aire saturado', 'closed', null)
  ) as d (id, vehicle_id, reported_by, diagnosed_on, mileage_km, findings, status, notes)
  join public.vehicles v on v.id = d.vehicle_id::uuid
  on conflict do nothing;

  insert into public.diagnosis_items (diagnosis_id, part_id, quantity)
  select i.diagnosis_id::uuid, i.part_id::uuid, i.quantity
  from (values
  ('93000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 2),
  ('93000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000013', 1),
  ('93000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 1),
  ('93000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 1),
  ('93000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 1)
  ) as i (diagnosis_id, part_id, quantity)
  join public.diagnoses d on d.id = i.diagnosis_id::uuid
  join public.parts p on p.id = i.part_id::uuid
  on conflict do nothing;

  insert into public.work_orders (
    id, number, vehicle_id, mechanic_id, diagnosis_id, status, opened_on, closed_on,
    mileage_km, description, notes, created_by
  )
  select w.id::uuid, w.number, w.vehicle_id::uuid, w.mechanic_id::uuid, w.diagnosis_id::uuid,
    w.status, w.opened_on::date, w.closed_on::date, w.mileage_km::int, w.description, w.notes,
    author
  from (values
  ('94000000-0000-4000-8000-000000000001', 1, '20000000-0000-4000-8000-000000000015', '60000000-0000-4000-8000-000000000005', '93000000-0000-4000-8000-000000000004', 'closed', public.sv_today() - 18, public.sv_today() - 15, 0, 'Filtro de aire saturado', 'Cambio de filtro hecho'),
  ('94000000-0000-4000-8000-000000000002', 2, '20000000-0000-4000-8000-000000000010', '60000000-0000-4000-8000-000000000004', '93000000-0000-4000-8000-000000000002', 'open', public.sv_today() - 5, null, null, 'Fuga de aceite en el cárter', null),
  ('94000000-0000-4000-8000-000000000003', 3, '20000000-0000-4000-8000-000000000012', '60000000-0000-4000-8000-000000000006', null, 'in_progress', public.sv_today() - 3, null, null, 'Revisión general de luces', null),
  ('94000000-0000-4000-8000-000000000004', 4, '20000000-0000-4000-8000-000000000013', '60000000-0000-4000-8000-000000000005', null, 'cancelled', public.sv_today() - 12, null, null, 'Cambio de llantas (se hizo en otro taller)', 'Motivo de anulación: se resolvió fuera')
  ) as w (id, number, vehicle_id, mechanic_id, diagnosis_id, status, opened_on, closed_on,
    mileage_km, description, notes)
  join public.vehicles v on v.id = w.vehicle_id::uuid
  on conflict do nothing;
  perform setval(
    'public.work_order_number_seq',
    greatest((select max(number) from public.work_orders), 1)
  );

  insert into public.work_order_items (id, work_order_id, part_id, quantity, unit_cost)
  select i.id::uuid, i.order_id::uuid, i.part_id::uuid, i.quantity, i.unit_cost
  from (values
  ('95000000-0000-4000-8000-000000000001', '94000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 1, 12.5),
  ('95000000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 1, 18),
  ('95000000-0000-4000-8000-000000000003', '94000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 1, 12.5),
  ('95000000-0000-4000-8000-000000000004', '94000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000002', 4, 18)
  ) as i (id, order_id, part_id, quantity, unit_cost)
  join public.work_orders w on w.id = i.order_id::uuid
  join public.parts p on p.id = i.part_id::uuid
  on conflict do nothing;

  insert into public.inventory_movements (
    id, part_id, quantity_delta, kind, work_order_item_id, moved_on, created_by
  )
  select m.id::uuid, m.part_id::uuid, m.delta, 'work', m.item_id::uuid, m.moved_on::date,
    author
  from (values
  ('92000000-0000-4000-8000-00000000002e', '30000000-0000-4000-8000-000000000001', -1, '95000000-0000-4000-8000-000000000001', public.sv_today() - 15)
  ) as m (id, part_id, delta, item_id, moved_on)
  join public.work_order_items i on i.id = m.item_id::uuid
  on conflict do nothing;
end;
$seed$;

commit;
