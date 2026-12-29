// Las inversiones como las ve el cliente: resumen, tabla con orden y filtros, y cronograma (maquetas de Kevin, 29/12/2026).
import { ESTADOS_OPERACION, INSTRUMENTOS as LISTA_INSTRUMENTOS, PERIODICIDADES, nombreTitulo } from '../../compartido/operaciones.js';
import { SITUACIONES } from '../../compartido/pagos.js';
import { PLAZOS, irTxt } from '../../compartido/simulador.js';

export const escapar = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const INSTRUMENTOS = Object.fromEntries(LISTA_INSTRUMENTOS);
export const PERIODICIDAD = Object.fromEntries(PERIODICIDADES);
export const ESTADOS_OPE = Object.fromEntries(ESTADOS_OPERACION);
export const SIMBOLO = { PEN: 'S/', USD: 'US$' };
const MONEDAS = Object.keys(SIMBOLO);
export const fechaISO = (v) => (v ? v.split('-').reverse().join('/') : '—'); // 'AAAA-MM-DD' sin pasar por zona horaria
const decimales = (v) => Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const montoTxt = (moneda, v) => `${SIMBOLO[moneda] || moneda} ${decimales(v)}`;
export const tasaTxt = (o) => (o.tasa_anual == null ? '—' : `${Number(o.tasa_anual).toLocaleString('es-PE', { maximumFractionDigits: 4 })} %`);
export const estadoOpe = (o) => `<span class="estado e-${o.estado === 'vigente' ? 'aprobada' : 'pagada'}">${ESTADOS_OPE[o.estado] || o.estado}</span>`;

const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const sumar = (lista, valor) => lista.reduce((t, o) => ({ ...t, [o.moneda]: Math.round(((t[o.moneda] || 0) + valor(o)) * 100) / 100 }), {});
const vigentesDe = (lista) => lista.filter((o) => o.estado === 'vigente');
const porMoneda = (lista) => Object.entries(sumar(vigentesDe(lista), (o) => Number(o.monto))).sort().map(([m, v]) => montoTxt(m, v));
export const totalesVigentes = (lista) => porMoneda(lista).join(' · ');

