# supabase/

Base de datos, seguridad y almacenamiento del proyecto de desarrollo **TSGDEV** (`cwalmrmziihejidkksyh`).

- `migrations/`: migraciones SQL con fecha, aplicadas al proyecto remoto con `pnpm supabase db push --remote` (sin `--remote`, la CLI apunta a la base local, que exige Docker).
- `seed.sql`: datos de ejemplo, **solo para desarrollo**. Se genera desde el seed del mock: no lo edites a mano.
- `tests/security-check.mjs`: prueba de seguridad contra el proyecto (`pnpm security:check`).
- `config.toml`: configuración de la CLI.

Reglas:

- **Sin Docker:** no se usa `supabase start` ni la base local.
- RLS activado en toda tabla, privilegios explícitos solo para `authenticated` y nada para `anon`.
- Nombres en inglés y en `snake_case`.

Guías: `docs/supabase-setup.md` (pasos) y `docs/data-model.md` (modelo y políticas).
