// Formularios por pasos: ficha de cliente, actualización de datos e inversiones mancomunadas.
import { api } from '../../comun/api.js';
import { BLOQUEADOS, DE_LA_FIRMA, cambiosCuenta, cambiosFicha, lleno, textoValor } from '../../../compartido/cambios.js';
import { validar } from '../../../compartido/schema.js';
import { confirmarConCodigo } from '../codigo.js';
import { estado } from '../estado.js';
import { AJUSTES, ETAPAS, ETAPAS_CAMBIO_CUENTA, ETAPAS_CUENTA, PANTALLAS, PANTALLAS_CAMBIO_CUENTA, PANTALLAS_CUENTA } from '../flujo.js';
import { crearFormulario } from '../form.js';
import { $, $$, alPulsar, aviso, html, icono, marcoListo, marcoSimple, pdf, pintar } from '../ui.js';
import { resumenCambios } from './cliente.js';

const ESPERA_GUARDADO = 1200;
// Cambia cuando se reordenan las pantallas: un borrador anterior conserva sus datos y empieza desde la primera.
const ORDEN = 2;

/**
 * Muestra un formulario por pasos. `inicial(borrador)` arma los datos de partida y `alEnviar(form)` los envía;
 * si devuelve false, el formulario sigue abierto. El avance se guarda cifrado en el servidor.
 */
