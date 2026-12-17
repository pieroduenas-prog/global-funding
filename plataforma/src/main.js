import './style.css';
import logoColor from './assets/logo-color.svg?raw';
import { crearFormulario } from './form.js';
import { PANTALLAS, ETAPAS, PANTALLAS_CUENTA, ETAPAS_CUENTA, PANTALLAS_CAMBIO_CUENTA, ETAPAS_CAMBIO_CUENTA } from './flujo.js';
import { TERMINOS, PRIVACIDAD, DECLARACION, DOCUMENTOS, htmlLegal } from './legal.js';
import { nombreCompleto, validar, seccionesDe, hayCuentaCompartida, CUENTA_COMPARTIDA } from './schema.js';
import {
  MODO_DEMO, enviarFicha, sesionActual, ingresar, salir, listarFichas, obtenerFicha, guardarFicha, enviarAFirma, enlacesArchivos,
  registrarse, verificarRegistro, reenviarCodigoRegistro, recuperarClave, cambiarClave, alCambiarSesion, miFicha, enviarCodigo, verificarCodigo, abrirCuenta, misCuentas,
  misInvitaciones, aceptarCuenta, esStaff, listarCuentas, cambiarEstadoCuenta, entrarComoInvitado, INVITADOS_DEMO,
  actualizarMisDatos, misActualizaciones, listarActualizaciones, cambiarEstadoActualizacion, actualizacionesDeFicha,
  proponerCambioCuenta, eliminarCuentaPendiente, cambiosDeCuentas, listarCambiosCuentas, aceptarCambioCuenta, rechazarCambioCuenta,
  listarOperaciones, misOperaciones, guardarOperacion, eliminarOperacion, codigoPorCorreo, aceptoEnRegistro,
} from './db.js';
import { cambiosFicha, cambiosCuenta, BLOQUEADOS, DE_LA_FIRMA, lleno } from './cambios.js';
import { PLAZOS, plazosPara, PRODUCTOS, TIPOS_INVERSIONISTA, frecuenciasPara, simular, irTxt, AVISO_SIMULACION } from './simulador.js';
import { COLUMNAS_CRS, COLUMNAS_UBO, filasCRS, filasUBO, descargarCSV } from './reportes.js';

const $ = (s, r = document) => r.querySelector(s);
// El panel del equipo vive en su propia dirección (/intranet), separada del registro e ingreso de inversionistas
// (/plataforma). Es la misma aplicación: en /intranet todo lleva al panel interno.
const EN_INTRANET = /\/intranet(\/|$)/.test(location.pathname);
const EN_PLATAFORMA = /\/plataforma(\/|$)/.test(location.pathname);
if (EN_INTRANET) document.title = 'Intranet · Global Funding';
const app = $('#app');
const BORRADOR = 'gf_ficha_borrador';
// Validaciones de campos obligatorios (reactivadas a pedido de Piero, 15/12/2026).
// VALIDAR_POR_HOJA: no deja pasar a la siguiente pantalla sin completar los obligatorios de la actual.
// SIN_RESTRICCIONES: en true permite enviar sin completar los obligatorios (solo para revisar el flujo).
const VALIDAR_POR_HOJA = true;
const SIN_RESTRICCIONES = false;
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

// Código por correo: se lee al iniciar del interruptor en Supabase (tabla "ajustes"). Apagado mientras
// no haya correo propio (SMTP): las confirmaciones se hacen con el botón "Confirmar", sin código.
let CON_CODIGO = true;
const conCodigo = (t) => (CON_CODIGO ? `${t} con código` : t);

