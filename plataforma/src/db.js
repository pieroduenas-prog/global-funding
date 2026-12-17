// Capa de datos: Supabase si hay variables de entorno; si no, modo demostración en el navegador.
import { createClient } from '@supabase/supabase-js';
import { limpiar, nombreCompleto } from './schema.js';
import { BLOQUEADOS } from './cambios.js';
import { TERMINOS, PRIVACIDAD, DECLARACION } from './legal.js';

// Prioridad: variables de entorno del build (Vercel/Netlify) y, si no hay, el archivo config.js del sitio.
const CFG = (typeof window !== 'undefined' && window.GF_CONFIG) || {};
const URL = import.meta.env.VITE_SUPABASE_URL || CFG.supabaseUrl;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || CFG.supabaseAnonKey;
export const MODO_DEMO = !URL || !KEY;
// PKCE: los enlaces de confirmación y de cambio de contraseña vuelven con ?code=…, sin chocar con las rutas #/…
const supabase = MODO_DEMO ? null : createClient(URL, KEY, { auth: { flowType: 'pkce' } });
const TABLA = 'fichas_cliente';
const LS = 'gf_fichas_demo';

const BUCKET = 'documentos';

// Quita datos temporales de los adjuntos (enlaces firmados, marcas de pendiente).
function sinTemporales(d) {
  for (const [k, v] of Object.entries(d)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && 'nombre' in v) {
      const { url, pendiente, ...resto } = v;
      d[k] = resto;
    }
  }
  return d;
}

