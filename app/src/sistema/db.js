// Capa de datos: las pantallas solo hablan con nuestro servidor a través de este archivo.
// La sesión viaja en una cookie que esta página no puede leer, y los permisos los decide el servidor.
import { ESTADOS_PROSPECTO } from '../../compartido/prospectos.js';
import { api } from '../comun/api.js';

const EN_PLATAFORMA = /\/plataforma(\/|$)/.test(location.pathname);

let usuario = null;
async function leerSesion() {
  const s = await api.get('/acceso/sesion');
  usuario = s.usuario;
  return s;
}
const inicial = await leerSesion().catch(() => ({}));
/** Demostración: permite entrar con clientes ficticios y muestra los códigos en pantalla. */
export const MODO_DEMO = Boolean(inicial.demo);
const codigoDe = (r) => ({ demo: r?.codigo_demo });

// ---- Sesión ----
/** En la plataforma solo cuenta un cliente: el equipo entra por la intranet. */
export async function sesionActual() {
  if (!usuario || (EN_PLATAFORMA && usuario.rol === 'interno')) return null;
  const acepto = usuario.acepto_textos;
  return { ...usuario, user_metadata: { acepta_terminos: acepto, acepta_privacidad: acepto, acepta_declaracion: acepto } };
}
export const aceptoEnRegistro = (u) => Boolean(u?.user_metadata?.acepta_declaracion);
export const esStaff = async () => usuario?.rol === 'interno';

const cambioDeSesion = async () => { olvidar(); borradores.clear(); await leerSesion(); };
const ACEPTA = { acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true };
export async function registrarse(email, clave) { return { codigo: true, ...codigoDe(await api.post('/acceso/registro', { email, clave, ...ACEPTA })) }; }
export async function verificarRegistro(email, codigo) { await api.post('/acceso/registro/confirmar', { email, codigo }); await cambioDeSesion(); }
export const reenviarCodigoRegistro = async (email) => codigoDe(await api.post('/acceso/registro/reenviar', { email }));
export const ingresar = async (email, clave) => codigoDe(await api.post('/acceso/ingreso', { email, clave }));
export async function confirmarIngreso(codigo) { await api.post('/acceso/ingreso/codigo', { codigo }); await cambioDeSesion(); }
export const reenviarCodigoIngreso = async () => codigoDe(await api.post('/acceso/ingreso/reenviar'));
export const recuperarClave = async (email) => codigoDe(await api.post('/acceso/clave/codigo', { email }));
export const cambiarClave = (email, codigo, clave) => api.post('/acceso/clave', { email, codigo, clave });
export async function salir() {
  usuario = null; olvidar(); borradores.clear();
  try { await api.post('/acceso/salir'); } catch { /* la sesión ya no existía */ }
}
window.addEventListener('sesion-terminada', () => { usuario = null; olvidar(); borradores.clear(); }, { capture: true });

/** Quien solo lee o escribe no hace peticiones: se le avisa al servidor que sigue ahí. */
let renovado = Date.now();
export function mantenerSesion() {
  if (!usuario || Date.now() - renovado < 4 * 60_000) return;
  renovado = Date.now();
  api.get('/acceso/sesion').catch(() => {});
}

// ---- Demostración ----
export const INVITADOS_DEMO = [{ nombre: 'Ana Pérez Rojas' }, { nombre: 'Luis Gómez Díaz' }];
/** Más clientes de ejemplo, uno por etapa: [quién, nombre, qué se ve]. */
export const ETAPAS_DEMO = [['francisco', 'Francisco Torres', 'con inversiones'], ['rosa', 'Rosa Campos', 'aprobada'], ['jorge', 'Jorge Silva', 'en revisión'], ['carlos', 'Carlos Vega', 'observada']];
export async function entrarComoInvitado(quien) {
  await api.post('/demo/entrar', { quien: { 0: 'ana', 1: 'luis' }[quien] || quien });
  await cambioDeSesion();
}

// ---- Código para confirmar una operación ----
export const codigoPorCorreo = async () => true;
export const enviarCodigo = async () => codigoDe(await api.post('/acceso/confirmacion'));
export const verificarCodigo = (codigo) => api.post('/acceso/confirmacion/codigo', { codigo });

