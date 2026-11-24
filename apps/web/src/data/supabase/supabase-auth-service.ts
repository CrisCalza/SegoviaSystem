// TODO: SupabaseAuthService implements AuthService (Supabase Auth, email + password).
// - getCurrentUser: auth.getUser() + select from public.profiles (id, full_name, role, is_active)
//   where id = user.id (every user can read their own profile).
// - Only role = 'fleet_admin' and is_active = true may use the app (ACC-02): otherwise sign out
//   and show "acceso denegado". New auth users get an inactive 'observer' profile (trigger
//   on_auth_user_created).
// - signOut: auth.signOut().
export {};
