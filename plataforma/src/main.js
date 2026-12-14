import './style.css';
import logoNegativo from './assets/logo-negativo.svg?raw';
import { crearFormulario } from './form.js';
import { PANTALLAS, ETAPAS } from './flujo.js';
import { TERMINOS, PRIVACIDAD, DECLARACION, DOCUMENTOS, htmlLegal } from './legal.js';
import { nombreCompleto, validar } from './schema.js';
import { MODO_DEMO, enviarFicha, sesionActual, ingresar, salir, listarFichas, obtenerFicha, guardarFicha, enviarAFirma, enlacesArchivos } from './db.js';
import { COLUMNAS_CRS, COLUMNAS_UBO, filasCRS, filasUBO, descargarCSV } from './reportes.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const BORRADOR = 'gf_ficha_borrador';
// Interruptor temporal: en false se puede pasar entre hojas sin completar los obligatorios.
// El envío final sigue validando toda la ficha. Cambiar a true para volver a bloquear cada hoja.
const VALIDAR_POR_HOJA = false;
const ESTADOS = [
  { value: 'borrador', label: 'Borrador' },
  { value: 'enviada', label: 'Enviada por el cliente' },
  { value: 'revision', label: 'En revisión' },
  { value: 'observada', label: 'Observada' },
  { value: 'aprobada', label: 'Aprobada' },
  { value: 'en_firma', label: 'En firma (Keynua)' },
  { value: 'firmada', label: 'Firmada' },
];
const etqEstado = (v) => (ESTADOS.find((e) => e.value === v) || { label: v }).label;
const escapar = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let pdfMod;
const pdf = async () => (pdfMod ||= await import('./pdf.js'));

function aviso(texto, tipo = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.textContent = texto;
  document.body.append(t);
  setTimeout(() => t.classList.add('fuera'), 3200);
  setTimeout(() => t.remove(), 3700);
}

function marco(contenido, { subtitulo = 'Persona natural', acciones = '' } = {}) {
  app.innerHTML = `
    <header class="cabecera">
      <div class="cabecera-in">
        <a href="#/" class="logo" aria-label="Global Funding">${logoNegativo}</a>
        <div class="cabecera-tit">
          <span class="eyebrow">Ficha de registro de cliente</span>
          <span class="sub">${escapar(subtitulo)}</span>
        </div>
        <div class="cabecera-acc">${acciones}</div>
      </div>
    </header>
    ${MODO_DEMO ? '<div class="demo">Modo demostración: falta conectar Supabase, así que los datos se guardan solo en este navegador.</div>' : ''}
    <main class="contenido">${contenido}</main>
    <footer class="pie">Global Funding · Lima, Perú</footer>`;
}