// ---- Borradores: se guardan cifrados en el servidor. Se leen antes de abrir el formulario ----
const borradores = new Map();
export async function prepararBorrador(clave) {
  const { datos } = await api.get(`/borradores/${clave}`).catch(() => ({ datos: null }));
  borradores.set(clave, datos);
}
export const leerBorrador = (clave) => borradores.get(clave) || null;
export function guardarBorrador(clave, datos) {
  if (borradores.has(clave)) api.put(`/borradores/${clave}`, { datos }).catch(() => { /* se reintenta con el siguiente cambio */ });
}
export function borrarBorrador(clave) {
  borradores.delete(clave);
  api.borrar(`/borradores/${clave}`).catch(() => { /* el servidor ya lo borró al enviar */ });
}
/** Lo que la persona dejó en el formulario de la web, para no escribirlo dos veces. Se pierde al cerrar la pestaña. */
export function contactoDeLaWeb() {
  try { return JSON.parse(sessionStorage.getItem('gf_contacto')) || {}; } catch { return {}; }
}

// ---- Adjuntos ----
async function conArchivos(datos, archivos) {
  for (const [campo, archivo] of archivos || []) {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo);
    datos[campo] = await api.post('/archivos', cuerpo);
  }
  archivos?.clear();
  return Object.fromEntries(Object.entries(datos).map(([k, v]) => {
    if (!v || typeof v !== 'object' || Array.isArray(v) || !('nombre' in v)) return [k, v];
    const { url, pendiente, ...resto } = v;
    return [k, resto];
  }));
}
export async function enlacesArchivos(datos) {
  for (const [k, v] of Object.entries(datos || {})) if (v?.id && v.nombre) datos[k] = { ...v, url: `/api/archivos/${v.id}` };
  return datos;
}

// ---- Plataforma del cliente: una sola consulta alimenta toda la pantalla ----
let mia = null;
function olvidar() { mia = null; }
function plataforma() {
  if (!mia || Date.now() - mia.t > 3000) mia = { t: Date.now(), p: api.get('/plataforma') };
  return mia.p;
}
const trasCambiar = async (promesa) => { const r = await promesa; olvidar(); return r; };

export async function miFicha() { return usuario ? (await plataforma()).ficha : null; }
export const misCuentas = async () => (await plataforma()).cuentas || [];
export const misActualizaciones = async () => (await plataforma()).actualizaciones || [];
export const cambiosDeCuentas = async () => (await plataforma()).cambios || [];
export const misOperaciones = async () => (await plataforma()).inversiones || [];
export async function misInvitaciones() {
  return (await misCuentas()).filter((c) => c.estado === 'pendiente_cotitulares').flatMap((c) => c.titulares.filter((t) => t.user_id === usuario?.id && !t.aceptado_at)
    .map((t) => ({ cuenta_id: c.id, numero: c.numero, tipo: c.tipo, forma: c.forma, created_at: c.created_at, porcentaje: t.porcentaje, abierta_por: c.titulares[0].nombre })));
}

export const enviarFicha = async (datos, archivos) => trasCambiar(api.post('/ficha', { datos: await conArchivos(datos, archivos) }));
export const actualizarMisDatos = async (datos, _cambios, archivos) => trasCambiar(api.post('/ficha/actualizacion', { datos: await conArchivos(datos, archivos) }));
export const abrirCuenta = async (datos, archivos) => trasCambiar(api.post('/cuentas', { datos: await conArchivos(datos, archivos) }));
export const aceptarCuenta = (id) => trasCambiar(api.post(`/cuentas/${id}/aceptar`));
export const eliminarCuentaPendiente = (id) => trasCambiar(api.borrar(`/cuentas/${id}`));
export const proponerCambioCuenta = async (id, datos, _cambios, archivos) => trasCambiar(api.post(`/cuentas/${id}/cambios`, { datos: await conArchivos(datos, archivos) }));
export const aceptarCambioCuenta = (id) => trasCambiar(api.post(`/cambios/${id}/aceptar`));
export const rechazarCambioCuenta = (id) => trasCambiar(api.post(`/cambios/${id}/rechazar`));

// ---- Intranet ----
export const descargar = (ruta) => { location.href = `/api${ruta}`; };
export const datosInicio = () => api.get('/interno/inicio');
export const pendientes = () => api.get('/interno/pendientes');

let abierta = null; // la última ficha abierta, con sus actualizaciones
export const listarFichas = () => api.get('/interno/fichas');
export async function obtenerFicha(id) { abierta = await api.get(`/interno/fichas/${encodeURIComponent(id)}`); return abierta.ficha; }
export async function actualizacionesDeFicha(id) { return abierta?.ficha.id === id ? abierta.actualizaciones : (await api.get(`/interno/fichas/${id}`)).actualizaciones; }
export async function guardarFicha(id, datos, estado, archivos) {
  const cuerpo = { datos: await conArchivos(datos, archivos), estado };
  return id ? api.put(`/interno/fichas/${id}`, cuerpo) : api.post('/interno/fichas', cuerpo);
}
/** Modo ('real', 'simulado' o null), tope del mes, usados y envíos de la ficha abierta. */
export const firmaDeFicha = () => abierta?.firma || { modo: null, tope: 0, usados: 0, envios: [] };
export const enviarAFirma = (id, envio) => api.post(`/interno/fichas/${id}/firma`, envio);
export const listarFirmas = () => api.get('/interno/firmas');
export const anularFirma = (id) => api.borrar(`/interno/firmas/${id}`);
export const simularFirma = (id) => api.post(`/interno/firmas/${id}/simular`);