// Aceptaciones al crear el usuario, con el texto completo (la ficha ya no las repite).
// La primera casilla cuenta para Términos y Política de Privacidad.
const ACEPTACIONES_REGISTRO = `<div class="w12 acepta-caja">
  <label class="acepta-check"><input type="checkbox" data-acepta><span>He leído y acepto los <a href="#/terminos">Términos y Condiciones</a> y la <a href="#/privacidad">Política de Privacidad y Tratamiento de Datos Personales</a> de Global Funding, que incluye el tratamiento de mis datos de identificación, contacto, económicos y financieros.</span></label>
  <label class="acepta-check"><input type="checkbox" data-acepta><span>Acepto la <a href="#/declaracion">Declaración de conocimiento, interés en productos de Global Funding y autorizaciones para el registro digital</a>.</span></label>
</div>`;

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
        <a href="#/" class="logo" aria-label="Global Funding">${logoColor}</a>
        <div class="cabecera-tit">
          <span class="eyebrow">${EN_INTRANET ? 'Intranet Global Funding' : 'Plataforma del inversionista'}</span>
          <span class="sub">${escapar(subtitulo)}</span>
        </div>
        <div class="cabecera-acc">${acciones}</div>
      </div>
    </header>
    <main class="contenido">${contenido}</main>
    <footer class="pie"><a href="../">Global Funding</a> · Lima, Perú</footer>`;
}

// ---------------- Formularios paso a paso (ficha de cliente y apertura de cuenta) ----------------
// opts: { pantallas, etapas, grupo, claveBorrador, inicial(form, borrador), alEnviar(form, boton), textoEnviar, subtitulo, acciones }
function vistaFlujo(opts) {
  const { pantallas, etapas, grupo = 'cliente', claveBorrador, textoEnviar = 'Enviar ficha', subtitulo, acciones = '' } = opts;
  marco(`
    <div class="progreso" aria-live="polite">
      <ol class="etapas" id="p-etapas">${etapas.map((e, i) => `<li data-i="${i}"><button type="button" class="etapa-btn" data-etapa-ir="${i}" title="Ir a ${escapar(e)}"><span class="etapa-barra"><span></span></span><span class="etapa-nombre">${escapar(e)}</span></button></li>`).join('')}</ol>
    </div>
    <form id="ficha" class="flujo" novalidate></form>`, { subtitulo, acciones });
  document.body.classList.add('modo-flujo');
  enlazarSalir();

  let t;
  let form;
  let pintado = null;
  const guardarLocal = (d) => { try { localStorage.setItem(claveBorrador, JSON.stringify({ ...d, _paso: form?.paso || 0 })); } catch { /* sin almacenamiento */ } };
  const irA = (n) => {
    form.irA(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    guardarLocal(form.datos);
    const f = document.querySelector('.pantalla:not([hidden]) input:not([type=checkbox]):not([type=radio]):not([readonly]), .pantalla:not([hidden]) select');
    if (f && window.matchMedia('(min-width: 821px)').matches) f.focus({ preventScroll: true });
  };
  const continuar = () => {
    const er = VALIDAR_POR_HOJA ? form.validarPaso() : [];
    if (er.length) { aviso(`Completa ${er.length} campo(s) marcados en rojo`, 'error'); return; }
    irA(form.paso + 1);
  };
  const enviar = async (boton) => {
    // Siempre (aunque las validaciones estén apagadas): una cuenta compartida no va en la inversión individual.
    if (grupo === 'cliente' && hayCuentaCompartida(form.datos)) {
      const i = form.pasoConError([{ ruta: 'cuentas_bancarias' }]);
      if (i >= 0 && i !== form.paso) form.irA(i);
      aviso(`${CUENTA_COMPARTIDA}.`, 'error');
      return;
    }
    const errores = SIN_RESTRICCIONES ? [] : validar(form.datos, { grupo });
    if (errores.length) {
      const i = form.pasoConError(errores);
      if (i >= 0 && i !== form.paso) form.irA(i);
      form.validarPaso();
      aviso(`Revisa ${errores.length} campo(s) marcados en rojo`, 'error');
      return;
    }
    boton.disabled = true; boton.textContent = 'Enviando…';
    try {
      const ok = await opts.alEnviar(form, boton);
      if (ok !== false) { try { localStorage.removeItem(claveBorrador); } catch { /* ignorar */ } }
    } catch (err) {
      aviso(`No se pudo enviar: ${err.message}`, 'error');
    }
    if (document.body.contains(boton)) { boton.disabled = false; boton.textContent = textoEnviar; }
  };
  const vistaPrevia = async (boton) => {
    boton.disabled = true;
    try { await (await pdf()).descargarPDF(form.datos); } catch (err) { aviso(`No se pudo generar el PDF: ${err.message}`, 'error'); }
    boton.disabled = false;
  };

  let etapaMax = 0; // etapa más avanzada a la que llegó (para mostrar su avance si vuelve a revisar)
  const pintarPaso = ({ paso, pantalla: p, el, ultimo }) => {
    etapaMax = Math.max(etapaMax, p.etapa);
    document.querySelectorAll('#p-etapas li').forEach((li) => {
      const i = Number(li.dataset.i);
      li.className = i < p.etapa ? 'hecha' : i === p.etapa ? 'actual' : i <= etapaMax ? 'visitada' : '';
      if (i !== p.etapa) li.querySelector('.etapa-barra span').style.width = '';
    });
    const enEtapa = pantallas.filter((x) => x.etapa === p.etapa);
    const pos = enEtapa.indexOf(p);
    const actual = document.querySelector('#p-etapas li.actual .etapa-barra span');
    if (actual) actual.style.width = `${Math.max(8, ((pos + 1) / enEtapa.length) * 100)}%`;

    const clave = `${paso}|${ultimo}`;
    if (pintado && pintado.el === el && pintado.clave === clave) return;
    pintado = { el, clave };
    const acc = el.querySelector('[data-acciones]');
    const volver = paso > 0 ? '<button type="button" class="btn btn-sec" data-accion="volver">Volver</button>' : '';
    const previa = grupo === 'cliente' ? '<button type="button" class="btn btn-sec" data-accion="pdf">Vista previa PDF</button>' : '';
    acc.innerHTML = ultimo
      ? `${volver}${previa}<button type="button" class="btn btn-pri" data-accion="enviar">${escapar(textoEnviar)}</button>`
      : `${volver}<button type="button" class="btn btn-pri" data-accion="seguir">${escapar(p.boton || 'Continuar')}</button><span class="pista">o presiona <kbd>Enter ↵</kbd></span>`;
  };

  form = crearFormulario($('#ficha'), {
    pantallas, etapas, grupo,
    onPaso: pintarPaso,
    onCambio: (d) => { clearTimeout(t); t = setTimeout(() => guardarLocal(d), 800); },
  });
  let borrador = null;
  try { borrador = JSON.parse(localStorage.getItem(claveBorrador) || 'null'); } catch { /* ignorar */ }
  const { _paso = 0, _alcanzado, ...d } = borrador || {};
  pintado = null;
  form.cargar(opts.inicial ? opts.inicial(borrador ? d : null) : d);
  form.irA(_paso);
  if (_paso > 0) aviso('Recuperamos tu avance guardado');

  $('#p-etapas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-etapa-ir]'); if (!b) return;
    const e2 = Number(b.dataset.etapaIr);
    // Se puede volver a cualquier etapa ya alcanzada; para avanzar hay que completar la actual.
    if (VALIDAR_POR_HOJA && e2 > etapaMax) { aviso('Completa esta etapa con el botón Continuar para avanzar', 'error'); return; }
    const i = form.inicioEtapa(e2);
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
  const teclado = (e) => {
    if (!document.body.contains($('#ficha'))) { document.removeEventListener('keydown', teclado); return; }
    if (e.key !== 'Enter' || e.target !== document.body) return;
    if (form.pantallaActual?.p.final) return;
    e.preventDefault(); continuar();
  };
  document.addEventListener('keydown', teclado);
  return form;
}

const accionesUsuario = (u) => `<span class="usuario">${escapar(u.email)}</span><button class="btn btn-link" id="b-salir">Salir</button>`;
function enlazarSalir() {
  const b = $('#b-salir');
  if (b) b.onclick = async () => { await salir(); location.hash = '#/'; router(); };
}

// ---------------- Acceso: crear cuenta / ingresar ----------------
function vistaAcceso(modo = 'crear') {
  let correoPrevio = '';
  try { correoPrevio = JSON.parse(localStorage.getItem(BORRADOR) || '{}').email || ''; } catch { /* ignorar */ }
  const crear = modo === 'crear';
  marco(`
    <div class="acceso">
      <div class="acceso-texto">
        <span class="eyebrow">Plataforma del inversionista</span>
        <h1>${crear ? 'Regístrate como cliente en Global Funding' : 'Inicia sesión en tu plataforma'}</h1>
        <ul class="acceso-pasos${crear ? '' : ' sin-num'}">${crear ? `
          <li><strong>1.</strong> Crea tu usuario con tu correo y una contraseña${CON_CODIGO ? ', y confírmalo con el código que te enviaremos' : ''}.</li>
          <li><strong>2.</strong> Llena tu ficha de cliente. Una vez revisada y aprobada, te la haremos llegar por Keynua para que la firmes digitalmente. Una vez firmada, quedarás registrado(a) para invertir de forma individual.</li>
          <li><strong>3.</strong> Si quieres invertir con otras personas, agrega una inversión mancomunada desde tu plataforma.</li>` : `
          <li><strong>✓</strong> Sigue el estado de tu ficha y de tus inversiones.</li>
          <li><strong>✓</strong> Actualiza tus datos cuando cambien.</li>`}
        </ul>
      </div>
      <div class="tarjeta acceso-form">
        <h2 class="acceso-titulo">${crear ? 'Crea tu usuario' : 'Inicia sesión'}</h2>
        <form id="f-acceso" class="grid" novalidate>
          <div class="campo w12"><label class="label" for="em">Correo electrónico</label><input id="em" type="email" autocomplete="email" required value="${escapar(correoPrevio)}"></div>
          <div class="campo w12"><label class="label" for="pw">Contraseña</label><input id="pw" type="password" autocomplete="${crear ? 'new-password' : 'current-password'}" required minlength="8">${crear ? '<div class="help">Mínimo 8 caracteres.</div>' : ''}</div>
          ${crear ? '<div class="campo w12"><label class="label" for="pw2">Repite tu contraseña</label><input id="pw2" type="password" autocomplete="new-password" required></div>' : ''}
          ${crear ? ACEPTACIONES_REGISTRO : ''}
          <div class="w12"><button class="btn btn-pri ancho" id="b-acceso">${crear ? 'Crear usuario y continuar' : 'Ingresar'}</button></div>
          ${crear ? '' : '<div class="w12 centro"><button type="button" class="btn btn-link" id="b-olvide">¿Olvidaste tu contraseña?</button></div>'}
        </form>
        <div id="acceso-msg"></div>
        <p class="acceso-otro">${crear ? '¿Ya tienes usuario? <a href="#/ingresar">Inicia sesión</a>' : '¿Aún no eres cliente? <a href="#/registrate">Regístrate</a>'}</p>
        ${MODO_DEMO && !crear ? `<div class="invitado">
          <button type="button" class="btn btn-sec ancho" data-invitado="0">Entrar sin registrarme</button>
          <p class="muted">Entrarás como <strong>${escapar(INVITADOS_DEMO[0].nombre)}</strong>, un cliente de ejemplo con su ficha ya enviada y una inversión mancomunada con ${escapar(INVITADOS_DEMO[1].nombre)}, ya aceptada por ambos. Para aceptar un cambio que propongas en ella, <button type="button" class="btn btn-link en-linea" data-invitado="1">entra como él</button>.</p>
        </div>` : ''}
      </div>
    </div>`, { subtitulo: crear ? 'Registro de clientes' : 'Iniciar sesión' });
  document.body.classList.add('modo-flujo', 'modo-acceso');
  $('#f-acceso').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#em').value.trim().toLowerCase(); const pw = $('#pw').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return aviso('Ingresa un correo válido', 'error');
    if (pw.length < 8) return aviso('La contraseña debe tener al menos 8 caracteres', 'error');
    if (crear && pw !== $('#pw2').value) return aviso('Las contraseñas no coinciden', 'error');
    if (crear && [...document.querySelectorAll('[data-acepta]')].some((x) => !x.checked)) return aviso('Para crear tu usuario, marca las dos casillas de aceptación', 'error');
    const b = $('#b-acceso'); b.disabled = true;
    try {
      if (crear) {
        const r = await registrarse(email, pw);
        if (r.codigo) { pasoCodigoRegistro(email, r.demo); return; }
      } else await ingresar(email, pw);
      location.hash = '#/'; router();
    } catch (err) { aviso(err.message, 'error'); }
    b.disabled = false;
  };
  document.querySelectorAll('[data-invitado]').forEach((b) => {
    b.onclick = async () => { try { await entrarComoInvitado(Number(b.dataset.invitado)); location.hash = '#/'; router(); } catch (err) { aviso(err.message, 'error'); } };
  });
  const bo = $('#b-olvide');
  if (bo) bo.onclick = async () => {
    const email = $('#em').value.trim().toLowerCase();
    if (!email) return aviso('Escribe tu correo primero', 'error');
    try { await recuperarClave(email); aviso(`Te enviamos un enlace a ${email} para crear una nueva contraseña`); } catch (err) { aviso(err.message, 'error'); }
  };
}

// Segundo paso del registro: confirmar el correo con el código de 6 dígitos.
function pasoCodigoRegistro(email, codigoDemo) {
  $('#f-acceso').style.display = 'none';
  $('.acceso-titulo').textContent = 'Confirma tu correo';
  const otro = $('.acceso-otro'); if (otro) otro.hidden = true;
  const demoTxt = (c) => (c ? ` <span class="demo-codigo">Modo demostración: tu código es ${c}</span>` : '');
  $('#acceso-msg').innerHTML = `
    <form id="f-codigo" class="grid" novalidate>
      <p class="w12 cod-texto">Te enviamos un código de 6 dígitos a <strong>${escapar(email)}</strong>. Ingrésalo para confirmar tu correo y continuar con tu ficha.<span id="cod-demo">${demoTxt(codigoDemo)}</span></p>
      <div class="campo w12"><label class="label" for="cod-reg">Código</label><input id="cod-reg" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></div>
      <div class="w12"><button class="btn btn-pri ancho" id="b-cod-reg">Confirmar y continuar</button></div>
      <div class="w12 centro acc-codigo"><button type="button" class="btn btn-link" id="b-reenviar">Reenviar código</button><button type="button" class="btn btn-link" id="b-cambiar">Usar otro correo</button></div>
    </form>`;
  $('#cod-reg').focus();
  $('#f-codigo').onsubmit = async (e) => {
    e.preventDefault();
    const c = $('#cod-reg').value.replace(/\D/g, '');
    if (c.length !== 6) return aviso('Ingresa los 6 dígitos', 'error');
    const b = $('#b-cod-reg'); b.disabled = true;
    try { await verificarRegistro(email, c); location.hash = '#/'; router(); } catch (err) { aviso(err.message, 'error'); b.disabled = false; }
  };
  $('#b-reenviar').onclick = async () => {
    try { const r = await reenviarCodigoRegistro(email); $('#cod-demo').innerHTML = demoTxt(r.demo); aviso(`Te enviamos un nuevo código a ${email}`); } catch (err) { aviso(err.message, 'error'); }
  };
  $('#b-cambiar').onclick = () => vistaAcceso('crear');
}

function vistaNuevaClave() {
  marco(`<div class="tarjeta login"><h1>Crea una nueva contraseña</h1>
    <form id="f-clave" class="grid"><div class="campo w12"><label class="label" for="pw">Nueva contraseña</label><input id="pw" type="password" autocomplete="new-password" minlength="8" required></div>
    <div class="w12"><button class="btn btn-pri ancho">Guardar contraseña</button></div></form></div>`, { subtitulo: 'Nueva contraseña' });
  $('#f-clave').onsubmit = async (e) => {
    e.preventDefault();
    if ($('#pw').value.length < 8) return aviso('Mínimo 8 caracteres', 'error');
    try { await cambiarClave($('#pw').value); aviso('Contraseña actualizada'); location.hash = '#/'; } catch (err) { aviso(err.message, 'error'); }
  };
}

// ---------------- Ficha de cliente (una sola vez) ----------------
async function vistaRegistro() {
  const u = await sesionActual();
  if (!u) { location.hash = '#/registrate'; return; }
  const previa = await miFicha().catch(() => null);
  if (previa && previa.estado !== 'observada') { location.hash = '#/'; return; }
  // Si aceptó Términos, Política y Declaración al crear su usuario, la ficha no las vuelve a pedir
  // (se copian como aceptadas). Usuarios creados antes siguen viendo esa primera pantalla.
  const yaAcepto = aceptoEnRegistro(u);
  const aceptaciones = yaAcepto ? { acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true } : {};
  vistaFlujo({
    pantallas: yaAcepto ? PANTALLAS.filter((p) => p.id !== 'correo') : PANTALLAS, etapas: ETAPAS, grupo: 'cliente',
    claveBorrador: BORRADOR, subtitulo: 'Ficha de cliente · Persona natural', acciones: accionesUsuario(u),
    inicial: (borrador) => ({ ...(borrador || previa?.datos || {}), ...aceptaciones, email: u.email }),
    alEnviar: async (form) => {
      const datos = structuredClone(form.datos);
      const { id, folio } = await enviarFicha(datos, form.archivos);
      vistaEnviada(datos, id, folio);
    },
  });
  // El correo es el de su usuario: no se edita aquí.
  const em = document.querySelector('#ficha [data-ruta="email"] input');
  if (em) { em.readOnly = true; em.title = 'Es el correo de tu usuario'; }
}

function vistaEnviada(datos, id, folio) {
  document.body.classList.remove('modo-flujo'); document.body.classList.add('modo-plataforma');
  marco(`
    <div class="tarjeta exito">
      <div class="check" aria-hidden="true">✓</div>
      <h1>¡Gracias, ${escapar(datos.nombres || '')}!</h1>
      <p>Recibimos tu ficha de cliente${folio ? `, folio <strong>${escapar(folio)}</strong>` : ''}. La revisaremos y, una vez aprobada, el equipo de Global Funding te hará llegar tu ficha con sus anexos por Keynua para que la firmes digitalmente.</p>
      <p>Una vez firmada, quedarás registrado(a) para invertir. No necesitas imprimir nada y, mientras tanto, puedes verla en tu plataforma.</p>
      <p><strong>Antes de firmar, revisa con atención la ficha y sus anexos.</strong></p>
      <p>Si encuentras algún error, puedes corregirlo directamente desde tu plataforma, en "Actualizar mis datos". Si necesitas apoyo, contacta a tu asesor(a) a cargo.</p>
      <div class="acciones"><a class="btn btn-pri" href="#/">Ir a mi plataforma</a><button class="btn btn-sec" id="b-pdf">Descargar copia en PDF</button></div>
    </div>`, { subtitulo: 'Ficha de cliente' });
  $('#b-pdf').onclick = async () => (await pdf()).descargarPDF(datos, { id, folio, estado: 'Enviada' });
}

// ---------------- Plataforma del inversionista ----------------
const ESTADO_FICHA_CLIENTE = {
  enviada: ['Recibida, en revisión', 'info'], revision: ['En revisión', 'info'], observada: ['Observada: revisa y corrige', 'alerta'],
  aprobada: ['Aprobada, pronto te llegará para firmar', 'info'], en_firma: ['Enviada a firma por Keynua', 'alerta'], firmada: ['Firmada', 'ok'],
};
const ESTADOS_CUENTA = {
  pendiente_cotitulares: ['Pendiente de cotitulares', 'alerta'], por_revisar: ['En revisión', 'info'], activa: ['Activa', 'ok'],
  observada: ['Observada', 'alerta'],
};
const FORMA = { Y: 'conjunta (Y)', O: 'indistinta (O)' };
const tipoCuenta = (c) => (c.tipo === 'mancomunada' ? `Mancomunada ${FORMA[c.forma] || ''}` : 'Individual');
// Código de la modalidad: GF01000001 (folio de la ficha) o GF02000001 (cuando todos los cotitulares aceptan).
const codigoInv = (c) => c?.codigo || 'código pendiente';
const fechaCorta = (v) => new Date(v).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const pctTxt = (v) => (v === '' || v == null ? '' : `${Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 })} %`);

// Datos comunes de la plataforma del cliente.
async function datosPlataforma(subtitulo) {
  const u = await sesionActual();
  if (!u) return null;
  let ficha = null;
  try { ficha = await miFicha(); } catch (err) { aviso(err.message, 'error'); }
  if (!ficha) { location.hash = '#/registro'; return null; }
  marco('<div class="plataforma"><p class="muted">Cargando…</p></div>', { subtitulo, acciones: accionesUsuario(u) });
  document.body.classList.add('modo-plataforma');
  enlazarSalir();
  const [cuentas, invitaciones, acts, cambios] = await Promise.all([misCuentas().catch(() => []), misInvitaciones().catch(() => []), misActualizaciones().catch(() => []), cambiosDeCuentas().catch(() => [])]);
  return { u, ficha, cuentas, invitaciones, acts, cambios };
}

// Aceptar una invitación de cotitular con el código del correo.
async function aceptarInvitacion(cuentaId, alTerminar) {
  const ok = await pedirCodigo({
    titulo: CON_CODIGO ? 'Acepta la inversión con tu código' : 'Acepta la inversión',
    texto: 'Al confirmar, aceptas ser cotitular de esta inversión y que se agregue como anexo a tu ficha de cliente.',
    accion: () => aceptarCuenta(cuentaId),
  });
  if (ok) { aviso('Aceptaste la inversión'); alTerminar(); }
}

const tarjetaInvitacion = (i) => `
  <section class="pl-card pl-invitacion">
    <div><span class="eyebrow">Invitación</span>
    <h2>${escapar(i.abierta_por || 'Otro cliente')} te agregó como cotitular</h2>
    <p>${escapar(tipoCuenta(i))}${i.porcentaje != null ? ` · tu participación: ${pctTxt(i.porcentaje)}` : ''}. Para que la inversión quede activa, confirma tu participación${CON_CODIGO ? ' con un código que te enviaremos a tu correo' : ' aquí'}.</p></div>
    <button class="btn btn-pri" data-aceptar="${escapar(i.cuenta_id)}">${conCodigo('Aceptar')}</button>
  </section>`;

const listaTitulares = (c) => `<ul class="pl-titulares">${c.titulares.map((x) => `<li><span class="${x.aceptado_at ? 'ok' : 'pend'}">${x.aceptado_at ? '✓' : '…'}</span> ${escapar(x.nombre || x.email || '')}${c.tipo === 'mancomunada' && x.porcentaje != null ? ` <span class="muted">${pctTxt(x.porcentaje)}</span>` : ''}${x.aceptado_at ? '' : ' <span class="muted">· falta aceptar</span>'}</li>`).join('')}</ul>`;

async function vistaInicio(ruta) {
  const u = await sesionActual();
  if (!u) return vistaAcceso(['/registrate', '/crear-cuenta'].includes(ruta) ? 'crear' : 'ingresar');
  const p = await datosPlataforma('Inicio');
  if (!p) return;
  const { ficha, cuentas, invitaciones, cambios, u: yo } = p;
  const porAceptar = (c) => cambios.some((x) => x.cuenta_id === c.id && x.estado === 'pendiente' && !(x.aceptaciones || []).some((a) => a.user_id === yo.id));
  const [etq, tono] = ESTADO_FICHA_CLIENTE[ficha.estado] || [ficha.estado, 'info'];
  const nombre = ficha.datos?.nombres || '';
  const mancomunadas = cuentas.filter((c) => c.tipo === 'mancomunada');
  $('.plataforma').innerHTML = `
    <section class="pl-hero">
      <div><span class="eyebrow">Tu plataforma</span><h1>Hola${nombre ? `, ${escapar(nombre)}` : ''}</h1>
      <p>Elige un tipo de inversión para ver tus datos y tus inversiones.</p></div>
      <a class="btn btn-claro" href="#/cuentas/nueva">+ Inversión mancomunada</a>
    </section>
    ${invitaciones.map(tarjetaInvitacion).join('')}
    <h2 class="pl-titulo">Tipos de inversión</h2>
    <div class="pl-cuentas pl-tipos">
      <a class="pl-card pl-cuenta pl-tipo pl-tipo-ind" href="#/inversion/individual">
        <div class="pl-cuenta-cab"><div><span class="eyebrow">Inversión individual</span><h3>${escapar(ficha.nombre_completo || 'Tu ficha')}</h3></div><span class="pill p-${tono}">${escapar(etq)}</span></div>
        <p class="muted">${escapar([ficha.tipo_documento, ficha.numero_documento].filter(Boolean).join(' '))}</p>
        <p>Tus inversiones individuales, tu ficha de cliente para descargar y la opción de actualizar tus datos.</p>
        <span class="pl-ver">${ficha.estado === 'observada' ? 'Corregir mi ficha' : 'Ver inversiones y ficha'} →</span>
      </a>
      ${mancomunadas.map((c) => {
        const [e, t] = ESTADOS_CUENTA[c.estado] || [c.estado, 'info'];
        return `<a class="pl-card pl-cuenta pl-tipo" href="#/inversion/${escapar(c.id)}">
          <div class="pl-cuenta-cab"><div><span class="eyebrow">Inversión mancomunada</span><h3>${escapar(tipoCuenta(c))}</h3></div><span class="pill p-${t}">${escapar(e)}</span></div>
          ${listaTitulares(c)}
          ${porAceptar(c) ? '<p class="pl-aviso-cambio">Hay un cambio de datos esperando tu aceptación</p>' : ''}
          <span class="pl-ver">Ver datos e inversiones →</span>
        </a>`;
      }).join('')}
      <a class="pl-card pl-nueva" href="#/cuentas/nueva"><span>+</span>Agregar inversión mancomunada<small>Con otra u otras personas, con o sin apoderado</small></a>
    </div>`;
  $('.plataforma').onclick = (e) => {
    const ac = e.target.closest('[data-aceptar]');
    if (ac) aceptarInvitacion(ac.dataset.aceptar, () => vistaInicio('/'));
  };
}

// Resumen breve de la mancomunada (el detalle completo está en el anexo PDF).
const MONEDAS_TXT = { PEN: 'Soles', USD: 'Dólares' };
const resumenMancomunada = (c) => {
  const d = c.datos || {};
  return [
    `Agregada el ${fechaCorta(c.created_at)}`,
    (d.moneda_inversion || []).length ? `Moneda: ${d.moneda_inversion.map((m) => MONEDAS_TXT[m] || m).join(' y ')}` : '',
    d.tiene_apoderado === 'si' ? `Apoderado: ${d.apoderado_nombre || 'sí'}` : 'Sin apoderado',
  ].filter(Boolean).join(' · ');
};

// Operaciones (títulos valor) de una modalidad
const INSTRUMENTOS = { cuotas_participacion: 'Cuotas de participación', papeles_comerciales: 'Papeles comerciales', bonos_corporativos: 'Bonos corporativos' };
const PERIODICIDAD = { mensual: 'Mensual', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual', al_vencimiento: 'Al vencimiento' };
const ESTADOS_OPE = { vigente: 'Vigente', pagada: 'Pagada' };
const SIMBOLO = { PEN: 'S/', USD: 'US$' };
const fechaISO = (v) => (v ? v.split('-').reverse().join('/') : '—'); // 'AAAA-MM-DD' sin pasar por zona horaria
const montoTxt = (moneda, v) => `${SIMBOLO[moneda] || moneda} ${Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const totalesVigentes = (lista) => Object.entries(lista.filter((o) => o.estado === 'vigente').reduce((t, o) => ({ ...t, [o.moneda]: (t[o.moneda] || 0) + Number(o.monto) }), {}))
  .map(([m, v]) => montoTxt(m, v)).join(' · ');

// "Mis inversiones": los títulos valor que el equipo vinculó a esta modalidad (solo lectura).
const misInversiones = (tipo, lista) => `<section class="pl-card pl-inv-lista pl-ops">
  <div class="pl-ops-cab"><div><span class="eyebrow">Mis inversiones ${tipo}</span><h2>${lista.length ? `${lista.length} ${lista.length === 1 ? 'inversión' : 'inversiones'}` : 'Aún no tienes inversiones'}</h2></div>
  ${totalesVigentes(lista) ? `<p class="pl-ops-total">Vigente<strong>${totalesVigentes(lista)}</strong></p>` : ''}</div>
  ${lista.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Instrumento</th><th class="der">Monto</th><th>Tasa anual</th><th>Emisión</th><th>Vencimiento</th><th>Estado</th></tr></thead><tbody>
    ${lista.map((o) => `<tr><td><strong>${escapar(INSTRUMENTOS[o.instrumento] || o.instrumento)}</strong><div class="muted">${escapar([o.fondo, o.serie].filter(Boolean).join(' · '))}</div></td>
      <td class="der">${montoTxt(o.moneda, o.monto)}${o.numero_valores ? `<div class="muted">${o.numero_valores.toLocaleString('es-PE')} valores</div>` : ''}</td>
      <td>${o.tasa_anual == null ? '—' : `${Number(o.tasa_anual).toLocaleString('es-PE', { maximumFractionDigits: 4 })} %`}${o.periodicidad_pago ? `<div class="muted">Pago ${escapar((PERIODICIDAD[o.periodicidad_pago] || '').toLowerCase())}</div>` : ''}</td>
      <td>${fechaISO(o.fecha_emision)}</td><td>${fechaISO(o.fecha_vencimiento)}</td>
      <td><span class="estado e-${o.estado === 'vigente' ? 'aprobada' : 'pagada'}">${ESTADOS_OPE[o.estado] || o.estado}</span></td></tr>`).join('')}
  </tbody></table></div>` : `<p class="muted">Cuando Global Funding registre tus inversiones ${tipo}, aquí verás cada una con su monto, plazo y estado.</p>`}
