// Conexión a Supabase para guardar los prospectos del formulario "Agendar una cita informativa".
// Use el MISMO proyecto de Supabase que la ficha: Project Settings → API → "Project URL" y clave "anon public".
// La clave anon es pública por diseño (la protegen las reglas de la tabla, ver supabase/prospectos.sql).
// NUNCA ponga aquí la clave "service_role".
window.GF_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  // Número de WhatsApp de los asesores, con código de país y sin espacios ni signos (ej. 51987654321).
  whatsapp: '51907857090',
};
