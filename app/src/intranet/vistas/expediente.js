// Expediente del cliente: en qué paso va su ficha, lo que conviene revisar y todos sus datos. La edición va en pantalla aparte.
import { api } from '../../comun/api.js';
import { textoValor } from '../../../compartido/cambios.js';
import { seccionesDe, tieneOtraResidencia, validar, visible } from '../../../compartido/schema.js';
import { crearFormulario } from '../../plataforma/form.js';
import { $, $$, alPulsar, aviso, dinero, etiqueta, fecha, fechaHora, html, icono, iniciales, marco, pdf, pintar, volver } from '../../plataforma/ui.js';
import { tipoCuenta } from '../../plataforma/vistas/cliente.js';
import { refrescarPendientes } from '../menu.js';
import { ESTADOS, al, selector, textoEstado } from './listas.js';

// Camino normal de una ficha. "Observada" es un desvío: vuelve al cliente y después se retoma la revisión.
const CAMINO = [['enviada', 'Recibida'], ['revision', 'En revisión'], ['aprobada', 'Aprobada'], ['en_firma', 'En firma'], ['firmada', 'Firmada']];
// estado: [explicación, [[estado siguiente, texto del botón]]]
const SIGUIENTE = {
  borrador: ['Está incompleta o sin enviar. Complétala en "Editar datos" para empezar la revisión.', []],
  enviada: ['El cliente envió su ficha y espera la revisión.', [['revision', 'Empezar revisión'], ['observada', 'Observar']]],
  revision: ['Comprueba los datos, las listas y el riesgo antes de aprobar.', [['aprobada', 'Aprobar ficha'], ['observada', 'Observar']]],
  observada: ['El cliente puede corregirla y enviarla otra vez desde su plataforma. Avísale qué debe cambiar.', [['revision', 'Retomar revisión']]],
  aprobada: ['Lista para enviarse por Keynua. Cuando la envíes, márcala aquí.', [['en_firma', 'Marcar en firma']]],
  en_firma: ['Esperando la firma del cliente en Keynua.', [['firmada', 'Marcar como firmada']]],
  firmada: ['El cliente quedó registrado para invertir.', []],
};

function proceso(estado, conKeynua) {
  const observada = estado === 'observada';
  const actual = CAMINO.findIndex(([v]) => v === (observada ? 'revision' : estado));
  let [texto, pasos] = SIGUIENTE[estado];
  if (estado === 'aprobada' && conKeynua) [texto, pasos] = ['Lista para la firma. Keynua le escribirá al cliente a su correo.', [['keynua', 'Enviar a firma (Keynua)']]];
  return html`<section class="bloque proceso${observada ? ' proceso--observada' : ''}">
    <ol>${CAMINO.map(([v, t], i) => html`<li class="${i < actual || estado === 'firmada' ? 'hecha' : i === actual ? 'actual' : ''}"><span class="flujo__numero" aria-hidden="true"><b>${i + 1}</b>${icono('check')}</span><span>${v === 'revision' && observada ? 'Observada' : t}</span></li>`)}</ol>
    <div class="proceso__pie"><p>${texto}</p>${pasos.length ? html`<div class="acciones">${[...pasos].reverse().map(([v, t]) => html`<button type="button" class="boton${v === 'observada' ? ' boton--linea' : ''}" data-pasar="${v}">${t}</button>`)}</div>` : ''}</div></section>`;
}

const CAMPOS = new Map(seccionesDe('cliente').flatMap((s) => s.campos).map((c) => [c.id, c]));

/** Lo que cumplimiento mira primero. Sale de las respuestas: no reemplaza la evaluación. */
const porRevisar = (d) => [
  d.es_pep === 'si' && 'El cliente es PEP',
  d.conyuge_es_pep === 'si' && 'Su cónyuge o conviviente es PEP',
  d.familiar_es_pep === 'si' && 'Tiene un familiar PEP',
  d.es_us_person === 'si' && 'Es US Person',
  d.residente_peru === 'no' && `No domiciliado: reside en ${textoValor(CAMPOS.get('pais_residencia'), d.pais_residencia, d)}`,
  tieneOtraResidencia(d) && 'Tiene residencia fiscal en otro país',
  ['extranjero', 'ambos'].includes(d.origen_fondos_lugar) && 'Sus ingresos provienen del extranjero',
  d.tiene_apoderado === 'si' && 'Actúa con apoderado: revisa el poder',
  d.riesgo_laft === 'Alto' && 'Riesgo LA/FT alto',
  d.verificacion_listas !== 'si' && 'Falta verificarlo en listas (OFAC, ONU, PEP)',
  !d.riesgo_laft && 'Falta asignar el nivel de riesgo LA/FT',
].filter(Boolean);