</section>`;

// Detalle de un tipo de inversión: la individual (ficha completa) o una mancomunada.
async function vistaInversion(id) {
  const p = await datosPlataforma(id === 'individual' ? 'Inversión individual' : 'Inversión mancomunada');
  if (!p) return;
  const { ficha, cuentas, invitaciones, acts, cambios, u } = p;
  const ops = await misOperaciones().catch(() => []);
  const volver = '<a class="pl-volver" href="#/">← Tipos de inversión</a>';
  if (id === 'individual') {
    if (ficha.estado === 'observada') { location.hash = '#/registro'; return; }
    const [etq, tono] = ESTADO_FICHA_CLIENTE[ficha.estado] || [ficha.estado, 'info'];
    const ind = cuentas.find((c) => c.inicial) || null;
    $('.plataforma').innerHTML = `${volver}
      <section class="pl-card pl-det-cab">
        <div><span class="eyebrow">Inversión individual${ind?.codigo ? ` · ${escapar(ind.codigo)}` : ''}</span>
        <h2>${escapar(ficha.nombre_completo || '')}</h2>
        <p class="muted">${escapar([ficha.tipo_documento, ficha.numero_documento].filter(Boolean).join(' '))} · <span class="pill p-${tono}">${escapar(etq)}</span></p>
        ${acts.length ? `<p class="pl-act">Actualizaste tus datos el ${fechaCorta(acts[0].created_at)}. <button class="btn btn-link en-linea" data-act="${escapar(acts[0].id)}">Descargar anexo</button></p>` : ''}</div>
        <div class="pl-acc"><a class="btn btn-pri" href="#/mis-datos">Actualizar mis datos</a><button class="btn btn-sec" id="b-mi-pdf">Descargar mi ficha</button></div>
      </section>
      ${misInversiones('individuales', ops.filter((o) => o.cuenta_id === ind?.id))}`;
    $('#b-mi-pdf').onclick = async () => (await pdf()).descargarPDF(ficha.datos, { id: ficha.id, folio: ficha.folio, estado: etq });
  } else {
    const c = cuentas.find((x) => x.id === id);
    if (!c) { aviso('No encontramos esa inversión', 'error'); location.hash = '#/'; return; }
    const [e, t] = ESTADOS_CUENTA[c.estado] || [c.estado, 'info'];
    const inv = invitaciones.find((i) => i.cuenta_id === c.id);
    $('.plataforma').innerHTML = `${volver}
      ${inv ? tarjetaInvitacion(inv) : ''}
      <section class="pl-card pl-det-cab">
        <div><span class="eyebrow">Inversión mancomunada · ${escapar(codigoInv(c))}</span>
        <h2>${escapar(tipoCuenta(c))}</h2>
        <p><span class="pill p-${t}">${escapar(e)}</span></p>
        ${listaTitulares(c)}
        <p class="muted pl-mini">${escapar(resumenMancomunada(c))}</p>
        <p class="muted pl-mini">Tus datos personales se actualizan desde tu <a href="#/inversion/individual">inversión individual</a>.</p></div>
        <div class="pl-acc">${c.codigo && !cambios.some((x) => x.cuenta_id === c.id && x.estado === 'pendiente') ? `<a class="btn btn-pri" href="#/inversion/${escapar(c.id)}/modificar">Modificar datos de la inversión</a>` : ''}<button class="btn btn-sec" data-anexo>Descargar anexo</button>${!c.codigo && c.abierta_por === u.id ? '<button class="btn btn-link btn-peligro" data-eliminar>Eliminar inversión</button>' : ''}</div>
      </section>
      ${tarjetaCambios(c, cambios.filter((x) => x.cuenta_id === c.id), u)}
      ${misInversiones('mancomunadas', ops.filter((o) => o.cuenta_id === c.id))}`;
  }
  $('.plataforma').onclick = async (e) => {
    if (e.target.closest('[data-anexo]')) return (await pdf()).descargarAnexoCuenta(cuentas.find((x) => x.id === id));
    if (e.target.closest('[data-eliminar]')) {
      const ok = await confirmar({
        titulo: 'Eliminar esta inversión mancomunada',
        texto: 'Todavía no la aceptaron todos los cotitulares, así que puedes eliminarla. Se borrará junto con las invitaciones pendientes y no se podrá recuperar. Si más adelante la necesitas, podrás agregarla de nuevo.',
        boton: 'Sí, eliminar',
      });
      if (!ok) return;
      try { await eliminarCuentaPendiente(id); aviso('Eliminaste la inversión mancomunada'); location.hash = '#/'; } catch (err) { aviso(err.message, 'error'); }
      return;
    }
    const cbPdf = e.target.closest('[data-cambio-pdf]');
    if (cbPdf) return (await pdf()).descargarAnexoCambioCuenta({ ...cambios.find((x) => x.id === cbPdf.dataset.cambioPdf), cuenta: cuentas.find((x) => x.id === id) });
    const cbOk = e.target.closest('[data-cambio-aceptar]');
    if (cbOk) {
      const ok = await pedirCodigo({
        titulo: CON_CODIGO ? 'Acepta el cambio con tu código' : 'Acepta el cambio',
        texto: 'Al confirmar, aceptas los datos nuevos de esta inversión mancomunada y que el cambio se agregue como anexo a tu ficha de cliente. Se aplicará cuando todos los titulares lo acepten.',
        accion: () => aceptarCambioCuenta(cbOk.dataset.cambioAceptar),
      });
      if (ok) { aviso('Aceptaste el cambio'); vistaInversion(id); }
      return;
    }
    const cbNo = e.target.closest('[data-cambio-rechazar]');
    if (cbNo) {
      cbNo.disabled = true;
      try { await rechazarCambioCuenta(cbNo.dataset.cambioRechazar); aviso('El cambio quedó sin efecto'); vistaInversion(id); } catch (err) { aviso(err.message, 'error'); cbNo.disabled = false; }
      return;
    }
    const ap = e.target.closest('[data-act]');
    if (ap) return (await pdf()).descargarAnexoActualizacion({ ...acts.find((x) => x.id === ap.dataset.act), ficha });
    const ac = e.target.closest('[data-aceptar]');
    if (ac) aceptarInvitacion(ac.dataset.aceptar, () => vistaInversion(id));
  };
}

// Cambios de datos de una mancomunada: el pendiente (con aceptaciones) y el historial, más el botón para proponer uno.
function tarjetaCambios(c, lista, u) {
  const pendiente = lista.find((x) => x.estado === 'pendiente');
  // Los cambios cancelados o rechazados no se listan al cliente (el equipo sí los ve en el panel).
  const historial = lista.filter((x) => x.estado === 'aplicado');
  const tabla = (cb) => `<ul class="lista-cambios">${(cb.cambios || []).map((x) => `<li><strong>${escapar(x.label)}</strong>: <span class="muted">${escapar(x.antes || '(vacío)')}</span> → ${escapar(x.despues || '(vacío)')}</li>`).join('')}</ul>`;
  let html = '';
  if (pendiente) {
    const acepto = (pendiente.aceptaciones || []).some((a) => a.user_id === u.id);
    const faltan = c.titulares.filter((t) => !(pendiente.aceptaciones || []).some((a) => a.user_id === t.user_id)).map((t) => t.nombre);
    html = `<section class="pl-card pl-cambio">
      <span class="eyebrow">Cambio de datos pendiente</span>
      <h2>${acepto ? 'Esperando la aceptación de los demás titulares' : 'Revisa y acepta el cambio'}</h2>
      <p class="muted">Propuesto por ${escapar(pendiente.propuesto_por_nombre || 'un titular')} el ${fechaCorta(pendiente.created_at)}. Se aplicará cuando todos lo acepten${faltan.length ? `; falta: ${escapar(faltan.join(', '))}` : ''}. Mientras tanto se mantienen los datos vigentes.</p>
      ${tabla(pendiente)}
      <div class="pl-acc">${acepto ? '' : `<button class="btn btn-pri" data-cambio-aceptar="${escapar(pendiente.id)}">${conCodigo('Aceptar')}</button>`}
        <button class="btn btn-sec" data-cambio-pdf="${escapar(pendiente.id)}">Ver anexo del cambio</button>
        <button class="btn btn-link" data-cambio-rechazar="${escapar(pendiente.id)}">${pendiente.propuesto_por === u.id ? 'Cancelar el cambio' : 'Rechazar el cambio'}</button></div>
    </section>`;
  }
  if (historial.length) {
    const etq = { aplicado: 'Aplicado', rechazado: 'Sin efecto' };
    html += `<section class="pl-card pl-cambios-hist"><span class="eyebrow">Cambios anteriores</span>
      <ul>${historial.map((cb) => `<li>${fechaCorta(cb.created_at)} · ${escapar(etq[cb.estado] || cb.estado)} · ${(cb.cambios || []).length} dato(s) <button class="btn btn-link en-linea" data-cambio-pdf="${escapar(cb.id)}">Descargar anexo</button></li>`).join('')}</ul></section>`;
  }
  return html;
}

// Proponer un cambio en los datos propios de una mancomunada (apoderado, moneda, cuentas bancarias).
async function vistaModificarCuenta(id) {
  const u = await sesionActual();
  if (!u) { location.hash = '#/ingresar'; return; }
  const [cuentas, cambios] = await Promise.all([misCuentas().catch(() => []), cambiosDeCuentas().catch(() => [])]);
  const c = cuentas.find((x) => x.id === id);
  if (!c || c.tipo !== 'mancomunada') { aviso('No encontramos esa inversión', 'error'); location.hash = '#/'; return; }
  if (!c.codigo) { aviso('La inversión se puede modificar cuando todos los titulares la hayan aceptado', 'error'); location.hash = `#/inversion/${id}`; return; }
  if (cambios.some((x) => x.cuenta_id === id && x.estado === 'pendiente')) { aviso('Esta inversión ya tiene un cambio pendiente', 'error'); location.hash = `#/inversion/${id}`; return; }
  vistaFlujo({
    pantallas: PANTALLAS_CAMBIO_CUENTA, etapas: ETAPAS_CAMBIO_CUENTA, grupo: 'cuenta',
    claveBorrador: `gf_cambio_cuenta_${id}`, subtitulo: `Modificar inversión ${c.codigo}`, acciones: accionesUsuario(u),
    inicial: (borrador) => ({ ...structuredClone(c.datos || {}), ...(borrador || {}), tipo_titularidad: 'mancomunada', modificando: true, acepta_anexo: true }),
    textoEnviar: conCodigo('Proponer'),
    alEnviar: async (f) => {
      const datos = structuredClone(f.datos);
      const lista = cambiosCuenta(c.datos, datos);
      if (!lista.length) { aviso('No cambiaste ningún dato', 'error'); return false; }
      let r;
      const ok = await pedirCodigo({
        titulo: CON_CODIGO ? 'Confirma el cambio con tu código' : 'Confirma el cambio',
        texto: `Propones cambiar ${lista.length === 1 ? '1 dato' : `${lista.length} datos`} de la inversión ${c.codigo}. Se aplicará cuando todos los titulares lo acepten:`,
        detalle: `<ul class="lista-cambios">${lista.slice(0, 6).map((x) => `<li><strong>${escapar(x.label)}</strong>: ${escapar(x.despues || '(vacío)')}</li>`).join('')}${lista.length > 6 ? `<li class="muted">y ${lista.length - 6} más</li>` : ''}</ul>`,
        accion: async () => { r = await proponerCambioCuenta(id, datos, lista, f.archivos); },
      });
      if (!ok) return false;
      document.body.classList.remove('modo-flujo'); document.body.classList.add('modo-plataforma');
      const aplicado = r?.estado === 'aplicado';
      marco(`<div class="tarjeta exito"><div class="check" aria-hidden="true">✓</div>
        <h1>${aplicado ? 'Cambio aplicado' : 'Propusiste el cambio'}</h1>
        <p>${aplicado ? 'La inversión ya tiene los datos nuevos.' : `Quedó registrado con tu ${CON_CODIGO ? 'código' : 'usuario'}, fecha y hora. Los demás titulares lo verán en su plataforma y lo aceptarán${CON_CODIGO ? ' con su propio código' : ''}; cuando todos lo acepten, la inversión tomará los datos nuevos.`}</p>
        <div class="acciones"><a class="btn btn-pri" href="#/inversion/${escapar(id)}">Volver a la inversión</a></div></div>`, { subtitulo: `Modificar inversión ${c.codigo}` });
      return true;
    },
  });
}