// ---------------- Formulario público ----------------
function vistaPublica() {
  marco(`
    <div class="progreso" aria-live="polite">
      <ol class="etapas" id="p-etapas">${ETAPAS.map((e, i) => `<li data-i="${i}"><button type="button" class="etapa-btn" data-etapa-ir="${i}" title="Ir a ${escapar(e)}"><span class="etapa-barra"><span></span></span><span class="etapa-nombre">${escapar(e)}</span></button></li>`).join('')}</ol>
    </div>
    <form id="ficha" class="flujo" novalidate></form>`);
  document.body.classList.add('modo-flujo');

  let t;
  let form;
  let pintado = null;
  const guardarLocal = (d) => { try { localStorage.setItem(BORRADOR, JSON.stringify({ ...d, _paso: form?.paso || 0 })); } catch { /* sin almacenamiento */ } };
  const irA = (n) => {
    form.irA(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    guardarLocal(form.datos);
    const f = document.querySelector('.pantalla:not([hidden]) input:not([type=checkbox]):not([type=radio]), .pantalla:not([hidden]) select');
    if (f && window.matchMedia('(min-width: 821px)').matches) f.focus({ preventScroll: true });
  };
  const continuar = () => {
    const er = VALIDAR_POR_HOJA ? form.validarPaso() : [];
    if (er.length) { aviso(`Completa ${er.length} campo(s) marcados en rojo`, 'error'); return; }
    irA(form.paso + 1);
  };
  const enviar = async (boton) => {
    const errores = validar(form.datos);
    if (errores.length) {
      const i = form.pasoConError(errores);
      if (i >= 0 && i !== form.paso) form.irA(i);
      form.validarPaso();
      aviso(`Revisa ${errores.length} campo(s) marcados en rojo`, 'error');
      return;
    }
    boton.disabled = true; boton.textContent = 'Enviando…';
    try {
      const datos = structuredClone(form.datos);
      const { id } = await enviarFicha(datos, form.archivos);
      try { localStorage.removeItem(BORRADOR); } catch { /* ignorar */ }
      vistaEnviada(datos, id);
    } catch (err) {
      aviso(`No se pudo enviar: ${err.message}`, 'error');
      boton.disabled = false; boton.textContent = 'Enviar ficha';
    }
  };
  const vistaPrevia = async (boton) => {
    boton.disabled = true;
    try { await (await pdf()).descargarPDF(form.datos); } catch (err) { aviso(`No se pudo generar el PDF: ${err.message}`, 'error'); }
    boton.disabled = false;
  };

  const pintarPaso = ({ paso, total, pantalla: p, el, ultimo }) => {
    // Barra de etapas
    document.querySelectorAll('#p-etapas li').forEach((li) => {
      const i = Number(li.dataset.i);
      li.className = i < p.etapa ? 'hecha' : i === p.etapa ? 'actual' : '';
    });
    const enEtapa = PANTALLAS.filter((x) => x.etapa === p.etapa);
    const pos = enEtapa.indexOf(p);
    const actual = document.querySelector('#p-etapas li.actual .etapa-barra span');
    if (actual) actual.style.width = `${Math.max(8, ((pos + 1) / enEtapa.length) * 100)}%`;

    // Botones de la pantalla actual (solo se repintan al cambiar de pantalla)
    const clave = `${paso}|${ultimo}`;
    if (pintado && pintado.el === el && pintado.clave === clave) return;
    pintado = { el, clave };
    const acc = el.querySelector('[data-acciones]');
    const volver = paso > 0 ? '<button type="button" class="btn btn-sec" data-accion="volver">Volver</button>' : '';
    acc.innerHTML = ultimo
      ? `${volver}<button type="button" class="btn btn-sec" data-accion="pdf">Vista previa PDF</button><button type="button" class="btn btn-pri" data-accion="enviar">Enviar ficha</button>`
      : `${volver}<button type="button" class="btn btn-pri" data-accion="seguir">${escapar(p.boton || 'Continuar')}</button><span class="pista">o presiona <kbd>Enter ↵</kbd></span>`;
    void total;
  };

  form = crearFormulario($('#ficha'), {
    pantallas: PANTALLAS,
    etapas: ETAPAS,
    onPaso: pintarPaso,
    onCambio: (d) => { clearTimeout(t); t = setTimeout(() => guardarLocal(d), 800); },
  });
  try {
    const b = JSON.parse(localStorage.getItem(BORRADOR) || 'null');
    if (b) {
      const { _paso = 0, _alcanzado, ...d } = b;
      pintado = null;
      form.cargar(d); form.irA(_paso);
      if (_paso > 0) aviso('Recuperamos tu avance guardado');
    }
  } catch { /* ignorar */ }

  $('#p-etapas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-etapa-ir]'); if (!b) return;
    const i = form.inicioEtapa(Number(b.dataset.etapaIr));
    if (i >= 0) irA(i);
  });
  $('#ficha').addEventListener('click', (e) => {
    const b = e.target.closest('[data-accion]'); if (!b) return;
    const a = b.dataset.accion;
    if (a === 'volver') irA(form.paso - 1);
    else if (a === 'seguir') continuar();
    else if (a === 'pdf') vistaPrevia(b);
    else if (a === 'enviar') enviar(b);
  });
  $('#ficha').addEventListener('submit', (e) => e.preventDefault());
  $('#ficha').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    const tag = e.target.tagName;
    if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
    e.preventDefault();
    if (form.pantallaActual?.p.final) return; // el envío final siempre es con clic
    continuar();
  });
  // Enter también funciona en pantallas de introducción (sin foco en un campo)
  const teclado = (e) => {
    if (!document.body.contains($('#ficha'))) { document.removeEventListener('keydown', teclado); return; }
    if (e.key !== 'Enter' || e.target !== document.body) return;
    if (form.pantallaActual?.p.final) return;
    e.preventDefault(); continuar();
  };
  document.addEventListener('keydown', teclado);
}

function vistaEnviada(datos, id) {
  document.body.classList.remove('modo-flujo');
  marco(`
    <div class="tarjeta exito">
      <div class="check" aria-hidden="true">✓</div>
      <h1>¡Gracias, ${escapar(datos.nombres || '')}!</h1>
      <p>Recibimos tu ficha de registro. Folio <strong>${escapar(id.slice(0, 8).toUpperCase())}</strong>.</p>
      <p>Revisaremos tus datos y te enviaremos la ficha a <strong>${escapar(datos.email || 'tu correo')}</strong> para que la firmes digitalmente con Keynua. No necesitas imprimir nada.</p><p><strong>Antes de firmar, revisa con atención la ficha y sus anexos que recibirás.</strong> Si encuentras algún error, escríbenos a inversionista@globalfunding.com.pe.</p><p class="muted">Si lo deseas, puedes descargar una copia de tu ficha ahora.</p>
      <div class="acciones"><button class="btn btn-pri" id="b-pdf">Descargar copia en PDF</button>
      <a class="btn btn-sec" href="#/" id="b-nueva">Registrar otra ficha</a></div>
    </div>`);
  $('#b-pdf').onclick = async () => (await pdf()).descargarPDF(datos, { id, estado: 'Enviada' });
  $('#b-nueva').onclick = () => setTimeout(vistaPublica, 0);
}