async function flujo({ titulo, pantallas, etapas, grupo, borrador: clave, inicial, alEnviar, textoEnviar, salida = '#/', libre = false }) {
  const guardado = (await api.get(`/borradores/${clave}`)).datos;
  const { _paso = 0, _alcanzado = 0, _orden, ...previo } = guardado || {};
  const vigente = _orden === ORDEN;
  let alcanzado = vigente ? _alcanzado : 0;
  let volverARevision = false;

  marcoSimple(html`<div class="flujo">
    <aside class="flujo__lado"><h1>${titulo}</h1>
      <p class="flujo__movil" aria-live="polite"></p>
      <progress class="flujo__avance" max="100" value="0" aria-label="Avance del formulario"></progress>
      <ol>${etapas.map((e, i) => html`<li><button type="button" data-etapa="${i}"><span class="flujo__numero" aria-hidden="true"><b>${i + 1}</b>${icono('check')}</span><span>${e}<small></small></span></button></li>`)}</ol>
      <p class="flujo__guardado" role="status"></p><a href="${salida}">Guardar y salir</a></aside>
    <form class="flujo__form" novalidate></form></div>`, { titulo, clase: 'con-flujo' });
  const contenedor = $('.flujo__form');
  const guardadoTxt = $('.flujo__guardado');

  let reloj; let form; let enviado = false;
  const guardar = async () => {
    clearTimeout(reloj);
    if (enviado) return;
    try { await api.put(`/borradores/${clave}`, { datos: { ...form.datos, _paso: form.paso, _alcanzado: alcanzado, _orden: ORDEN } }); guardadoTxt.textContent = `Guardado a las ${new Date().toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })}`; } catch { guardadoTxt.textContent = 'No pudimos guardar tu avance. Revisa tu conexión.'; }
  };
  const guardarPronto = () => { clearTimeout(reloj); reloj = setTimeout(guardar, ESPERA_GUARDADO); };
  const irA = (n) => { form.irA(n); alcanzado = Math.max(alcanzado, form.paso); guardar(); window.scrollTo(0, 0); $('.pantalla:not([hidden]) h2')?.focus({ preventScroll: true }); };

  const pintarPaso = ({ paso, pantalla, pantallas: todas, datos, el, ultimo }) => {
    const deEtapa = todas.filter((p) => p.etapa === pantalla.etapa);
    const parte = `Parte ${deEtapa.indexOf(pantalla) + 1} de ${deEtapa.length}`;
    $$('[data-etapa]').forEach((b) => {
      const i = Number(b.dataset.etapa); const actual = i === pantalla.etapa;
      b.parentElement.className = i < pantalla.etapa ? 'hecha' : '';
      $('small', b).textContent = actual && deEtapa.length > 1 ? parte : '';
      if (actual) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      // Se puede volver a lo ya visto, pero no saltarse etapas. En demostración y al actualizar datos se navega libremente.
      b.disabled = !estado.demo && !libre && form && form.inicioEtapa(i) > alcanzado;
    });
    $('.flujo__avance').value = Math.round((paso / Math.max(1, todas.length - 1)) * 100);
    $('.flujo__movil').textContent = `Etapa ${pantalla.etapa + 1} de ${etapas.length}: ${etapas[pantalla.etapa]}`;
    if (pantalla.tipo === 'revision') { volverARevision = false; if (form) pintarRevision($('[data-resumen]', el), form, datos, grupo); }
    const tipo = `${paso}|${ultimo}|${volverARevision}`;
    if (el.dataset.acciones === tipo) return;
    el.dataset.acciones = tipo;
    pintar($('.acciones-pantalla', el), volverARevision ? html`<button class="boton">Guardar y volver a la revisión</button>`
      : html`${paso ? html`<button type="button" class="boton boton--linea" data-volver>Volver</button>` : ''}
      ${ultimo && grupo === 'cliente' ? html`<button type="button" class="enlace" data-previa>${icono('eye')}Ver mi ficha en PDF</button>` : ''}${ultimo
        // El envío final es un botón aparte: presionar Enter en un campo no envía la ficha por accidente
        ? html`<button type="button" class="boton" data-enviar>${textoEnviar}</button>` : html`<button class="boton">${pantalla.boton || 'Continuar'}</button>`}`);
  };

  form = crearFormulario(contenedor, { pantallas, ajustes: AJUSTES, grupo, onPaso: pintarPaso, onCambio: guardarPronto });
  form.cargar(inicial(guardado ? previo : null));
  form.irA(vigente ? _paso : 0);
  if (vigente && _paso > 0) guardadoTxt.textContent = 'Retomamos donde te quedaste';

  const enviar = async () => {
    const errores = validar(form.datos, { grupo });
    if (errores.length) { volverARevision = false; mostrarErrores(form, errores); return; }
    clearTimeout(reloj);
    enviado = true; // el envío borra el borrador: no hay que volver a crearlo
    try { enviado = (await alEnviar(form)) !== false; } catch (e) {
      enviado = false;
      if (e.errores?.length) mostrarErrores(form, e.errores); else throw e;
    }
  };
  $('.flujo__lado ol').onclick = (e) => { const b = e.target.closest('[data-etapa]'); const n = b ? form.inicioEtapa(Number(b.dataset.etapa)) : -1; if (n >= 0) { volverARevision = false; irA(n); } };
  contenedor.onclick = (e) => {
    if (e.target.closest('[data-volver]')) irA(form.paso - 1);
    const editar = e.target.closest('[data-editar]');
    if (editar) { volverARevision = true; irA(Number(editar.dataset.editar)); }
    const previa = e.target.closest('[data-previa]');
    const final = e.target.closest('[data-enviar]');
    if (final) alPulsar(final, enviar, 'Enviando…');
    if (previa) alPulsar(previa, async () => (await pdf()).descargarPDF(form.datos));
  };
  contenedor.onsubmit = (e) => {
    e.preventDefault();
    const { p } = form.pantallaActual;
    if (p.final || form.validarPaso().length) return;
    if (p.tipo === 'revision') {
      // Lo que falte en las pantallas anteriores se corrige aquí, no al final
      const previos = new Set(form.pantallas().slice(0, form.paso).flatMap((x) => x.campos.map((c) => c.id)));
      const faltan = validar(form.datos, { grupo }).filter((x) => previos.has(x.ruta.split('.')[0]));
      if (faltan.length) { volverARevision = true; mostrarErrores(form, faltan); return; }
    }
    const revision = volverARevision ? form.pantallas().findIndex((x) => x.p.tipo === 'revision') : -1;
    irA(revision >= 0 ? revision : form.paso + 1);
  };
  return form;
}

/** Todo lo respondido, agrupado como se preguntó, con un botón para corregir cada parte. */
function pintarRevision(caja, form, datos, grupo) {
  const errores = new Set(validar(datos, { grupo }).map((e) => e.ruta.split('.')[0]));
  const partes = form.pantallas().map((x, i) => ({ ...x, i })).slice(0, form.paso).filter((x) => x.campos.some((c) => c.type !== 'checkbox') && x.p.id !== 'correo');
  pintar(caja, html`${partes.map(({ p, campos, i }) => {
    const filas = campos.filter((c) => !['note', 'info', 'checkbox'].includes(c.type)).map((c) => ({ c, texto: textoValor(c, datos[c.id], datos), falta: errores.has(c.id) })).filter((x) => x.texto || x.falta);
    return html`<section class="revision__parte${filas.some((x) => x.falta) ? ' revision__parte--falta' : ''}">
      <div><h3>${p.titulo}</h3><button type="button" class="enlace" data-editar="${i}" aria-label="Editar: ${p.titulo}">${icono('pencil')}Editar</button></div>
      <dl>${filas.map(({ c, texto, falta }) => html`<div><dt>${c.label}</dt><dd>${falta ? html`<span class="revision__falta">${icono('circle-alert')}${texto ? 'Por corregir' : 'Falta completar'}</span>` : texto.split(' | ').map((t) => html`<span>${c.prefijo ? `${c.prefijo} ${t}` : t}</span>`)}</dd></div>`)}</dl></section>`;
  })}`);
}

