// Configuración de conexión a Supabase.
// Supabase → Project Settings → API. Pegue la "Project URL" y la clave "anon public".
// La clave anon es pública por diseño (la protegen las reglas de seguridad de la base de datos).
// NUNCA ponga aquí la clave "service_role".
// Si el sitio se publica con variables de entorno (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY), este archivo se ignora.
window.GF_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
};
