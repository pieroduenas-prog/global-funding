// Actualización de datos desde la plataforma: qué cambió entre la ficha vigente y la nueva versión.
import { seccionesDe, visible, limpiar, calcularPerfil } from './schema.js';
import { etiqueta } from './catalogos.js';

// Datos que identifican al cliente: no se cambian desde la plataforma (se piden al equipo, con sustento).
export const BLOQUEADOS = [
  'tipo_documento', 'tipo_documento_otro', 'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno', 'email',
  'fecha_nacimiento', 'pais_nacimiento', 'ciudad_nacimiento', 'ciudad_nacimiento_ext',
];

// Datos del acto de firma de la ficha: no cambian con una actualización.
export const DE_LA_FIRMA = ['lugar_firma', 'fecha_firma'];

const fmtFecha = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v); };

export function textoValor(c, v, d) {
  if (c.type === 'computed') return (c.calc && c.calc(d)) || '';
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  switch (c.type) {
    case 'select': case 'radio': return etiqueta(typeof c.options === 'function' ? c.options(d) : c.options, v) || String(v);
    case 'checks': return v.map((x) => etiqueta(c.options, x) || x).join(', ');
    case 'checkbox': return v ? 'Sí' : 'No';
    case 'number': return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    case 'date': return fmtFecha(v);
    case 'file': return v.nombre ? `Adjunto: ${v.nombre}` : '';
    case 'repeater':
      return v.map((f) => c.campos.filter((sc) => sc.type !== 'note' && visible(sc, d, f))
        .map((sc) => textoValor(sc, f[sc.id], d)).filter(Boolean).join(' · ')).filter(Boolean).join(' | ');
    default: return String(v);
  }
}

// Un dato bloqueado solo se puede completar si estaba vacío.
export const lleno = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Lista de cambios [{ id, label, antes, despues }] en el orden de la ficha.
export function cambiosFicha(antesBruto, despuesBruto) {
  const antes = limpiar(antesBruto || {}), despues = limpiar(despuesBruto || {});
  const out = [];
  for (const s of seccionesDe('cliente')) {
    if (s.interno) continue;
    for (const c of s.campos) {
      if (c.type === 'note' || c.type === 'info' || DE_LA_FIRMA.includes(c.id) || (BLOQUEADOS.includes(c.id) && lleno(antesBruto?.[c.id]))) continue;
      const tA = visible(s, antes) && visible(c, antes) ? textoValor(c, antes[c.id], antes) : '';
      const tD = visible(s, despues) && visible(c, despues) ? textoValor(c, despues[c.id], despues) : '';
      if (c.type === 'computed' ? tA !== tD : (!igual(antes[c.id], despues[c.id]) && tA !== tD)) {
        out.push({ id: c.id, label: c.label, antes: tA, despues: tD });
      }
    }
  }
  return out;
}

// Datos propios de una inversión mancomunada que sus titulares pueden cambiar (con la aceptación de todos).
export const SECCIONES_CAMBIO_CUENTA = ['apoderado', 'inversion', 'cuentas'];
export function cambiosCuenta(antesBruto, despuesBruto) {
  const antes = limpiar(antesBruto || {}, { grupo: 'cuenta' }), despues = limpiar(despuesBruto || {}, { grupo: 'cuenta' });
  const out = [];
  for (const s of seccionesDe('cuenta')) {
    if (!SECCIONES_CAMBIO_CUENTA.includes(s.id)) continue;
    for (const c of s.campos) {
      if (c.type === 'note' || c.type === 'info') continue;
      const tA = visible(s, antes) && visible(c, antes) ? textoValor(c, antes[c.id], antes) : '';
      const tD = visible(s, despues) && visible(c, despues) ? textoValor(c, despues[c.id], despues) : '';
      if (!igual(antes[c.id], despues[c.id]) && tA !== tD) out.push({ id: c.id, label: c.label, antes: tA, despues: tD });
    }
  }
  return out;
}
