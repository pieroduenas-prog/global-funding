// Inversiones que ve el cliente: los títulos valor que registró el equipo. Los pagos y los documentos todavía no tienen de dónde salir.
// `cuentas` ya viene filtrado por el usuario de la sesión: aquí nunca se recibe un identificador del navegador.
export const inversionesDe = (cuentas, operaciones) => cuentas.flatMap((c) => operaciones.deCuenta(c.id)
  .map(({ notas, ...o }) => ({ ...o, cuenta_id: c.id, modalidad: c.tipo }))); // las notas son del equipo