// Diálogo simple de confirmación (sin código). Devuelve true si confirma.
function confirmar({ titulo, texto, boton = 'Confirmar' }) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-codigo';
    dlg.innerHTML = `<div class="dlg-cuerpo"><h2>${escapar(titulo)}</h2><p>${escapar(texto)}</p></div>
      <div class="dlg-pie"><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button type="button" class="btn btn-pri btn-peligro-pri" data-confirmar>${escapar(boton)}</button></div>`;
    document.body.append(dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-cancelar]')) cerrar(false);
      else if (e.target.closest('[data-confirmar]')) cerrar(true);
    });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(false); });
    dlg.showModal();
  });
}

// Diálogo para confirmar con el código de 6 dígitos enviado al correo. Devuelve true si la acción se completó.
// Con el código apagado (sin correo propio todavía), solo pide confirmar con un botón.
function pedirCodigo({ titulo, texto, accion, detalle = '' }) {
  if (!CON_CODIGO) return pedirConfirmacion({ titulo, texto, accion, detalle });
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-codigo';
    dlg.innerHTML = `<div class="dlg-cuerpo">
      <h2>${escapar(titulo)}</h2><p>${escapar(texto)}</p>${detalle}
      <p id="cod-estado" class="muted">Enviando el código a tu correo…</p>
      <input id="cod" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="Código de 6 dígitos">
      <p class="cod-error" id="cod-error" hidden></p>
    </div>
    <div class="dlg-pie"><button type="button" class="btn btn-link" data-reenviar>Reenviar código</button><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button type="button" class="btn btn-pri" data-confirmar>Confirmar</button></div>`;
    document.body.append(dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    const enviar = async () => {
      $('#cod-estado', dlg).textContent = 'Enviando el código a tu correo…';
      try {
        const r = await enviarCodigo();
        const u = await sesionActual();
        $('#cod-estado', dlg).innerHTML = `Enviamos un código de 6 dígitos a <strong>${escapar(u.email)}</strong>.${r.demo ? ` <span class="demo-codigo">Modo demostración: tu código es ${r.demo}</span>` : ''}`;
      } catch (err) { $('#cod-estado', dlg).textContent = `No se pudo enviar el código: ${err.message}`; }
    };
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cancelar]')) return cerrar(false);
      if (e.target.closest('[data-reenviar]')) return enviar();
      const b = e.target.closest('[data-confirmar]'); if (!b) return;
      const codigo = $('#cod', dlg).value.replace(/\D/g, '');
      const er = $('#cod-error', dlg);
      if (codigo.length !== 6) { er.hidden = false; er.textContent = 'Ingresa los 6 dígitos'; return; }
      b.disabled = true; er.hidden = true;
      try { await verificarCodigo(codigo); await accion(); cerrar(true); } catch (err) { er.hidden = false; er.textContent = err.message; b.disabled = false; }
    });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(false); });
    $('#cod', dlg).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dlg.querySelector('[data-confirmar]').click(); } });
    dlg.showModal();
    $('#cod', dlg).focus();
    enviar();
  });
}