// ---------------- Resumen del portafolio: un solo ojito oculta todas las cifras del panel ----------------
const trazo = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONOS = {
  ojo: trazo('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="ojo-raya" d="M4 4l16 16"/>'),
  persona: trazo('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  personas: trazo('<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M15.5 4.8a3.6 3.6 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>'),
  descargar: trazo('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4.5 20h15"/>'),
  lapiz: trazo('<path d="m4 20 1-4.2L16.6 4.2a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.2 19 4 20Z"/>'),
};
const cifra = (valor, tapada) => `<span class="cifra">${valor}</span><span class="cifra-o" aria-label="Oculto">${tapada}</span>`;
const PUNTOS = '••••••';
/** "4 vigentes - 1 finalizada", que también se oculta con el ojito. */
export const conteoTxt = (lista) => {
  const v = vigentesDe(lista).length;
  return cifra(`${cuenta(v, 'vigente', 'vigentes')} - ${cuenta(lista.length - v, 'finalizada', 'finalizadas')}`, '•• vigentes - •• finalizadas');
};
export function htmlResumen(lista) {
  const vigentes = vigentesDe(lista);
  const capital = sumar(vigentes, (o) => Number(o.monto));
  const conCronograma = lista.filter((o) => o.cronograma);
  const cobrado = sumar(conCronograma, (o) => o.cronograma.cobrado); const porCobrar = sumar(conCronograma, (o) => o.cronograma.porCobrar);
  const monto = (t, m) => cifra(montoTxt(m, t[m] || 0), `${SIMBOLO[m]} ${PUNTOS}`);
  const cuadro = (titulo, filas, nota = '') => `<section class="pl-card pl-res"><div class="pl-res-cab"><h3>${titulo}</h3>${nota ? `<small>${nota}</small>` : ''}</div>
    <dl>${filas.map(([k, ...v]) => `<div><dt>${k}</dt>${v.map((x) => `<dd>${x}</dd>`).join('')}</div>`).join('')}</dl></section>`;
  return `<div class="pl-sec-cab"><h2 class="pl-titulo">Resumen de portafolio</h2><button type="button" class="pl-ojo" data-ojo>${ICONOS.ojo}<span>Mostrar cifras</span></button></div>
  <div class="pl-resumen">
    ${cuadro('Capital vigente', [['En soles', monto(capital, 'PEN')], ['En dólares', monto(capital, 'USD')]])}
    ${cuadro('Inversiones', [['Vigentes', cifra(vigentes.length, PUNTOS)], ['Finalizadas', cifra(lista.length - vigentes.length, PUNTOS)]])}
    ${cuadro('Intereses', [['Cobrados', ...MONEDAS.map((m) => monto(cobrado, m))], ['Por cobrar', ...MONEDAS.map((m) => monto(porCobrar, m))]], 'Netos de impuestos')}
  </div>${lista.some((o) => o.modalidad === 'mancomunada') ? '<p class="pl-res-nota">El resumen incluye el monto total de sus inversiones mancomunadas.</p>' : ''}`;
}
export function alternarOjo(boton) {
  const ocultas = boton.closest('.plataforma').classList.toggle('cifras-ocultas');
  boton.querySelector('span').textContent = ocultas ? 'Mostrar cifras' : 'Ocultar cifras';
}

// ---------------- Tabla de inversiones ----------------
const diasDe = (o) => (o.fecha_vencimiento ? Math.round((Date.parse(o.fecha_vencimiento) - Date.parse(o.fecha_emision)) / 86_400_000) : null);
const plazoTxt = (o) => PLAZOS.find((p) => p.meses === o.cronograma?.plazoMeses)?.label || (diasDe(o) == null ? '—' : `${diasDe(o)} días`);
const montoCorto = (o) => montoTxt(o.moneda, o.monto).replace(/\.00$/, ''); // los céntimos solo si los hay
// [clave, título, valor para ordenar, texto]
const COLUMNAS = [
  ['monto', 'Monto', (o) => Number(o.monto), montoCorto],
  ['tasa', 'Tasa', (o) => o.tasa_anual, tasaTxt],
  ['plazo', 'Plazo', diasDe, plazoTxt],
  ['periodicidad', 'Periodicidad', (o) => PERIODICIDAD[o.periodicidad_pago], (o) => PERIODICIDAD[o.periodicidad_pago] || '—'],
  ['inicio', 'Inicio', (o) => o.fecha_emision, (o) => fechaISO(o.fecha_emision)],
  ['vencimiento', 'Vencimiento', (o) => o.fecha_vencimiento, (o) => fechaISO(o.fecha_vencimiento)],
  ['estado', 'Estado', (o) => ESTADOS_OPE[o.estado], (o) => ESTADOS_OPE[o.estado] || o.estado],
];
const columna = (clave) => COLUMNAS.find(([k]) => k === clave);
const NOMBRE_MONEDA = { PEN: 'Soles', USD: 'Dólares' };
const FILTROS = [[...columna('plazo'), 'Todos'], ['moneda', 'Moneda', (o) => o.moneda, (o) => NOMBRE_MONEDA[o.moneda] || o.moneda, 'Todas'], [...columna('periodicidad'), 'Todas'], [...columna('estado'), 'Todos']];
const comparar = (valor, desc) => (a, b) => {
  const x = valor(a); const y = valor(b);
  if (x == null || y == null) return (x == null) - (y == null); // lo que no tiene dato va al final
  const r = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
  return desc ? -r : r;
};

/** Tarjeta con las inversiones dentro de `caja`: orden por cualquier columna y cuatro filtros. */
export function pintarInversiones(caja, tipo, lista, ref) {
  if (!lista.length) {
    caja.innerHTML = `<section class="pl-card pl-ops"><h2>Aún no tiene inversiones</h2>
      <p class="muted">Cuando Global Funding registre sus inversiones ${tipo}, aquí verá cada una con su monto, plazo y estado.</p></section>`;
    return;
  }
  const vigentes = vigentesDe(lista).length;
  const capital = sumar(vigentesDe(lista), (o) => Number(o.monto));
  const dato = (titulo, valor) => `<div><dt>${titulo}</dt><dd>${valor}</dd></div>`;
  const filtro = ([k, titulo, valor, texto, todos]) => `<label>${titulo}<select name="${k}"><option value="">${todos}</option>${[...new Set([...lista].sort(comparar(valor)).map(texto))].filter((t) => t !== '—').map((t) => `<option>${escapar(t)}</option>`).join('')}</select></label>`;
  caja.innerHTML = `<section class="pl-card pl-ops">
    <dl class="pl-cifras">${MONEDAS.filter((m) => capital[m]).map((m) => dato(`Capital vigente en ${NOMBRE_MONEDA[m].toLowerCase()}`, montoTxt(m, capital[m]))).join('')}
      ${dato('Inversiones', `${cuenta(vigentes, 'vigente', 'vigentes')} - ${cuenta(lista.length - vigentes, 'finalizada', 'finalizadas')}`)}</dl>
    <form class="pl-filtros">${FILTROS.map(filtro).join('')}<button type="reset" class="btn btn-link">Limpiar filtros</button></form>
    <p class="muted pl-filtrados" role="status"></p>
    <div class="tabla-wrap" tabindex="0" role="region" aria-label="Mis inversiones ${tipo}"><table class="tabla"><thead><tr>${COLUMNAS.map(([k, t]) => `<th data-col="${k}"><button type="button" data-orden="${k}">${t}<span aria-hidden="true"></span></button></th>`).join('')}<th data-col="detalle">Detalle</th></tr></thead><tbody></tbody></table></div>
  </section>`;
  const form = caja.querySelector('form');
  let orden = 'inicio'; let desc = false; // de la más antigua a la más reciente
  const pintar = () => {
    const f = Object.fromEntries(new FormData(form));
    const visibles = lista.filter((o) => FILTROS.every(([k, , , texto]) => !f[k] || texto(o) === f[k])).sort(comparar(columna(orden)[2], desc));
    caja.querySelector('[role=status]').textContent = Object.values(f).some(Boolean) ? `${visibles.length} de ${lista.length} inversiones` : '';
    caja.querySelectorAll('[data-orden]').forEach((b) => {
      const th = b.parentElement; const activa = b.dataset.orden === orden;
      if (activa) th.setAttribute('aria-sort', desc ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort');
      b.querySelector('span').textContent = activa ? (desc ? '↓' : '↑') : '↕';
    });
    caja.querySelector('tbody').innerHTML = visibles.map((o) => `<tr${o.estado === 'vigente' ? '' : ' class="finalizada"'}>${COLUMNAS.map(([k, , , texto]) => `<td data-col="${k}">${k === 'estado' ? estadoOpe(o) : escapar(texto(o))}</td>`).join('')}
      <td data-col="detalle"><a class="btn pl-detalle" href="#/inversion/${escapar(ref)}/titulo/${escapar(o.id)}" title="${escapar(nombreTitulo(o))}" aria-label="Ver detalle de ${escapar(nombreTitulo(o) || INSTRUMENTOS[o.instrumento])}">Ver detalle</a></td></tr>`).join('') || `<tr><td colspan="${COLUMNAS.length + 1}" class="muted">Ninguna inversión coincide con esos filtros.</td></tr>`;
  };
  form.oninput = pintar; form.onsubmit = (e) => e.preventDefault(); form.onreset = () => setTimeout(pintar);
  caja.querySelector('thead').onclick = (e) => {
    const k = e.target.closest('[data-orden]')?.dataset.orden; if (!k) return;
    desc = k === orden ? !desc : true; orden = k; pintar();
  };
  pintar();
}

// ---------------- Cronograma ----------------
// El equipo ve además los atrasos; al cliente solo le llegan pagado, próximo y pendiente
const TONO = { pagado: 'crono-e-pagado', proximo: 'crono-e-prox', pagado_tarde: 'e-tarde', atrasado: 'e-observada' };
export const situacionTxt = (x) => {
  const detalle = x.pagado ? `el ${fechaISO(x.pagado)}` : x.limite ? `hasta el ${fechaISO(x.limite)}` : x.situacion === 'atrasado' ? cuenta(x.dias, 'día', 'días') : '';
  const etiqueta = SITUACIONES[x.situacion];
  return `${TONO[x.situacion] ? `<span class="estado ${TONO[x.situacion]}">${etiqueta}</span>` : x.situacion === 'pendiente' ? `<span class="muted">${etiqueta}</span>` : `<span class="chip">${etiqueta}</span>`}${detalle ? `<small class="crono-det">${detalle}</small>` : ''}`;
};
const cuandoPaga = (periodicidad) => `${periodicidad === 'al_vencimiento' ? 'Los intereses y el capital se pagan al vencimiento.' : 'Los intereses se pagan el 25 de cada mes.'} Si esa fecha cae en fin de semana o feriado, se pagan el siguiente día hábil.`;

export function htmlCronograma(o, r) {
  const m = (v) => montoTxt(o.moneda, v); const menos = (v) => (v ? `-${m(v)}` : m(v));
  const proximo = r.filas.find((x) => x.situacion === 'proximo'); const n = r.filas.length;
  const kpi = (titulo, valor, nota, clase = '') => `<div class="sim-kpi${clase}"><span>${titulo}</span><strong>${valor}</strong><small>${nota}</small></div>`;
  const fila = (x) => `<tr><td>${x.n}</td><td>${fechaISO(x.fecha)}${x.capital ? ' <span class="chip">Vencimiento</span>' : ''}</td><td>${situacionTxt(x)}</td><td>${m(x.bruto)}</td><td>${menos(x.ir)}</td><td>${m(x.neto)}</td><td>${x.capital ? m(x.capital) : '—'}</td><td><strong>${m(x.totalNeto)}</strong></td></tr>`;
  return `<section class="pl-card pl-crono">
    <span class="eyebrow">Cronograma de pagos</span>
    <p>${cuandoPaga(o.periodicidad_pago)}</p>
    <h2>${r.pagados} de ${n} ${n === 1 ? 'pago realizado' : 'pagos realizados'}</h2>
    <progress class="pl-avance" max="${n}" value="${r.pagados}" aria-label="Pagos realizados"></progress>
    <div class="sim-kpis">
      ${kpi('Próximo pago', proximo ? m(proximo.totalNeto) : '—', proximo ? fechaISO(proximo.fecha) : 'No quedan pagos', ' destacado')}
      ${kpi('Intereses cobrados', m(r.cobrado), 'neto de impuestos')}
      ${kpi('Intereses por cobrar', m(r.porCobrar), 'neto de impuestos')}
    </div>
    <div class="tabla-wrap" tabindex="0" role="region" aria-label="Cronograma de pagos"><table class="tabla sim-tabla"><thead><tr><th>N°</th><th>Fecha de pago</th><th>Estado</th><th>Interés bruto</th><th>IR ${irTxt(r.tasaIR)}</th><th>Interés neto</th><th>Capital</th><th>Total a recibir</th></tr></thead><tbody>
      ${r.filas.map(fila).join('')}
    </tbody><tfoot><tr><td></td><td>Total</td><td></td><td>${m(r.interesBruto)}</td><td>${menos(r.irTotal)}</td><td>${m(r.interesNeto)}</td><td>${m(r.monto)}</td><td>${m(r.totalNeto)}</td></tr></tfoot></table></div>
    <p class="muted sim-nota">Este cronograma refleja las condiciones de su inversión. Los términos oficiales se encuentran en la Comunicación de Oferta, documento que rige su inversión.</p>
  </section>`;
}