function mostrarErrores(form, errores) {
  const i = form.pasoConError(errores);
  if (i >= 0) form.irA(i);
  form.mostrarErrores(errores);
  aviso(`Revisa ${errores.length === 1 ? 'el dato marcado' : `los ${errores.length} datos marcados`}`, 'error');
}

// ---- Ficha de cliente ----
// Los textos legales se aceptan al crear el usuario; solo los vuelve a ver quien lo creó antes de ese cambio.
export async function vistaRegistro() {
  const { ficha: previa, acepto_textos: yaAcepto } = await api.get('/ficha');
  if (previa && previa.estado !== 'observada') { location.replace('#/'); return; }
  let contacto = {};
  try { contacto = JSON.parse(sessionStorage.getItem('gf_contacto') || '{}'); } catch { /* sin almacenamiento */ }
  await flujo({
    titulo: 'Ficha de cliente', pantallas: yaAcepto ? PANTALLAS.filter((p) => p.id !== 'correo') : PANTALLAS, etapas: ETAPAS, grupo: 'cliente', borrador: 'ficha', textoEnviar: 'Enviar ficha', salida: '/',
    inicial: (borrador) => ({ ...(borrador || previa?.datos || contacto), email: estado.usuario.email, acepta_privacidad: true, ...(yaAcepto ? { acepta_terminos: true, acepta_declaracion: true } : {}) }),
    alEnviar: async (form) => {
      const datos = structuredClone(form.datos);
      const { id, folio } = await api.post('/ficha', { datos });
      try { sessionStorage.removeItem('gf_contacto'); } catch { /* sin almacenamiento */ }
      marcoListo({
        titulo: 'Recibimos tu ficha',
        parrafos: [html`Tu folio es <b>${folio}</b>. La revisaremos y, una vez aprobada, nuestro equipo te la hará llegar con sus anexos por Keynua para que la firmes digitalmente.`,
          'Una vez firmada, quedarás registrado(a) para invertir. No necesitas imprimir nada; mientras tanto, puedes verla en tu plataforma.',
          'Antes de firmar, revísala con atención. Si encuentras un error, corrígelo desde tu plataforma en "Actualizar datos". Si necesitas apoyo, contacta a tu asesor(a) a cargo.'],
        acciones: html`<a class="boton" href="#/">Ir a mi plataforma</a><button type="button" class="boton boton--linea" data-pdf>Descargar copia</button>`,
      });
      $('[data-pdf]').onclick = (e) => alPulsar(e.currentTarget, async () => (await pdf()).descargarPDF(datos, { id, folio, estado: 'Enviada' }));
    },
  });
  bloquear(['email'], 'Tu ficha queda asociada al correo de tu usuario.');
}

/** Muestra datos que no se cambian desde la plataforma. El servidor los protege igual. */
function bloquear(campos, motivo) {
  const grupos = new Set();
  for (const k of campos) {
    const el = $(`.flujo__form [data-ruta="${k}"]`); if (!el) continue;
    el.classList.add('bloqueado');
    $$('input, select', el).forEach((c) => { if (c.matches('input:not([type=radio], [type=checkbox])')) c.readOnly = true; else c.disabled = true; });
    grupos.add(el.closest('.pantalla'));
  }
  grupos.forEach((g) => ($('.pantalla__sub', g) || $('h2', g)).insertAdjacentHTML('afterend', html`<p class="pantalla__sub pantalla__sub--fijo">${icono('lock')}<span>${motivo}</span></p>`.toString()));
}