function pedirConfirmacion({ titulo, texto, accion, detalle = '', boton = 'Confirmar' }) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-codigo';
    dlg.innerHTML = `<div class="dlg-cuerpo">
      <h2>${escapar(titulo)}</h2><p>${escapar(texto)}</p>${detalle}
      <p class="muted">Quedará registrado con tu usuario, la fecha y la hora.</p>
      <p class="cod-error" id="cod-error" hidden></p>
    </div>
    <div class="dlg-pie"><span></span><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button type="button" class="btn btn-pri" data-confirmar>${escapar(boton)}</button></div>`;
    document.body.append(dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cancelar]')) return cerrar(false);
      const b = e.target.closest('[data-confirmar]'); if (!b) return;
      const er = $('#cod-error', dlg);
      b.disabled = true; er.hidden = true;
      try { await accion(); cerrar(true); } catch (err) { er.hidden = false; er.textContent = err.message; b.disabled = false; }
    });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(false); });
    dlg.showModal();
    dlg.querySelector('[data-confirmar]').focus();
  });
}

// ---------------- Actualización de datos (anexo de la ficha, con código) ----------------
async function vistaActualizarDatos() {
  const u = await sesionActual();
  if (!u) { location.hash = '#/ingresar'; return; }
  const ficha = await miFicha().catch(() => null);
  if (!ficha) { location.hash = '#/registro'; return; }
  if (ficha.estado === 'observada') { location.hash = '#/registro'; return; }
  // Sin la pantalla de correo y términos (ya aceptados) ni las de introducción.
  // Incluye los datos de la inversión individual (apoderado, moneda y cuentas bancarias): se copian a su registro.
  const pantallas = PANTALLAS.filter((p) => p.tipo === 'pregunta' && p.id !== 'correo');
  const form = vistaFlujo({
    pantallas, etapas: ETAPAS, grupo: 'cliente',
    claveBorrador: `gf_actualizacion_borrador_${u.id}`, subtitulo: 'Actualizar mis datos', acciones: accionesUsuario(u),
    textoEnviar: conCodigo('Guardar'),
    inicial: (borrador) => ({ ...ficha.datos, ...(borrador || {}), ...Object.fromEntries(BLOQUEADOS.filter((k) => lleno(ficha.datos[k])).map((k) => [k, ficha.datos[k]])), email: ficha.email }),
    alEnviar: async (f) => {
      const datos = structuredClone(f.datos);
      for (const k of DE_LA_FIRMA) { if (k in ficha.datos) datos[k] = ficha.datos[k]; else delete datos[k]; }
      const cambios = cambiosFicha(ficha.datos, datos);
      if (!cambios.length) { aviso('No cambiaste ningún dato', 'error'); return false; }
      let r;
      const ok = await pedirCodigo({
        titulo: 'Confirma la actualización de tus datos',
        texto: `Al confirmar, los datos nuevos reemplazan a los anteriores en tu ficha de cliente y el cambio queda como anexo. Cambiaste ${cambios.length === 1 ? '1 dato' : `${cambios.length} datos`}:`,
        detalle: `<ul class="lista-cambios">${cambios.slice(0, 6).map((c) => `<li><strong>${escapar(c.label)}</strong>: ${escapar(c.despues || '(vacío)')}</li>`).join('')}${cambios.length > 6 ? `<li class="muted">y ${cambios.length - 6} más</li>` : ''}</ul>`,
        accion: async () => { r = await actualizarMisDatos(datos, cambios, f.archivos); },
      });
      if (!ok) return false;
      vistaDatosActualizados({ id: r.id, created_at: new Date().toISOString(), cambios, datos_nuevos: datos, constancia: { metodo: CON_CODIGO ? 'codigo_correo' : 'confirmacion_plataforma', email: ficha.email, aceptado_at: new Date().toISOString() }, ficha });
      return true;
    },
  });
  // Datos de identidad y de nacimiento: no se cambian aquí (se piden al equipo, con sustento).
  const nota = 'Tu documento, nombre y datos de nacimiento no se cambian desde aquí. Si hay un error en ellos, contacta a tu asesor(a) a cargo.';
  const grids = new Set();
  for (const k of BLOQUEADOS) {
    const cont = document.querySelector(`#ficha [data-ruta="${k}"]`);
    if (!cont || (k !== 'email' && !lleno(ficha.datos[k]))) continue; // si estaba vacío, puede completarlo
    cont.classList.add('bloqueado');
    cont.querySelectorAll('input, select, textarea, button').forEach((el) => {
      if (el.tagName === 'INPUT' && !['checkbox', 'radio'].includes(el.type)) el.readOnly = true; else el.disabled = true;
      el.tabIndex = -1;
      el.title = k === 'email' ? 'Es el correo de tu usuario' : 'Dato que no se cambia desde la plataforma';
    });
    grids.add(cont.parentElement);
  }
  grids.forEach((g) => g.insertAdjacentHTML('beforeend', `<p class="w12 help-bloqueado">🔒 ${escapar(nota)}.</p>`));
  // Lugar y fecha son de la firma original de la ficha.
  // (se ocultan por CSS con la clase modo-actualizar, junto con el aviso "Antes de firmar").
  document.body.classList.add('modo-actualizar');
  return form;
}

function vistaDatosActualizados(act) {
  document.body.classList.remove('modo-flujo'); document.body.classList.add('modo-plataforma');
  marco(`
    <div class="tarjeta exito">
      <div class="check" aria-hidden="true">✓</div>
      <h1>Actualizaste tus datos</h1>
      <p>Tu ficha de cliente ya tiene los datos nuevos. El cambio quedó registrado como anexo, con tu confirmación${CON_CODIGO ? ' por código' : ''}, fecha y hora. Nuestro equipo lo revisará y te escribirá si necesita algún sustento.</p>
      <div class="acciones"><a class="btn btn-pri" href="#/inversion/individual">Ver mi ficha</a><button class="btn btn-sec" id="b-act-pdf">Descargar anexo (PDF)</button></div>
    </div>`, { subtitulo: 'Actualizar mis datos' });
  $('#b-act-pdf').onclick = async () => (await pdf()).descargarAnexoActualizacion(act);
}

// ---------------- Apertura de cuenta ----------------
async function vistaAbrirCuenta() {
  const u = await sesionActual();
  if (!u) { location.hash = '#/ingresar'; return; }
  const ficha = await miFicha().catch(() => null);
  if (!ficha) { location.hash = '#/registro'; return; }
  vistaFlujo({
    pantallas: PANTALLAS_CUENTA, etapas: ETAPAS_CUENTA, grupo: 'cuenta',
    claveBorrador: `gf_cuenta_borrador_${u.id}`, subtitulo: 'Nueva inversión mancomunada', acciones: accionesUsuario(u),
    inicial: (borrador) => ({ ...(borrador || {}), tipo_titularidad: 'mancomunada' }),
    textoEnviar: conCodigo('Aceptar'),
    alEnviar: async (form) => {
      let r;
      const ok = await pedirCodigo({
        titulo: 'Confirma tu inversión mancomunada',
        texto: 'Al confirmar, aceptas agregar esta inversión mancomunada y que se agregue como anexo a tu ficha de cliente.',
        accion: async () => { r = await abrirCuenta(structuredClone(form.datos), form.archivos); },
      });
      if (!ok) return false;
      vistaCuentaAbierta(r, form.datos);
      return true;
    },
  });
}

function vistaCuentaAbierta(r, datos) {
  document.body.classList.remove('modo-flujo'); document.body.classList.add('modo-plataforma');
  const manc = datos.tipo_titularidad === 'mancomunada';
  marco(`
    <div class="tarjeta exito">
      <div class="check" aria-hidden="true">✓</div>
      <h1>Agregaste tu inversión mancomunada</h1>
      <p>Quedó registrada como anexo de tu ficha de cliente, con tu aceptación${CON_CODIGO ? ' por código' : ''}, fecha y hora.</p>
      ${manc ? `<p><strong>Falta que cada cotitular la acepte.</strong> Si aún no es cliente, debe crear su usuario con el correo que indicaste (${escapar((datos.cotitulares || []).map((c) => c.email).filter(Boolean).join(', '))}) y llenar su ficha de cliente. Luego verá la invitación en su plataforma y la aceptará${CON_CODIGO ? ' con su propio código' : ''}. Mientras tanto, la inversión quedará pendiente; recibirá su código cuando todos la hayan aceptado.</p>` : '<p>Nuestro equipo la revisará y te avisaremos cuando esté activa.</p>'}
      <div class="acciones"><a class="btn btn-pri" href="#/">Ir a mi plataforma</a></div>
    </div>`, { subtitulo: 'Nueva inversión mancomunada' });
}

// ---------------- Panel interno ----------------
async function vistaAdmin(ruta) {
  // En modo demostración el panel se abre sin usuario, para poder revisarlo.
  const usuario = MODO_DEMO ? { email: 'demo@globalfunding' } : await sesionActual();
  if (!usuario) return vistaLogin();
  if (!(await esStaff())) {
    marco(`<div class="tarjeta login"><h1>Sin acceso</h1><p>Tu usuario no es parte del equipo de Global Funding.</p><button class="btn btn-sec" id="b-salir">Salir</button></div>`, { subtitulo: 'Panel interno' });
    enlazarSalir();
    return;
  }
  const [, , id] = ruta.split('/');
  if (id === 'cuentas') return vistaCuentasAdmin(usuario);
  if (id === 'actualizaciones') return vistaActualizacionesAdmin(usuario);
  if (id === 'herramientas') return vistaSimulador(usuario);
  if (id === 'operaciones') return vistaOperacionesAdmin(usuario, ruta.split('/')[3]);
  if (id) return vistaEditor(id === 'nueva' ? null : id);
  return vistaLista(usuario);
}

const pestanasAdmin = (activa) => `<nav class="pestanas admin-tabs"><a href="#/admin" class="${activa === 'fichas' ? 'activa' : ''}">Fichas de clientes</a><a href="#/admin/cuentas" class="${activa === 'cuentas' ? 'activa' : ''}">Inversiones</a><a href="#/admin/actualizaciones" class="${activa === 'actualizaciones' ? 'activa' : ''}">Actualizaciones</a><a href="#/admin/operaciones" class="${activa === 'operaciones' ? 'activa' : ''}">Operaciones</a><a href="#/admin/herramientas" class="${activa === 'herramientas' ? 'activa' : ''}">Herramientas comerciales</a></nav>`;

