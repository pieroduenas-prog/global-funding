import './style.css';
import logoNegativo from './assets/logo-negativo.svg?raw';
import { crearFormulario } from './form.js';
import { nombreCompleto, validar } from './schema.js';
import { MODO_DEMO, enviarFicha, sesionActual, ingresar, salir, listarFichas, obtenerFicha, guardarFicha } from './db.js';
import { COLUMNAS_CRS, COLUMNAS_UBO, filasCRS, filasUBO, descargarCSV } from './reportes.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const BORRADOR = 'gf_ficha_borrador';
const ESTADOS = [
  { value: 'borrador', label: 'Borrador' },
  { value: 'enviada', label: 'Enviada por el cliente' },
  { value: 'revision', label: 'En revisión' },
  { value: 'observada', label: 'Observada' },
  { value: 'aprobada', label: 'Aprobada' },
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
    <div class="bienvenida">
      <h1>Regístrate como cliente</h1>
      <p>Completa tus datos para invertir con Global Funding. Los campos con <span class="req">*</span> son obligatorios. Puedes guardar un borrador en este dispositivo y continuar después.</p>
    </div>
    <form id="ficha" novalidate></form>
    <div class="barra">
      <div class="barra-in">
        <button type="button" class="btn btn-sec" id="b-guardar">Guardar borrador</button>
        <button type="button" class="btn btn-sec" id="b-pdf">Vista previa PDF</button>
        <button type="button" class="btn btn-pri" id="b-enviar">Enviar ficha</button>
      </div>
    </div>`);

  let t;
  const form = crearFormulario($('#ficha'), {
    onCambio: (d) => { clearTimeout(t); t = setTimeout(() => guardarLocal(d), 800); },
  });
  const guardarLocal = (d) => { try { localStorage.setItem(BORRADOR, JSON.stringify(d)); } catch { /* sin almacenamiento */ } };
  try {
    const b = JSON.parse(localStorage.getItem(BORRADOR) || 'null');
    if (b) { form.cargar(b); aviso('Recuperamos tu borrador guardado'); }
  } catch { /* ignorar */ }

  $('#b-guardar').onclick = () => { guardarLocal(form.datos); aviso('Borrador guardado en este dispositivo'); };
  $('#b-pdf').onclick = async (e) => {
    e.target.disabled = true;
    try { await (await pdf()).descargarPDF(form.datos); } catch (err) { aviso(`No se pudo generar el PDF: ${err.message}`, 'error'); }
    e.target.disabled = false;
  };
  $('#b-enviar').onclick = async (e) => {
    const errores = form.validar();
    if (errores.length) { aviso(`Revisa ${errores.length} campo(s) marcados en rojo`, 'error'); return; }
    e.target.disabled = true; e.target.textContent = 'Enviando…';
    try {
      const datos = structuredClone(form.datos);
      const { id } = await enviarFicha(datos);
      try { localStorage.removeItem(BORRADOR); } catch { /* ignorar */ }
      vistaEnviada(datos, id);
    } catch (err) {
      aviso(`No se pudo enviar: ${err.message}`, 'error');
      e.target.disabled = false; e.target.textContent = 'Enviar ficha';
    }
  };
}

function vistaEnviada(datos, id) {
  marco(`
    <div class="tarjeta exito">
      <div class="check" aria-hidden="true">✓</div>
      <h1>¡Gracias, ${escapar(datos.nombres || '')}!</h1>
      <p>Recibimos tu ficha de registro. Folio <strong>${escapar(id.slice(0, 8).toUpperCase())}</strong>.</p>
      <p>Descarga tu ficha en PDF, fírmala y envíala junto con la copia de tu documento de identidad a tu ejecutivo de Global Funding.</p>
      <div class="acciones"><button class="btn btn-pri" id="b-pdf">Descargar ficha en PDF</button>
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
      <button type="button" class="btn btn-pri" id="b-guardar">Guardar</button>
    </div></div>`, { subtitulo: 'Panel interno' });

  const form = crearFormulario($('#ficha'), { interno: true });
  if (registro) form.cargar(registro.datos);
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
      const r = await guardarFicha(id, form.datos, estado);
      aviso('Ficha guardada');
      if (!id) { location.hash = `#/admin/${r.id}`; return; }
      $('#tit').textContent = nombreCompleto(form.datos) || 'Ficha';
    } catch (err) { aviso(`No se pudo guardar: ${err.message}`, 'error'); }
    e.target.disabled = false;
  };
  $('#b-pdf').onclick = async () => {
    const incompletos = validar(form.datos, { interno: false }).length;
    if (incompletos) aviso(`El PDF sale con ${incompletos} campo(s) pendientes`, 'error');
    (await pdf()).descargarPDF(form.datos, { id, interno: true, estado: etqEstado($('#estado').value) });
  };
}

// ---------------- Router ----------------
function router() {
  const ruta = location.hash.replace(/^#/, '') || '/';
  window.scrollTo(0, 0);
  if (ruta.startsWith('/admin')) vistaAdmin(ruta);
  else vistaPublica();
}
window.addEventListener('hashchange', router);
router();