/** Cada fila de una lista (cuentas, nacionalidades, familiares) con el nombre de sus datos. */
const filasDe = (c, d) => d[c.id].map((f) => html`<ul class="lectura__fila">${c.campos.filter((s) => !['note', 'info'].includes(s.type) && visible(s, d, f)).map((s) => [s.label, textoValor(s, f[s.id], d)]).filter(([, t]) => t).map(([r, t]) => html`<li><small>${r}</small>${t}</li>`)}</ul>`);

const lectura = (d) => seccionesDe('cliente').filter((s) => !s.interno && visible(s, d)).map((s) => {
  const filas = s.campos.filter((c) => !['note', 'info'].includes(c.type) && visible(c, d))
    .map((c) => [c, c.type === 'checkbox' ? (d[c.id] ? 'Sí' : 'No') : textoValor(c, d[c.id], d)]).filter(([, t]) => t);
  if (!filas.length) return '';
  const aceptaciones = filas.filter(([c]) => c.type === 'checkbox'); const datos = filas.filter(([c]) => c.type !== 'checkbox');
  return html`<section class="bloque lectura"><h2>${s.titulo}</h2>
    ${datos.length ? html`<dl>${datos.map(([c, t]) => html`<div class="${['repeater', 'checks'].includes(c.type) || t.length > 60 ? 'ancho-total' : ''}"><dt>${c.label}</dt><dd>${c.type === 'repeater' ? filasDe(c, d) : c.type === 'file' ? html`<a class="con-icono" href="/api/archivos/${encodeURIComponent(d[c.id].id)}" download>${icono('download')}${d[c.id].nombre}</a>` : t}</dd></div>`)}</dl>` : ''}
    ${aceptaciones.length ? html`<details class="nota"><summary>${aceptaciones.filter(([, t]) => t === 'Sí').length} de ${aceptaciones.length} aceptaciones marcadas</summary><ul class="lectura__acepta">${aceptaciones.map(([c, t]) => html`<li><b>${t}</b><span>${c.label}</span></li>`)}</ul></details>` : ''}</section>`;
});