// ---------------- Panel interno ----------------
async function vistaAdmin(ruta) {
  const usuario = await sesionActual();
  if (!usuario) return vistaLogin();
  const [, , id] = ruta.split('/');
  if (id) return vistaEditor(id === 'nueva' ? null : id);
  return vistaLista(usuario);
}

function vistaLogin() {
  marco(`
    <div class="tarjeta login">
      <h1>Acceso Global Funding</h1>
      <p>Ingresa con tu cuenta de personal autorizado.</p>
      <form id="login" class="grid">
        <div class="campo w12"><label class="label" for="em">Correo</label><input id="em" type="email" autocomplete="username" required></div>
        <div class="campo w12"><label class="label" for="pw">Contraseña</label><input id="pw" type="password" autocomplete="current-password" required></div>
        <div class="w12"><button class="btn btn-pri ancho">Ingresar</button></div>
      </form>
    </div>`, { subtitulo: 'Panel interno' });
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    try { await ingresar($('#em').value, $('#pw').value); router(); } catch (err) { aviso(err.message, 'error'); }
  };
}

async function vistaLista(usuario) {
  marco(`
    <div class="lista-cab">
      <h1>Fichas de clientes</h1>
      <div class="lista-acc">
        <input type="search" id="buscar" placeholder="Buscar por nombre o documento">
        <button class="btn btn-sec" id="x-crs">Exportar CRS</button>
        <button class="btn btn-sec" id="x-ubo">Exportar UBO</button>
        <a class="btn btn-pri" href="#/admin/nueva">Nueva ficha</a>
      </div>
    </div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Documento</th><th>Estado</th><th>Actualizado</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`,
  { subtitulo: 'Panel interno', acciones: `<span class="usuario">${escapar(usuario.email)}</span>${MODO_DEMO ? '' : '<button class="btn btn-link" id="b-salir">Salir</button>'}` });
  const bs = $('#b-salir'); if (bs) bs.onclick = async () => { await salir(); router(); };

  let fichas = [];
  try { fichas = await listarFichas(); } catch (err) { aviso(err.message, 'error'); }
  const pintar = () => {
    const q = $('#buscar').value.trim().toLowerCase();
    const l = fichas.filter((f) => !q || `${f.nombre_completo} ${f.numero_documento}`.toLowerCase().includes(q));
    $('#filas').innerHTML = l.length ? l.map((f) => `
      <tr>
        <td><a href="#/admin/${f.id}">${escapar(f.nombre_completo || '(sin nombre)')}</a><div class="muted">${escapar(f.email || '')}</div></td>
        <td>${escapar([f.tipo_documento, f.numero_documento].filter(Boolean).join(' '))}</td>
        <td><span class="estado e-${escapar(f.estado)}">${escapar(etqEstado(f.estado))}</span></td>
        <td>${new Date(f.updated_at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</td>
        <td class="der"><button class="btn btn-link" data-pdf="${f.id}">PDF</button></td>
      </tr>`).join('') : '<tr><td colspan="5" class="muted">No hay fichas todavía.</td></tr>';
  };
  pintar();
  $('#buscar').oninput = pintar;
  $('#filas').onclick = async (e) => {
    const id = e.target.dataset.pdf; if (!id) return;
    const f = fichas.find((x) => x.id === id);
    (await pdf()).descargarPDF(f.datos, { id, interno: true, estado: etqEstado(f.estado) });
  };
  const hoy = new Date().toISOString().slice(0, 10);
  $('#x-crs').onclick = () => descargarCSV(`Reporte_CRS_${hoy}.csv`, COLUMNAS_CRS, filasCRS(fichas));
  $('#x-ubo').onclick = () => descargarCSV(`Reporte_UBO_${hoy}.csv`, COLUMNAS_UBO, filasUBO(fichas));
}

