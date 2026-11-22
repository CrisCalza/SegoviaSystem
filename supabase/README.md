# supabase/

Reservado para las migraciones SQL y la configuración de Supabase (PostgreSQL, Auth y Storage).

Todavía no existe el proyecto de Supabase: la app corre con `VITE_DATA_MODE=mock`.
Se usará más adelante, con estas reglas:

- Migraciones en `supabase/migrations/`, aplicadas al proyecto remoto con la CLI (`supabase db push`)
  o el panel. **Sin Docker**: no se usa `supabase start` ni contenedores.
- RLS activado en toda tabla, con políticas por rol (`fleet_admin`, `operations`, `driver`, `observer`).
- Nombres de tablas y columnas en inglés y en `snake_case` (ver `docs/glossary.md`).