export async function vistaExpediente(id) {
  const { ficha, actualizaciones, cuentas, operaciones, con_keynua: conKeynua } = await api.get(`/interno/fichas/${id}`);
  const d = ficha.datos; const revisar = porRevisar(d); const nombre = ficha.nombre_completo || 'Ficha sin nombre';
  const vigentes = operaciones.filter((o) => o.estado === 'vigente');
  const capital = [...new Set(vigentes.map((o) => o.moneda))].sort().map((m) => dinero(vigentes.filter((o) => o.moneda === m).reduce((t, o) => t + o.monto, 0), m)).join(' y ');
  const internos = seccionesDe('cliente').find((s) => s.interno).campos.slice(0, 6);
  const documento = [ficha.tipo_documento, ficha.numero_documento].filter(Boolean).join(' ');
  marco(html`
    ${volver('#/admin/fichas', 'Fichas')}
    <div class="titulo titulo--accion"><div class="persona persona--grande">${iniciales(nombre)}<div><h1>${nombre}</h1><p>${[documento, ficha.folio ? `folio ${ficha.folio}` : 'sin folio', `creada el ${fecha(ficha.created_at)}`].filter(Boolean).join(', ')}</p></div></div>
      <div class="acciones"><button type="button" class="boton boton--linea" data-pdf>${icono('download')}Descargar PDF</button><a class="boton boton--linea" href="#/admin/${ficha.id}/editar">${icono('pencil')}Editar datos</a></div></div>
    ${proceso(ficha.estado, conKeynua)}
    <div class="dos-zonas"><div>${lectura(d)}</div>
    <aside>
      <section class="bloque"><h2>Puntos a revisar</h2>${revisar.length ? html`<ul class="alertas">${revisar.map((t) => html`<li>${icono('circle-alert')}<span>${t}</span></li>`)}</ul>` : html`<p class="vacio">Sin puntos pendientes según sus respuestas, su verificación en listas y su nivel de riesgo.</p>`}</section>
      <section class="bloque"><h2>Contacto</h2><ul class="contacto">
        ${ficha.email ? html`<li>${icono('mail')}<a href="mailto:${ficha.email}">${ficha.email}</a></li>` : ''}${d.celular ? html`<li>${icono('phone')}<a href="tel:${d.celular.replace(/\s/g, '')}">${d.celular}</a></li>` : ''}</ul></section>
      <section class="bloque"><div class="bloque__cab titulo--accion"><h2>Uso interno</h2><a class="enlace" href="#/admin/${ficha.id}/editar/interno">${icono('pencil')}Editar</a></div>
        <dl class="datos datos--columna">${internos.map((c) => html`<div><dt>${c.label}</dt><dd>${textoValor(c, d[c.id], d) || html`<span class="tenue">Sin definir</span>`}</dd></div>`)}</dl></section>
      <section class="bloque"><div class="bloque__cab titulo--accion"><h2>Inversiones</h2><a class="enlace" href="#/admin/operaciones/${ficha.id}">Ver títulos</a></div>
        ${cuentas.length ? html`<dl class="datos datos--columna">${cuentas.map((c) => html`<div><dt>${tipoCuenta(c)}</dt><dd>${c.codigo || 'Código pendiente'}</dd></div>`)}<div><dt>Capital vigente</dt><dd>${capital || 'Sin títulos'}</dd></div></dl>` : html`<p class="vacio">Todavía no tiene inversiones.</p>`}</section>
      <section class="bloque" data-versiones><h2>Versiones de la ficha</h2><p class="vacio">El cliente no ha cambiado sus datos.</p></section>
    </aside></div>`, { titulo: nombre, activo: '/admin/fichas' });
  if (actualizaciones.length) mostrarVersiones(ficha, actualizaciones);
  $('[data-pdf]').onclick = (e) => alPulsar(e.currentTarget, async () => (await pdf()).descargarPDF(d, { id, folio: ficha.folio, interno: true, estado: textoEstado(ficha.estado) }));
  al('pasar', async (estado) => {
    if (estado === 'keynua') {
      const blob = await (await pdf()).pdfBlob(d, { id, folio: ficha.folio, estado: 'Para firma' });
      const pdfBase64 = await new Promise((listo, falla) => { const l = new FileReader(); l.onload = () => listo(l.result.split(',')[1]); l.onerror = falla; l.readAsDataURL(blob); });
      await api.post(`/interno/fichas/${id}/firma`, { pdfBase64 });
      await vistaExpediente(id);
      aviso(`Enviada a firma. Keynua le escribirá a ${ficha.email}`);
      return;
    }
    try { await api.put(`/interno/fichas/${id}`, { datos: d, estado }); } catch (err) {
      if (!err.errores?.length) throw err;
      throw new Error(`Antes hay que completar ${err.errores.length === 1 ? '1 dato' : `${err.errores.length} datos`} en "Editar datos".`);
    }
    await vistaExpediente(id);
    refrescarPendientes();
    aviso(`La ficha pasó a "${textoEstado(estado)}"`);
  });
}

/** Ficha completa para corregir o llenar. `seccion` abre directo en "Uso interno". */
export async function vistaEditarFicha(id, seccion) {
  const { ficha } = id ? await api.get(`/interno/fichas/${id}`) : { ficha: null };
  const nombre = ficha ? ficha.nombre_completo || 'Ficha sin nombre' : 'Nueva ficha';
  marco(html`
    ${ficha ? volver(`#/admin/${id}`, nombre) : volver('#/admin/fichas', 'Fichas')}
    <div class="titulo titulo--accion"><div><h1>${ficha ? 'Editar ficha' : 'Nueva ficha'}</h1><p>${ficha?.folio ? `Folio ${ficha.folio}` : 'Los datos con * son obligatorios, salvo que la guardes como borrador.'}</p></div>
      <label class="campo campo--linea"><span>Estado</span>${selector('ficha-estado', id || '', ESTADOS, ficha?.estado || 'borrador', 'Estado de la ficha')}</label></div>
    <div class="ficha-marco"><form class="ficha-completa" novalidate></form><nav class="indice" aria-label="Secciones de la ficha"></nav></div>
    <div class="barra-acciones"><p class="barra-acciones__estado" role="status"></p><button type="button" class="boton boton--linea" data-pdf>${icono('download')}Descargar PDF</button><button type="button" class="boton" data-guardar>Guardar ficha</button></div>`,
  { titulo: nombre, activo: '/admin/fichas' });
  let alDia = () => {};
  const form = crearFormulario($('.ficha-completa'), { interno: true, onCambio: () => alDia() });
  if (ficha) form.cargar(ficha.datos);
  const refrescarIndice = armarIndice();
  const pendiente = $('.barra-acciones__estado');
  alDia = () => { refrescarIndice(); pendiente.textContent = 'Hay cambios sin guardar'; };
  const estado = $('[data-ficha-estado]');
  estado.onchange = alDia;
  if (seccion === 'interno') document.getElementById('sec-interno')?.scrollIntoView({ behavior: 'instant' });

  $('[data-guardar]').onclick = (e) => alPulsar(e.currentTarget, async () => {
    // Un borrador se puede guardar incompleto; los demás estados exigen la ficha completa
    form.mostrarErrores([]);
    const errores = estado.value === 'borrador' ? [] : form.validar();
    if (errores.length) throw new Error(`Faltan ${errores.length} datos. Complétalos o guarda la ficha como borrador.`);
    const cuerpo = { datos: form.datos, estado: estado.value };
    let r;
    try { r = await (id ? api.put(`/interno/fichas/${id}`, cuerpo) : api.post('/interno/fichas', cuerpo)); } catch (err) { form.mostrarErrores(err.errores || []); throw err; }
    location.hash = `#/admin/${r.id}`;
    aviso('Ficha guardada');
  }, 'Guardando…');
  $('[data-pdf]').onclick = (e) => alPulsar(e.currentTarget, async () => {
    const faltan = validar(form.datos).length;
    if (faltan) aviso(`El PDF sale con ${faltan} datos pendientes`, 'error');
    await (await pdf()).descargarPDF(form.datos, { id, folio: ficha?.folio, interno: true, estado: textoEstado(estado.value) });
  });
}