// ---------------- Herramientas comerciales: simulador de renta fija (solo equipo) ----------------
const SIM_GUARDADO = 'gf_simulador';
// "1234567.5" → "1,234,567.5" (deja escribir los decimales).
function milesTxt(v) {
  const limpio = String(v ?? '').replace(/[^\d.]/g, '');
  const [ent, ...dec] = limpio.split('.');
  const e = ent.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec.length ? `${e}.${dec.join('').slice(0, 2)}` : e;
}
const pct = (x, d = 2) => `${(x * 100).toLocaleString('es-PE', { minimumFractionDigits: d, maximumFractionDigits: d })} %`;
function vistaSimulador(usuario) {
  const acciones = `<span class="usuario">${escapar(usuario.email)}</span>${MODO_DEMO ? '' : '<button class="btn btn-link" id="b-salir">Salir</button>'}`;
  const hoy = new Date(); const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  let p = { nombre: '', tipo: 'pn_domiciliada', producto: 'icp', moneda: 'PEN', monto: '100000', plazo: '12', frecuencia: 'mensual', emision: hoyISO, tasa: '10' };
  try { p = { ...p, ...JSON.parse(sessionStorage.getItem(SIM_GUARDADO) || '{}') }; } catch { /* sin datos previos */ }
  const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${escapar(l)}</option>`).join('');
  marco(`${pestanasAdmin('herramientas')}
    <div class="lista-cab"><div><h1>Simulador de renta fija</h1><p class="muted">ICP y bonos · tasa nominal, mes de 30 días y año de 360 días · cupones iguales los días 25</p></div></div>
    <form class="tarjeta sim-form" id="f-sim" autocomplete="off">
      <div class="grid">
        <div class="campo w6"><label class="label" for="s-nombre">Nombre del inversionista</label><input id="s-nombre" name="nombre" value="${escapar(p.nombre)}" placeholder="Ej. Marvin Duran"></div>
        <div class="campo w6"><label class="label" for="s-tipo">Tipo de inversionista</label><select id="s-tipo" name="tipo">${opts(TIPOS_INVERSIONISTA, p.tipo)}</select></div>
        <div class="campo w4"><label class="label" for="s-producto">Producto</label><select id="s-producto" name="producto">${opts(PRODUCTOS, p.producto)}</select></div>
        <div class="campo w3"><label class="label" for="s-moneda">Moneda</label><select id="s-moneda" name="moneda">${opts({ PEN: 'Soles (S/)', USD: 'Dólares (US$)' }, p.moneda)}</select></div>
        <div class="campo w5"><label class="label" for="s-monto">Monto a invertir</label><input id="s-monto" name="monto" inputmode="decimal" value="${escapar(milesTxt(p.monto))}" placeholder="Ej. 100,000" required></div>
        <div class="campo w3"><label class="label" for="s-plazo">Plazo</label><select id="s-plazo" name="plazo"></select></div>
        <div class="campo w3"><label class="label" for="s-frec">Pago de intereses</label><select id="s-frec" name="frecuencia"></select></div>
        <div class="campo w3"><label class="label" for="s-emision">Fecha de inicio (emisión)</label><input id="s-emision" name="emision" type="date" value="${escapar(p.emision)}" required></div>
        <div class="campo w3"><label class="label" for="s-tasa">Tasa nominal anual (%)</label><input id="s-tasa" name="tasa" type="number" min="0" max="100" step="0.01" value="${escapar(p.tasa)}" required></div>
      </div>
    </form>
    <div id="sim-res"></div>`, { subtitulo: 'Panel interno', acciones });
  enlazarSalir();
  const f = $('#f-sim');
  const pintarPlazos = () => {
    const sel = $('#s-plazo'); const actual = sel.value || p.plazo;
    const lista = plazosPara($('#s-producto').value);
    sel.innerHTML = lista.map((x) => `<option value="${x.value}" ${x.value === actual ? 'selected' : ''}>${x.label}</option>`).join('');
    if (!lista.some((x) => x.value === actual)) sel.value = lista[0].value;
  };
  // Monto con separador de miles mientras se escribe, sin mover el cursor de su dígito.
  $('#s-monto').addEventListener('input', (e) => {
    const el = e.target; const pos = el.selectionStart;
    const digitosAntes = el.value.slice(0, pos).replace(/[^\d.]/g, '').length;
    el.value = milesTxt(el.value);
    let i = 0; let n = 0;
    while (i < el.value.length && n < digitosAntes) { if (/[\d.]/.test(el.value[i])) n++; i++; }
    el.setSelectionRange(i, i);
  });
  const pintarFrecuencias = () => {
    const sel = $('#s-frec'); const actual = sel.value || p.frecuencia;
    const lista = frecuenciasPara(Number($('#s-plazo').value));
    sel.innerHTML = lista.map((x) => `<option value="${x.value}" ${x.value === actual ? 'selected' : ''}>${x.label}</option>`).join('');
    if (!lista.some((x) => x.value === actual)) sel.value = lista[0].value;
  };
  let ultimo = null;
  const calcular = () => {
    const d = Object.fromEntries(new FormData(f));
    sessionStorage.setItem(SIM_GUARDADO, JSON.stringify(d));
    const r = simular(d);
    const caja = $('#sim-res');
    if (!r) { ultimo = null; caja.innerHTML = '<p class="muted sim-vacio">Completa monto, tasa y fecha de inicio para ver la simulación.</p>'; return; }
    ultimo = { d, r };
    const m = (v) => montoTxt(d.moneda, v);
    const conIR = true; // Siempre bruto, retención y neto (con 0 % cuando no hay retención).
    const plazoTxt = PLAZOS.find((x) => x.value === d.plazo)?.label;
    caja.innerHTML = `
      <section class="sim-res">
        <div class="sim-res-cab">
          <div><span class="eyebrow">Simulación ${escapar(PRODUCTOS[d.producto])}</span><h2>${escapar(d.nombre || 'Inversionista')}</h2>
            <p class="muted">${m(r.monto)} · ${escapar(plazoTxt)} · pago ${escapar(r.frecuencia.label.toLowerCase())} · tasa nominal anual ${pct(r.tasa)} · del ${fechaISO(r.emision)} al ${fechaISO(r.vencimiento)}</p></div>
          <button class="btn btn-pri" id="b-sim-pdf" type="button">Descargar PDF</button>
        </div>
        <div class="sim-kpis">
          <div class="sim-kpi destacado"><span>Cupón neto</span><strong>${m(r.cuponNeto)}</strong><small>${r.filas.length > 1 ? `${r.filas.length} cupones iguales` : '1 cupón'}${r.tasaIR ? `, después de la retención de IR (${irTxt(r.tasaIR)})` : ', sin retención de IR'}</small></div>
          <div class="sim-kpi"><span>Ganancia total neta</span><strong>${m(r.interesNeto)}</strong><small>intereses en todo el plazo${r.tasaIR ? ', después de la retención de IR' : ''}</small></div>
        </div>
        <div class="tabla-wrap"><table class="tabla sim-tabla"><thead><tr><th>N°</th><th>Fecha de pago</th><th class="der">Cupón${conIR ? ' bruto' : ''}</th>${conIR ? `<th class="der">IR ${irTxt(r.tasaIR)}</th><th class="der">Cupón neto</th>` : ''}<th class="der">Capital</th><th class="der">Total a recibir</th></tr></thead><tbody>
          ${r.filas.map((x) => `<tr><td>${x.n}</td><td>${fechaISO(x.fecha)}${x.capital ? ' <span class="chip">Vencimiento</span>' : ''}</td><td class="der">${m(x.bruto)}</td>${conIR ? `<td class="der">${x.ir ? "−" : ""}${m(x.ir)}</td><td class="der">${m(x.neto)}</td>` : ''}<td class="der">${x.capital ? m(x.capital) : '—'}</td><td class="der"><strong>${m(x.totalNeto)}</strong></td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="2">Total</td><td class="der">${m(r.interesBruto)}</td>${conIR ? `<td class="der">${r.irTotal ? "−" : ""}${m(r.irTotal)}</td><td class="der">${m(r.interesNeto)}</td>` : ''}<td class="der">${m(r.monto)}</td><td class="der"><strong>${m(r.totalNeto)}</strong></td></tr></tfoot></table></div>
        <p class="muted sim-nota">Cupones calculados con tasa nominal anual, mes de 30 días y año de 360 días; todos los cupones tienen el mismo monto y se pagan el día 25 de cada ${r.frecuencia.meses > 1 ? 'periodo' : 'mes'}, empezando el 25 del mes siguiente a la emisión. El último cupón y el capital se pagan en la fecha de vencimiento (ICP: emisión más los días del plazo; bonos: aniversario de la emisión). Retención del Impuesto a la Renta sobre los intereses: 5 % para personas naturales domiciliadas y 4.99 % para personas naturales no domiciliadas. Las personas jurídicas domiciliadas no tienen retención: reciben el 100 % de los intereses y los declaran como renta de tercera categoría (29.5 %).</p>
        <p class="muted sim-nota sim-aviso">${escapar(AVISO_SIMULACION)}</p>
      </section>`;
    $('#b-sim-pdf').onclick = async () => (await pdf()).descargarSimulacion(ultimo);
  };
  pintarPlazos();
  pintarFrecuencias();
  $('#s-producto').onchange = () => { pintarPlazos(); pintarFrecuencias(); calcular(); };
  $('#s-plazo').onchange = () => { pintarFrecuencias(); calcular(); };
  f.oninput = calcular; f.onchange = calcular;
  f.onsubmit = (e) => e.preventDefault();
  calcular();
}

// ---------------- Operaciones (títulos valor por modalidad) ----------------
const tasaTxt = (o) => (o.tasa_anual == null ? '—' : `${Number(o.tasa_anual).toLocaleString('es-PE', { maximumFractionDigits: 4 })} %`);
const esDeFicha = (c, f) => c.titulares.some((t) => t.ficha_id === f.id || (t.tipo_documento === f.tipo_documento && t.numero_documento === f.numero_documento));

function dialogoOperacion(c, op = null) {
  return new Promise((resolver) => {
    const o = op || { instrumento: 'papeles_comerciales', moneda: (c.datos?.moneda_inversion || [])[0] || 'PEN', estado: 'vigente' };
    const v = (k) => escapar(o[k] ?? '');
    const sel = (k, opciones) => Object.entries(opciones).map(([val, l]) => `<option value="${val}" ${o[k] === val ? 'selected' : ''}>${escapar(l)}</option>`).join('');
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-operacion';
    dlg.innerHTML = `<form class="dlg-cuerpo" id="f-ope">
      <h2>${op ? 'Editar título valor' : 'Vincular título valor'}</h2>
      <p class="muted">Inversión ${escapar(codigoInv(c))} · ${escapar(tipoCuenta(c))}</p>
      <div class="grid">
        <div class="campo w6"><label class="label">Instrumento *</label><select name="instrumento">${sel('instrumento', INSTRUMENTOS)}</select></div>
        <div class="campo w6"><label class="label">Fondo <span class="opcional">(opcional)</span></label><input name="fondo" value="${v('fondo')}"></div>
        <div class="campo w6"><label class="label">Emisión / serie <span class="opcional">(opcional)</span></label><input name="serie" value="${v('serie')}" placeholder="Ej. 1ra emisión, Serie A"></div>
        <div class="campo w6"><label class="label">Código del valor <span class="opcional">(opcional)</span></label><input name="codigo_valor" value="${v('codigo_valor')}" placeholder="ISIN o código CAVALI"></div>
        <div class="campo w6"><label class="label">Fecha de emisión *</label><input type="date" name="fecha_emision" value="${v('fecha_emision')}" required></div>
        <div class="campo w6"><label class="label">Fecha de vencimiento <span class="opcional">(opcional)</span></label><input type="date" name="fecha_vencimiento" value="${v('fecha_vencimiento')}"></div>
        <div class="campo w4"><label class="label">Moneda *</label><select name="moneda">${sel('moneda', { PEN: 'Soles (S/)', USD: 'Dólares (US$)' })}</select></div>
        <div class="campo w4"><label class="label">Monto invertido *</label><input type="number" name="monto" min="0.01" step="0.01" value="${v('monto')}" required></div>
        <div class="campo w4"><label class="label">N° de valores <span class="opcional">(opcional)</span></label><input type="number" name="numero_valores" min="1" step="1" value="${v('numero_valores')}"></div>
        <div class="campo w4"><label class="label">Tasa anual % <span class="opcional">(opcional)</span></label><input type="number" name="tasa_anual" min="0" step="0.0001" value="${v('tasa_anual')}"></div>
        <div class="campo w4"><label class="label">Periodicidad de pago <span class="opcional">(opcional)</span></label><select name="periodicidad_pago"><option value="">—</option>${sel('periodicidad_pago', PERIODICIDAD)}</select></div>
        <div class="campo w4"><label class="label">Estado</label><select name="estado">${sel('estado', ESTADOS_OPE)}</select></div>
        <div class="campo w12"><label class="label">Notas <span class="opcional">(opcional)</span></label><input name="notas" value="${v('notas')}"></div>
      </div>
      <p class="cod-error" id="ope-error" hidden></p>
    </form>
    <div class="dlg-pie"><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button type="button" class="btn btn-pri" data-guardar>${op ? 'Guardar cambios' : 'Vincular'}</button></div>`;
    document.body.append(dlg);
    const cerrar = (r) => { dlg.close(); dlg.remove(); resolver(r); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(false); });
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cancelar]')) return cerrar(false);
      const b = e.target.closest('[data-guardar]'); if (!b) return;
      const datos = { ...Object.fromEntries(new FormData($('#f-ope', dlg))), cuenta_id: c.id };
      b.disabled = true;
      try { await guardarOperacion(op?.id, datos); cerrar(true); } catch (err) {
        const el = $('#ope-error', dlg); el.textContent = err.message; el.hidden = false; b.disabled = false;
      }
    });
    dlg.showModal();
  });
}

