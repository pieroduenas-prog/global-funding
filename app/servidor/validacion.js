// Segunda revisión de los formularios, en el servidor: lo que llega del navegador no es confiable.
// Las reglas de negocio son las mismas del formulario (compartido/schema.js); aquí se agrega la forma de cada valor.
import { limpiar, seccionesDe, validar } from '../compartido/schema.js';
import { Falla } from './errores.js';

const MAX_TEXTO = 1000, MAX_FILAS = 20;
const INTERNOS = new Set(seccionesDe('cliente').filter((s) => s.interno).flatMap((s) => s.campos.map((c) => c.id)));
/** "Uso interno" (riesgo LA/FT, debida diligencia): el cliente no lo ve ni lo puede enviar. */
export const sinInternos = (d) => Object.fromEntries(Object.entries(d || {}).filter(([k]) => !INTERNOS.has(k)));
export const soloInternos = (d) => Object.fromEntries(Object.entries(d || {}).filter(([k]) => INTERNOS.has(k)));

const vacio = (v) => v == null || v === '';
function formaCorrecta(c, v, d, fila) {
  if (vacio(v)) return true;
  const opciones = () => (typeof c.options === 'function' ? c.options(d, fila) : c.options).map((o) => o.value);
  switch (c.type) {
    case 'select': case 'radio': return opciones().includes(v);
    case 'checks': return Array.isArray(v) && v.length <= 50 && v.every((x) => opciones().includes(x));
    case 'checkbox': return typeof v === 'boolean';
    case 'number': return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e12;
    case 'date': return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
    case 'file': return typeof v === 'object' && typeof v.id === 'string';
    case 'repeater': return Array.isArray(v) && v.length <= MAX_FILAS
      && v.every((f) => f && typeof f === 'object' && !Array.isArray(f) && c.campos.every((sc) => sinEntrada(sc) || formaCorrecta(sc, f[sc.id], d, f)));
    default: return typeof v === 'string' && v.length <= MAX_TEXTO;
  }
}
const sinEntrada = (c) => ['note', 'info', 'computed'].includes(c.type);

export function revisarFormulario(bruto, { grupo, interno = false, completo = true }) {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) throw new Falla(400, 'Los datos no tienen el formato esperado.');
  const campos = seccionesDe(grupo).flatMap((s) => s.campos).filter((c) => !sinEntrada(c));
  // Primero la forma y después las reglas: así las reglas nunca reciben un tipo inesperado.
  const malos = campos.filter((c) => !formaCorrecta(c, bruto[c.id], bruto));
  if (malos.length) throw new Falla(400, 'Hay datos con un formato no válido.', { errores: malos.map((c) => ({ ruta: c.id, msg: 'Valor no válido' })) });
  if (completo) {
    const errores = validar(bruto, { grupo, interno });
    if (errores.length) throw new Falla(400, `Falta completar o corregir ${errores.length === 1 ? '1 dato' : `${errores.length} datos`}.`, { errores });
  }
  const limpio = limpiar(bruto, { grupo }); // descarta todo campo que no esté en el formulario
  return interno ? limpio : sinInternos(limpio);
}

const CORREO = /^[^\s@"<>]{1,64}@[^\s@"<>]{1,180}\.[a-z]{2,24}$/i;
export function correoValido(v) {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (!CORREO.test(e)) throw new Falla(400, 'Revisa el correo electrónico.');
  return e;
}

/** Lee los campos simples de un formulario público: { campo: [obligatorio, máximo, patrón] }. */
export function leerCampos(cuerpo, reglas) {
  const out = {};
  for (const [k, [obligatorio, max, patron]] of Object.entries(reglas)) {
    const v = cuerpo?.[k] ?? '';
    if (typeof v !== 'string' && typeof v !== 'number') throw new Falla(400, 'Los datos no tienen el formato esperado.');
    const t = String(v).trim();
    if (!t && obligatorio) throw new Falla(400, 'Completa los campos que faltan.', { campo: k });
    if (t && (t.length > max || (patron && !patron.test(t)))) throw new Falla(400, 'Revisa los datos ingresados.', { campo: k });
    out[k] = t || null;
  }
  return out;
}