/** Índice lateral: lleva a cada sección y marca la que se está viendo. Devuelve la función que oculta las que no aplican. */
function armarIndice() {
  const secciones = $$('.ficha-completa > .seccion');
  const nav = $('.indice');
  pintar(nav, html`<h2>Secciones</h2>${secciones.map((s) => html`<button type="button" data-seccion="${s.id}">${$('h2', s).textContent}</button>`)}`);
  const botones = new Map($$('button', nav).map((b) => [b.dataset.seccion, b]));
  const marcar = (id) => botones.forEach((b, k) => { if (k === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  botones.forEach((b, id) => { b.onclick = () => document.getElementById(id).scrollIntoView(); });
  const vista = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) marcar(e.target.id); }), { rootMargin: '-25% 0px -70%' });
  secciones.forEach((s) => vista.observe(s));
  const refrescar = () => secciones.forEach((s) => { botones.get(s.id).hidden = s.hidden; });
  refrescar();
  marcar(secciones[0]?.id);
  return refrescar;
}

/** La ficha original y una versión por cada actualización que confirmó el cliente. */
function mostrarVersiones(ficha, acts) {
  const versiones = [{ n: 1, fecha: ficha.created_at, datos: acts[0].datos_anteriores, detalle: 'Ficha original' },
    ...acts.map((a, i) => ({ n: i + 2, fecha: a.created_at, datos: a.datos_nuevos, act: a, detalle: `Cambió: ${a.cambios.map((c) => c.label).join(', ')}` }))];
  pintar($('[data-versiones]'), html`<h2>Versiones de la ficha</h2><ul class="versiones">${[...versiones].reverse().map((v) => html`<li><p><b>Versión ${v.n}</b>${v.n === versiones.length ? etiqueta(['Vigente', 'ok']) : ''}</p><small>${fechaHora(v.fecha)}</small><small>${v.detalle}</small>
    <span class="acciones"><button type="button" class="enlace" data-version="${v.n}">${icono('download')}Ficha</button>${v.act ? html`<button type="button" class="enlace" data-version-anexo="${v.n}">${icono('download')}Anexo</button>` : ''}</span></li>`)}</ul>`);
  // Los datos de uso interno son los de hoy: el cliente no los cambia
  const ids = seccionesDe('cliente').filter((s) => s.interno).flatMap((s) => s.campos.map((c) => c.id)).filter((k) => k in ficha.datos);
  const internos = Object.fromEntries(ids.map((k) => [k, ficha.datos[k]]));
  const version = (n) => versiones[Number(n) - 1];
  al('version', async (n) => (await pdf()).descargarPDF({ ...version(n).datos, ...internos }, { id: ficha.id, folio: ficha.folio, interno: true, estado: `Versión ${n}, ${fechaHora(version(n).fecha)}`, sufijo: `v${n}` }));
  al('version-anexo', async (n) => (await pdf()).descargarAnexoActualizacion({ ...version(n).act, ficha }, { interno: true }));
}