async function vistaOperacionesAdmin(usuario, fichaId) {
  const acciones = `<span class="usuario">${escapar(usuario.email)}</span>${MODO_DEMO ? '' : '<button class="btn btn-link" id="b-salir">Salir</button>'}`;
  if (!fichaId) {
    marco(`${pestanasAdmin('operaciones')}
      <div class="lista-cab"><h1>Operaciones</h1><div class="lista-acc"><input type="search" id="buscar" placeholder="Buscar cliente por nombre o documento" autofocus></div></div>
      <p class="muted ope-intro">Cada operación es un título valor emitido al cliente. Busca al cliente y vincúlalo a su inversión individual (GF01) o a una mancomunada (GF02).</p>
      <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Documento</th><th>Inversiones</th><th>Títulos valor</th></tr></thead><tbody id="filas"><tr><td colspan="4">Cargando…</td></tr></tbody></table></div>`,
    { subtitulo: 'Panel interno', acciones });
    enlazarSalir();
    let fichas = []; let cuentas = []; let ops = [];
    try { [fichas, cuentas, ops] = await Promise.all([listarFichas(), listarCuentas(), listarOperaciones()]); } catch (err) { aviso(err.message, 'error'); }
    fichas = fichas.filter((f) => f.estado !== 'borrador');
    const pintar = () => {
      const q = $('#buscar').value.trim().toLowerCase();
      const l = fichas.filter((f) => !q || [f.nombre_completo, f.numero_documento, f.folio].some((x) => (x || '').toLowerCase().includes(q)));
      $('#filas').innerHTML = l.length ? l.map((f) => {
        const mods = cuentas.filter((c) => esDeFicha(c, f));
        const n = ops.filter((o) => mods.some((c) => c.id === o.cuenta_id)).length;
        return `<tr class="fila-link" data-ir="${escapar(f.id)}"><td><a href="#/admin/operaciones/${escapar(f.id)}"><strong>${escapar(f.nombre_completo || '(sin nombre)')}</strong></a></td>
          <td>${escapar([f.tipo_documento, f.numero_documento].filter(Boolean).join(' '))}</td>
          <td>${mods.map((c) => `<span class="chip">${escapar(codigoInv(c))}</span>`).join(' ') || '<span class="muted">—</span>'}</td><td>${n}</td></tr>`;
      }).join('') : '<tr><td colspan="4" class="muted">No hay clientes que coincidan.</td></tr>';
    };
    $('#buscar').oninput = pintar; pintar();
    $('#filas').onclick = (e) => { const tr = e.target.closest('[data-ir]'); if (tr && !e.target.closest('a')) location.hash = `#/admin/operaciones/${tr.dataset.ir}`; };
    return;
  }
  marco(`${pestanasAdmin('operaciones')}<div id="ope"><p>Cargando…</p></div>`, { subtitulo: 'Panel interno', acciones });
  enlazarSalir();
  let f; let cuentas = []; let ops = [];
  try { [f, cuentas, ops] = await Promise.all([obtenerFicha(fichaId), listarCuentas(), listarOperaciones()]); } catch (err) { aviso(err.message, 'error'); return; }
  if (!f) { location.hash = '#/admin/operaciones'; return; }
  const mods = cuentas.filter((c) => esDeFicha(c, f)).sort((a, b) => (a.tipo === 'individual' ? -1 : 1) - (b.tipo === 'individual' ? -1 : 1));
  const totales = totalesVigentes;
  const tabla = (c) => {
    const l = ops.filter((o) => o.cuenta_id === c.id);
    if (!l.length) return '<p class="muted">Aún no tiene títulos valor vinculados.</p>';
    return `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Instrumento</th><th>Emisión / serie</th><th>Emisión</th><th>Vencimiento</th><th class="der">Monto</th><th class="der">Tasa</th><th>Estado</th><th></th></tr></thead><tbody>
      ${l.map((o) => `<tr><td><strong>${escapar(INSTRUMENTOS[o.instrumento] || o.instrumento)}</strong>${o.fondo ? `<div class="muted">${escapar(o.fondo)}</div>` : ''}</td>
        <td>${escapar(o.serie || '—')}${o.codigo_valor ? `<div class="muted">${escapar(o.codigo_valor)}</div>` : ''}</td>
        <td>${fechaISO(o.fecha_emision)}</td><td>${fechaISO(o.fecha_vencimiento)}</td>
        <td class="der">${montoTxt(o.moneda, o.monto)}${o.numero_valores ? `<div class="muted">${o.numero_valores.toLocaleString('es-PE')} valores</div>` : ''}</td><td class="der">${tasaTxt(o)}${o.periodicidad_pago ? `<div class="muted">${escapar(PERIODICIDAD[o.periodicidad_pago])}</div>` : ''}</td>
        <td><span class="estado e-${o.estado === 'vigente' ? 'aprobada' : 'pagada'}">${ESTADOS_OPE[o.estado] || o.estado}</span></td>
        <td class="der"><button class="btn btn-link en-linea" data-editar="${escapar(o.id)}">Editar</button> · <button class="btn btn-link en-linea btn-peligro" data-borrar="${escapar(o.id)}">Quitar</button></td></tr>`).join('')}
      </tbody></table></div>${totales(l) ? `<p class="ope-total">Vigente: <strong>${totales(l)}</strong></p>` : ''}`;
  };
  $('#ope').innerHTML = `
    <a href="#/admin/operaciones" class="volver">← Operaciones</a>
    <div class="lista-cab"><div><h1>${escapar(f.nombre_completo || '')}</h1><p class="muted">${escapar([f.tipo_documento, f.numero_documento].filter(Boolean).join(' '))}${f.folio ? ` · Folio ${escapar(f.folio)}` : ''} · <a href="#/admin/${escapar(f.id)}">Ver ficha</a></p></div></div>
    ${mods.length ? mods.map((c) => `<section class="tarjeta ope-mod">
      <div class="ope-mod-cab"><div><span class="eyebrow">${c.tipo === 'individual' ? 'Inversión individual' : 'Inversión mancomunada'}</span>
        <h2>${escapar(codigoInv(c))}</h2>
        <p class="muted">${c.tipo === 'mancomunada' ? c.titulares.map((t) => `${escapar(t.nombre || '')} ${pctTxt(t.porcentaje)}`).join(' · ') + ` · ${escapar(tipoCuenta(c))}` : 'Titular único'}</p></div>
        ${c.codigo ? `<button class="btn btn-pri" data-vincular="${escapar(c.id)}">Vincular título valor</button>` : '<span class="muted">Sin código: falta que acepten todos los titulares</span>'}</div>
      ${tabla(c)}</section>`).join('') : '<p class="muted">Este cliente aún no tiene inversiones.</p>'}`;
  $('#ope').onclick = async (e) => {
    const bv = e.target.closest('[data-vincular]');
    const be = e.target.closest('[data-editar]');
    const bb = e.target.closest('[data-borrar]');
    if (bv) { if (await dialogoOperacion(mods.find((c) => c.id === bv.dataset.vincular))) { aviso('Título valor vinculado'); vistaOperacionesAdmin(usuario, fichaId); } }
    else if (be) {
      const o = ops.find((x) => x.id === be.dataset.editar);
      if (await dialogoOperacion(mods.find((c) => c.id === o.cuenta_id), o)) { aviso('Cambios guardados'); vistaOperacionesAdmin(usuario, fichaId); }
    } else if (bb) {
      const o = ops.find((x) => x.id === bb.dataset.borrar);
      if (await confirmar({ titulo: 'Quitar título valor', texto: `Se quitará ${INSTRUMENTOS[o.instrumento]} ${o.serie || ''} por ${montoTxt(o.moneda, o.monto)} de esta inversión. Úsalo solo si se vinculó por error.`, boton: 'Quitar' })) {
        try { await eliminarOperacion(o.id); aviso('Título valor quitado'); vistaOperacionesAdmin(usuario, fichaId); } catch (err) { aviso(err.message, 'error'); }
      }
    }
  };
}