async function vistaEditor(id) {
  let registro = null;
  if (id) {
    try { registro = await obtenerFicha(id); } catch (err) { aviso(err.message, 'error'); }
    if (!registro) { location.hash = '#/admin'; return; }
  }
  marco(`
    <div class="lista-cab">
      <div><a href="#/admin" class="volver">← Fichas</a><h1 id="tit">${escapar(registro?.nombre_completo || 'Nueva ficha')}</h1></div>
      <div class="lista-acc">
        <label class="estado-sel">Estado <select id="estado">${ESTADOS.map((e) => `<option value="${e.value}">${e.label}</option>`).join('')}</select></label>
      </div>
    </div>
    <form id="ficha" novalidate></form>
    <div class="barra"><div class="barra-in">
      <button type="button" class="btn btn-sec" id="b-pdf">Descargar PDF</button>
      ${id ? '<button type="button" class="btn btn-sec" id="b-firma">Enviar a firma (Keynua)</button>' : ''}
      <button type="button" class="btn btn-pri" id="b-guardar">Guardar</button>
    </div></div>`, { subtitulo: 'Panel interno' });

  const form = crearFormulario($('#ficha'), { interno: true });
  if (registro) form.cargar(await enlacesArchivos(structuredClone(registro.datos)));
  $('#estado').value = registro?.estado || 'borrador';

  $('#b-guardar').onclick = async (e) => {
    const estado = $('#estado').value;
    // Los borradores se pueden guardar incompletos; los demás estados exigen la ficha completa.
    if (estado !== 'borrador') {
      const er = form.validar();
      if (er.length) { aviso(`Faltan ${er.length} campo(s). Guarda como "Borrador" o complétalos.`, 'error'); return; }
    } else form.limpiarErrores();
    e.target.disabled = true;
    try {
      const r = await guardarFicha(id, form.datos, estado, form.archivos);
      aviso('Ficha guardada');
      if (!id) { location.hash = `#/admin/${r.id}`; return; }
      $('#tit').textContent = nombreCompleto(form.datos) || 'Ficha';
    } catch (err) { aviso(`No se pudo guardar: ${err.message}`, 'error'); }
    e.target.disabled = false;
  };
  const bf = $('#b-firma');
  if (bf) bf.onclick = async () => {
    const er = form.validar();
    if (er.length) { aviso(`Completa ${er.length} campo(s) antes de enviar a firma`, 'error'); return; }
    if (MODO_DEMO) { aviso('En modo demostración no se envía a Keynua. Se activa al conectar Supabase y las llaves de Keynua.', 'error'); return; }
    bf.disabled = true; bf.textContent = 'Enviando a Keynua…';
    try {
      await guardarFicha(id, form.datos, $('#estado').value, form.archivos);
      const blob = await (await pdf()).pdfBlob(form.datos, { id, estado: 'Para firma' });
      const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
      await enviarAFirma(id, b64);
      $('#estado').value = 'en_firma';
      aviso(`Enviada a firma. Keynua escribirá a ${form.datos.email}`);
    } catch (err) { aviso(`No se pudo enviar a firma: ${err.message}`, 'error'); }
    bf.disabled = false; bf.textContent = 'Enviar a firma (Keynua)';
  };
  $('#b-pdf').onclick = async () => {
    const incompletos = validar(form.datos, { interno: false }).length;
    if (incompletos) aviso(`El PDF sale con ${incompletos} campo(s) pendientes`, 'error');
    (await pdf()).descargarPDF(form.datos, { id, interno: true, estado: etqEstado($('#estado').value) });
  };
}

// ---------------- Router ----------------
function router() {
  document.body.classList.remove('modo-flujo');
  const ruta = location.hash.replace(/^#/, '') || '/';
  window.scrollTo(0, 0);
  if (ruta.startsWith('/admin')) vistaAdmin(ruta);
  else if (ruta === '/terminos') marco(htmlLegal(TERMINOS), { subtitulo: 'Términos y condiciones' });
  else if (ruta === '/privacidad') marco(htmlLegal(PRIVACIDAD), { subtitulo: 'Política de privacidad' });
  else if (ruta === '/declaracion') marco(htmlLegal(DECLARACION), { subtitulo: 'Declaración de conocimiento' });
  else vistaPublica();
}
// Textos legales en ventana emergente (sin salir de la ficha)
function abrirLegal(clave) {
  const doc = DOCUMENTOS[clave]; if (!doc) return;
  let dlg = document.getElementById('dlg-legal');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'dlg-legal';
    dlg.className = 'dlg-legal';
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-cerrar]')) dlg.close(); });
    document.body.append(dlg);
  }
  dlg.innerHTML = `<div class="dlg-cuerpo">${htmlLegal(doc, { modal: true })}</div>
    <div class="dlg-pie"><button type="button" class="btn btn-pri" data-cerrar>Entendido</button></div>
    <button type="button" class="dlg-x" data-cerrar aria-label="Cerrar">×</button>`;
  dlg.showModal();
  dlg.querySelector('.dlg-cuerpo').scrollTop = 0;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/terminos"], a[href^="#/privacidad"], a[href^="#/declaracion"]');
  if (!a || !a.closest('#ficha, #dlg-legal')) return;
  e.preventDefault();
  abrirLegal(a.getAttribute('href').slice(2));
});
window.addEventListener('hashchange', router);
router();
