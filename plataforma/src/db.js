// Capa de datos: Supabase si hay variables de entorno; si no, modo demostración en el navegador.
import { createClient } from '@supabase/supabase-js';
import { limpiar, nombreCompleto } from './schema.js';

// Prioridad: variables de entorno del build (Vercel/Netlify) y, si no hay, el archivo config.js del sitio.
const CFG = (typeof window !== 'undefined' && window.GF_CONFIG) || {};
const URL = import.meta.env.VITE_SUPABASE_URL || CFG.supabaseUrl;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || CFG.supabaseAnonKey;
export const MODO_DEMO = !URL || !KEY;
const supabase = MODO_DEMO ? null : createClient(URL, KEY);
const TABLA = 'fichas_cliente';
const LS = 'gf_fichas_demo';

function columnas(datos) {
  const d = limpiar(datos);
  return {
    tipo_persona: 'natural',
    tipo_documento: d.tipo_documento || null,
    numero_documento: d.numero_documento || null,
    nombre_completo: nombreCompleto(d) || null,
    email: d.email || null,
    datos: d,
  };
}

const demo = {
  leer() { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch { return []; } },
  escribir(l) { try { localStorage.setItem(LS, JSON.stringify(l)); } catch { /* sin almacenamiento */ } },
};

// Envío público del cliente (solo inserta; el público no puede leer la tabla).
export async function enviarFicha(datos) {
  const id = crypto.randomUUID();
  const fila = { id, estado: 'enviada', origen: 'web', ...columnas(datos) };
  if (MODO_DEMO) {
    const ahora = new Date().toISOString();
    demo.escribir([{ ...fila, created_at: ahora, updated_at: ahora }, ...demo.leer()]);
    return { id };
  }
  const { error } = await supabase.from(TABLA).insert(fila);
  if (error) throw new Error(error.message);
  return { id };
}

// ---- Personal de Global Funding ----
export async function sesionActual() {
  if (MODO_DEMO) return { email: 'demo@globalfunding' };
  const { data } = await supabase.auth.getSession();
  return data.session?.user || null;
}

export async function ingresar(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : error.message);
}

export async function salir() {
  if (!MODO_DEMO) await supabase.auth.signOut();
}

export async function listarFichas() {
  if (MODO_DEMO) return demo.leer();
  const { data, error } = await supabase.from(TABLA)
    .select('id, created_at, updated_at, estado, origen, tipo_documento, numero_documento, nombre_completo, email, datos')
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function obtenerFicha(id) {
  if (MODO_DEMO) return demo.leer().find((f) => f.id === id) || null;
  const { data, error } = await supabase.from(TABLA).select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data;
}

// Crea o actualiza desde el panel interno.
export async function guardarFicha(id, datos, estado) {
  const fila = { estado, ...columnas(datos) };
  if (MODO_DEMO) {
    const l = demo.leer();
    const ahora = new Date().toISOString();
    const i = id ? l.findIndex((f) => f.id === id) : -1;
    if (i >= 0) l[i] = { ...l[i], ...fila, updated_at: ahora };
    else { id = crypto.randomUUID(); l.unshift({ id, origen: 'interno', ...fila, created_at: ahora, updated_at: ahora }); }
    demo.escribir(l);
    return { id };
  }
  if (id) {
    const { error } = await supabase.from(TABLA).update(fila).eq('id', id);
    if (error) throw new Error(error.message);
    return { id };
  }
  const nuevo = { id: crypto.randomUUID(), origen: 'interno', ...fila };
  const { error } = await supabase.from(TABLA).insert(nuevo);
  if (error) throw new Error(error.message);
  return { id: nuevo.id };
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