// ---- Actualizar mis datos ----
export async function vistaActualizar() {
  const { ficha } = await api.get('/ficha');
  if (!ficha || ficha.estado === 'observada') { location.replace('#/registro'); return; }
  const fijos = BLOQUEADOS.filter((k) => k === 'email' || lleno(ficha.datos[k]));
  await flujo({
    titulo: 'Actualizar mis datos', grupo: 'cliente', borrador: 'actualizacion', textoEnviar: 'Guardar cambios', salida: '#/mis-datos', etapas: ETAPAS, libre: true,
    // Sin las introducciones ni lo que pertenece a la firma original
    pantallas: PANTALLAS.filter((p) => p.tipo !== 'intro' && p.id !== 'correo').map((p) => (p.final ? { ...p, campos: p.campos.filter((c) => ![...DE_LA_FIRMA, 'info_revision'].includes(c)) } : p)),
    inicial: (borrador) => ({ ...ficha.datos, ...borrador, ...Object.fromEntries([...fijos, ...DE_LA_FIRMA].map((k) => [k, ficha.datos[k]])) }),
    alEnviar: async (form) => {
      const cambios = cambiosFicha(ficha.datos, form.datos);
      if (!cambios.length) throw new Error('No cambiaste ningún dato.');
      const r = await confirmarConCodigo({
        titulo: 'Confirma tus datos nuevos', texto: 'Reemplazarán a los anteriores y el cambio quedará como anexo de tu ficha:', detalle: resumenCambios(cambios),
        accion: () => api.post('/ficha/actualizacion', { datos: form.datos }),
      });
      if (!r) return false;
      marcoListo({
        titulo: 'Actualizaste tus datos', parrafos: ['El cambio quedó registrado con tu confirmación, fecha y hora. Nuestro equipo lo revisará y te escribirá si necesita algún sustento.'],
        acciones: html`<a class="boton" href="#/mis-datos">Ver mis datos</a>`,
      });
      return true;
    },
  });
  bloquear(fijos, 'Tu documento, nombre y datos de nacimiento no se cambian desde aquí. Si hay un error en ellos, contacta a tu asesor(a) a cargo.');
}

// ---- Inversión mancomunada: nueva y cambios ----
export async function vistaNuevaMancomunada() {
  const { ficha } = await api.get('/ficha');
  if (!ficha) { location.replace('#/registro'); return; }
  await flujo({
    titulo: 'Inversión mancomunada', pantallas: PANTALLAS_CUENTA, etapas: ETAPAS_CUENTA, grupo: 'cuenta', borrador: 'cuenta', textoEnviar: 'Agregar inversión', salida: '#/titularidad',
    inicial: (borrador) => ({ ...borrador, tipo_titularidad: 'mancomunada' }),
    alEnviar: async (form) => {
      const r = await confirmarConCodigo({
        titulo: 'Confirma la inversión mancomunada', texto: 'Aceptas agregarla y que forme parte de tu ficha de cliente como anexo.', accion: () => api.post('/cuentas', { datos: form.datos }),
      });
      if (!r) return false;
      marcoListo({
        titulo: 'Falta que acepten los cotitulares',
        parrafos: [html`Avisamos a <b>${form.datos.cotitulares.map((c) => c.email).join(', ')}</b>. Cada persona debe entrar con ese correo, tener su ficha de cliente y aceptar con su propio código.`, 'La inversión recibirá su código cuando todos la hayan aceptado.'],
        acciones: html`<a class="boton" href="#/titularidad/${r.id}">Ver la inversión</a>`,
      });
      return true;
    },
  });
}

export async function vistaModificarMancomunada(id) {
  const { cuentas = [], cambios = [] } = await api.get('/plataforma');
  const c = cuentas.find((x) => x.id === id);
  if (!c?.codigo || c.tipo !== 'mancomunada' || cambios.some((x) => x.cuenta_id === id && x.estado === 'pendiente')) { location.replace(c ? `#/titularidad/${id}` : '#/titularidad'); return; }
  await flujo({
    titulo: `Modificar ${c.codigo}`, pantallas: PANTALLAS_CAMBIO_CUENTA, etapas: ETAPAS_CAMBIO_CUENTA, grupo: 'cuenta', borrador: `cambio:${id}`, textoEnviar: 'Proponer cambio', salida: `#/titularidad/${id}`,
    inicial: (borrador) => ({ ...c.datos, ...borrador, tipo_titularidad: 'mancomunada', modificando: true, acepta_anexo: true }),
    alEnviar: async (form) => {
      const lista = cambiosCuenta(c.datos, form.datos);
      if (!lista.length) throw new Error('No cambiaste ningún dato.');
      const r = await confirmarConCodigo({
        titulo: 'Confirma el cambio', texto: 'Se aplicará cuando todos los titulares lo acepten:', detalle: resumenCambios(lista), accion: () => api.post(`/cuentas/${id}/cambios`, { datos: form.datos }),
      });
      if (!r) return false;
      location.hash = `#/titularidad/${id}`;
      aviso('Propusiste el cambio. Los demás titulares lo verán en su plataforma.');
      return true;
    },
  });
}