// Sube los archivos adjuntos (poder del apoderado, etc.) y deja en los datos su ruta en Storage.
async function subirArchivos(id, datos, archivos) {
  if (!archivos || !archivos.size) return datos;
  for (const [campo, f] of archivos) {
    const meta = { nombre: f.name, tamano: f.size, tipo: f.type };
    if (MODO_DEMO) { datos[campo] = { ...meta, demo: true }; continue; }
    const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
    const ruta = `${id}/${campo}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(ruta, f, { contentType: f.type || undefined, upsert: false });
    if (error) throw new Error(`No se pudo subir ${f.name}: ${error.message}`);
    datos[campo] = { ...meta, ruta };
  }
  archivos.clear();
  return datos;
}

// Enlace temporal para ver un adjunto desde el panel interno.
export async function enlacesArchivos(datos) {
  if (MODO_DEMO || !datos) return datos;
  for (const [k, v] of Object.entries(datos)) {
    if (v && typeof v === 'object' && v.ruta) {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrl(v.ruta, 3600);
      if (data?.signedUrl) datos[k] = { ...v, url: data.signedUrl };
    }
  }
  return datos;
}

function columnas(datos) {
  const d = sinTemporales(limpiar(datos, { grupo: 'cliente' }));
  return {
    tipo_persona: 'natural',
    tipo_documento: d.tipo_documento || null,
    numero_documento: d.numero_documento || null,
    nombre_completo: nombreCompleto(d) || null,
    email: d.email || null,
    datos: d,
  };
}

// ---- Modo demostración: imita en el navegador a Supabase Auth y a las funciones de 004_plataforma.sql ----
const LS_USU = 'gf_demo_usuarios';
const LS_SES = 'gf_demo_sesion';
const LS_CUE = 'gf_demo_cuentas';
const demo = {
  leer(k = LS) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } },
  escribir(l, k = LS) { try { localStorage.setItem(k, JSON.stringify(l)); } catch { /* sin almacenamiento */ } },
  sesion() { try { return JSON.parse(localStorage.getItem(LS_SES) || 'null'); } catch { return null; } },
  guardarSesion(s) { try { if (s) localStorage.setItem(LS_SES, JSON.stringify(s)); else localStorage.removeItem(LS_SES); } catch { /* ignorar */ } },
  codigoReciente() { const s = demo.sesion(); return s?.otp_at && Date.now() - s.otp_at < 15 * 60 * 1000; },
  constancia() { const s = demo.sesion(); return { metodo: 'codigo_correo', email: s.email, codigo_verificado_at: new Date(s.otp_at).toISOString(), aceptado_at: new Date().toISOString(), demo: true }; },
};

// Datos de la cuenta que viajan en la ficha (apoderado, inversión y cuentas bancarias).
const CLAVES_CUENTA = ['tiene_apoderado', 'moneda_inversion', 'monto_pen', 'monto_usd', 'cuentas_bancarias'];
export const datosCuentaDeFicha = (d) => Object.fromEntries(Object.entries(d || {})
  .filter(([k]) => CLAVES_CUENTA.includes(k) || k.startsWith('apoderado_')));

// La ficha abre la cuenta individual del cliente (como hace el trigger de 006_cuenta_inicial.sql en Supabase).
function demoCuentaInicial(f) {
  const cuentas = demo.leer(LS_CUE);
  const datos = { ...datosCuentaDeFicha(f.datos), tipo_titularidad: 'individual' };
  const previa = cuentas.find((c) => c.ficha_id === f.id && c.inicial);
  if (previa) {
    previa.datos = datos; demo.escribir(cuentas, LS_CUE); // la ficha (corregida o actualizada) manda
    return;
  }
  cuentas.push({
    id: crypto.randomUUID(), numero: cuentas.length + 1, created_at: new Date().toISOString(), abierta_por: f.user_id, ficha_id: f.id,
    tipo: 'individual', forma: null, estado: 'por_revisar', inicial: true, datos,
    titulares: [{ rol: 'titular', tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, nombre: f.nombre_completo, email: f.email,
      porcentaje: 100, user_id: f.user_id, ficha_id: f.id, aceptado_at: new Date().toISOString(), constancia: { metodo: 'ficha_cliente', email: f.email } }],
  });
  demo.escribir(cuentas, LS_CUE); codificar(cuentas);
}

// Envío público del cliente (solo inserta; el público no puede leer la tabla).
// La ficha de cliente del usuario con sesión: se envía una vez (o se reenvía si el equipo la observó).
export async function enviarFicha(datos, archivos) {
  const u = await sesionActual();
  if (!u) throw new Error('Tu sesión terminó. Vuelve a ingresar.');
  const previa = await miFicha();
  if (previa && previa.estado !== 'observada') throw new Error('Ya enviaste tu ficha de cliente');
  const id = previa?.id || crypto.randomUUID();
  await subirArchivos(id, datos, archivos);
  const fila = { estado: 'enviada', ...columnas(datos), email: u.email };
  fila.datos.email = u.email;
  if (MODO_DEMO) {
    const ahora = new Date().toISOString();
    const l = demo.leer().filter((f) => f.id !== id);
    const ficha = { id, origen: 'web', user_id: u.id, ...fila, folio: previa?.folio, created_at: previa?.created_at || ahora, updated_at: ahora };
    demo.escribir([ficha, ...l]);
    const folio = foliar(demo.leer()).find((x) => x.id === id)?.folio;
    demoCuentaInicial({ ...ficha, folio });
    return { id, folio };
  }
  const { error } = previa
    ? await supabase.from(TABLA).update(fila).eq('id', id)
    : await supabase.from(TABLA).insert({ id, origen: 'web', user_id: u.id, ...fila });
  if (error) throw new Error(error.message);
  return { id, folio: (await miFicha())?.folio };
}

export async function miFicha() {
  const u = await sesionActual();
  if (!u) return null;
  if (MODO_DEMO) { refrescarEjemplo(u); return foliar(demo.leer()).find((f) => f.user_id === u.id) || null; }
  const { data, error } = await supabase.from(TABLA).select('*').eq('user_id', u.id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// ---- Actualización de datos (anexo de la ficha, confirmado con código) ----
const LS_ACT = 'gf_demo_actualizaciones';
const CLAVES_FIJAS = BLOQUEADOS.filter((k) => k !== 'email');
export async function actualizarMisDatos(datos, cambios, archivos) {
  const f = await miFicha();
  if (!f) throw new Error('Primero envía tu ficha de cliente');
  await subirArchivos(f.id, datos, archivos);
  const nuevos = sinTemporales(limpiar(datos, { grupo: 'cliente' }));
  if (MODO_DEMO) {
    const u = demo.sesion();
    if (f.estado === 'observada') throw new Error('Tu ficha está observada: corrígela desde "Corregir mi ficha"');
    if (!demo.codigoReciente()) throw new Error('Confirma la actualización con el código enviado a tu correo');
    for (const k of CLAVES_FIJAS) { const v = f.datos[k]; if (v != null && v !== '') nuevos[k] = v; }
    nuevos.email = f.email;
    const claves = [...new Set([...Object.keys(nuevos), ...Object.keys(f.datos)])];
    const campos = claves.filter((k) => JSON.stringify(nuevos[k] ?? null) !== JSON.stringify(f.datos[k] ?? null)).sort();
    if (!campos.length) throw new Error('No cambiaste ningún dato');
    const act = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ficha_id: f.id, user_id: u.id, datos_anteriores: f.datos, datos_nuevos: nuevos, campos, cambios, constancia: demo.constancia(), estado: 'por_revisar' };
    demo.escribir([act, ...demo.leer(LS_ACT)], LS_ACT);
    const l = demo.leer();
    const i = l.findIndex((x) => x.id === f.id);
    l[i] = { ...l[i], datos: nuevos, updated_at: act.created_at };
    demo.escribir(l);
    demoCuentaInicial(l[i]);
    return { id: act.id, campos };
  }
  const { data, error } = await supabase.rpc('actualizar_mis_datos', { p_datos: nuevos, p_cambios: cambios });
  if (error) throw new Error(error.message);
  return data;
}

export async function misActualizaciones() {
  const u = await sesionActual();
  if (!u) return [];
  if (MODO_DEMO) return demo.leer(LS_ACT).filter((a) => a.user_id === u.id);
  const { data, error } = await supabase.from('fichas_actualizaciones').select('*').eq('user_id', u.id).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

// Quien agregó una mancomunada puede eliminarla mientras no tenga código (aún no la aceptaron todos).
// Una vez con código, se mantiene. Igual que supabase/migrations/009_eliminar_mancomunada.sql.
export async function eliminarCuentaPendiente(cuentaId) {
  if (MODO_DEMO) {
    const u = demo.sesion(); const l = demo.leer(LS_CUE);
    const c = l.find((x) => x.id === cuentaId);
    if (!c || c.tipo !== 'mancomunada' || c.codigo || c.abierta_por !== u?.id) throw new Error('Solo puedes eliminar una inversión mancomunada que agregaste y que aún no tiene código');
    demo.escribir(l.filter((x) => x.id !== cuentaId), LS_CUE);
    return;
  }
  const { error } = await supabase.rpc('eliminar_cuenta_pendiente', { p_cuenta: cuentaId });
  if (error) throw new Error(error.message);
}

// ---------------- Cambios en una inversión mancomunada ----------------
// Un titular propone cambiar los datos propios de la mancomunada (apoderado, moneda y cuentas bancarias).
// Lo confirma con su código; el cambio se aplica recién cuando TODOS los titulares lo aceptaron con su propio código.
// Mientras tanto la inversión sigue con sus datos vigentes. Cualquier titular puede rechazarlo.
// Igual que supabase/migrations/008_cambios_mancomunada.sql.
const LS_CCA = 'gf_demo_cambios_cuenta';
// Solo estos datos cambian (no titulares, forma ni participación); los demás se conservan.
const esCambiable = (k) => CLAVES_CUENTA.includes(k) || k.startsWith('apoderado_');
const conCambiosPermitidos = (antes, nuevos) => ({
  ...Object.fromEntries(Object.entries(antes || {}).filter(([k]) => !esCambiable(k))),
  ...Object.fromEntries(Object.entries(nuevos || {}).filter(([k]) => esCambiable(k))),
});
const aceptoCambio = (cb, uid) => (cb.aceptaciones || []).some((a) => a.user_id === uid);

export async function proponerCambioCuenta(cuentaId, datos, cambios, archivos) {
  const d = sinTemporales(limpiar(datos, { grupo: 'cuenta' }));
  await subirArchivos(`cuentas/${cuentaId}`, d, archivos);
  delete d.acepta_cambio; // es de la confirmación del cambio, no un dato de la inversión
  if (MODO_DEMO) {
    if (!demo.codigoReciente()) throw new Error('Confirma el cambio con el código enviado a tu correo');
    const u = demo.sesion(); const l = demo.leer(LS_CUE);
    const c = l.find((x) => x.id === cuentaId);
    const t = c?.titulares.find((x) => x.user_id === u.id);
    if (!c || !t) throw new Error('No eres titular de esta inversión');
    if (c.tipo !== 'mancomunada' || !c.codigo) throw new Error('Solo se modifica una inversión mancomunada aceptada por todos sus titulares');
    const cbs = demo.leer(LS_CCA);
    if (cbs.some((x) => x.cuenta_id === cuentaId && x.estado === 'pendiente')) throw new Error('Esta inversión ya tiene un cambio pendiente');
    const cb = {
      id: crypto.randomUUID(), cuenta_id: cuentaId, created_at: new Date().toISOString(), propuesto_por: u.id, propuesto_por_nombre: t.nombre,
      datos_anteriores: c.datos, datos_nuevos: conCambiosPermitidos(c.datos, d), cambios, estado: 'pendiente',
      aceptaciones: [{ user_id: u.id, nombre: t.nombre, ...demo.constancia() }],
    };
    demo.escribir([cb, ...cbs], LS_CCA);
    aplicarSiCorresponde(cb.id);
    return demo.leer(LS_CCA).find((x) => x.id === cb.id);
  }
  const { data, error } = await supabase.rpc('proponer_cambio_cuenta', { p_cuenta: cuentaId, p_datos: d, p_cambios: cambios });
  if (error) throw new Error(error.message);
  return data;
}

function aplicarSiCorresponde(id) {
  const cbs = demo.leer(LS_CCA); const cb = cbs.find((x) => x.id === id);
  const l = demo.leer(LS_CUE); const c = l.find((x) => x.id === cb.cuenta_id);
  if (cb.estado !== 'pendiente' || !c.titulares.every((t) => t.user_id && aceptoCambio(cb, t.user_id))) return;
  c.datos = cb.datos_nuevos; cb.estado = 'aplicado'; cb.aplicado_at = new Date().toISOString();
  demo.escribir(l, LS_CUE); demo.escribir(cbs, LS_CCA);
}

// Cambios de las inversiones del usuario (o todos, para el equipo).
export async function cambiosDeCuentas() {
  if (MODO_DEMO) {
    const u = demo.sesion();
    const mias = new Set(demo.leer(LS_CUE).filter((c) => c.titulares.some((t) => t.user_id === u?.id)).map((c) => c.id));
    return demo.leer(LS_CCA).filter((x) => mias.has(x.cuenta_id));
  }
  const { data, error } = await supabase.from('cuentas_cambios').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}
export async function listarCambiosCuentas() {
  if (MODO_DEMO) return demo.leer(LS_CCA);
  return cambiosDeCuentas(); // el equipo ve todos (RLS)
}

export async function aceptarCambioCuenta(id) {
  if (MODO_DEMO) {
    if (!demo.codigoReciente()) throw new Error('Confirma con el código enviado a tu correo');
    const u = demo.sesion(); const cbs = demo.leer(LS_CCA); const cb = cbs.find((x) => x.id === id);
    const c = demo.leer(LS_CUE).find((x) => x.id === cb?.cuenta_id);
    const t = c?.titulares.find((x) => x.user_id === u.id);
    if (!cb || cb.estado !== 'pendiente' || !t || aceptoCambio(cb, u.id)) throw new Error('No tienes un cambio pendiente de aceptar');
    cb.aceptaciones.push({ user_id: u.id, nombre: t.nombre, ...demo.constancia() });
    demo.escribir(cbs, LS_CCA); aplicarSiCorresponde(id);
    return demo.leer(LS_CCA).find((x) => x.id === id);
  }
  const { data, error } = await supabase.rpc('aceptar_cambio_cuenta', { p_cambio: id });
  if (error) throw new Error(error.message);
  return data;
}

export async function rechazarCambioCuenta(id) {
  if (MODO_DEMO) {
    const u = demo.sesion(); const cbs = demo.leer(LS_CCA); const cb = cbs.find((x) => x.id === id);
    const c = demo.leer(LS_CUE).find((x) => x.id === cb?.cuenta_id);
    const t = c?.titulares.find((x) => x.user_id === u.id);
    if (!cb || cb.estado !== 'pendiente' || !t) throw new Error('Este cambio ya no está pendiente');
    Object.assign(cb, { estado: 'rechazado', rechazado_por: u.id, rechazado_por_nombre: t.nombre, rechazado_at: new Date().toISOString() });
    demo.escribir(cbs, LS_CCA);
    return cb;
  }
  const { data, error } = await supabase.rpc('rechazar_cambio_cuenta', { p_cambio: id });
  if (error) throw new Error(error.message);
  return data;
}

// Panel interno: todas las actualizaciones, con el nombre del cliente.
export async function listarActualizaciones() {
  if (MODO_DEMO) {
    const fichas = demo.leer();
    return demo.leer(LS_ACT).map((a) => { const f = fichas.find((x) => x.id === a.ficha_id); return { ...a, ficha: f && { nombre_completo: f.nombre_completo, tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, email: f.email } }; });
  }
  const { data, error } = await supabase.from('fichas_actualizaciones')
    .select('*, ficha:fichas_cliente(nombre_completo, tipo_documento, numero_documento, email)').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

// Panel interno: actualizaciones de una ficha, de la más antigua a la más reciente.
export async function actualizacionesDeFicha(fichaId) {
  if (MODO_DEMO) return demo.leer(LS_ACT).filter((a) => a.ficha_id === fichaId).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const { data, error } = await supabase.from('fichas_actualizaciones').select('*').eq('ficha_id', fichaId).order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data;
}

export async function cambiarEstadoActualizacion(id, estado) {
  if (MODO_DEMO) {
    const l = demo.leer(LS_ACT);
    const a = l.find((x) => x.id === id); if (a) { a.estado = estado; a.revisado_at = new Date().toISOString(); }
    demo.escribir(l, LS_ACT);
    return;
  }
  const u = await sesionActual();
  const { error } = await supabase.from('fichas_actualizaciones').update({ estado, revisado_at: new Date().toISOString(), revisado_por: u?.id }).eq('id', id);
  if (error) throw new Error(error.message);
}

// ---- Acceso de invitado (solo modo demostración) ----
// Dos clientes de ejemplo, ya con su ficha enviada, para revisar la plataforma sin registrarse.
const INVITADOS = [
  { email: 'invitado@globalfunding.pe', nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'Rojas', numero_documento: '12345678' },
  { email: 'invitado2@globalfunding.pe', nombres: 'Luis', apellido_paterno: 'Gómez', apellido_materno: 'Díaz', numero_documento: '87654321' },
];
export const INVITADOS_DEMO = INVITADOS.map(({ email, nombres, apellido_paterno, apellido_materno, numero_documento }) => ({ email, nombre: `${nombres} ${apellido_paterno} ${apellido_materno}`, documento: `DNI ${numero_documento}` }));
// Fichas de ejemplo completas (todas las secciones llenas), para revisar la plataforma y "Actualizar mis datos".
const VERSION_EJEMPLO = 7;
function fichaEjemplo(i, inv) {
  const comun = {
    tipo_documento: 'DNI', tiene_rut: 'no', pais_nacimiento: 'PE', ciudad_nacimiento: 'Lima', nacionalidad: 'PE',
    residente_peru: 'si', pais_residencia: 'PE', departamento: 'Lima', provincia: 'Lima',
    origen_fondos_lugar: 'peru', tiene_automovil: 'si', es_us_person: 'no', es_pep: 'no', conyuge_es_pep: 'no', familiar_es_pep: 'no',
    acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true, dj_veracidad: true, dj_origen_licito: true,
    dj_residencia_fiscal: true, dj_beneficiario_final: true, autoriza_datos: true, autoriza_cuentas: true, lugar_firma: 'Lima',
    tiene_apoderado: 'no',
  };
  if (i === 0) {
    return {
      ...comun, ...inv,
      tiene_ruc: 'si', ruc: '10123456781', fecha_nacimiento: '1988-05-12',
      tiene_otras_nacionalidades: 'si', otras_nacionalidades: [{ pais: 'ES', tipo_documento: 'DNI español', numero_documento: '51234567X' }],
      estado_civil: 'casado', celular: '999888777', telefono_fijo: '014401234',
      distrito: 'San Isidro', tipo_via: 'Calle', direccion: 'Los Laureles 345, dpto. 801', codigo_postal: '15073',
      conyuge_nombre: 'Mendoza Vega Carlos Alberto', conyuge_tipo_documento: 'DNI', conyuge_numero_documento: '41234567',
      conyuge_fecha_nacimiento: '1986-11-03', conyuge_nacionalidad: 'PE', regimen_patrimonial: 'separacion', fecha_matrimonio: '2015-02-14',
      situacion_laboral: 'dependiente', grado_instruccion: 'Postgrado', ocupacion: 'Economista', centro_trabajo: 'Banco Andino S.A.',
      ruc_empleador: '20100047218', cargo: 'Gerente de Finanzas', actividad_empresa: 'Banca y servicios financieros', tiempo_laborando: 'Más de 5 años',
      fuentes_fondos: ['Remuneraciones', 'Ahorros', 'Utilidades / dividendos'], ingreso_rango: '20k_50k', patrimonio_rango: '500k_1m',
      tiene_casa_propia: 'si', tiene_otros_inmuebles: 'si',
      objetivo_inversion: 'crecimiento', perfil_horizonte: '3', perfil_experiencia: ['plazo_fijo', 'fondos_mutuos', 'bonos_acciones'],
      perfil_conocimiento: '3', perfil_porcentaje: '2',
      otra_residencia_fiscal: 'si', residencias_fiscales: [{ pais: 'ES', nit: '51234567X' }],
      autoriza_comercial: true, fecha_firma: '2026-12-01',
      moneda_inversion: ['PEN', 'USD'], monto_pen: 50000, monto_usd: 15000,
      tiene_apoderado: 'si', apoderado_nombre: 'Rojas Salinas Jorge Luis', apoderado_tipo_documento: 'DNI', apoderado_numero_documento: '09876543',
      apoderado_fecha_nacimiento: '1960-08-21', apoderado_nacionalidad: 'PE', apoderado_pais_residencia: 'PE',
      apoderado_direccion: 'Av. Pardo 610, dpto. 302, Miraflores, Lima', apoderado_celular: '998112233', apoderado_email: 'jorge.rojas@ejemplo.pe',
      apoderado_partida: '14567890', apoderado_asiento: 'C00003', apoderado_oficina_registral: 'Lima',
      cuentas_bancarias: [
        { banco: 'BCP - Banco de Crédito del Perú', moneda: 'PEN', tipo_cuenta: 'ahorros', numero_cuenta: '19312345678012', cci: '00219311234567801256', solo_titular: 'si' },
        { banco: 'BCP - Banco de Crédito del Perú', moneda: 'USD', tipo_cuenta: 'ahorros', numero_cuenta: '19387654321113', cci: '00219318765432111357', solo_titular: 'si' },
      ],
    };
  }
  return {
    ...comun, ...inv,
    tiene_ruc: 'no', otra_residencia_fiscal: 'no', fecha_nacimiento: '1985-09-30', tiene_otras_nacionalidades: 'no', estado_civil: 'soltero', celular: '987654321',
    distrito: 'Miraflores', tipo_via: 'Avenida', direccion: 'José Pardo 610, of. 402', codigo_postal: '15074',
    situacion_laboral: 'independiente', grado_instruccion: 'Universitaria', ocupacion: 'Arquitecto', centro_trabajo: 'Estudio Gómez Arquitectos',
    cargo: 'Socio fundador', actividad_empresa: 'Arquitectura y construcción', tiempo_laborando: 'De 3 a 5 años',
    fuentes_fondos: ['Ahorros', 'Venta de inmuebles u otros activos'], ingreso_rango: '10k_20k', patrimonio_rango: '250k_500k',
    tiene_casa_propia: 'si', tiene_otros_inmuebles: 'no',
    objetivo_inversion: 'ingresos', perfil_horizonte: '2', perfil_experiencia: ['plazo_fijo'], perfil_conocimiento: '2', perfil_porcentaje: '2',
    fecha_firma: '2026-12-02',
    moneda_inversion: ['PEN'], monto_pen: 35000,
    cuentas_bancarias: [{ banco: 'Interbank', moneda: 'PEN', tipo_cuenta: 'ahorros', numero_cuenta: '2003001234567', cci: '00320000300123456732', solo_titular: 'si' }],
  };
}

export async function entrarComoInvitado(i = 0) {
  if (!MODO_DEMO) throw new Error('El acceso de invitado solo está disponible en modo demostración');
  const inv = INVITADOS[i];
  const us = demo.leer(LS_USU);
  let u = us.find((x) => x.email === inv.email);
  if (!u) { u = { id: crypto.randomUUID(), email: inv.email, password: crypto.randomUUID() }; demo.escribir([...us, u], LS_USU); }
  demo.guardarSesion({ id: u.id, email: u.email });
  const previa = demo.leer().find((f) => f.user_id === u.id);
  if (!previa) {
    await enviarFicha(fichaEjemplo(i, inv), new Map());
    const l = demo.leer(); const f = l.find((x) => x.user_id === u.id); f.ejemplo = VERSION_EJEMPLO; demo.escribir(l);
  } else refrescarEjemplo(u);
  mancomunadaEjemplo();
}

// Ana y Luis comparten una inversión mancomunada de ejemplo, ya aceptada por ambos (para probar "Modificar datos").
function usuarioEjemplo(i) {
  const inv = INVITADOS[i];
  const us = demo.leer(LS_USU);
  let u = us.find((x) => x.email === inv.email);
  if (!u) { u = { id: crypto.randomUUID(), email: inv.email, password: crypto.randomUUID() }; demo.escribir([...us, u], LS_USU); }
  const fichas = demo.leer();
  let f = fichas.find((x) => x.user_id === u.id);
  if (!f) {
    const ahora = new Date().toISOString();
    f = { id: crypto.randomUUID(), origen: 'web', user_id: u.id, estado: 'enviada', ...columnas(fichaEjemplo(i, inv)), email: inv.email, ejemplo: VERSION_EJEMPLO, created_at: ahora, updated_at: ahora };
    demo.escribir([f, ...fichas]);
    f = foliar(demo.leer()).find((x) => x.id === f.id);
    demoCuentaInicial(f);
  }
  return { u, f };
}
function mancomunadaEjemplo() {
  const a = usuarioEjemplo(0), b = usuarioEjemplo(1);
  const cuentas = demo.leer(LS_CUE);
  const previa = cuentas.find((c) => c.ejemplo && c.titulares.some((t) => t.user_id === a.u.id));
  if (previa) { // ejemplos antiguos: números de cuenta sin guiones
    (previa.datos.cuentas_bancarias || []).forEach((x) => { x.numero_cuenta = String(x.numero_cuenta || '').replace(/\D/g, ''); });
    demo.escribir(cuentas, LS_CUE);
    return;
  }
  const hace = (dias) => new Date(Date.now() - dias * 86400000).toISOString();
  const constancia = (email, dias) => ({ metodo: 'codigo_correo', email, codigo_verificado_at: hace(dias), aceptado_at: hace(dias), demo: true });
  cuentas.push({
    id: crypto.randomUUID(), numero: cuentas.length + 1, created_at: hace(3), abierta_por: a.u.id, ficha_id: a.f.id,
    tipo: 'mancomunada', forma: 'O', estado: 'activa', inicial: false, ejemplo: true,
    datos: {
      tipo_titularidad: 'mancomunada', tipo_mancomunada: 'O', porcentaje_titular: 60,
      cotitulares: [{ tipo_documento: 'DNI', numero_documento: b.f.numero_documento, nombre: b.f.nombre_completo, email: b.u.email, relacion: 'Hermano(a)', porcentaje: 40 }],
      tiene_apoderado: 'no', moneda_inversion: ['USD'], monto_usd: 20000,
      cuentas_bancarias: [{ banco: 'BBVA Perú', moneda: 'USD', tipo_cuenta: 'ahorros', numero_cuenta: '001108140212345678', cci: '01181400021234567812' }],
      acepta_anexo: true,
    },
    titulares: [
      { rol: 'titular', tipo_documento: 'DNI', numero_documento: a.f.numero_documento, nombre: a.f.nombre_completo, email: a.u.email, porcentaje: 60,
        user_id: a.u.id, ficha_id: a.f.id, aceptado_at: hace(3), constancia: constancia(a.u.email, 3) },
      { rol: 'cotitular', tipo_documento: 'DNI', numero_documento: b.f.numero_documento, nombre: b.f.nombre_completo, email: b.u.email, relacion: 'Hermano(a)', porcentaje: 40,
        user_id: b.u.id, ficha_id: b.f.id, aceptado_at: hace(2), constancia: constancia(b.u.email, 2) },
    ],
  });
  demo.escribir(cuentas, LS_CUE); codificar(cuentas);
}

// Las fichas de ejemplo antiguas (incompletas) se reemplazan por la versión completa, también si la sesión ya estaba abierta.
function refrescarEjemplo(u) {
  const i = INVITADOS.findIndex((x) => x.email === u.email);
  if (i < 0) return;
  const fichas = demo.leer();
  const previa = fichas.find((f) => f.user_id === u.id);
  if (!previa || previa.ejemplo === VERSION_EJEMPLO) return;
  const inv = INVITADOS[i];
  Object.assign(previa, columnas(fichaEjemplo(i, inv)), { estado: 'enviada', email: inv.email, ejemplo: VERSION_EJEMPLO, updated_at: new Date().toISOString() });
  demo.escribir(fichas);
  demoCuentaInicial(previa);
  mancomunadaEjemplo();
}

// ---- Cuenta de usuario (correo y contraseña) ----
const enlaceRetorno = () => `${location.origin}${location.pathname}`;
const traducir = (m) => ({
  'Invalid login credentials': 'Correo o contraseña incorrectos',
  'Email not confirmed': 'Aún no confirmas tu correo. Revisa tu bandeja de entrada.',
  'User already registered': 'Ya existe una cuenta con este correo. Ingresa con tu contraseña.',
  'Token has expired or is invalid': 'El código no es correcto o ya venció',
}[m] || m);

// Registro con código: se crea el usuario y se envía un código de 6 dígitos al correo; con él se confirma y se continúa a la ficha.
const LS_REG = 'gf_demo_registro_pendiente';
const codigoDemo = () => String(Math.floor(100000 + Math.random() * 900000));

// Constancia de las aceptaciones hechas al crear el usuario (Términos, Política de Privacidad y Declaración).
// Quedan en los datos del usuario; la ficha las toma de ahí y ya no las vuelve a pedir.
const aceptacionesRegistro = () => ({
  acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true,
  aceptaciones_at: new Date().toISOString(),
  version_terminos: TERMINOS.actualizado, version_privacidad: PRIVACIDAD.actualizado, version_declaracion: DECLARACION.actualizado,
});
export const aceptoEnRegistro = (u) => !!(u?.user_metadata?.acepta_terminos && u.user_metadata.acepta_privacidad && u.user_metadata.acepta_declaracion);

export async function registrarse(email, password) {
  if (MODO_DEMO) {
    const us = demo.leer(LS_USU);
    if (us.some((x) => x.email === email)) throw new Error(traducir('User already registered'));
    const codigo = codigoDemo();
    localStorage.setItem(LS_REG, JSON.stringify({ email, password, codigo, user_metadata: aceptacionesRegistro() }));
    return { codigo: true, demo: codigo };
  }
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: aceptacionesRegistro() } });
  if (error) throw new Error(traducir(error.message));
  return { codigo: !data.session };
}

export async function verificarRegistro(email, codigo) {
  if (MODO_DEMO) {
    let p = null; try { p = JSON.parse(localStorage.getItem(LS_REG) || 'null'); } catch { /* ignorar */ }
    if (!p || p.email !== email || p.codigo !== codigo.trim()) throw new Error(traducir('Token has expired or is invalid'));
    const u = { id: crypto.randomUUID(), email, password: p.password, user_metadata: p.user_metadata };
    demo.escribir([...demo.leer(LS_USU), u], LS_USU);
    localStorage.removeItem(LS_REG);
    demo.guardarSesion({ id: u.id, email, user_metadata: u.user_metadata });
    return;
  }
  const { error } = await supabase.auth.verifyOtp({ email, token: codigo.trim(), type: 'signup' });
  if (error) throw new Error(traducir(error.message));
}

export async function reenviarCodigoRegistro(email) {
  if (MODO_DEMO) {
    let p = null; try { p = JSON.parse(localStorage.getItem(LS_REG) || 'null'); } catch { /* ignorar */ }
    if (!p || p.email !== email) throw new Error('Vuelve a crear tu usuario');
    p.codigo = codigoDemo(); localStorage.setItem(LS_REG, JSON.stringify(p));
    return { demo: p.codigo };
  }
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  if (error) throw new Error(traducir(error.message));
  return {};
}

export async function recuperarClave(email) {
  if (MODO_DEMO) throw new Error('En modo demostración no se envían correos.');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: enlaceRetorno() });
  if (error) throw new Error(traducir(error.message));
}

export async function cambiarClave(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(traducir(error.message));
}

export function alCambiarSesion(cb) {
  if (!MODO_DEMO) supabase.auth.onAuthStateChange((evento) => cb(evento));
}

// Interruptor del código por correo (tabla "ajustes", migración 012). Mientras no haya correo propio (SMTP),
// está apagado: las confirmaciones se hacen con el botón "Confirmar" del usuario ya identificado.
// Si la base aún no tiene la migración, se asume encendido (como antes).
let codigoActivo = null;
export async function codigoPorCorreo() {
  if (MODO_DEMO) return true;
  if (codigoActivo != null) return codigoActivo;
  const { data, error } = await supabase.rpc('codigo_por_correo_activo');
  codigoActivo = error ? true : data !== false;
  return codigoActivo;
}

// Código de 6 dígitos al correo del usuario, para aceptar una cuenta (anexo) sin volver a firmar.
// Usa el correo de Supabase Auth: la plantilla "Magic Link" debe incluir {{ .Token }} (ver README).
export async function enviarCodigo() {
  const u = await sesionActual();
  if (MODO_DEMO) {
    const codigo = String(Math.floor(100000 + Math.random() * 900000));
    demo.guardarSesion({ ...demo.sesion(), otp: codigo });
    return { demo: codigo };
  }
  const { error } = await supabase.auth.signInWithOtp({ email: u.email, options: { shouldCreateUser: false } });
  if (error) throw new Error(traducir(error.message));
  return {};
}

export async function verificarCodigo(codigo) {
  const u = await sesionActual();
  if (MODO_DEMO) {
    const s = demo.sesion();
    if (!s?.otp || s.otp !== codigo.trim()) throw new Error(traducir('Token has expired or is invalid'));
    demo.guardarSesion({ ...s, otp: null, otp_at: Date.now() });
    return;
  }
  const { error } = await supabase.auth.verifyOtp({ email: u.email, token: codigo.trim(), type: 'email' });
  if (error) throw new Error(traducir(error.message));
}

// ---- Cuentas (anexos de la ficha) ----
export async function abrirCuenta(datos, archivos) {
  const ref = crypto.randomUUID();
  const d = sinTemporales(limpiar(datos, { grupo: 'cuenta' }));
  await subirArchivos(`cuentas/${ref}`, d, archivos);
  if (MODO_DEMO) {
    const u = demo.sesion();
    const f = await miFicha();
    if (!f) throw new Error('Primero envía tu ficha de cliente');
    if (!demo.codigoReciente()) throw new Error('Confirma la apertura con el código enviado a tu correo');
    if (d.tipo_titularidad !== 'mancomunada') throw new Error('Desde la plataforma solo se agregan inversiones mancomunadas');
    const cuentas = demo.leer(LS_CUE);
    const fichas = demo.leer();
    const cuenta = {
      id: crypto.randomUUID(), numero: cuentas.length + 1, created_at: new Date().toISOString(), abierta_por: u.id, ficha_id: f.id,
      tipo: d.tipo_titularidad, forma: d.tipo_titularidad === 'mancomunada' ? d.tipo_mancomunada : null,
      estado: d.tipo_titularidad === 'individual' ? 'por_revisar' : 'pendiente_cotitulares', datos: d,
      titulares: [{ rol: 'titular', tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, nombre: f.nombre_completo, email: f.email,
        porcentaje: d.tipo_titularidad === 'mancomunada' ? d.porcentaje_titular : 100, user_id: u.id, ficha_id: f.id, aceptado_at: new Date().toISOString(), constancia: demo.constancia() }],
    };
    for (const c of d.cotitulares || []) {
      if (c.tipo_documento === f.tipo_documento && c.numero_documento === f.numero_documento) throw new Error('No puedes agregarte a ti mismo como cotitular');
      const v = fichas.find((x) => x.user_id && x.tipo_documento === c.tipo_documento && x.numero_documento === c.numero_documento && (x.email || '').toLowerCase() === (c.email || '').toLowerCase());
      cuenta.titulares.push({ rol: 'cotitular', tipo_documento: c.tipo_documento, numero_documento: c.numero_documento, nombre: c.nombre, email: c.email, relacion: c.relacion, porcentaje: c.porcentaje, user_id: v?.user_id || null, ficha_id: v?.id || null, aceptado_at: null });
    }
    demo.escribir([...cuentas, cuenta], LS_CUE);
    return { id: cuenta.id, numero: cuenta.numero, estado: cuenta.estado };
  }
  const { data, error } = await supabase.rpc('abrir_cuenta', { p_datos: d });
  if (error) throw new Error(error.message);
  return data;
}

// Códigos correlativos (Piero, dic. 2026): el folio de la ficha es el código de la inversión individual, GF01 + 6 dígitos
// (GF01000001…), y se asigna al enviar la ficha. La mancomunada recibe GF02 + 6 dígitos recién cuando todos los
// cotitulares la aceptaron; desde ahí queda lista para usar. Igual que supabase/migrations/007_codigos_modalidad.sql.
const correlativo = (pre, usados) => {
  const max = Math.max(0, ...usados.filter((x) => x?.startsWith(pre)).map((x) => Number(x.slice(pre.length))));
  return `${pre}${String(max + 1).padStart(6, '0')}`;
};
function foliar(fichas) {
  let cambio = false;
  for (const f of [...fichas].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))) {
    if (f.folio || f.estado === 'borrador') continue;
    f.folio = correlativo('GF01', fichas.map((x) => x.folio)); cambio = true;
  }
  if (cambio) demo.escribir(fichas);
  return fichas;
}
function codificar(lista) {
  let cambio = false;
  const fichas = foliar(demo.leer());
  for (const c of [...lista].sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0))) {
    if (c.codigo) continue;
    if (c.tipo === 'individual') c.codigo = fichas.find((f) => f.id === c.ficha_id)?.folio || null;
    else if (c.estado !== 'pendiente_cotitulares') c.codigo = correlativo('GF02', lista.map((x) => x.codigo));
    if (c.codigo) cambio = true;
  }
  if (cambio) demo.escribir(lista, LS_CUE);
  return lista;
}

const ordenarTitulares = (c) => ({ ...c, titulares: [...(c.titulares || [])].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)) });

// Cuentas de las que el usuario es miembro (titular o cotitular ya vinculado).
export async function misCuentas() {
  const u = await sesionActual();
  if (MODO_DEMO) return codificar(demo.leer(LS_CUE)).filter((c) => c.titulares.some((t) => t.user_id === u.id));
  const { data, error } = await supabase.from('cuentas').select('*, titulares:cuenta_titulares(*)').order('numero');
  if (error) throw new Error(error.message);
  return data.map(ordenarTitulares);
}

export async function misInvitaciones() {
  if (MODO_DEMO) {
    const u = demo.sesion(); const f = await miFicha();
    if (!f) return [];
    const l = demo.leer(LS_CUE);
    for (const c of l) for (const t of c.titulares) {
      if (!t.user_id && t.rol === 'cotitular' && t.tipo_documento === f.tipo_documento && t.numero_documento === f.numero_documento && (t.email || '').toLowerCase() === (f.email || '').toLowerCase()) Object.assign(t, { user_id: u.id, ficha_id: f.id });
    }
    demo.escribir(l, LS_CUE);
    return l.filter((c) => c.estado === 'pendiente_cotitulares').flatMap((c) => c.titulares.filter((t) => t.user_id === u.id && !t.aceptado_at)
      .map((t) => ({ cuenta_id: c.id, numero: c.numero, tipo: c.tipo, forma: c.forma, created_at: c.created_at, porcentaje: t.porcentaje, abierta_por: c.titulares[0].nombre })));
  }
  const { data, error } = await supabase.rpc('mis_invitaciones');
  if (error) throw new Error(error.message);
  return data || [];
}

export async function aceptarCuenta(cuentaId) {
  if (MODO_DEMO) {
    if (!demo.codigoReciente()) throw new Error('Confirma con el código enviado a tu correo');
    const u = demo.sesion(); const l = demo.leer(LS_CUE);
    const c = l.find((x) => x.id === cuentaId); const t = c?.titulares.find((x) => x.user_id === u.id && !x.aceptado_at);
    if (!t) throw new Error('No tienes una invitación pendiente para esta inversión');
    Object.assign(t, { aceptado_at: new Date().toISOString(), constancia: demo.constancia() });
    if (c.titulares.every((x) => x.aceptado_at) && c.estado === 'pendiente_cotitulares') c.estado = 'por_revisar';
    demo.escribir(l, LS_CUE); codificar(l);
    return { estado: c.estado };
  }
  const { data, error } = await supabase.rpc('aceptar_cuenta', { p_cuenta: cuentaId });
  if (error) throw new Error(error.message);
  return data;
}

// Panel interno
export async function esStaff() {
  if (MODO_DEMO) return true;
  const { data } = await supabase.rpc('es_staff');
  return !!data;
}

export async function listarCuentas() {
  if (MODO_DEMO) return codificar(demo.leer(LS_CUE));
  const { data, error } = await supabase.from('cuentas').select('*, titulares:cuenta_titulares(*)').order('numero', { ascending: false });
  if (error) throw new Error(error.message);
  return data.map(ordenarTitulares);
}

export async function cambiarEstadoCuenta(id, estado) {
  if (MODO_DEMO) { const l = demo.leer(LS_CUE); const c = l.find((x) => x.id === id); if (c) c.estado = estado; demo.escribir(l, LS_CUE); codificar(l); return; }
  const { error } = await supabase.from('cuentas').update({ estado }).eq('id', id);
  if (error) throw new Error(error.message);
}

// ---- Personal de Global Funding ----
export async function sesionActual() {
  if (MODO_DEMO) { const s = demo.sesion(); return s ? { id: s.id, email: s.email, user_metadata: s.user_metadata || {} } : null; }
  const { data } = await supabase.auth.getSession();
  return data.session?.user || null;
}

export async function ingresar(email, password) {
  if (MODO_DEMO) {
    const u = demo.leer(LS_USU).find((x) => x.email === email && x.password === password);
    if (!u) throw new Error(traducir('Invalid login credentials'));
    demo.guardarSesion({ id: u.id, email, user_metadata: u.user_metadata });
    return;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(traducir(error.message));
}

export async function salir() {
  if (MODO_DEMO) demo.guardarSesion(null);
  else await supabase.auth.signOut();
}

export async function listarFichas() {
  if (MODO_DEMO) return foliar(demo.leer());
  const { data, error } = await supabase.from(TABLA)
    .select('id, folio, created_at, updated_at, estado, origen, tipo_documento, numero_documento, nombre_completo, email, datos')
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function obtenerFicha(id) {
  if (MODO_DEMO) return foliar(demo.leer()).find((f) => f.id === id) || null;
  const { data, error } = await supabase.from(TABLA).select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data;
}

// Crea o actualiza desde el panel interno.
export async function guardarFicha(id, datos, estado, archivos) {
  const esNueva = !id;
  id ||= crypto.randomUUID();
  await subirArchivos(id, datos, archivos);
  const fila = { estado, ...columnas(datos) };
  if (MODO_DEMO) {
    const l = demo.leer();
    const ahora = new Date().toISOString();
    const i = l.findIndex((f) => f.id === id);
    if (i >= 0) l[i] = { ...l[i], ...fila, updated_at: ahora };
    else l.unshift({ id, origen: 'interno', ...fila, created_at: ahora, updated_at: ahora });
    demo.escribir(l);
    return { id };
  }
  if (!esNueva) {
    const { error } = await supabase.from(TABLA).update(fila).eq('id', id);
    if (error) throw new Error(error.message);
    return { id };
  }
  const { error } = await supabase.from(TABLA).insert({ id, origen: 'interno', ...fila });
  if (error) throw new Error(error.message);
  return { id };
}

// Envía la ficha a firma electrónica con Keynua mediante la función de Supabase "keynua-enviar".
export async function enviarAFirma(id, pdfBase64) {
  if (MODO_DEMO) throw new Error('La firma con Keynua se activa cuando Supabase y las llaves de Keynua estén configurados');
  const { data, error } = await supabase.functions.invoke('keynua-enviar', { body: { id, pdfBase64 } });
  if (error) {
    let msg = error.message;
    try { const b = await error.context?.json(); if (b?.error) msg = b.error; } catch { /* ignorar */ }
    throw new Error(msg);
  }
  return data;
}

// ---- Operaciones: títulos valor vinculados por el equipo a una modalidad (011_operaciones.sql) ----
const LS_OPE = 'gf_demo_operaciones';
const CAMPOS_OPERACION = ['cuenta_id', 'instrumento', 'fondo', 'serie', 'codigo_valor', 'fecha_emision', 'fecha_vencimiento', 'moneda', 'monto', 'numero_valores', 'periodicidad_pago', 'tasa_anual', 'estado', 'notas'];
function limpiarOperacion(op) {
  const o = Object.fromEntries(CAMPOS_OPERACION.map((k) => [k, op[k] === '' || op[k] === undefined ? null : op[k]]));
  o.monto = o.monto === null ? null : Number(o.monto);
  o.tasa_anual = o.tasa_anual === null ? null : Number(o.tasa_anual);
  o.numero_valores = o.numero_valores === null ? null : Number(o.numero_valores);
  if (o.numero_valores !== null && !(Number.isInteger(o.numero_valores) && o.numero_valores > 0)) throw new Error('El número de valores debe ser un entero mayor que cero');
  o.estado = o.estado || 'vigente';
  if (!o.cuenta_id || !o.instrumento || !o.fecha_emision || !o.moneda) throw new Error('Completa instrumento, fecha de emisión y moneda');
  if (!(o.monto > 0)) throw new Error('El monto debe ser mayor que cero');
  if (o.fecha_vencimiento && o.fecha_vencimiento < o.fecha_emision) throw new Error('El vencimiento no puede ser anterior a la emisión');
  return o;
}

export async function listarOperaciones() {
  if (MODO_DEMO) return demo.leer(LS_OPE).sort((a, b) => (b.fecha_emision || '').localeCompare(a.fecha_emision || ''));
  const { data, error } = await supabase.from('operaciones').select('*').order('fecha_emision', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

// Del cliente: las operaciones de sus inversiones (en Supabase, la política de 011 solo deja ver las propias).
export async function misOperaciones() {
  if (MODO_DEMO) {
    const ids = (await misCuentas()).map((c) => c.id);
    return (await listarOperaciones()).filter((o) => ids.includes(o.cuenta_id));
  }
  return listarOperaciones();
}

export async function guardarOperacion(id, op) {
  const o = limpiarOperacion(op);
  if (MODO_DEMO) {
    if (!codificar(demo.leer(LS_CUE)).find((c) => c.id === o.cuenta_id)?.codigo) throw new Error('La inversión aún no tiene código (GF01/GF02)');
    const l = demo.leer(LS_OPE); const ahora = new Date().toISOString();
    const previa = id && l.find((x) => x.id === id);
    if (previa) Object.assign(previa, o, { updated_at: ahora });
    else l.push({ id: crypto.randomUUID(), ...o, created_at: ahora, updated_at: ahora });
    demo.escribir(l, LS_OPE);
    return;
  }
  const { error } = id ? await supabase.from('operaciones').update(o).eq('id', id) : await supabase.from('operaciones').insert(o);
  if (error) throw new Error(error.message);
}

export async function eliminarOperacion(id) {
  if (MODO_DEMO) { demo.escribir(demo.leer(LS_OPE).filter((x) => x.id !== id), LS_OPE); return; }
  const { error } = await supabase.from('operaciones').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---- Intranet: prospectos y reclamos de la web, equipo y registro de actividad ----
const LS_PRO = 'gf_demo_prospectos';
const LS_REC = 'gf_demo_reclamos';
const LS_BIT = 'gf_demo_bitacora';
const LS_EQU = 'gf_demo_equipo';
// Si falta ejecutar la migración 013 en Supabase, se avisa con un texto claro.
const FALTA_013 = 'Falta ejecutar supabase/migrations/013_intranet.sql en Supabase (SQL Editor).';
const errorDe = (error) => new Error(/function|schema cache|does not exist|relation/i.test(error.message) ? FALTA_013 : error.message);

export async function listarProspectos() {
  if (MODO_DEMO) return demo.leer(LS_PRO).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const { data, error } = await supabase.from('prospectos').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function actualizarProspecto(id, cambios) {
  const c = Object.fromEntries(Object.entries(cambios).filter(([k]) => ['estado', 'notas'].includes(k)));
  if (MODO_DEMO) { const l = demo.leer(LS_PRO); Object.assign(l.find((x) => x.id === id) || {}, c); demo.escribir(l, LS_PRO); return; }
  const { error } = await supabase.from('prospectos').update(c).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function listarReclamos() {
  if (MODO_DEMO) return demo.leer(LS_REC).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const { data, error } = await supabase.from('reclamaciones').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function responderReclamo(id, cambios) {
  const c = Object.fromEntries(Object.entries(cambios).filter(([k]) => ['estado', 'respuesta', 'fecha_respuesta'].includes(k)));
  if (c.fecha_respuesta === '') c.fecha_respuesta = null;
  if (MODO_DEMO) { const l = demo.leer(LS_REC); Object.assign(l.find((x) => x.id === id) || {}, c); demo.escribir(l, LS_REC); return; }
  const { error } = await supabase.from('reclamaciones').update(c).eq('id', id);
  if (error) throw new Error(error.message);
}

// Registro de actividad: nunca interrumpe el trabajo si falla.
export async function registrarActividad(accion, detalle = null) {
  try {
    if (MODO_DEMO) {
      const s = demo.sesion();
      const l = demo.leer(LS_BIT);
      l.unshift({ id: Date.now(), created_at: new Date().toISOString(), email: s?.email || 'demo@globalfunding', accion, detalle });
      demo.escribir(l.slice(0, 500), LS_BIT);
      return;
    }
    await supabase.rpc('registrar_actividad', { p_accion: accion, p_detalle: detalle });
  } catch { /* sin registro */ }
}

export async function listarActividad(limite = 300) {
  if (MODO_DEMO) return demo.leer(LS_BIT).slice(0, limite);
  const { data, error } = await supabase.from('bitacora_intranet').select('*').order('created_at', { ascending: false }).limit(limite);
  if (error) throw errorDe(error);
  return data;
}

export async function ultimaRevisionAccesos() {
  if (MODO_DEMO) return demo.leer(LS_BIT).find((x) => x.accion === 'revision_accesos')?.created_at || null;
  const { data, error } = await supabase.from('bitacora_intranet').select('created_at').eq('accion', 'revision_accesos')
    .order('created_at', { ascending: false }).limit(1);
  if (error) throw errorDe(error);
  return data[0]?.created_at || null;
}

export async function listarEquipo() {
  if (MODO_DEMO) {
    const s = demo.sesion();
    const l = demo.leer(LS_EQU);
    if (!l.length) l.push({ user_id: 'demo', nombre: 'Equipo (demostración)', email: s?.email || 'demo@globalfunding', desde: new Date().toISOString(), ultimo_ingreso: new Date().toISOString() });
    return l;
  }
  const { data, error } = await supabase.rpc('equipo_listar');
  if (error) throw errorDe(error);
  return data;
}

export async function darAccesoEquipo(email, nombre) {
  if (MODO_DEMO) {
    const l = await listarEquipo();
    l.push({ user_id: crypto.randomUUID(), nombre, email, desde: new Date().toISOString(), ultimo_ingreso: null });
    demo.escribir(l, LS_EQU); await registrarActividad('acceso_otorgado', email); return;
  }
  const { error } = await supabase.rpc('equipo_dar_acceso', { p_email: email, p_nombre: nombre || null });
  if (error) throw errorDe(error);
}

export async function retirarAccesoEquipo(userId) {
  if (MODO_DEMO) {
    const l = await listarEquipo(); const x = l.find((y) => y.user_id === userId);
    demo.escribir(l.filter((y) => y.user_id !== userId), LS_EQU); await registrarActividad('acceso_retirado', x?.email); return;
  }
  const { error } = await supabase.rpc('equipo_retirar_acceso', { p_user_id: userId });
  if (error) throw errorDe(error);
}