const ESTADOS_ACT = { por_revisar: 'Por revisar', revisada: 'Revisada', observada: 'Observada' };
async function vistaActualizacionesAdmin(usuario) {
  marco(`${pestanasAdmin('actualizaciones')}
    <div class="lista-cab"><h1>Actualizaciones de datos</h1></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Cambios</th><th>Estado</th><th>Fecha</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`,
  { subtitulo: 'Panel interno', acciones: `<span class="usuario">${escapar(usuario.email)}</span>${MODO_DEMO ? '' : '<button class="btn btn-link" id="b-salir">Salir</button>'}` });
  enlazarSalir();
  let acts = [];
  try { acts = await listarActualizaciones(); } catch (err) { aviso(err.message, 'error'); }
  $('#filas').innerHTML = acts.length ? acts.map((a) => `
    <tr>
      <td><a href="#/admin/${escapar(a.ficha_id)}"><strong>${escapar(a.ficha?.nombre_completo || '')}</strong></a><div class="muted">${escapar([a.ficha?.tipo_documento, a.ficha?.numero_documento].filter(Boolean).join(' '))}</div></td>
      <td>${(a.cambios || []).map((c) => `<div><strong>${escapar(c.label)}</strong> <span class="muted">${escapar(c.antes || '(vacío)')} → </span>${escapar(c.despues || '(vacío)')}</div>`).join('')}</td>
      <td><select data-estado="${escapar(a.id)}">${Object.entries(ESTADOS_ACT).map(([v, l]) => `<option value="${v}" ${v === a.estado ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td>${new Date(a.created_at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</td>
      <td class="der"><button class="btn btn-link" data-act="${escapar(a.id)}">Anexo PDF</button></td>
    </tr>`).join('') : '<tr><td colspan="5" class="muted">Aún no hay actualizaciones.</td></tr>';
  $('#filas').onchange = async (e) => {
    const sel = e.target.closest('[data-estado]'); if (!sel) return;
    try { await cambiarEstadoActualizacion(sel.dataset.estado, sel.value); aviso('Estado actualizado'); } catch (err) { aviso(err.message, 'error'); }
  };
  $('#filas').onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    (await pdf()).descargarAnexoActualizacion(acts.find((x) => x.id === b.dataset.act), { interno: true });
  };
}

async function vistaCuentasAdmin(usuario) {
  marco(`${pestanasAdmin('cuentas')}
    <div class="lista-cab"><h1>Inversiones</h1></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Inversión</th><th>Titulares</th><th>Estado</th><th>Abierta</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`,
  { subtitulo: 'Panel interno', acciones: `<span class="usuario">${escapar(usuario.email)}</span>${MODO_DEMO ? '' : '<button class="btn btn-link" id="b-salir">Salir</button>'}` });
  enlazarSalir();
  let cuentas = [];
  let cambios = [];
  let ops = [];
  try { [cuentas, cambios, ops] = await Promise.all([listarCuentas(), listarCambiosCuentas().catch(() => []), listarOperaciones().catch(() => [])]); } catch (err) { aviso(err.message, 'error'); }
  const linkOps = (c) => (c.codigo && c.titulares[0]?.ficha_id ? `<div><a class="btn btn-link en-linea" href="#/admin/operaciones/${escapar(c.titulares[0].ficha_id)}">Títulos valor (${ops.filter((o) => o.cuenta_id === c.id).length})</a></div>` : '');
  const ETQ_CAMBIO = { pendiente: 'pendiente', aplicado: 'aplicado', rechazado: 'sin efecto' };
  const htmlCambios = (c) => cambios.filter((x) => x.cuenta_id === c.id).map((x) => `<div class="muted">Cambio ${fechaCorta(x.created_at)} · ${ETQ_CAMBIO[x.estado] || x.estado}${x.estado === 'pendiente' ? ` (${(x.aceptaciones || []).length}/${c.titulares.length})` : ''} <button class="btn btn-link en-linea" data-cambio-pdf="${escapar(x.id)}">anexo</button></div>`).join('');
  $('#filas').innerHTML = cuentas.length ? cuentas.map((c) => `
    <tr>
      <td><strong>${escapar(codigoInv(c))}</strong><div class="muted">${escapar(tipoCuenta(c))}${c.datos?.tiene_apoderado === 'si' ? ' · con apoderado' : ''}</div></td>
      <td>${c.titulares.map((t) => `<div>${t.aceptado_at ? '✓' : '…'} ${t.ficha_id ? `<a href="#/admin/${escapar(t.ficha_id)}">${escapar(t.nombre || '')}</a>` : escapar(t.nombre || '')} <span class="muted">${escapar([t.tipo_documento, t.numero_documento].join(' '))}${c.tipo === 'mancomunada' ? ` · ${pctTxt(t.porcentaje)}` : ''}${t.aceptado_at ? '' : t.user_id ? ' · falta aceptar' : ' · aún no es cliente'}</span></div>`).join('')}</td>
      <td><select data-estado="${escapar(c.id)}">${Object.entries(ESTADOS_CUENTA).map(([v, [l]]) => `<option value="${v}" ${v === c.estado ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td>${new Date(c.created_at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</td>
      <td class="der"><button class="btn btn-link" data-anexo="${escapar(c.id)}">Anexo PDF</button>${linkOps(c)}${htmlCambios(c)}</td>
    </tr>`).join('') : '<tr><td colspan="5" class="muted">Aún no hay inversiones.</td></tr>';
  $('#filas').onchange = async (e) => {
    const sel = e.target.closest('[data-estado]'); if (!sel) return;
    try { await cambiarEstadoCuenta(sel.dataset.estado, sel.value); aviso('Estado actualizado'); } catch (err) { aviso(err.message, 'error'); }
  };
  $('#filas').onclick = async (e) => {
    const cb = e.target.closest('[data-cambio-pdf]');
    if (cb) {
      const x = cambios.find((y) => y.id === cb.dataset.cambioPdf);
      return (await pdf()).descargarAnexoCambioCuenta({ ...x, cuenta: cuentas.find((y) => y.id === x.cuenta_id) }, { interno: true });
    }
    const b = e.target.closest('[data-anexo]'); if (!b) return;
    (await pdf()).descargarAnexoCuenta(cuentas.find((x) => x.id === b.dataset.anexo), { interno: true });
  };
}

function vistaLogin() {
  // Mismo estilo que el ingreso de inversionistas: fondo azul con imagen y formulario centrado.
  marco(`
    <div class="acceso">
      <div class="acceso-texto">
        <span class="eyebrow">Intranet Global Funding</span>
        <h1>Panel interno del equipo</h1>
        <ul class="acceso-pasos sin-num">
          <li><strong>✓</strong> Revisa las fichas de clientes, sus inversiones y actualizaciones.</li>
          <li><strong>✓</strong> Vincula operaciones y usa las herramientas comerciales.</li>
        </ul>
      </div>
      <div class="tarjeta acceso-form">
        <h2 class="acceso-titulo">Inicia sesión</h2>
        <form id="login" class="grid">
          <div class="campo w12"><label class="label" for="em">Correo</label><input id="em" type="email" autocomplete="username" required></div>
          <div class="campo w12"><label class="label" for="pw">Contraseña</label><input id="pw" type="password" autocomplete="current-password" required></div>
          <div class="w12"><button class="btn btn-pri ancho">Ingresar</button></div>
        </form>
        <p class="acceso-otro">Solo para personal autorizado de Global Funding.</p>
      </div>
    </div>`, { subtitulo: 'Panel interno' });
  document.body.classList.add('modo-flujo', 'modo-acceso');
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    try { await ingresar($('#em').value, $('#pw').value); router(); } catch (err) { aviso(err.message, 'error'); }
  };
}

async function vistaLista(usuario) {
  marco(`${pestanasAdmin('fichas')}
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
    const l = fichas.filter((f) => !q || `${f.nombre_completo} ${f.numero_documento} ${f.folio || ''}`.toLowerCase().includes(q));
    $('#filas').innerHTML = l.length ? l.map((f) => `
      <tr>
        <td><a href="#/admin/${f.id}">${escapar(f.nombre_completo || '(sin nombre)')}</a><div class="muted">${escapar(f.email || '')}</div></td>
        <td>${escapar([f.tipo_documento, f.numero_documento].filter(Boolean).join(' '))}${f.folio ? `<div class="muted">Folio ${escapar(f.folio)}</div>` : ''}</td>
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
    (await pdf()).descargarPDF(f.datos, { id, folio: f.folio, interno: true, estado: etqEstado(f.estado) });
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
      <div><a href="#/admin" class="volver">← Fichas</a><h1 id="tit">${escapar(registro?.nombre_completo || 'Nueva ficha')}</h1>${registro?.folio ? `<p class="muted">Folio ${escapar(registro.folio)}</p>` : ''}</div>
      <div class="lista-acc">
        <label class="estado-sel">Estado <select id="estado">${ESTADOS.map((e) => `<option value="${e.value}">${e.label}</option>`).join('')}</select></label>
      </div>
    </div>
    <section id="versiones" class="versiones" hidden></section>
    <form id="ficha" novalidate></form>
    <div class="barra"><div class="barra-in">
      <button type="button" class="btn btn-sec" id="b-pdf">Descargar PDF</button>
      ${id ? '<button type="button" class="btn btn-sec" id="b-firma">Enviar a firma (Keynua)</button>' : ''}
      <button type="button" class="btn btn-pri" id="b-guardar">Guardar</button>
    </div></div>`, { subtitulo: 'Panel interno' });

  const form = crearFormulario($('#ficha'), { interno: true });
  if (registro) form.cargar(await enlacesArchivos(structuredClone(registro.datos)));
  if (registro) pintarVersiones(registro);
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
    (await pdf()).descargarPDF(form.datos, { id, folio: registro?.folio, interno: true, estado: etqEstado($('#estado').value) });
  };
}

// Historial de versiones de la ficha: la original y una por cada actualización del cliente.
async function pintarVersiones(registro) {
  let acts = [];
  try { acts = await actualizacionesDeFicha(registro.id); } catch (err) { aviso(err.message, 'error'); }
  const caja = $('#versiones');
  if (!caja || !acts.length) return;
  const fh = (v) => new Date(v).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  const versiones = [
    { n: 1, fecha: registro.created_at, datos: acts[0].datos_anteriores, detalle: 'Ficha original' },
    ...acts.map((a, i) => ({ n: i + 2, fecha: a.created_at, datos: a.datos_nuevos, act: a,
      detalle: (a.cambios || []).map((c) => c.label).join(', ') || `${(a.campos || []).length} dato(s)` })),
  ];
  caja.hidden = false;
  caja.innerHTML = `<h2>Historial de versiones</h2>
    <p class="muted">El cliente actualizó sus datos ${acts.length === 1 ? '1 vez' : `${acts.length} veces`}. Puedes descargar la ficha completa tal como quedó en cada versión y el anexo con los cambios.</p>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Versión</th><th>Fecha</th><th>Cambios</th><th></th></tr></thead><tbody>
    ${versiones.slice().reverse().map((v) => `<tr>
      <td><strong>Versión ${v.n}</strong>${v.n === versiones.length ? ' <span class="pill p-ok">Vigente</span>' : ''}</td>
      <td>${fh(v.fecha)}</td>
      <td>${escapar(v.detalle)}</td>
      <td class="der"><button class="btn btn-link" data-ver="${v.n}">Ficha completa (PDF)</button>${v.act ? `<button class="btn btn-link" data-ver-anexo="${v.n}">Anexo de cambios</button>` : ''}</td>
    </tr>`).join('')}</tbody></table></div>`;
  caja.onclick = async (e) => {
    const b = e.target.closest('[data-ver], [data-ver-anexo]'); if (!b) return;
    const v = versiones.find((x) => String(x.n) === (b.dataset.ver || b.dataset.verAnexo));
    const p = await pdf();
    if (b.dataset.ver) {
      // Los datos internos (código de cliente, UBO, etc.) son los de hoy: el cliente no los cambia.
      const internos = Object.fromEntries(seccionesDe('cliente').filter((x) => x.interno).flatMap((x) => x.campos)
        .filter((c) => c.id in (registro.datos || {})).map((c) => [c.id, registro.datos[c.id]]));
      const d = { ...v.datos, ...internos };
      p.descargarPDF(d, { id: registro.id, folio: registro.folio, interno: true, estado: `Versión ${v.n} · ${fh(v.fecha)}`, sufijo: `v${v.n}` });
    } else {
      p.descargarAnexoActualizacion({ ...v.act, ficha: registro }, { interno: true });
    }
  };
}

// ---------------- Router ----------------
function router() {
  document.body.classList.remove('modo-flujo', 'modo-acceso', 'modo-plataforma', 'modo-actualizar');
  const ruta = location.hash.replace(/^#/, '') || '/';
  window.scrollTo(0, 0);
  const legales = ['/terminos', '/privacidad', '/declaracion', '/nueva-clave'];
  // El panel del equipo ya no se abre desde la plataforma de inversionistas: se va a /intranet.
  if (EN_PLATAFORMA && ruta.startsWith('/admin')) { location.replace(location.pathname.replace(/\/plataforma(\/.*)?$/, '/intranet/') + location.hash); return; }
  if (EN_INTRANET && !ruta.startsWith('/admin') && !legales.includes(ruta)) { history.replaceState(null, '', '#/admin'); vistaAdmin('/admin'); return; }
  if (ruta.startsWith('/admin')) vistaAdmin(ruta);
  else if (ruta === '/terminos') marco(htmlLegal(TERMINOS), { subtitulo: 'Términos y condiciones' });
  else if (ruta === '/privacidad') marco(htmlLegal(PRIVACIDAD), { subtitulo: 'Política de privacidad' });
  else if (ruta === '/declaracion') marco(htmlLegal(DECLARACION), { subtitulo: 'Declaración de conocimiento' });
  else if (ruta === '/nueva-clave') vistaNuevaClave();
  else if (ruta === '/registro') vistaRegistro();
  else if (ruta === '/cuentas/nueva') vistaAbrirCuenta();
  else if (ruta === '/mis-datos') vistaActualizarDatos();
  else if (/^\/inversion\/[^/]+\/modificar$/.test(ruta)) vistaModificarCuenta(decodeURIComponent(ruta.split('/')[2]));
  else if (ruta.startsWith('/inversion/')) vistaInversion(decodeURIComponent(ruta.slice('/inversion/'.length)));
  else vistaInicio(ruta);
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
  if (!a || !a.closest('#ficha, #dlg-legal, .acceso-form, .dlg-codigo')) return;
  e.preventDefault();
  abrirLegal(a.getAttribute('href').slice(2));
});
window.addEventListener('hashchange', router);
// Volviendo del enlace de "olvidé mi contraseña": pedir la nueva.
alCambiarSesion((evento) => { if (evento === 'PASSWORD_RECOVERY') location.hash = '#/nueva-clave'; });
// Tras confirmar el correo o cambiar la contraseña, Supabase vuelve con ?code=…; se limpia de la barra de direcciones.
if (new URLSearchParams(location.search).has('code')) setTimeout(() => history.replaceState(null, '', location.pathname + location.hash), 1500);
// Lee el interruptor del código antes de pintar (si falla, queda encendido como antes).
codigoPorCorreo().then((v) => { CON_CODIGO = v; }).catch(() => {}).finally(router);