let inversiones = null;
const leerInversiones = () => { inversiones ||= api.get('/interno/cuentas').finally(() => { inversiones = null; }); return inversiones; };
export const listarCuentas = async () => (await leerInversiones()).cuentas;
export const listarCambiosCuentas = async () => (await leerInversiones()).cambios;
export const cambiarEstadoCuenta = (id, estado) => api.put(`/interno/cuentas/${id}/estado`, { estado });

export const listarOperaciones = () => api.get('/interno/operaciones');
export const guardarOperacion = (id, { cuenta_id, ...datos }) => (id ? api.put(`/interno/operaciones/${id}`, { datos }) : api.post('/interno/operaciones', { cuenta_id, datos }));
export const eliminarOperacion = (id) => api.borrar(`/interno/operaciones/${id}`);
export const cargarDocumento = (id, tipo, archivo) => { const cuerpo = new FormData(); cuerpo.append('archivo', archivo); return api.post(`/interno/operaciones/${id}/documentos/${tipo}`, cuerpo); };
export const registrarPagos = (id, cupones, fecha) => api.post(`/interno/operaciones/${id}/pagos`, { cupones, fecha });
export const quitarPago = (id, cupon) => api.borrar(`/interno/operaciones/${id}/pagos/${cupon}`);
export const quitarDocumento = (id, tipo) => api.borrar(`/interno/operaciones/${id}/documentos/${tipo}`);

export const listarActualizaciones = () => api.get('/interno/actualizaciones');
export const cambiarEstadoActualizacion = (id, estado) => api.put(`/interno/actualizaciones/${id}/estado`, { estado });

export const listarProspectos = () => api.get('/interno/prospectos');
export async function actualizarProspecto(id, { estado, motivo, notas }) {
  if (estado !== undefined) await api.put(`/interno/prospectos/${id}/estado`, { estado, motivo });
  if (notas !== undefined) await api.put(`/interno/prospectos/${id}/notas`, { notas });
}
export const listarReclamos = () => api.get('/interno/reclamaciones');
export const responderReclamo = (codigo, datos) => api.put(`/interno/reclamaciones/${codigo}`, datos);
export const listarSolicitudes = () => api.get('/interno/solicitudes');
export const cambiarEstadoSolicitud = (codigo, estado) => api.put(`/interno/solicitudes/${codigo}/estado`, { estado });

let equipo = null;
const leerEquipo = () => { equipo ||= api.get('/interno/equipo').finally(() => { equipo = null; }); return equipo; };
export const listarEquipo = async () => (await leerEquipo()).personas.filter((p) => p.activo)
  .map((p) => ({ user_id: p.id, nombre: p.nombre, email: p.email, desde: p.created_at, ultimo_ingreso: p.ultimo_acceso }));
export const ultimaRevisionAccesos = async () => (await leerEquipo()).ultima_revision;
export const darAccesoEquipo = (email, nombre) => api.post('/interno/equipo', { email, nombre });
export const retirarAccesoEquipo = (id) => api.put(`/interno/equipo/${id}`, { activo: false });

/** El servidor anota casi todo por su cuenta. Solo se le avisa de lo que ocurre dentro del navegador, sin datos personales. */
export async function registrarActividad(accion, detalle = '') {
  try {
    if (accion === 'revision_accesos') await api.post('/interno/equipo/revision');
    else if (accion === 'pdf_descargado') await api.post('/interno/actividad', { accion, detalle: abierta?.ficha.folio || '' });
    else if (accion === 'reclamo_visto') await api.post('/interno/actividad', { accion, detalle });
  } catch { /* nunca interrumpe el trabajo */ }
}
const ESTADOS = { por_revisar: 'por revisar', pendiente_cotitulares: 'pendiente de cotitulares', en_atencion: 'en atención', en_firma: 'en firma', revision: 'en revisión', ...Object.fromEntries(ESTADOS_PROSPECTO.map(([v, t]) => [v, t.toLowerCase()])) };
export async function listarActividad() {
  const { registros, alterado } = await api.get('/interno/actividad');
  if (alterado) throw new Error(`El registro ${alterado} fue modificado por fuera del sistema. Avisa al área de sistemas.`);
  return registros.map((r) => ({ ...r, detalle: [r.referencia, ESTADOS[r.detalle] || r.detalle].filter(Boolean).join(': ') }));
}
