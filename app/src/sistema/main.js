// Pantallas de la plataforma y de la intranet, iguales a las de la maqueta. Lo propio de nuestro servidor está en db.js.
import '@fontsource-variable/manrope';
import './style.css';
import './propio.css';
import '../comun/aviso-prueba.js';
import logoColor from './assets/logo-color.svg?raw';
import logoNegativo from './assets/logo-negativo.svg?raw';
import { crearFormulario } from './form.js';
import { PANTALLAS, ETAPAS, PANTALLAS_CUENTA, ETAPAS_CUENTA, PANTALLAS_CAMBIO_CUENTA, ETAPAS_CAMBIO_CUENTA } from './flujo.js';
import { TERMINOS, PRIVACIDAD, DECLARACION, DOCUMENTOS, htmlLegal } from '../../compartido/legal.js';
import { nombreCompleto, validar, seccionesDe, hayCuentaCompartida, CUENTA_COMPARTIDA } from '../../compartido/schema.js';
import {
  MODO_DEMO, enviarFicha, sesionActual, ingresar, salir, listarFichas, obtenerFicha, guardarFicha, enviarAFirma, enlacesArchivos,
  registrarse, verificarRegistro, reenviarCodigoRegistro, recuperarClave, cambiarClave, miFicha, enviarCodigo, verificarCodigo, abrirCuenta, misCuentas,
  misInvitaciones, aceptarCuenta, esStaff, listarCuentas, cambiarEstadoCuenta, entrarComoInvitado, INVITADOS_DEMO, ETAPAS_DEMO,
  actualizarMisDatos, misActualizaciones, listarActualizaciones, cambiarEstadoActualizacion, actualizacionesDeFicha,
  proponerCambioCuenta, eliminarCuentaPendiente, cambiosDeCuentas, listarCambiosCuentas, aceptarCambioCuenta, rechazarCambioCuenta,
  listarOperaciones, misOperaciones, guardarOperacion, eliminarOperacion, cargarDocumento, quitarDocumento, registrarPagos, quitarPago, codigoPorCorreo, aceptoEnRegistro,
  listarProspectos, actualizarProspecto, listarReclamos, responderReclamo, registrarActividad, listarActividad,
  ultimaRevisionAccesos, listarEquipo, darAccesoEquipo, retirarAccesoEquipo,
  datosInicio, pendientes, listarSolicitudes, cambiarEstadoSolicitud, descargar, firmaDeFicha, listarFirmas, anularFirma, simularFirma, confirmarIngreso, reenviarCodigoIngreso,
  prepararBorrador, leerBorrador, guardarBorrador, borrarBorrador, contactoDeLaWeb, mantenerSesion,
} from './db.js';
import { cambiosFicha, cambiosCuenta, BLOQUEADOS, DE_LA_FIRMA, lleno } from '../../compartido/cambios.js';
import { cronogramaDe, vencimientoDe } from '../../compartido/cronograma.js';
import { hoyLima } from '../../compartido/pagos.js';
import { DOCUMENTOS_FIRMA, DOCUMENTOS_INVERSION, ESTADOS_ENVIO, MAXIMO_ENVIO, PESO_SEGURO, nombreDocumento } from '../../compartido/documentos.js';
import { FONDOS } from '../../compartido/fondos.js';
import { nombreTitulo } from '../../compartido/operaciones.js';
import { ESTADOS_OPE, ICONOS, INSTRUMENTOS, PERIODICIDAD, SIMBOLO, alternarOjo, conteoTxt, escapar, estadoOpe, fechaISO, htmlCronograma, htmlResumen, montoTxt, pintarInversiones, situacionTxt, tasaTxt, totalesVigentes } from './inversiones.js';
import { PLAZOS, plazosPara, PRODUCTOS, TIPOS_INVERSIONISTA, frecuenciasPara, simular, irTxt, AVISO_SIMULACION } from '../../compartido/simulador.js';
import { ESTADOS_SOLICITUD, nombreDerecho } from '../../compartido/derechos.js';
import { ESTADOS_PROSPECTO, etapaProspecto, textoRango } from '../../compartido/prospectos.js';

const $ = (s, r = document) => r.querySelector(s);
// El panel del equipo vive en su propia dirección (/intranet), separada del registro e ingreso de inversionistas
// (/plataforma). Es la misma aplicación: en /intranet todo lleva al panel interno.
const EN_INTRANET = /\/intranet(\/|$)/.test(location.pathname);
const EN_PLATAFORMA = /\/plataforma(\/|$)/.test(location.pathname);
if (EN_INTRANET) document.title = 'Intranet · Global Funding';
const app = $('#app');
const BORRADOR = 'ficha'; // los borradores se guardan cifrados en el servidor, no en el navegador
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

// Las confirmaciones llevan código por correo. La maqueta puede apagarlo; nuestro servidor siempre lo pide.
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
    <footer class="pie"><a href="../">Global Funding</a> · Lima, Perú${EN_INTRANET ? '' : ' · <a class="pie-derechos" href="/datos-personales.html" target="_blank" rel="noopener">Sus derechos sobre sus datos</a>'}</footer>`;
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
  const guardarLocal = (d) => { guardarBorrador(claveBorrador, { ...d, _paso: form?.paso || 0 }); };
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
      if (ok !== false) { clearTimeout(t); borrarBorrador(claveBorrador); }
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
  const borrador = leerBorrador(claveBorrador);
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
  const correoPrevio = contactoDeLaWeb().email || '';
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
          <div class="campo w12"><label class="label" for="pw">Contraseña</label><input id="pw" type="password" autocomplete="${crear ? 'new-password' : 'current-password'}" required${crear ? ' minlength="8"' : ''}>${crear ? '<div class="help">Mínimo 8 caracteres.</div>' : ''}</div>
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
          <p class="muted">Otros clientes de ejemplo: ${ETAPAS_DEMO.map(([quien, nombre, que]) => `<button type="button" class="btn btn-link en-linea" data-invitado="${quien}">${escapar(nombre)}</button> (${escapar(que)})`).join(', ')}.</p>
        </div>` : ''}
      </div>
    </div>`, { subtitulo: crear ? 'Registro de clientes' : 'Iniciar sesión' });
  document.body.classList.add('modo-flujo', 'modo-acceso');
  $('#f-acceso').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#em').value.trim().toLowerCase(); const pw = $('#pw').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return aviso('Ingresa un correo válido', 'error');
    if (crear && pw.length < 8) return aviso('La contraseña debe tener al menos 8 caracteres', 'error');
    if (crear && pw !== $('#pw2').value) return aviso('Las contraseñas no coinciden', 'error');
    if (crear && [...document.querySelectorAll('[data-acepta]')].some((x) => !x.checked)) return aviso('Para crear tu usuario, marca las dos casillas de aceptación', 'error');
    const b = $('#b-acceso'); b.disabled = true;
    try {
      if (crear) {
        const r = await registrarse(email, pw);
        if (r.codigo) { pasoCodigoRegistro(email, r.demo); return; }
      } else { const r = await ingresar(email, pw); pasoCodigoIngreso('#f-acceso', email, r.demo); return; }
    } catch (err) { aviso(err.message, 'error'); }
    b.disabled = false;
  };
  enlazarAcceso();
}

// Un doble clic no debe pedir dos códigos: el segundo anula al primero y los correos pueden llegar en otro orden.
async function unaVez(boton, tarea) {
  if (boton.disabled) return;
  boton.disabled = true;
  try { await tarea(); } catch (err) { aviso(err.message, 'error'); } finally { boton.disabled = false; }
}

// Botones comunes a los dos ingresos: demostración y contraseña olvidada.
function enlazarAcceso() {
  document.querySelectorAll('[data-invitado]').forEach((b) => {
    b.onclick = async () => { try { await entrarComoInvitado(b.dataset.invitado); location.hash = '#/'; router(); } catch (err) { aviso(err.message, 'error'); } };
  });
  const bo = $('#b-olvide');
  if (bo) bo.onclick = async () => {
    const email = $('#em').value.trim().toLowerCase();
    if (!email) return aviso('Escribe tu correo primero', 'error');
    await unaVez(bo, async () => { const r = await recuperarClave(email); vistaNuevaClave(email, r.demo); aviso(`Si ${email} tiene un usuario, le enviamos un código para crear una nueva contraseña`); });
  };
}

// Segundo paso del registro: confirmar el correo con el código de 6 dígitos.
function pasoCodigoRegistro(email, codigoDemo) {
  pasoCodigo('#f-acceso', email, codigoDemo, {
    titulo: 'Confirma tu correo', texto: 'Ingrésalo para confirmar tu correo y continuar con tu ficha.',
    destino: '#/registro', verificar: (c) => verificarRegistro(email, c), reenviar: () => reenviarCodigoRegistro(email), volver: () => vistaAcceso('crear'),
  });
}
// Segundo paso del ingreso, de clientes y del equipo: la contraseña sola no abre la sesión.
function pasoCodigoIngreso(formulario, email, codigoDemo) {
  pasoCodigo(formulario, email, codigoDemo, {
    titulo: 'Escribe tu código', texto: 'Ingrésalo para entrar.',
    verificar: confirmarIngreso, reenviar: reenviarCodigoIngreso, volver: () => (EN_INTRANET ? vistaLogin() : vistaAcceso('ingresar')),
  });
}
function pasoCodigo(formulario, email, codigoDemo, { titulo, texto, verificar, reenviar, volver, destino = '#/' }) {
  $(formulario).hidden = true;
  $('.acceso-titulo').textContent = titulo;
  const otro = $('.acceso-otro'); if (otro) otro.hidden = true;
  const demoTxt = (c) => (c ? ` <span class="demo-codigo">Modo demostración: tu código es ${c}</span>` : '');
  $('#acceso-msg').innerHTML = `
    <form id="f-codigo" class="grid" novalidate>
      <p class="w12 cod-texto">Te enviamos un código de 6 dígitos a <strong>${escapar(email)}</strong>. ${escapar(texto)}<span id="cod-demo">${demoTxt(codigoDemo)}</span></p>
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
    try { await verificar(c); location.hash = destino; router(); } catch (err) { aviso(err.message, 'error'); b.disabled = false; }
  };
  $('#b-reenviar').onclick = (e) => unaVez(e.currentTarget, async () => {
    const r = await reenviar(); $('#cod-demo').innerHTML = demoTxt(r.demo); aviso(`Te enviamos un nuevo código a ${email}. Usa solo el último.`);
  });
  $('#b-cambiar').onclick = volver;
}

function vistaNuevaClave(email, codigoDemo) {
  if (!email) { location.hash = EN_INTRANET ? '#/admin' : '#/ingresar'; return; }
  marco(`<div class="tarjeta login"><h1>Crea una nueva contraseña</h1>
    <p class="cod-texto">Escribe el código de 6 dígitos que enviamos a <strong>${escapar(email)}</strong>.${codigoDemo ? ` <span class="demo-codigo">Modo demostración: tu código es ${codigoDemo}</span>` : ''}</p>
    <form id="f-clave" class="grid" novalidate><div class="campo w12"><label class="label" for="cod-clave">Código</label><input id="cod-clave" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></div>
    <div class="campo w12"><label class="label" for="pw">Nueva contraseña</label><input id="pw" type="password" autocomplete="new-password" minlength="8" required><div class="help">Mínimo 8 caracteres.</div></div>
    <div class="w12"><button class="btn btn-pri ancho">Guardar contraseña</button></div></form></div>`, { subtitulo: 'Nueva contraseña' });
  $('#f-clave').onsubmit = async (e) => {
    e.preventDefault();
    if ($('#pw').value.length < 8) return aviso('La contraseña debe tener al menos 8 caracteres', 'error');
    try { await cambiarClave(email, $('#cod-clave').value, $('#pw').value); aviso('Contraseña actualizada. Ya puedes iniciar sesión.'); if (EN_INTRANET) vistaLogin(); else { location.hash = '#/ingresar'; vistaAcceso('ingresar'); } } catch (err) { aviso(err.message, 'error'); }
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
  await prepararBorrador(BORRADOR);
  const aceptaciones = yaAcepto ? { acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true } : {};
  vistaFlujo({
    pantallas: yaAcepto ? PANTALLAS.filter((p) => p.id !== 'correo') : PANTALLAS, etapas: ETAPAS, grupo: 'cliente',
    claveBorrador: BORRADOR, subtitulo: 'Ficha de cliente · Persona natural', acciones: accionesUsuario(u),
    inicial: (borrador) => ({ ...(borrador || previa?.datos || contactoDeLaWeb()), ...aceptaciones, email: u.email }),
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
      <p>Si encuentras algún error, puedes corregirlo directamente desde tu plataforma, en "Completar ficha". Si necesitas apoyo, contacta a tu asesor(a) a cargo.</p>
      <div class="acciones"><a class="btn btn-pri" href="#/">Ir a mi plataforma</a><button class="btn btn-sec" id="b-pdf">Descargar copia en PDF</button></div>
    </div>`, { subtitulo: 'Ficha de cliente' });
  $('#b-pdf').onclick = async () => (await pdf()).descargarPDF(datos, { id, folio, estado: 'Enviada' });
}

// ---------------- Plataforma del inversionista ----------------
// El cliente ve dos estados de su ficha (Kevin, 28/12/2026). Mientras no la firme, "Completar ficha" le dice qué falta.
const FALTA_FICHA = {
  aprobada: 'Su ficha ya está aprobada. Le llegará un correo de Keynua para que la firme.',
  en_firma: 'Le enviamos su ficha por Keynua. Revise su correo y fírmela para completar su registro.',
};
const EN_REVISION = 'Ya recibimos su ficha y la estamos revisando. Cuando esté aprobada, se la enviaremos por Keynua para que la firme.';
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
async function datosPlataforma(subtitulo, { sinFicha = false } = {}) {
  const u = await sesionActual();
  if (!u) return null;
  let ficha = null;
  try { ficha = await miFicha(); } catch (err) { aviso(err.message, 'error'); }
  if (!ficha && !sinFicha) { location.hash = '#/registro'; return null; }
  vigilarInactividad();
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
    <h2>${escapar(i.abierta_por || 'Otro cliente')} le agregó como cotitular</h2>
    <p>${escapar(tipoCuenta(i))}${i.porcentaje != null ? ` · su participación: ${pctTxt(i.porcentaje)}` : ''}. Para que la inversión quede activa, confirme su participación${CON_CODIGO ? ' con un código que le enviaremos a su correo' : ' aquí'}.</p></div>
    <button class="btn btn-pri" data-aceptar="${escapar(i.cuenta_id)}">${conCodigo('Aceptar')}</button>
  </section>`;

const listaTitulares = (c) => `<ul class="pl-titulares">${c.titulares.map((x) => `<li><span class="${x.aceptado_at ? 'ok' : 'pend'}">${x.aceptado_at ? '✓' : '…'}</span> ${escapar(x.nombre || x.email || '')}${c.tipo === 'mancomunada' && x.porcentaje != null ? ` <span class="muted">${pctTxt(x.porcentaje)}</span>` : ''}${x.aceptado_at ? '' : ' <span class="muted">· falta aceptar</span>'}</li>`).join('')}</ul>`;

async function vistaInicio(ruta) {
  const u = await sesionActual();
  if (!u) return vistaAcceso(['/registrate', '/crear-cuenta'].includes(ruta) ? 'crear' : 'ingresar');
  const p = await datosPlataforma('Inicio', { sinFicha: true });
  if (!p) return;
  const { ficha, cuentas, invitaciones, acts, cambios, u: yo } = p;
  const ops = ficha ? await misOperaciones().catch(() => []) : [];
  const porAceptar = (c) => cambios.some((x) => x.cuenta_id === c.id && x.estado === 'pendiente' && !(x.aceptaciones || []).some((a) => a.user_id === yo.id));
  const nombre = ficha?.datos?.nombres || '';
  const mancomunadas = cuentas.filter((c) => c.tipo === 'mancomunada');
  const invirtio = ops.length > 0; const firmada = ficha?.estado === 'firmada';
  const individuales = ops.filter((o) => o.modalidad === 'individual');
  const botones = invirtio || firmada
    ? `<button type="button" class="pl-enlace" data-descargar-ficha>${ICONOS.descargar}Descargar ficha</button><a class="pl-enlace" href="#/mis-datos">${ICONOS.lapiz}Actualizar ficha</a>${individuales.length ? '<a class="btn btn-pri" href="#/inversion/individual">Ver inversiones</a>' : ''}`
    : '<button type="button" class="btn btn-pri" data-completar>Completar ficha</button>';
  $('.plataforma').classList.toggle('cifras-ocultas', invirtio);
  $('.plataforma').innerHTML = `
    <section class="pl-hero">
      <div><h1>Hola${nombre ? `, ${escapar(nombre)}` : ''}</h1>
      <p>${invirtio ? 'Desde aquí puede consultar sus inversiones, descargar o actualizar su ficha de registro y agregar una ficha mancomunada.'
    : 'Aquí puede ver el estado de su ficha de registro. Cuando realice su primera inversión, también podrá consultarla desde este panel.'}</p></div>
    </section>
    ${invitaciones.map(tarjetaInvitacion).join('')}
    ${invirtio ? htmlResumen(ops) : ''}
    <h2 class="pl-titulo">Modalidades de inversión</h2>
    <div class="pl-modalidades">
      <section class="pl-card pl-mod">
        <span class="pl-mod-ico">${ICONOS.persona}</span>
        <div class="pl-mod-txt"><h3>Inversión individual${invirtio ? '' : ` <span class="pill p-${firmada ? 'ok' : 'alerta'}">${firmada ? 'Ficha firmada' : 'Ficha pendiente'}</span>`}</h3>${individuales.length ? `<p>${conteoTxt(individuales)}</p>` : ''}</div>
        <div class="pl-mod-acc">${botones}</div>
      </section>
      ${mancomunadas.map((c) => {
        const [e, t] = ESTADOS_CUENTA[c.estado] || [c.estado, 'info'];
        const suyas = ops.filter((o) => o.cuenta_id === c.id);
        return `<section class="pl-card pl-mod">
          <span class="pl-mod-ico">${ICONOS.personas}</span>
          <div class="pl-mod-txt"><h3>Inversión mancomunada <span class="pill p-${t}">${escapar(e)}</span></h3>
          <p>${suyas.length ? conteoTxt(suyas) : escapar(tipoCuenta(c))}</p>
          ${listaTitulares(c)}
          ${porAceptar(c) ? '<p class="pl-aviso-cambio">Hay un cambio de datos esperando su aceptación</p>' : ''}</div>
          <div class="pl-mod-acc"><a class="btn btn-pri" href="#/inversion/${escapar(c.id)}">${suyas.length ? 'Ver inversiones' : 'Ver datos'}</a></div>
        </section>`;
      }).join('')}
      ${ficha ? '<a class="pl-agregar" href="#/cuentas/nueva"><span aria-hidden="true">+</span><strong>Inversión mancomunada</strong><small>Con otra u otras personas, con o sin apoderado</small></a>' : ''}
    </div>`;
  $('.plataforma').onclick = (e) => {
    const ac = e.target.closest('[data-aceptar]');
    if (ac) return aceptarInvitacion(ac.dataset.aceptar, () => vistaInicio('/'));
    const ojo = e.target.closest('[data-ojo]'); if (ojo) return alternarOjo(ojo);
    if (e.target.closest('[data-descargar-ficha]')) return descargarFicha(ficha, acts);
    if (e.target.closest('[data-completar]')) {
      if (!ficha || ficha.estado === 'observada') { location.hash = '#/registro'; return; }
      const dlg = dialogo('Su ficha está pendiente de firma', `<p>${FALTA_FICHA[ficha.estado] || EN_REVISION}</p><p>Si necesita corregir algo, todavía puede hacerlo.</p>`,
        '<button type="button" class="btn btn-sec" data-copia>Descargar copia</button><a class="btn btn-pri" href="#/mis-datos" data-cerrar>Revisar mis datos</a>');
      $('[data-copia]', dlg).onclick = () => fichaPDF(ficha);
    }
  };
}

function dialogo(titulo, cuerpo, pie = '') {
  const dlg = document.createElement('dialog');
  dlg.className = 'dlg-legal dlg-codigo';
  dlg.innerHTML = `<button type="button" class="dlg-x" data-cerrar aria-label="Cerrar">×</button><div class="dlg-cuerpo"><h2>${escapar(titulo)}</h2>${cuerpo}</div><div class="dlg-pie">${pie}</div>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) dlg.close(); });
  dlg.showModal();
  return dlg;
}
const fichaPDF = async (f) => (await pdf()).descargarPDF(f.datos, { id: f.id, folio: f.folio, estado: f.estado === 'firmada' ? 'Firmada' : 'Pendiente de firma' });

// La ficha sola se descarga de frente; si además hay documentos firmados o anexos, se elige.
function descargarFicha(ficha, acts) {
  const firmados = ficha.firmados || [];
  if (!firmados.length && !acts.length) return fichaPDF(ficha);
  const dlg = dialogo('Descargar ficha', `<ul class="pl-docs">
    ${firmados.some((d) => d.documentos.includes('ficha')) ? '' : '<li><strong>Ficha de registro</strong><span class="docs-acc"><button type="button" class="btn btn-link" data-ficha>Descargar</button></span></li>'}
    ${firmados.map((d) => `<li><strong>${escapar(nombresDe(d.documentos))}${d.simulado ? ' (prueba)' : ''}</strong><span class="docs-acc"><a href="/api/archivos/${escapar(d.archivo)}" download>Descargar</a></span></li>`).join('')}
    ${acts.map((a) => `<li><strong>Anexo: actualización del ${fechaCorta(a.created_at)}</strong><span class="docs-acc"><button type="button" class="btn btn-link" data-act="${escapar(a.id)}">Descargar</button></span></li>`).join('')}</ul>`,
  '<button type="button" class="btn btn-sec" data-cerrar>Cerrar</button>');
  dlg.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ficha]')) fichaPDF(ficha);
    const a = e.target.closest('[data-act]');
    if (a) (await pdf()).descargarAnexoActualizacion({ ...acts.find((x) => x.id === a.dataset.act), ficha });
  });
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

const pesoTxt = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toLocaleString('es-PE', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// Un PDF se abre en otra pestaña; un Word solo se descarga
const enlacesDocumento = (d) => `<span class="docs-acc">${d.formato === 'PDF' ? `<a href="/api/archivos/${escapar(d.id)}?ver=1" target="_blank" rel="noopener" aria-label="Ver ${escapar(nombreDocumento(d.tipo))}, se abre en otra pestaña">Ver</a>` : ''}<a href="/api/archivos/${escapar(d.id)}" download aria-label="Descargar ${escapar(nombreDocumento(d.tipo))}">Descargar</a></span>`;

// Apartado de una inversión: condiciones, fondo, documentos cargados y cronograma.
async function vistaTitulo(ref, opId) {
  const p = await datosPlataforma('Detalle de inversión');
  if (!p) return;
  const cuenta = ref === 'individual' ? p.cuentas.find((c) => c.inicial) : p.cuentas.find((c) => c.id === ref);
  const o = (await misOperaciones().catch(() => [])).find((x) => x.id === opId && x.cuenta_id === cuenta?.id);
  if (!o) { aviso('No encontramos esa inversión', 'error'); location.hash = '#/'; return; }
  const dato = (etiqueta, valor) => (valor ? `<div><dt>${etiqueta}</dt><dd>${escapar(valor)}</dd></div>` : '');
  const descripcion = Object.hasOwn(FONDOS, o.fondo || '') ? FONDOS[o.fondo] : '';
  $('.plataforma').innerHTML = `<a class="pl-volver" href="#/inversion/${escapar(ref)}">← Volver a mis inversiones</a>
    <section class="pl-card pl-det">
      <h2 class="pl-det-tit">${escapar(nombreTitulo(o) || INSTRUMENTOS[o.instrumento])} ${estadoOpe(o)}</h2>
      ${descripcion ? `<p class="pl-fondo">${escapar(descripcion)}</p>` : ''}
      <dl class="pl-datos">
        ${dato('Monto invertido', montoTxt(o.moneda, o.monto))}
        ${dato('Tasa nominal anual', o.tasa_anual == null ? '' : tasaTxt(o))}
        ${dato('Periodicidad', PERIODICIDAD[o.periodicidad_pago])}
        ${dato('Inicio', fechaISO(o.fecha_emision))}
        ${dato('Vencimiento', o.fecha_vencimiento && fechaISO(o.fecha_vencimiento))}
        ${dato('Código de certificado', o.codigo_valor)}
        ${dato('N° de valores', o.numero_valores?.toLocaleString('es-PE'))}
      </dl>
      ${o.documentos.length ? `<details class="pl-desplegable" open><summary>Documentos (${o.documentos.length})</summary>
        <ul class="pl-docs">${o.documentos.map((d) => `<li><strong>${escapar(nombreDocumento(d.tipo))}</strong>${enlacesDocumento(d)}</li>`).join('')}</ul></details>` : ''}
    </section>
    ${o.cronograma ? htmlCronograma(o, o.cronograma) : ''}`;
}

// Detalle de un tipo de inversión: la individual (ficha completa) o una mancomunada.
async function vistaInversion(id) {
  const p = await datosPlataforma('Mis inversiones');
  if (!p) return;
  const { ficha, cuentas, invitaciones, cambios, u } = p;
  const ops = await misOperaciones().catch(() => []);
  const volver = '<a class="pl-volver" href="#/">← Volver a mi panel</a>';
  if (id === 'individual') {
    if (ficha.estado === 'observada') { location.hash = '#/registro'; return; }
    const ind = cuentas.find((c) => c.inicial) || null;
    $('.plataforma').innerHTML = `${volver}
      <div class="pl-quien"><h1>Mis inversiones individuales</h1><p>${[ficha.nombre_completo, ind?.codigo].filter(Boolean).map(escapar).join(' · ')}</p></div>
      <div id="mis-inversiones"></div>`;
    pintarInversiones($('#mis-inversiones'), 'individuales', ops.filter((o) => o.cuenta_id === ind?.id), 'individual');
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
        <p class="muted pl-mini">Sus datos personales se actualizan desde <a href="#/">su panel</a>, en "Actualizar ficha".</p></div>
        <div class="pl-acc">${c.codigo && !cambios.some((x) => x.cuenta_id === c.id && x.estado === 'pendiente') ? `<a class="btn btn-pri" href="#/inversion/${escapar(c.id)}/modificar">Modificar datos de la inversión</a>` : ''}<button class="btn btn-sec" data-anexo>Descargar anexo</button>${!c.codigo && c.abierta_por === u.id ? '<button class="btn btn-link btn-peligro" data-eliminar>Eliminar inversión</button>' : ''}</div>
      </section>
      ${tarjetaCambios(c, cambios.filter((x) => x.cuenta_id === c.id), u)}
      <div class="pl-quien"><h1>Mis inversiones mancomunadas</h1><p>${escapar(codigoInv(c))}</p></div>
      <div id="mis-inversiones"></div>`;
    pintarInversiones($('#mis-inversiones'), 'mancomunadas', ops.filter((o) => o.cuenta_id === c.id), c.id);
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
  await prepararBorrador(`cambio:${id}`);
  vistaFlujo({
    pantallas: PANTALLAS_CAMBIO_CUENTA, etapas: ETAPAS_CAMBIO_CUENTA, grupo: 'cuenta',
    claveBorrador: `cambio:${id}`, subtitulo: `Modificar inversión ${c.codigo}`, acciones: accionesUsuario(u),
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
      const br = e.target.closest('[data-reenviar]'); if (br) return unaVez(br, enviar);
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
    unaVez($('[data-reenviar]', dlg), enviar);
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
  await prepararBorrador('actualizacion');
  const form = vistaFlujo({
    pantallas, etapas: ETAPAS, grupo: 'cliente',
    claveBorrador: 'actualizacion', subtitulo: 'Actualizar ficha', acciones: accionesUsuario(u),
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
      <div class="acciones"><a class="btn btn-pri" href="#/">Ir a mi plataforma</a><button class="btn btn-sec" id="b-act-pdf">Descargar anexo (PDF)</button></div>
    </div>`, { subtitulo: 'Actualizar ficha' });
  $('#b-act-pdf').onclick = async () => (await pdf()).descargarAnexoActualizacion(act);
}

// ---------------- Apertura de cuenta ----------------
async function vistaAbrirCuenta() {
  const u = await sesionActual();
  if (!u) { location.hash = '#/ingresar'; return; }
  const ficha = await miFicha().catch(() => null);
  if (!ficha) { location.hash = '#/registro'; return; }
  await prepararBorrador('cuenta');
  vistaFlujo({
    pantallas: PANTALLAS_CUENTA, etapas: ETAPAS_CUENTA, grupo: 'cuenta',
    claveBorrador: 'cuenta', subtitulo: 'Nueva inversión mancomunada', acciones: accionesUsuario(u),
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
  const usuario = await sesionActual();
  if (!usuario) return vistaLogin();
  if (!(await esStaff())) {
    marco(`<div class="tarjeta login"><h1>Sin acceso</h1><p>Tu usuario no es parte del equipo de Global Funding.</p><button class="btn btn-sec" id="b-salir">Salir</button></div>`, { subtitulo: 'Panel interno' });
    enlazarSalir();
    return;
  }
  vigilarInactividad();
  const [, , id, sub] = ruta.split('/').map((x) => (x ? decodeURIComponent(x) : x));
  if (!id) return vistaInicioAdmin(usuario);
  if (id === 'fichas') return vistaLista(usuario, sub);
  if (id === 'firmas') return vistaFirmasAdmin(usuario);
  if (id === 'cuentas') return vistaCuentasAdmin(usuario);
  if (id === 'actualizaciones') return vistaActualizacionesAdmin(usuario);
  if (id === 'herramientas') return vistaSimulador(usuario);
  if (id === 'operaciones') return vistaOperacionesAdmin(usuario, sub);
  if (id === 'prospectos') return vistaProspectosAdmin(usuario, sub);
  if (id === 'reclamos') return vistaReclamosAdmin(usuario, sub);
  if (id === 'solicitudes') return vistaSolicitudesAdmin(usuario, sub);
  if (id === 'equipo') return vistaEquipoAdmin(usuario);
  if (id === 'actividad') return vistaActividadAdmin(usuario, sub);
  return vistaEditor(id === 'nueva' ? null : id, usuario);
}

// ---------------- Intranet: menú lateral, contadores y cierre por inactividad ----------------
const ico = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  inicio: ico('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  fichas: ico('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  firmas: ico('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13 20h7"/>'),
  cuentas: ico('<path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18M12 3l9 5H3z"/>'),
  operaciones: ico('<path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6"/>'),
  actualizaciones: ico('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
  prospectos: ico('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 8v6M14 11h6"/>'),
  reclamos: ico('<path d="M4 4h16v12H8l-4 4z"/><path d="M12 8v3M12 13.5v.01"/>'),
  solicitudes: ico('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
  herramientas: ico('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h2M12 18h4"/>'),
  equipo: ico('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17.5 13.5l1.2 1.2 2.3-2.4"/>'),
  actividad: ico('<path d="M9 4h10M9 9h10M9 14h10M9 19h10M4.5 4h.01M4.5 9h.01M4.5 14h.01M4.5 19h.01"/>'),
  salir: ico('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>'),
  menu: ico('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  mas: ico('<path d="M12 5v14M5 12h14"/>'),
  flecha: ico('<path d="M9 6l6 6-6 6"/>'),
};
const MENU_ADMIN = [
  [null, [['inicio', '#/admin', 'Inicio']]],
  ['Clientes', [['fichas', '#/admin/fichas', 'Fichas'], ['firmas', '#/admin/firmas', 'Firmas'], ['cuentas', '#/admin/cuentas', 'Inversiones'], ['operaciones', '#/admin/operaciones', 'Operaciones'], ['actualizaciones', '#/admin/actualizaciones', 'Actualizaciones']]],
  ['Página web', [['prospectos', '#/admin/prospectos', 'Prospectos'], ['reclamos', '#/admin/reclamos', 'Libro de reclamaciones'], ['solicitudes', '#/admin/solicitudes', 'Datos personales']]],
  ['Comercial', [['herramientas', '#/admin/herramientas', 'Herramientas comerciales']]],
  ['Administración', [['equipo', '#/admin/equipo', 'Equipo con acceso'], ['actividad', '#/admin/actividad', 'Registro de actividad']]],
];

// Datos de todo el panel en una sola carga, guardados 60 segundos (para los contadores del menú y el Inicio).
let datosAdminCache = null;
function datosAdmin({ fresco = false } = {}) {
  if (fresco || !datosAdminCache || Date.now() - datosAdminCache.t > 60000) {
    // El servidor lo entrega en una sola consulta
    const p = datosInicio().catch((err) => { olvidarDatosAdmin(); aviso(err.message, 'error'); return { fichas: [], cuentas: [], ops: [], acts: [], prospectos: [], reclamos: [], solicitudes: [] }; });
    datosAdminCache = { t: Date.now(), p };
  }
  return datosAdminCache.p;
}
const olvidarDatosAdmin = () => { datosAdminCache = null; };
const pendientesDe = (d) => ({
  fichas: d.fichas.filter((f) => ['enviada', 'revision'].includes(f.estado)).length,
  cuentas: d.cuentas.filter((c) => c.estado === 'por_revisar').length,
  actualizaciones: d.acts.filter((a) => a.estado === 'por_revisar').length,
  prospectos: d.prospectos.filter((p) => p.estado === 'nuevo').length,
  reclamos: d.reclamos.filter((r) => r.estado !== 'respondido').length,
  solicitudes: d.solicitudes.filter((s) => !['atendida', 'denegada'].includes(s.estado)).length,
});

function marcoAdmin(activa, contenido, usuario) {
  document.body.classList.add('modo-admin');
  const nav = MENU_ADMIN.map(([titulo, items]) => `${titulo ? `<p class="adm-grupo">${escapar(titulo)}</p>` : ''}${items.map(([k, href, txt]) => `
      <a href="${href}" class="adm-item${k === activa ? ' activa' : ''}"${k === activa ? ' aria-current="page"' : ''}>${ICO[k]}<span>${escapar(txt)}</span><b class="adm-badge" data-badge="${k}" hidden></b></a>`).join('')}`).join('');
  app.innerHTML = `
    <a href="#contenido" class="saltar">Ir al contenido</a>
    <div class="adm">
      <aside class="adm-lat">
        <div class="adm-marca">
          <a href="#/admin" class="adm-logo" aria-label="Global Funding, inicio de la intranet">${logoNegativo}</a><span>Intranet</span>
          <button type="button" class="adm-menu-btn" aria-expanded="false" aria-controls="adm-nav">${ICO.menu}<span>Menú</span></button>
        </div>
        <nav class="adm-nav" id="adm-nav" aria-label="Intranet">${nav}</nav>
        <div class="adm-usuario"><span title="${escapar(usuario?.email || '')}">${escapar(usuario?.email || '')}</span><button type="button" class="adm-salir" id="b-salir">${ICO.salir}Cerrar sesión</button></div>
      </aside>
      <main class="adm-main" id="contenido">${contenido}</main>
    </div>`;
  const bm = $('.adm-menu-btn');
  bm.onclick = () => { const abierto = bm.getAttribute('aria-expanded') !== 'true'; bm.setAttribute('aria-expanded', String(abierto)); $('.adm-lat').classList.toggle('abierto', abierto); };
  const bs = $('#b-salir');
  if (bs) bs.onclick = async () => { await registrarActividad('salida'); await salir(); olvidarDatosAdmin(); location.hash = '#/admin'; router(); };
  // Solo las cantidades: abrir una pantalla no consulta los datos de todas las demás
  pendientes().then((d) => {
    for (const [k, n] of Object.entries(d)) {
      const b = document.querySelector(`[data-badge="${k}"]`);
      if (b) { b.hidden = !n; b.textContent = n; b.title = `${n} por atender`; }
    }
  }).catch(() => { /* el menú sirve igual sin contadores */ });
}

// Cierra la sesión tras 15 minutos sin uso, la del equipo y la del cliente (el servidor también la vence).
const INACTIVIDAD_MIN = 15;
let relojInactividad = null;
function vigilarInactividad() {
  if (relojInactividad) return;
  let ultimo = Date.now();
  const tocar = () => { ultimo = Date.now(); mantenerSesion(); };
  ['pointerdown', 'keydown', 'scroll', 'mousemove', 'touchstart'].forEach((ev) => window.addEventListener(ev, tocar, { passive: true }));
  relojInactividad = setInterval(async () => {
    if (Date.now() - ultimo < INACTIVIDAD_MIN * 60000) return;
    clearInterval(relojInactividad); relojInactividad = null;
    await registrarActividad('sesion_vencida');
    await salir(); olvidarDatosAdmin();
    location.hash = EN_INTRANET ? '#/admin' : '#/ingresar'; router();
    aviso(`Tu sesión se cerró después de ${INACTIVIDAD_MIN} minutos sin uso.`, 'error');
  }, 30000);
}

const diasDesde = (v) => Math.max(0, Math.floor((Date.now() - new Date(v).getTime()) / 86400000));
const haceTxt = (v) => { const d = diasDesde(v); return d === 0 ? 'Hoy' : d === 1 ? 'Ayer' : `Hace ${d} días`; };
const fechaHora = (v) => new Date(v).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
const chipsFiltro = (opciones, activo, base) => `<nav class="filtros" aria-label="Filtrar">${opciones.map(([v, l, n]) => `<a href="${base}${v ? `/${v}` : ''}" class="filtro${(activo || '') === v ? ' activo' : ''}">${escapar(l)} <b>${n}</b></a>`).join('')}</nav>`;

// ---------------- Inicio de la intranet ----------------
async function vistaInicioAdmin(usuario) {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Lima' }));
  const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  marcoAdmin('inicio', `
    <div class="lista-cab adm-cab">
      <div><h1>${saludo}</h1><p class="muted" id="ini-resumen">Revisando pendientes…</p></div>
      <div class="lista-acc"><a class="btn btn-sec" href="#/admin/herramientas">${ICO.herramientas} Simular inversión</a><a class="btn btn-pri" href="#/admin/nueva">${ICO.mas} Nueva ficha</a></div>
    </div>
    <div id="ini"><p class="muted">Cargando…</p></div>`, usuario);
  const d = await datosAdmin({ fresco: true });
  const pend = pendientesDe(d);
  const total = Object.values(pend).reduce((a, b) => a + b, 0);
  $('#ini-resumen').textContent = total ? `Hay ${total} ${total === 1 ? 'asunto' : 'asuntos'} por atender.` : 'Todo está al día.';
  const vigentes = d.ops.filter((o) => o.estado === 'vigente');
  const capital = Object.entries(vigentes.reduce((t, o) => ({ ...t, [o.moneda]: (t[o.moneda] || 0) + Number(o.monto) }), {})).sort(([a], [b]) => (a === 'PEN' ? -1 : b === 'PEN' ? 1 : 0));
  const fichasActivas = d.fichas.filter((f) => f.estado !== 'borrador');
  const firmadas = d.fichas.filter((f) => f.estado === 'firmada').length;
  const indiv = d.cuentas.filter((c) => c.tipo === 'individual').length;
  // Avisos: revisión de accesos (cada 6 meses), reclamos y prospectos sin atender.
  const avisos = [];
  if (d.revision !== undefined && (!d.revision || diasDesde(d.revision) > 180)) avisos.push(['Toca revisar los accesos.', 'Confirma al menos cada seis meses quién del equipo tiene acceso a la intranet.', '#/admin/equipo', 'Revisar accesos']);
  const recl = d.reclamos.filter((r) => r.estado !== 'respondido');
  if (recl.length) avisos.push([`${recl.length} ${recl.length === 1 ? 'reclamo' : 'reclamos'} sin responder.`, `El más antiguo llegó ${haceTxt(recl.at(-1).created_at).toLowerCase()}. Responde dentro del plazo legal.`, '#/admin/reclamos', 'Ver reclamos']);
  const datosPers = d.solicitudes.filter((s) => !['atendida', 'denegada'].includes(s.estado)).sort((a, b) => a.vence.localeCompare(b.vence));
  if (datosPers.length) avisos.push([`${datosPers.length} ${datosPers.length === 1 ? 'solicitud' : 'solicitudes'} sobre datos personales.`, `La primera vence el ${fechaCorta(datosPers[0].vence)}.`, '#/admin/solicitudes', 'Ver solicitudes']);
  // Por revisar: lo que más tiempo lleva esperando primero.
  const cola = [
    ...d.fichas.filter((f) => ['enviada', 'revision'].includes(f.estado)).map((f) => ({ t: f.updated_at, ico: 'fichas', nom: f.nombre_completo, det: `Ficha ${f.folio || ''} ${f.estado === 'revision' ? 'en revisión' : 'por revisar'}`, href: `#/admin/${f.id}` })),
    ...d.cuentas.filter((c) => c.estado === 'por_revisar').map((c) => ({ t: c.created_at, ico: 'cuentas', nom: c.titulares.map((x) => x.nombre).filter(Boolean).join(', '), det: `Inversión ${codigoInv(c)} · ${tipoCuenta(c).toLowerCase()} por revisar`, href: '#/admin/cuentas' })),
    ...d.acts.filter((a) => a.estado === 'por_revisar').map((a) => ({ t: a.created_at, ico: 'actualizaciones', nom: a.ficha?.nombre_completo, det: 'Actualización de datos por revisar', href: '#/admin/actualizaciones' })),
    ...d.prospectos.filter((p) => p.estado === 'nuevo').map((p) => ({ t: p.created_at, ico: 'prospectos', nom: p.nombre || p.celular, det: 'Prospecto nuevo de la web, sin contactar', href: '#/admin/prospectos' })),
  ].sort((a, b) => new Date(a.t) - new Date(b.t));
  const porEstado = ESTADOS.map((e) => [e, d.fichas.filter((f) => f.estado === e.value).length]).filter(([, n]) => n);
  const maxEstado = Math.max(1, ...porEstado.map(([, n]) => n));
  const limite = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
  const hoyISO = new Date().toISOString().slice(0, 10);
  const vencen = vigentes.filter((o) => o.fecha_vencimiento && o.fecha_vencimiento >= hoyISO && o.fecha_vencimiento <= limite).sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));
  const cuentaDe = (o) => d.cuentas.find((c) => c.id === o.cuenta_id);
  $('#ini').innerHTML = `
    <section class="ini-kpis">
      <div class="ini-kpi grande"><span>Capital vigente registrado</span>${capital.length ? capital.map(([m, v]) => `<strong>${montoTxt(m, v)}</strong>`).join('') : '<strong>Sin títulos</strong>'}<small>${vigentes.length} ${vigentes.length === 1 ? 'título valor vigente' : 'títulos valor vigentes'}</small></div>
      <div class="ini-kpi"><span>Clientes registrados</span><strong>${firmadas}</strong><small>Fichas firmadas, de ${fichasActivas.length} recibidas</small></div>
      <div class="ini-kpi"><span>Inversiones abiertas</span><strong>${d.cuentas.length}</strong><small>${indiv} ${indiv === 1 ? 'individual' : 'individuales'} y ${d.cuentas.length - indiv} ${d.cuentas.length - indiv === 1 ? 'mancomunada' : 'mancomunadas'}</small></div>
    </section>
    ${avisos.map(([t, x, href, b]) => `<div class="ini-aviso"><p><strong>${escapar(t)}</strong> ${escapar(x)}</p><a class="btn btn-sec" href="${href}">${escapar(b)}</a></div>`).join('')}
    <div class="ini-grid">
      <section class="ini-card">
        <h2>Por revisar</h2><p class="muted">Primero lo que lleva más tiempo esperando.</p>
        ${cola.length ? `<ul class="ini-cola">${cola.slice(0, 8).map((x) => `<li><a href="${x.href}"><span class="ini-ico">${ICO[x.ico]}</span><span class="ini-txt"><strong>${escapar(x.nom || '(sin nombre)')}</strong><small>${escapar(x.det)}</small></span><span class="ini-hace">${haceTxt(x.t)}</span>${ICO.flecha}</a></li>`).join('')}</ul>${cola.length > 8 ? `<p class="muted">Y ${cola.length - 8} más.</p>` : ''}`
          : '<p class="ini-vacio">No hay nada pendiente. Todo está al día.</p>'}
      </section>
      <div class="ini-col">
        <section class="ini-card">
          <h2>Fichas por estado</h2>
          ${porEstado.length ? `<ul class="ini-barras">${porEstado.map(([e, n]) => `<li><a href="#/admin/fichas/${e.value}"><span>${escapar(e.label)}</span><b>${n}</b><i class="e-${e.value}" data-ancho="${Math.round((n / maxEstado) * 100)}"></i></a></li>`).join('')}</ul>` : '<p class="muted">Aún no hay fichas.</p>'}
        </section>
        <section class="ini-card">
          <h2>Próximos vencimientos</h2>
          ${vencen.length ? `<ul class="ini-vence">${vencen.slice(0, 6).map((o) => { const c = cuentaDe(o); return `<li><span><strong>${fechaISO(o.fecha_vencimiento)}</strong><small>${escapar(INSTRUMENTOS[o.instrumento] || '')} · ${escapar(codigoInv(c))}</small></span><b>${montoTxt(o.moneda, o.monto)}</b></li>`; }).join('')}</ul>`
            : '<p class="muted">Ningún título valor vence en los próximos 120 días.</p>'}
        </section>
      </div>
    </div>`;
  document.querySelectorAll('[data-ancho]').forEach((b) => { b.style.width = `${b.dataset.ancho}%`; });
}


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
  const hoy = new Date(); const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  let p = { nombre: '', tipo: 'pn_domiciliada', producto: 'icp', moneda: 'PEN', monto: '100000', plazo: '12', frecuencia: 'mensual', emision: hoyISO, tasa: '10' };
  try { p = { ...p, ...JSON.parse(sessionStorage.getItem(SIM_GUARDADO) || '{}') }; } catch { /* sin datos previos */ }
  const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${escapar(l)}</option>`).join('');
  marcoAdmin('herramientas', `
    <div class="lista-cab"><div><h1>Simulador de renta fija</h1><p class="muted">ICP y bonos · tasa nominal, mes de 30 días y año de 360 días · cupones iguales los días 25</p></div></div>
    <form class="tarjeta sim-form" id="f-sim" autocomplete="off">
      <div class="grid">
        <div class="campo w6"><label class="label" for="s-nombre">Nombre del inversionista</label><input id="s-nombre" name="nombre" value="${escapar(p.nombre)}" placeholder="Ingresar nombre del prospecto"></div>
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
    <div id="sim-res"></div>`, usuario);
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
          <div class="sim-kpi destacado"><span>Ganancia total neta</span><strong>${m(r.interesNeto)}</strong><small>intereses en todo el plazo${r.tasaIR ? ', después de la retención de IR' : ''}</small></div>
        </div>
        <div class="tabla-wrap"><table class="tabla sim-tabla"><thead><tr><th>N°</th><th>Fecha de pago</th><th class="der">Cupón${conIR ? ' bruto' : ''}</th>${conIR ? `<th class="der">IR ${irTxt(r.tasaIR)}</th><th class="der">Cupón neto</th>` : ''}<th class="der">Capital</th><th class="der">Total a recibir</th></tr></thead><tbody>
          ${r.filas.map((x) => `<tr><td>${x.n}</td><td>${fechaISO(x.fecha)}${x.capital ? ' <span class="chip">Vencimiento</span>' : ''}</td><td class="der">${m(x.bruto)}</td>${conIR ? `<td class="der">${x.ir ? "−" : ""}${m(x.ir)}</td><td class="der">${m(x.neto)}</td>` : ''}<td class="der">${x.capital ? m(x.capital) : '—'}</td><td class="der"><strong>${m(x.totalNeto)}</strong></td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="2">Total</td><td class="der">${m(r.interesBruto)}</td>${conIR ? `<td class="der">${r.irTotal ? "−" : ""}${m(r.irTotal)}</td><td class="der">${m(r.interesNeto)}</td>` : ''}<td class="der">${m(r.monto)}</td><td class="der"><strong>${m(r.totalNeto)}</strong></td></tr></tfoot></table></div>
        <p class="muted sim-nota">${escapar(AVISO_SIMULACION)}</p>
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
const atrasoTxt = (n) => (n ? ` <span class="estado e-observada">${n} ${n === 1 ? 'atrasado' : 'atrasados'}</span>` : '');
const esDeFicha = (c, f) => c.titulares.some((t) => t.ficha_id === f.id || (t.tipo_documento === f.tipo_documento && t.numero_documento === f.numero_documento));

function dialogoOperacion(c, op = null, residentePeru) {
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
        <div class="campo w6"><label class="label">Fondo <span class="opcional">(opcional)</span></label><input name="fondo" list="lista-fondos" value="${v('fondo')}"><datalist id="lista-fondos">${Object.keys(FONDOS).map((f) => `<option value="${escapar(f)}"></option>`).join('')}</datalist></div>
        <div class="campo w6"><label class="label">Serie <span class="opcional">(opcional)</span></label><input name="serie" value="${v('serie')}" placeholder="Ej. A"></div>
        <div class="campo w3"><label class="label">Emisión <span class="opcional">(opcional)</span></label><input name="numero_emision" value="${v('numero_emision')}" placeholder="Ej. 1"></div>
        <div class="campo w3"><label class="label">Programa <span class="opcional">(opcional)</span></label><input name="programa" value="${v('programa')}" placeholder="Ej. 1"></div>
        <div class="campo w6"><label class="label">Código de certificado <span class="opcional">(opcional)</span></label><input name="codigo_valor" value="${v('codigo_valor')}" placeholder="ISIN o código CAVALI"></div>
        <div class="campo w6"><label class="label">Fecha de emisión *</label><input type="date" name="fecha_emision" value="${v('fecha_emision')}" required></div>
        <div class="campo w6"><label class="label">Plazo</label><select id="ope-plazo"></select></div>
        <div class="campo w6"><label class="label">Fecha de vencimiento *</label><input type="date" name="fecha_vencimiento" value="${v('fecha_vencimiento')}"></div>
        <div class="campo w4"><label class="label">Moneda *</label><select name="moneda">${sel('moneda', { PEN: 'Soles (S/)', USD: 'Dólares (US$)' })}</select></div>
        <div class="campo w4"><label class="label">Monto invertido *</label><input type="number" name="monto" min="0.01" step="0.01" value="${v('monto')}" required></div>
        <div class="campo w4"><label class="label">N° de valores <span class="opcional">(opcional)</span></label><input type="number" name="numero_valores" min="1" step="1" value="${v('numero_valores')}"></div>
        <div class="campo w4"><label class="label">Tasa anual % *</label><input type="number" name="tasa_anual" min="0" step="0.0001" value="${v('tasa_anual')}"></div>
        <div class="campo w4"><label class="label">Periodicidad de pago *</label><select name="periodicidad_pago"><option value="">—</option>${sel('periodicidad_pago', PERIODICIDAD)}</select></div>
        <div class="campo w4"><label class="label">Estado</label><select name="estado">${sel('estado', ESTADOS_OPE)}</select></div>
        <div class="campo w12"><label class="label">Notas <span class="opcional">(opcional)</span></label><input name="notas" value="${v('notas')}"></div>
      </div>
      <div id="ope-crono" class="ope-crono" role="status"></div>
      <p class="cod-error" id="ope-error" hidden></p>
    </form>
    <div class="dlg-pie"><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button type="button" class="btn btn-pri" data-guardar>${op ? 'Guardar cambios' : 'Vincular'}</button></div>`;
    document.body.append(dlg);
    const leer = () => Object.fromEntries(new FormData($('#f-ope', dlg)));
    // El plazo no se guarda: calcula el vencimiento, y con él sale solo el cronograma del cliente
    const plazo = $('#ope-plazo', dlg);
    const refrescar = (e) => {
      const d = leer(); const venc = $('[name=fecha_vencimiento]', dlg);
      const lista = plazosPara(d.instrumento === 'bonos_corporativos' ? 'bono' : 'icp');
      if (e && (e.target === plazo || e.target.name === 'fecha_emision') && lista.some((x) => x.value === plazo.value)) venc.value = vencimientoDe(d.fecha_emision, plazo.value);
      const actual = lista.find((x) => venc.value && vencimientoDe(d.fecha_emision, x.value) === venc.value)?.value || (e?.target === plazo ? plazo.value : !venc.value && lista.some((x) => x.value === plazo.value) ? plazo.value : '');
      plazo.innerHTML = `<option value="">Otro</option>${lista.map((x) => `<option value="${x.value}" ${x.value === actual ? 'selected' : ''}>${x.label}</option>`).join('')}`;
      const caja = $('#ope-crono', dlg); const n = leer();
      const r = Number(n.monto) > 0 && n.tasa_anual !== '' && n.fecha_emision ? cronogramaDe({ ...n, tasa_anual: Number(n.tasa_anual) }, { residentePeru: residentePeru || 'si' }) : null;
      caja.innerHTML = r ? `<strong>Cronograma automático:</strong> ${r.filas.length} ${r.filas.length === 1 ? 'cupón' : 'cupones'} de ${montoTxt(n.moneda, r.cuponBruto)}${residentePeru ? ` (neto ${montoTxt(n.moneda, r.cuponNeto)}, IR ${irTxt(r.tasaIR)})` : ''}, del ${fechaISO(r.filas[0].fecha)} al ${fechaISO(r.vencimiento)}.`
        : 'Para que el cliente vea su cronograma, completa monto, tasa, periodicidad, emisión y uno de los plazos de la lista.';
    };
    $('#f-ope', dlg).addEventListener('input', refrescar);
    refrescar();
    const cerrar = (r) => { dlg.close(); dlg.remove(); resolver(r); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(false); });
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cancelar]')) return cerrar(false);
      const b = e.target.closest('[data-guardar]'); if (!b) return;
      const datos = { ...leer(), cuenta_id: c.id };
      b.disabled = true;
      try { await guardarOperacion(op?.id, datos); cerrar(true); } catch (err) {
        const el = $('#ope-error', dlg); el.textContent = err.message; el.hidden = false; b.disabled = false;
      }
    });
    dlg.showModal();
  });
}

// Pagos de una inversión. Lo que se registra aquí es lo que el cliente ve en su cronograma.
function dialogoPagos(o) {
  return new Promise((resolver) => {
    let r = o.cronograma; let cambio = false;
    const m = (v) => montoTxt(o.moneda, v);
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-operacion';
    dlg.innerHTML = `<div class="dlg-cuerpo"><h2>Pagos</h2>
      <p class="muted">${escapar([INSTRUMENTOS[o.instrumento], o.fondo, o.serie].filter(Boolean).join(' · '))}. Registra cada pago con la fecha en que se hizo. Si vence y no está registrado, aquí figura como atrasado; el cliente lo sigue viendo como próximo pago.</p>
      <div id="pag-lote"></div><ul class="ope-docs"></ul><p class="cod-error" id="doc-error" role="alert" hidden></p></div>
      <div class="dlg-pie"><button type="button" class="btn btn-pri" data-cerrar>Listo</button></div>`;
    document.body.append(dlg);
    const porPagar = (x) => !x.pagado && o.estado === 'vigente' && x.situacion !== 'pendiente';
    const pintar = () => {
      const vencidos = r.filas.filter((x) => x.situacion === 'atrasado');
      $('#pag-lote', dlg).innerHTML = vencidos.length > 1 ? `<button type="button" class="btn btn-sec" data-lote>Registrar los ${vencidos.length} atrasados como pagados en su fecha</button>` : '';
      $('.ope-docs', dlg).innerHTML = r.filas.map((x) => `<li><div><strong>Cupón ${x.n} · ${fechaISO(x.fecha)}</strong><span class="muted">Neto a pagar ${m(x.totalNeto)}</span></div>
        <div class="ope-docs-acc"><span>${situacionTxt(x)}</span>${x.pagado ? `<button type="button" class="btn btn-link en-linea btn-peligro" data-quitar="${x.n}">Quitar</button>` : porPagar(x) ? `<input type="date" value="${hoyLima()}" min="${escapar(o.fecha_emision)}" max="${hoyLima()}" aria-label="Fecha en que se pagó el cupón ${x.n}" data-fecha="${x.n}"><button type="button" class="btn btn-sec" data-pagar="${x.n}">Registrar pago</button>` : ''}</div></li>`).join('');
    };
    const hacer = async (tarea) => {
      const er = $('#doc-error', dlg); er.hidden = true;
      dlg.classList.add('ocupado');
      try { r = (await tarea()).cronograma; cambio = true; pintar(); } catch (err) { er.textContent = err.message; er.hidden = false; }
      dlg.classList.remove('ocupado');
    };
    const cerrar = () => { dlg.close(); dlg.remove(); resolver(cambio); };
    dlg.addEventListener('cancel', (e) => { if (e.target === dlg) { e.preventDefault(); cerrar(); } });
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cerrar]')) return cerrar();
      const pagar = e.target.closest('[data-pagar]')?.dataset.pagar; const quitar = e.target.closest('[data-quitar]')?.dataset.quitar;
      if (pagar) return hacer(() => registrarPagos(o.id, [Number(pagar)], $(`[data-fecha="${pagar}"]`, dlg).value));
      if (e.target.closest('[data-lote]')) {
        const vencidos = r.filas.filter((x) => x.situacion === 'atrasado').map((x) => x.n);
        if (await confirmar({ titulo: 'Registrar pagos', texto: `Los cupones ${vencidos.join(', ')} quedarán como pagados a tiempo. Hazlo solo si de verdad se pagaron en su fecha.`, boton: 'Registrar' })) hacer(() => registrarPagos(o.id, vencidos));
        return;
      }
      if (quitar && await confirmar({ titulo: 'Quitar pago', texto: `El cupón ${quitar} volverá a figurar sin pagar para el cliente.`, boton: 'Quitar' })) hacer(() => quitarPago(o.id, quitar));
    });
    pintar();
    dlg.showModal();
  });
}

// Una casilla por documento. El cliente ve solo los que estén cargados.
function dialogoDocumentos(o) {
  return new Promise((resolver) => {
    let cargados = [...o.documentos]; let cambio = false;
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-operacion';
    dlg.innerHTML = `<div class="dlg-cuerpo"><h2>Documentos</h2>
      <p class="muted">${escapar([INSTRUMENTOS[o.instrumento], o.fondo, o.serie].filter(Boolean).join(' · '))}. El cliente ve solo los documentos cargados. PDF o Word de hasta 5 MB; recomendamos PDF, que no se puede editar.</p>
      <ul class="ope-docs"></ul><p class="cod-error" id="doc-error" role="alert" hidden></p></div>
      <div class="dlg-pie"><button type="button" class="btn btn-pri" data-cerrar>Listo</button></div>`;
    document.body.append(dlg);
    const pintar = () => {
      $('.ope-docs', dlg).innerHTML = DOCUMENTOS_INVERSION.map(([tipo, nombre]) => {
        const d = cargados.find((x) => x.tipo === tipo);
        return `<li><div><strong>${nombre}</strong><span class="muted">${d ? `Cargado el ${fechaCorta(d.created_at)} · ${pesoTxt(d.tamano)}` : 'Sin cargar: el cliente no lo ve'}</span></div>
          <div class="ope-docs-acc">${d ? `${enlacesDocumento(d)}<button type="button" class="btn btn-link en-linea btn-peligro" data-quitar="${tipo}">Quitar</button>` : ''}
          <label class="btn btn-sec">${d ? 'Reemplazar' : 'Cargar archivo'}<input type="file" accept=".pdf,.docx" data-tipo="${tipo}" aria-label="${nombre}"></label></div></li>`;
      }).join('');
    };
    const hacer = async (tarea) => {
      const er = $('#doc-error', dlg); er.hidden = true;
      dlg.classList.add('ocupado');
      try { await tarea(); cambio = true; } catch (err) { er.textContent = err.message; er.hidden = false; }
      dlg.classList.remove('ocupado'); pintar();
    };
    const cerrar = () => { dlg.close(); dlg.remove(); resolver(cambio); };
    dlg.addEventListener('cancel', (e) => { if (e.target === dlg) { e.preventDefault(); cerrar(); } });
    dlg.addEventListener('change', (e) => {
      const { tipo } = e.target.dataset; const archivo = e.target.files?.[0];
      if (!tipo || !archivo) return;
      hacer(async () => {
        if (archivo.size > 5 * 1024 * 1024) throw new Error('El archivo pesa más de 5 MB. Redúcelo e inténtalo de nuevo.');
        const { id } = await cargarDocumento(o.id, tipo, archivo);
        cargados = [...cargados.filter((x) => x.tipo !== tipo), { id, tipo, tamano: archivo.size, formato: /\.pdf$/i.test(archivo.name) ? 'PDF' : 'Word', created_at: new Date().toISOString() }];
      });
    });
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cerrar]')) return cerrar();
      const tipo = e.target.closest('[data-quitar]')?.dataset.quitar; if (!tipo) return;
      if (!await confirmar({ titulo: 'Quitar documento', texto: `El cliente dejará de ver "${nombreDocumento(tipo)}" en esta inversión.`, boton: 'Quitar' })) return;
      hacer(async () => { await quitarDocumento(o.id, tipo); cargados = cargados.filter((x) => x.tipo !== tipo); });
    });
    pintar();
    dlg.showModal();
  });
}

async function vistaOperacionesAdmin(usuario, fichaId) {
  if (!fichaId) {
    marcoAdmin('operaciones', `
      <div class="lista-cab"><h1>Operaciones</h1><div class="lista-acc"><input type="search" id="buscar" placeholder="Buscar cliente por nombre o documento" autofocus></div></div>
      <p class="muted ope-intro">Cada operación es un título valor emitido al cliente. Busca al cliente y vincúlalo a su inversión individual (GF01) o a una mancomunada (GF02).</p>
      <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Documento</th><th>Inversiones</th><th>Títulos valor</th></tr></thead><tbody id="filas"><tr><td colspan="4">Cargando…</td></tr></tbody></table></div>`,
    usuario);
    let fichas = []; let cuentas = []; let ops = [];
    try { [fichas, cuentas, ops] = await Promise.all([listarFichas(), listarCuentas(), listarOperaciones()]); } catch (err) { aviso(err.message, 'error'); }
    fichas = fichas.filter((f) => f.estado !== 'borrador');
    const pintar = () => {
      const q = $('#buscar').value.trim().toLowerCase();
      const l = fichas.filter((f) => !q || [f.nombre_completo, f.numero_documento, f.folio].some((x) => (x || '').toLowerCase().includes(q)));
      $('#filas').innerHTML = l.length ? l.map((f) => {
        const mods = cuentas.filter((c) => esDeFicha(c, f));
        const suyas = ops.filter((o) => mods.some((c) => c.id === o.cuenta_id)); const n = suyas.length;
        const atrasados = suyas.reduce((t, o) => t + (o.cronograma?.atrasados || 0), 0);
        return `<tr class="fila-link" data-ir="${escapar(f.id)}"><td><a href="#/admin/operaciones/${escapar(f.id)}"><strong>${escapar(f.nombre_completo || '(sin nombre)')}</strong></a></td>
          <td>${escapar([f.tipo_documento, f.numero_documento].filter(Boolean).join(' '))}</td>
          <td>${mods.map((c) => `<span class="chip">${escapar(codigoInv(c))}</span>`).join(' ') || '<span class="muted">—</span>'}</td><td>${n}${atrasoTxt(atrasados)}</td></tr>`;
      }).join('') : '<tr><td colspan="4" class="muted">No hay clientes que coincidan.</td></tr>';
    };
    $('#buscar').oninput = pintar; pintar();
    $('#filas').onclick = (e) => { const tr = e.target.closest('[data-ir]'); if (tr && !e.target.closest('a')) location.hash = `#/admin/operaciones/${tr.dataset.ir}`; };
    return;
  }
  marcoAdmin('operaciones', '<div id="ope"><p>Cargando…</p></div>', usuario);
  let f; let cuentas = []; let ops = [];
  try { [f, cuentas, ops] = await Promise.all([obtenerFicha(fichaId), listarCuentas(), listarOperaciones()]); } catch (err) { aviso(err.message, 'error'); return; }
  if (!f) { location.hash = '#/admin/operaciones'; return; }
  const mods = cuentas.filter((c) => esDeFicha(c, f)).sort((a, b) => (a.tipo === 'individual' ? -1 : 1) - (b.tipo === 'individual' ? -1 : 1));
  const totales = totalesVigentes;
  const tabla = (c) => {
    const l = ops.filter((o) => o.cuenta_id === c.id);
    if (!l.length) return '<p class="muted">Aún no tiene títulos valor vinculados.</p>';
    return `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Instrumento</th><th>Emisión / serie</th><th>Emisión</th><th>Vencimiento</th><th class="der">Monto</th><th class="der">Tasa</th><th>Estado</th><th></th></tr></thead><tbody>
      ${l.map((o) => `<tr><td><strong>${escapar(INSTRUMENTOS[o.instrumento] || o.instrumento)}</strong>${o.fondo ? `<div class="muted">${escapar(o.fondo)}</div>` : ''}<div><button class="btn btn-link en-linea" data-docs="${escapar(o.id)}">Documentos (${o.documentos.length} de ${DOCUMENTOS_INVERSION.length})</button></div>${o.cronograma ? `<div><button class="btn btn-link en-linea" data-pagos="${escapar(o.id)}">Pagos (${o.cronograma.pagados} de ${o.cronograma.filas.length})</button>${atrasoTxt(o.cronograma.atrasados)}</div>` : ''}</td>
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
  // La retención es la del titular que abrió la inversión; si es otra persona, su condición no está en esta ficha
  const residencia = (c) => (c.ficha_id === f.id ? f.datos?.residente_peru : undefined);
  $('#ope').onclick = async (e) => {
    const bp = e.target.closest('[data-pagos]');
    if (bp) { if (await dialogoPagos(ops.find((x) => x.id === bp.dataset.pagos))) vistaOperacionesAdmin(usuario, fichaId); return; }
    const bd = e.target.closest('[data-docs]');
    if (bd) { if (await dialogoDocumentos(ops.find((x) => x.id === bd.dataset.docs))) vistaOperacionesAdmin(usuario, fichaId); return; }
    const bv = e.target.closest('[data-vincular]');
    const be = e.target.closest('[data-editar]');
    const bb = e.target.closest('[data-borrar]');
    if (bv) { const c = mods.find((x) => x.id === bv.dataset.vincular); if (await dialogoOperacion(c, null, residencia(c))) { aviso('Título valor vinculado'); vistaOperacionesAdmin(usuario, fichaId); } }
    else if (be) {
      const o = ops.find((x) => x.id === be.dataset.editar);
      const c = mods.find((x) => x.id === o.cuenta_id);
      if (await dialogoOperacion(c, o, residencia(c))) { aviso('Cambios guardados'); vistaOperacionesAdmin(usuario, fichaId); }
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
  marcoAdmin('actualizaciones', `
    <div class="lista-cab"><h1>Actualizaciones de datos</h1></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Cambios</th><th>Estado</th><th>Fecha</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`,
  usuario);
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
  marcoAdmin('cuentas', `
    <div class="lista-cab"><h1>Inversiones</h1></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Inversión</th><th>Titulares</th><th>Estado</th><th>Abierta</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`,
  usuario);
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

// ---------------- Prospectos de la web (formulario "Conversar con un asesor") ----------------
/** Pide un texto corto y obligatorio. Devuelve null si se cancela. */
function pedirMotivo({ titulo, texto, etiqueta, boton }) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-codigo';
    dlg.innerHTML = `<form method="dialog"><div class="dlg-cuerpo"><h2>${escapar(titulo)}</h2><p>${escapar(texto)}</p>
      <label class="label" for="motivo">${escapar(etiqueta)}</label><textarea id="motivo" rows="3" maxlength="300" required></textarea></div>
      <div class="dlg-pie"><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button class="btn btn-pri">${escapar(boton)}</button></div></form>`;
    document.body.append(dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    const campo = dlg.querySelector('textarea');
    campo.oninput = () => campo.setCustomValidity('');
    dlg.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const v = campo.value.trim();
      if (v) cerrar(v); else { campo.setCustomValidity('Escribe el motivo.'); campo.reportValidity(); }
    };
    dlg.querySelector('[data-cancelar]').onclick = () => cerrar(null);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(null); });
    dlg.showModal();
  });
}
// ---------------- Firma con Keynua ----------------
const aBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('No se pudo leer el archivo.')); r.readAsDataURL(blob); });
const mbTxt = (n) => `${(n / 1048576).toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
const enviosTxt = (n) => (n === 1 ? '1 envío' : `${n} envíos`);
const nombresDe = (tipos) => tipos.map(nombreDocumento).join(', ');
const envioAbierto = (e) => ['en_firma', 'sin_respuesta'].includes(e.estado);
/** Elegir documentos y forma de envío, ver el peso y confirmar. Devuelve { envios: [{ tipo: base64 }], permiso } o null si se cancela. */
function pedirFirma({ datos, ficha, estado, firma }) {
  return new Promise((resolver) => {
    const pasaporte = datos.tipo_documento === 'PAS'; const simulada = firma.modo === 'simulado';
    const enFirma = firma.envios.filter(envioAbierto).flatMap((e) => e.documentos);
    const quedan = Math.max(0, firma.tope - firma.usados);
    const filas = DOCUMENTOS_FIRMA.map((t) => {
      const traba = enFirma.includes(t) ? 'Ya está en firma' : t === 'ficha' && estado !== 'aprobada' ? (estado === 'firmada' ? 'Ya está firmada' : 'La ficha debe estar aprobada') : '';
      return { t, traba };
    });
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-codigo dlg-firma';
    dlg.setAttribute('aria-labelledby', 'firma-tit');
    dlg.innerHTML = `<form method="dialog"><div class="dlg-cuerpo" data-paso="elegir"><h2 id="firma-tit">Enviar a firma</h2>
      ${simulada ? '<p class="firma-aviso"><strong>Firma simulada.</strong> No se conecta con Keynua, no envía correos y no gasta saldo.</p>' : firma.prueba ? '<p class="firma-aviso"><strong>Ambiente de pruebas de Keynua.</strong> La firma no tiene validez legal y solo se envía a los correos autorizados.</p>' : ''}
      <p>${simulada ? 'Firmaría' : 'Firmará'} <strong>${escapar(nombreCompleto(datos))}</strong>${simulada ? '' : `. Keynua le escribirá a <strong>${escapar(datos.email)}</strong>`}.</p>
      <fieldset class="firma-docs"><legend>Documentos</legend>${filas.map(({ t, traba }) => `<div class="firma-doc${traba ? ' trabado' : ''}">
        <label class="firma-check"><input type="checkbox" name="doc" value="${t}" ${traba ? 'disabled' : 'checked'}> <span>${escapar(nombreDocumento(t))}</span></label>
        ${traba ? `<small>${traba}</small>` : t === 'ficha' ? `<small>Se agrega sola · ${mbTxt(ficha.size)}</small>` : `<input type="file" id="firma-${t}" accept="application/pdf" aria-label="PDF de ${escapar(nombreDocumento(t))}">`}</div>`).join('')}
        ${simulada ? '<p class="muted">Si no subes un contrato, se usa un documento de PRUEBA.</p>' : ''}</fieldset>
      <fieldset class="firma-docs"><legend>Forma de envío</legend>
        <label class="firma-check"><input type="radio" name="forma" value="junto" checked> <span>Todo en un solo envío</span></label>
        <label class="firma-check"><input type="radio" name="forma" value="separado"> <span>Un envío por cada documento</span></label></fieldset>
      <div class="firma-peso"><div class="firma-peso-txt"><span id="firma-peso-et"></span><strong id="firma-peso-n"></strong></div><progress id="firma-barra" max="${MAXIMO_ENVIO}" value="0" aria-labelledby="firma-peso-et"></progress><p id="firma-peso-aviso" role="status"></p></div>
      ${pasaporte ? '<label class="firma-check"><input type="checkbox" id="firma-permiso"> <span>Verifiqué que tiene el permiso especial de Migraciones para firmar contratos (firma con pasaporte).</span></label>' : ''}
      </div><div class="dlg-cuerpo" data-paso="confirmar" hidden></div>
      <div class="dlg-cuerpo firma-error" hidden><p class="cod-error" role="alert"></p></div>
      <div class="dlg-pie"><button type="button" class="btn btn-sec" data-cancelar>Cancelar</button><button class="btn btn-pri" data-seguir>Continuar</button></div></form>`;
    document.body.append(dlg);
    const uno = (s) => dlg.querySelector(s);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    const falla = (texto) => { uno('.cod-error').textContent = texto; uno('.firma-error').hidden = !texto; };
    const archivoDe = (t) => (t === 'ficha' ? ficha : uno(`#firma-${t}`)?.files[0] || null);
    /** Los envíos que saldrían: un grupo de documentos por envío. */
    const grupos = () => {
      const elegidos = [...dlg.querySelectorAll('[name=doc]:checked')].map((i) => i.value);
      return !elegidos.length ? [] : uno('[name=forma]:checked').value === 'junto' ? [elegidos] : elegidos.map((t) => [t]);
    };
    const pesoDe = (g) => g.reduce((n, t) => n + (archivoDe(t)?.size || 0), 0);
    const pesoMayor = () => Math.max(0, ...grupos().map(pesoDe));
    const pintarPeso = () => {
      const peso = pesoMayor(); const nivel = peso > MAXIMO_ENVIO ? 'mal' : peso > PESO_SEGURO ? 'ojo' : 'bien';
      uno('.firma-peso').dataset.nivel = nivel;
      uno('#firma-peso-et').textContent = grupos().length > 1 ? 'Peso del envío más grande' : 'Peso del envío';
      uno('#firma-peso-n').textContent = `${mbTxt(peso)} de ${mbTxt(MAXIMO_ENVIO)}`;
      uno('#firma-barra').value = Math.min(peso, MAXIMO_ENVIO);
      uno('#firma-peso-aviso').textContent = { mal: 'Supera el máximo de Keynua. Usa archivos más livianos o envíalos por separado.', ojo: `Está cerca del máximo y Keynua podría rechazarlo. Es más seguro no pasar de ${mbTxt(PESO_SEGURO)}.`, bien: '' }[nivel];
    };
    dlg.addEventListener('change', (e) => {
      // Al adjuntar un PDF, su documento queda marcado
      if (e.target.type === 'file' && e.target.files.length) uno(`[name=doc][value="${e.target.id.slice(6)}"]`).checked = true;
      falla(''); pintarPeso();
    });
    pintarPeso();
    const paso = (cual) => {
      dlg.querySelectorAll('[data-paso]').forEach((x) => { x.hidden = x.dataset.paso !== cual; });
      uno('[data-cancelar]').textContent = cual === 'elegir' ? 'Cancelar' : 'Volver';
      uno('[data-seguir]').textContent = cual === 'elegir' ? 'Continuar' : `${simulada ? 'Simular' : 'Enviar'} ${enviosTxt(grupos().length)}`;
    };
    const enPaso = () => (uno('[data-paso="elegir"]').hidden ? 'confirmar' : 'elegir');
    const atras = () => { falla(''); if (enPaso() === 'elegir') cerrar(null); else paso('elegir'); };
    const revisar = () => {
      const g = grupos(); const todos = g.flat();
      if (!g.length) return 'Elige al menos un documento.';
      const falta = !simulada && todos.find((t) => !archivoDe(t));
      if (falta) return `Adjunta el PDF de ${nombreDocumento(falta)} o quítalo de la lista.`;
      const otro = todos.find((t) => archivoDe(t) && archivoDe(t).type !== 'application/pdf');
      if (otro) return `${nombreDocumento(otro)}: el archivo debe ser un PDF.`;
      if (pesoMayor() > MAXIMO_ENVIO) return `Un envío no puede pasar de ${mbTxt(MAXIMO_ENVIO)}.`;
      if (pasaporte && !uno('#firma-permiso').checked) return 'Confirma que verificaste el permiso de Migraciones.';
      if (g.length > quedan) return `Son ${enviosTxt(g.length)} y este mes ${quedan === 1 ? 'queda 1 disponible' : `quedan ${quedan} disponibles`} de ${firma.tope}.`;
      return '';
    };
    dlg.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const error = revisar(); falla(error);
      if (error) return;
      const g = grupos();
      if (enPaso() === 'elegir') {
        uno('[data-paso="confirmar"]').innerHTML = `<h2>${simulada ? `¿Simular ${enviosTxt(g.length)}?` : `¿Enviar a firma ${enviosTxt(g.length)}?`}</h2>
          <ol class="firma-resumen">${g.map((x) => `<li>${escapar(nombresDe(x))} <small>${mbTxt(pesoDe(x))}</small></li>`).join('')}</ol>
          <p class="firma-aviso${simulada ? '' : ' real'}">${simulada ? 'Es una simulación: con Keynua conectado, cada envío descontaría saldo.' : `<strong>Cada envío descuenta saldo de Keynua</strong> y le llega al cliente. Anularlo después podría no devolver el saldo.`}</p>
          <p class="muted">${simulada ? 'Simulaciones' : 'Envíos'} de este mes: ${firma.usados} de ${firma.tope}. ${g.length === 1 ? 'Con este serán' : 'Con estos serán'} ${firma.usados + g.length}.</p>`;
        paso('confirmar'); return;
      }
      uno('[data-seguir]').disabled = true;
      try {
        const envios = await Promise.all(g.map(async (x) => Object.fromEntries(await Promise.all(x.map(async (t) => [t, archivoDe(t) ? await aBase64(archivoDe(t)) : null])))));
        cerrar({ envios, permiso: pasaporte });
      } catch (err) { falla(err.message); uno('[data-seguir]').disabled = false; }
    };
    uno('[data-cancelar]').onclick = atras;
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); atras(); });
    dlg.showModal();
  });
}

const TONO_ENVIO = { en_firma: 'info', firmado: 'ok', sin_respuesta: 'alerta', rechazado: 'alerta', vencido: 'alerta' };
const estadoEnvio = (e) => `<span class="pill p-${TONO_ENVIO[e.estado] || 'gris'}">${escapar(ESTADOS_ENVIO[e.estado] || e.estado)}</span>${e.simulado ? ' <span class="chip">Simulado</span>' : ''}${e.firmado_at ? `<div class="muted">${fechaHora(e.firmado_at)}</div>` : ''}`;
const accionesEnvio = (e) => `${e.simulado && e.estado === 'en_firma' ? `<button type="button" class="btn btn-link" data-simular="${escapar(e.id)}">Simular firma</button>` : ''}${envioAbierto(e) || e.estado === 'vencido' ? `<button type="button" class="btn btn-link btn-peligro" data-anular="${escapar(e.id)}">Anular</button>` : ''}${e.archivo ? `<a href="/api/archivos/${escapar(e.archivo)}" download>Descargar</a>` : e.estado === 'firmado' ? '<span class="muted">PDF en camino</span>' : ''}`;
/** Botones de una tabla de envíos. `listo` se llama después de cada cambio. */
function enlazarEnvios(caja, envios, listo) {
  caja.onclick = async (ev) => {
    const b = ev.target.closest('[data-simular], [data-anular]'); if (!b) return;
    const e = envios.find((x) => x.id === (b.dataset.simular || b.dataset.anular));
    if (b.dataset.anular && !await confirmar({
      titulo: 'Anular envío', boton: 'Anular envío',
      texto: e.estado === 'sin_respuesta' ? `Entra primero a Keynua y comprueba si el envío de ${nombresDe(e.documentos)} se creó. Si está ahí, anúlalo también en su plataforma.` : `El cliente ya no podrá firmar: ${nombresDe(e.documentos)}.${e.simulado ? '' : ' El saldo usado podría no recuperarse.'}`,
    })) return;
    b.disabled = true;
    try {
      await (b.dataset.anular ? anularFirma(e.id) : simularFirma(e.id));
      aviso(b.dataset.anular ? 'Envío anulado' : 'Firma simulada: ya puedes descargar el PDF de prueba'); olvidarDatosAdmin(); listo();
    } catch (err) { aviso(err.message, 'error'); b.disabled = false; }
  };
}
/** En la ficha: los envíos de este cliente. */
function pintarFirmas(listo) {
  const caja = $('#firmas'); const { envios } = firmaDeFicha();
  if (!caja || !envios.length) return;
  caja.hidden = false;
  caja.innerHTML = `<h2>Envíos a firma</h2>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Documentos</th><th>Estado</th><th>Enviado</th><th></th></tr></thead><tbody>${envios.map((e) => `<tr>
      <td>${escapar(nombresDe(e.documentos))}</td><td>${estadoEnvio(e)}</td><td>${fechaHora(e.created_at)}<div class="muted">${escapar(e.enviado_por)}</div></td><td class="der firma-acc">${accionesEnvio(e)}</td></tr>`).join('')}</tbody></table></div>`;
  enlazarEnvios(caja, envios, listo);
}
async function vistaFirmasAdmin(usuario) {
  marcoAdmin('firmas', `
    <div class="lista-cab"><div><h1>Firmas</h1><p class="muted">Qué se envió a firmar, quién lo envió y en qué quedó. Los envíos se hacen desde la ficha del cliente.</p></div></div>
    <div id="firma-uso"></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Documentos</th><th>Estado</th><th>Enviado</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`, usuario);
  const cargar = async () => {
    let r;
    try { r = await listarFirmas(); } catch (err) { if ($('#filas')) $('#filas').innerHTML = `<tr><td colspan="5" class="muted">${escapar(err.message)}</td></tr>`; return; }
    if (!$('#firma-uso')) return; // cambió de pantalla mientras cargaba
    const { modo, prueba, usados, tope } = r.consumo;
    $('#firma-uso').innerHTML = `<div class="ini-aviso${modo === 'real' && usados >= tope ? '' : ' ok'}"><p>${modo === 'real' ? `<strong>${prueba ? 'Ambiente de pruebas de Keynua, sin validez legal. ' : ''}${usados} de ${tope} envíos usados este mes.</strong> Cada envío descuenta saldo de Keynua. También cuentan los anulados y los que quedaron sin respuesta.`
      : modo === 'simulado' ? `<strong>Firma simulada: ${usados} de ${tope} este mes.</strong> Keynua no está conectado: nada de esto envía correos ni gasta saldo.` : '<strong>Keynua todavía no está conectado.</strong> La firma se marca a mano en cada ficha.'}</p></div>`;
    $('#filas').innerHTML = r.envios.length ? r.envios.map((e) => `<tr>
      <td><a href="#/admin/${escapar(e.ficha_id)}">${escapar(e.cliente || '(sin nombre)')}</a><div class="muted">${escapar(e.folio || '')}</div></td>
      <td>${escapar(nombresDe(e.documentos))}</td><td>${estadoEnvio(e)}</td><td>${fechaHora(e.created_at)}<div class="muted">${escapar(e.enviado_por)}</div></td><td class="der firma-acc">${accionesEnvio(e)}</td></tr>`).join('')
      : '<tr><td colspan="5" class="muted">Todavía no se ha enviado nada a firmar.</td></tr>';
    enlazarEnvios($('#filas'), r.envios, cargar);
  };
  await cargar();
}
const pistaProspecto = (p) => {
  if (p.estado === 'descartado') return p.motivo ? `Motivo: ${p.motivo}` : '';
  const pista = ESTADOS_PROSPECTO.find(([v]) => v === p.estado)?.[2];
  return !pista || p.estado === 'inversion_activa' ? pista || '' : `Avanza cuando: ${pista[0].toLowerCase()}${pista.slice(1)}`;
};
async function vistaProspectosAdmin(usuario, filtro) {
  marcoAdmin('prospectos', `
    <div class="lista-cab"><div><h1>Prospectos de la web</h1><p class="muted">Personas que dejaron sus datos en "Conversar con un asesor" antes de abrir WhatsApp.</p></div>
      <div class="lista-acc"><input type="search" id="buscar" placeholder="Buscar por nombre, documento o celular"><button class="btn btn-sec" id="x-csv">Exportar</button></div></div>
    <div id="chips"></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Fecha</th><th>Prospecto</th><th>Contacto</th><th>Monto referencial</th><th>Etapa</th><th>Notas</th></tr></thead><tbody id="filas"><tr><td colspan="6">Cargando…</td></tr></tbody></table></div>`, usuario);
  let l = [];
  try { l = await listarProspectos(); } catch (err) { aviso(err.message, 'error'); }
  registrarActividad('lista_vista', 'prospectos');
  const pintar = () => {
    const q = $('#buscar').value.trim().toLowerCase();
    $('#chips').innerHTML = chipsFiltro([['', 'Todos', l.length], ...ESTADOS_PROSPECTO.map(([v, t]) => [v, t, l.filter((p) => p.estado === v).length])], filtro, '#/admin/prospectos');
    const v = l.filter((p) => (!filtro || p.estado === filtro) && (!q || [p.nombre, p.numero_documento, p.celular, p.email].some((x) => (x || '').toLowerCase().includes(q))));
    $('#filas').innerHTML = v.length ? v.map((p) => {
      const wa = String(p.celular || '').replace(/\D/g, '');
      return `<tr>
        <td>${fechaHora(p.created_at)}<div class="muted">${haceTxt(p.created_at)}</div></td>
        <td><strong>${escapar(p.nombre || '(sin nombre)')}</strong><div class="muted">${escapar([p.tipo_documento, p.numero_documento].filter(Boolean).join(' '))}</div></td>
        <td>${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener">${escapar(p.celular)}</a>` : '—'}${p.email ? `<div><a href="mailto:${escapar(p.email)}" class="muted">${escapar(p.email)}</a></div>` : ''}</td>
        <td>${escapar(textoRango(p.monto_rango) || '—')}</td>
        <td><select data-estado="${escapar(p.id)}" aria-label="Etapa de ${escapar(p.nombre || 'este prospecto')}">${ESTADOS_PROSPECTO.map(([k, t], i) => `<option value="${k}" ${k === p.estado ? 'selected' : ''}>${k === 'descartado' ? '' : `${i + 1}. `}${t}</option>`).join('')}</select><div class="muted etapa-pista">${escapar(pistaProspecto(p))}</div></td>
        <td><textarea data-notas="${escapar(p.id)}" rows="1" class="nota-linea" placeholder="Agregar nota" aria-label="Notas">${escapar(p.notas || '')}</textarea></td>
      </tr>`;
    }).join('') : `<tr><td colspan="6" class="muted">${l.length ? 'No hay prospectos que coincidan.' : 'Todavía nadie ha dejado sus datos en la web.'}</td></tr>`;
  };
  pintar();
  $('#buscar').oninput = pintar;
  $('#filas').onchange = async (e) => {
    const s = e.target.closest('[data-estado]'); const n = e.target.closest('[data-notas]');
    try {
      if (s) {
        const p = l.find((x) => x.id === s.dataset.estado); const estado = s.value;
        const motivo = estado === 'descartado' ? await pedirMotivo({ titulo: 'Descartar prospecto', texto: `${p.nombre || 'Este prospecto'} dejará de avanzar en el embudo. Podrás retomarlo si vuelve a interesarse.`, etiqueta: 'Motivo', boton: 'Descartar' }) : null;
        if (estado === 'descartado' && !motivo) { pintar(); return; }
        await actualizarProspecto(p.id, { estado, motivo }); Object.assign(p, { estado, motivo });
        aviso(`Etapa: ${etapaProspecto(estado)}`); olvidarDatosAdmin(); pintar();
      }
      if (n) { await actualizarProspecto(n.dataset.notas, { notas: n.value }); l.find((x) => x.id === n.dataset.notas).notas = n.value; aviso('Nota guardada'); }
    } catch (err) { aviso(err.message, 'error'); if (s) pintar(); }
  };
  $('#x-csv').onclick = () => {
    descargar('/interno/prospectos/exportar');
  };
}

// ---------------- Libro de reclamaciones ----------------
const ESTADOS_RECLAMO = { recibido: 'Recibido', en_atencion: 'En atención', respondido: 'Respondido' };
const ETQ_RECLAMO = { recibido: 'enviada', en_atencion: 'en_firma', respondido: 'firmada' };
function dialogoReclamo(r) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg-legal dlg-operacion';
    const fila = (k, v) => (v ? `<div class="rec-dato"><dt>${escapar(k)}</dt><dd>${escapar(v)}</dd></div>` : '');
    dlg.innerHTML = `<form class="dlg-cuerpo" id="f-rec">
      <span class="eyebrow">Hoja ${escapar(r.codigo)}${r.numero ? ` · N° ${escapar(r.numero)}` : ''}</span>
      <h2>${r.tipo === 'queja' ? 'Queja' : 'Reclamo'} de ${escapar(`${r.nombres} ${r.apellidos}`)}</h2>
      <p class="muted">Recibido el ${fechaHora(r.created_at)} (${haceTxt(r.created_at).toLowerCase()})</p>
      <dl class="rec-datos">
        ${fila('Documento', `${r.tipo_documento} ${r.numero_documento}`)}${fila('Correo', r.email)}${fila('Teléfono', r.telefono)}
        ${fila('Domicilio', [r.direccion, r.distrito, r.provincia, r.departamento].filter(Boolean).join(', '))}
        ${r.menor_edad ? fila('Padre, madre o apoderado', r.apoderado) : ''}
        ${fila('Bien contratado', r.producto === 'servicio' ? 'Servicio' : 'Producto')}${fila('Fecha del hecho', fechaISO(r.fecha_hecho))}
        ${r.monto ? fila('Monto reclamado', montoTxt(r.moneda || 'PEN', r.monto)) : ''}
        ${fila('Descripción', r.descripcion)}${fila('Detalle', r.detalle)}${fila('Pedido del consumidor', r.pedido)}
      </dl>
      <div class="grid">
        <div class="campo w6"><label class="label" for="r-estado">Estado</label><select id="r-estado" name="estado">${Object.entries(ESTADOS_RECLAMO).map(([k, t]) => `<option value="${k}" ${k === r.estado ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="campo w6"><label class="label" for="r-fecha">Fecha de respuesta</label><input id="r-fecha" type="date" name="fecha_respuesta" value="${escapar(r.fecha_respuesta || '')}"></div>
        <div class="campo w12"><label class="label" for="r-resp">Observaciones y acciones adoptadas</label><textarea id="r-resp" name="respuesta" rows="4">${escapar(r.respuesta || '')}</textarea></div>
      </div>
      <p class="cod-error" id="rec-error" hidden></p>
    </form>
    <div class="dlg-pie"><button type="button" class="btn btn-sec" data-cancelar>Cerrar</button><button type="button" class="btn btn-pri" data-guardar>Guardar</button></div>`;
    document.body.append(dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(false); });
    $('#r-estado', dlg).onchange = (e) => { if (e.target.value === 'respondido' && !$('#r-fecha', dlg).value) $('#r-fecha', dlg).value = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }); };
    dlg.addEventListener('click', async (e) => {
      if (e.target.closest('[data-cancelar]')) return cerrar(false);
      const b = e.target.closest('[data-guardar]'); if (!b) return;
      const datos = Object.fromEntries(new FormData($('#f-rec', dlg)));
      if (datos.estado === 'respondido' && !datos.respuesta.trim()) { const el = $('#rec-error', dlg); el.textContent = 'Escribe la respuesta antes de marcarlo como respondido.'; el.hidden = false; return; }
      b.disabled = true;
      try { await responderReclamo(r.codigo, datos); registrarActividad('reclamo_actualizado', `${r.codigo}: ${ESTADOS_RECLAMO[datos.estado]}`); cerrar(true); } catch (err) {
        const el = $('#rec-error', dlg); el.textContent = err.message; el.hidden = false; b.disabled = false;
      }
    });
    dlg.showModal();
  });
}
async function vistaReclamosAdmin(usuario, filtro) {
  marcoAdmin('reclamos', `
    <div class="lista-cab"><div><h1>Libro de reclamaciones</h1><p class="muted">Hojas recibidas desde la web. Abre cada una para registrar la respuesta.</p></div>
      <div class="lista-acc"><input type="search" id="buscar" placeholder="Buscar por código, nombre o documento"></div></div>
    <div id="chips"></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Hoja</th><th>Consumidor</th><th>Tipo</th><th>Recibido</th><th>Estado</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="6">Cargando…</td></tr></tbody></table></div>`, usuario);
  let l = [];
  try { l = await listarReclamos(); } catch (err) { aviso(err.message, 'error'); }
  registrarActividad('lista_vista', 'reclamos');
  const pintar = () => {
    const q = $('#buscar').value.trim().toLowerCase();
    $('#chips').innerHTML = chipsFiltro([['', 'Todos', l.length], ...Object.entries(ESTADOS_RECLAMO).map(([v, t]) => [v, t, l.filter((r) => r.estado === v).length])], filtro, '#/admin/reclamos');
    const v = l.filter((r) => (!filtro || r.estado === filtro) && (!q || [r.codigo, r.nombres, r.apellidos, r.numero_documento].some((x) => (x || '').toLowerCase().includes(q))));
    $('#filas').innerHTML = v.length ? v.map((r) => `<tr class="fila-link" data-abrir="${escapar(r.codigo)}">
        <td><strong>${escapar(r.codigo)}</strong></td>
        <td><strong>${escapar(`${r.apellidos} ${r.nombres}`)}</strong><div class="muted">${escapar(`${r.tipo_documento} ${r.numero_documento}`)}</div></td>
        <td>${r.tipo === 'queja' ? 'Queja' : 'Reclamo'}</td>
        <td>${fechaISO(r.created_at.slice(0, 10))}<div class="muted">${r.estado === 'respondido' ? `Respondido ${fechaISO(r.fecha_respuesta)}` : haceTxt(r.created_at)}</div></td>
        <td><span class="estado e-${ETQ_RECLAMO[r.estado]}">${ESTADOS_RECLAMO[r.estado] || r.estado}</span></td>
        <td class="der"><button class="btn btn-link" data-abrir="${escapar(r.codigo)}">Abrir</button></td></tr>`).join('')
      : `<tr><td colspan="6" class="muted">${l.length ? 'No hay hojas que coincidan.' : 'No hay reclamos registrados.'}</td></tr>`;
  };
  pintar();
  $('#buscar').oninput = pintar;
  $('#filas').onclick = async (e) => {
    const tr = e.target.closest('[data-abrir]'); if (!tr) return;
    const r = l.find((x) => x.codigo === tr.dataset.abrir);
    registrarActividad('reclamo_visto', r.codigo);
    if (await dialogoReclamo(r)) { aviso('Reclamo actualizado'); olvidarDatosAdmin(); vistaReclamosAdmin(usuario, filtro); }
  };
}

// ---------------- Solicitudes sobre datos personales (Ley N.° 29733) ----------------
async function vistaSolicitudesAdmin(usuario, filtro) {
  marcoAdmin('solicitudes', `
    <div class="lista-cab"><div><h1>Datos personales</h1><p class="muted">Solicitudes para ejercer derechos sobre datos personales. Confirma la identidad de la persona antes de responder a su correo.</p></div>
      <div class="lista-acc"><input type="search" id="buscar" placeholder="Buscar por código, nombre o documento"></div></div>
    <div id="chips"></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Solicitud</th><th>Persona</th><th>Detalle</th><th>Responder hasta</th><th>Estado</th></tr></thead><tbody id="filas"><tr><td colspan="5">Cargando…</td></tr></tbody></table></div>`, usuario);
  let l = [];
  try { l = await listarSolicitudes(); } catch (err) { aviso(err.message, 'error'); }
  const cerrada = (s) => ['atendida', 'denegada'].includes(s.estado);
  const pintar = () => {
    const q = $('#buscar').value.trim().toLowerCase();
    $('#chips').innerHTML = chipsFiltro([['', 'Todas', l.length], ...ESTADOS_SOLICITUD.map(([v, t]) => [v, t, l.filter((s) => s.estado === v).length])], filtro, '#/admin/solicitudes');
    const v = l.filter((s) => (!filtro || s.estado === filtro) && (!q || [s.codigo, s.nombre, s.numero_documento, s.email].some((x) => (x || '').toLowerCase().includes(q))))
      .sort((a, b) => cerrada(a) - cerrada(b) || a.vence.localeCompare(b.vence));
    $('#filas').innerHTML = v.length ? v.map((s) => `<tr>
        <td><strong>${escapar(nombreDerecho(s.tipo))}</strong><div class="muted">${escapar(s.codigo)}</div></td>
        <td><strong>${escapar(s.nombre)}</strong><div class="muted">${escapar(`${s.tipo_documento} ${s.numero_documento}`)}</div><div><a href="mailto:${escapar(s.email)}" class="muted">${escapar(s.email)}</a></div></td>
        <td>${escapar(s.detalle)}</td>
        <td>${cerrada(s) ? 'Cerrada' : fechaCorta(s.vence)}<div class="muted">Recibida: ${haceTxt(s.created_at).toLowerCase()}</div></td>
        <td><select data-estado="${escapar(s.codigo)}" aria-label="Estado de la solicitud">${ESTADOS_SOLICITUD.map(([k, t]) => `<option value="${k}" ${k === s.estado ? 'selected' : ''}>${t}</option>`).join('')}</select></td></tr>`).join('')
      : `<tr><td colspan="5" class="muted">${l.length ? 'No hay solicitudes que coincidan.' : 'No hay solicitudes registradas.'}</td></tr>`;
  };
  pintar();
  $('#buscar').oninput = pintar;
  $('#filas').onchange = async (e) => {
    const s = e.target.closest('[data-estado]'); if (!s) return;
    try { await cambiarEstadoSolicitud(s.dataset.estado, s.value); l.find((x) => x.codigo === s.dataset.estado).estado = s.value; aviso('Estado actualizado'); olvidarDatosAdmin(); pintar(); } catch (err) { aviso(err.message, 'error'); pintar(); }
  };
}

// ---------------- Equipo con acceso ----------------
async function vistaEquipoAdmin(usuario) {
  marcoAdmin('equipo', `
    <div class="lista-cab"><div><h1>Equipo con acceso</h1><p class="muted">Quién puede entrar a la intranet. Revisa esta lista al menos cada seis meses.</p></div></div>
    <div id="eq-revision" class="ini-aviso"><p>Cargando…</p></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Persona</th><th>Último ingreso</th><th>Desde</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="4">Cargando…</td></tr></tbody></table></div>
    <form class="tarjeta eq-form" id="f-eq">
      <h2>Dar acceso</h2>
      <p class="muted">Escribe su correo de trabajo. La persona crea su contraseña en esta intranet, con "¿Olvidaste tu contraseña?".</p>
      <div class="grid">
        <div class="campo w6"><label class="label" for="eq-email">Correo</label><input id="eq-email" type="email" required></div>
        <div class="campo w6"><label class="label" for="eq-nombre">Nombre <span class="opcional">(opcional)</span></label><input id="eq-nombre"></div>
      </div>
      <button class="btn btn-pri">Dar acceso</button>
    </form>`, usuario);
  let equipo = []; let revision = null;
  const pintarRevision = () => {
    const vencida = !revision || diasDesde(revision) > 180;
    $('#eq-revision').className = `ini-aviso${vencida ? '' : ' ok'}`;
    $('#eq-revision').innerHTML = `<p><strong>Revisión de accesos.</strong> ${revision ? `La última fue el ${fechaHora(revision)}.` : 'Todavía no se ha registrado una revisión.'}${vencida ? ' Toca revisar quién tiene acceso.' : ''}</p><button class="btn btn-sec" id="b-revision">Registrar revisión de hoy</button>`;
    $('#b-revision').onclick = async () => { await registrarActividad('revision_accesos', `${equipo.length} persona(s) con acceso`); revision = new Date().toISOString(); olvidarDatosAdmin(); pintarRevision(); aviso('Revisión registrada'); };
  };
  try { [equipo, revision] = await Promise.all([listarEquipo(), ultimaRevisionAccesos()]); } catch (err) {
    $('#eq-revision').innerHTML = `<p>${escapar(err.message)}</p>`;
    $('#filas').innerHTML = '<tr><td colspan="4" class="muted">No se pudo leer el equipo.</td></tr>';
    return;
  }
  pintarRevision();
  $('#filas').innerHTML = equipo.map((p) => `<tr>
    <td><strong>${escapar(p.nombre || p.email)}</strong>${p.nombre ? `<div class="muted">${escapar(p.email)}</div>` : ''}${p.email === usuario.email ? ' <span class="chip">Tú</span>' : ''}</td>
    <td>${p.ultimo_ingreso ? fechaHora(p.ultimo_ingreso) : '<span class="muted">Sin ingresos</span>'}</td>
    <td>${p.desde ? fechaCorta(p.desde) : '—'}</td>
    <td class="der">${p.email === usuario.email ? '' : `<button class="btn btn-link btn-peligro" data-retirar="${escapar(p.user_id)}">Retirar acceso</button>`}</td></tr>`).join('');
  $('#filas').onclick = async (e) => {
    const b = e.target.closest('[data-retirar]'); if (!b) return;
    const p = equipo.find((x) => x.user_id === b.dataset.retirar);
    if (!(await confirmar({ titulo: 'Retirar acceso', texto: `${p.email} ya no podrá entrar a la intranet. Su usuario no se borra y puedes volver a darle acceso cuando quieras.`, boton: 'Retirar acceso' }))) return;
    try { await retirarAccesoEquipo(p.user_id); aviso('Acceso retirado'); vistaEquipoAdmin(usuario); } catch (err) { aviso(err.message, 'error'); }
  };
  $('#f-eq').onsubmit = async (e) => {
    e.preventDefault();
    try { await darAccesoEquipo($('#eq-email').value.trim(), $('#eq-nombre').value.trim()); aviso('Acceso otorgado'); vistaEquipoAdmin(usuario); } catch (err) { aviso(err.message, 'error'); }
  };
}

// ---------------- Registro de actividad ----------------
const ACCIONES = {
  acceso: 'Ingreso', acceso_fallido: 'Intento fallido de ingreso', acceso_bloqueado: 'Acceso bloqueado', salida: 'Salida', sesion_vencida: 'Sesión cerrada por inactividad', clave_cambiada: 'Contraseña cambiada',
  lista_vista: 'Lista vista', ficha_vista: 'Ficha vista', ficha_creada: 'Ficha creada', ficha_editada: 'Ficha guardada', pdf_descargado: 'PDF descargado', archivo_visto: 'Adjunto descargado', firmada_en_keynua: 'Firmada en Keynua', pdf_firmado_guardado: 'PDF firmado guardado', enviada_a_firma: 'Enviada a firma', envio_firma_anulado: 'Envío a firma anulado', envio_firma_fallido: 'Envío a firma con error', firma_simulada: 'Firma simulada',
  reporte_exportado: 'Reporte exportado', cuenta_estado: 'Estado de inversión', titulo_vinculado: 'Título valor vinculado', titulo_editado: 'Título valor editado', titulo_retirado: 'Título valor quitado', documento_cargado: 'Documento cargado', documento_quitado: 'Documento quitado', pago_registrado: 'Pago registrado', pago_quitado: 'Pago quitado',
  actualizacion_estado: 'Actualización revisada', prospectos_estado: 'Prospecto actualizado', prospecto_nota: 'Nota de prospecto', reclamo_visto: 'Reclamo visto', reclamaciones_estado: 'Reclamo actualizado',
  solicitudes_estado: 'Solicitud de datos actualizada', permisos_revisados: 'Revisión de accesos', equipo_creado: 'Acceso otorgado', acceso_devuelto: 'Acceso devuelto', acceso_retirado: 'Acceso retirado',
};
async function vistaActividadAdmin(usuario, filtro) {
  marcoAdmin('actividad', `
    <div class="lista-cab"><div><h1>Registro de actividad</h1><p class="muted">Quién entró, qué fichas vio o descargó y qué cambió. Los registros no se pueden editar ni borrar. Se muestran los últimos 300.</p></div>
      <div class="lista-acc"><input type="search" id="buscar" placeholder="Buscar por usuario o detalle"></div></div>
    <div id="chips"></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead><tbody id="filas"><tr><td colspan="4">Cargando…</td></tr></tbody></table></div>`, usuario);
  let l = [];
  try { l = await listarActividad(); } catch (err) { $('#filas').innerHTML = `<tr><td colspan="4" class="muted">${escapar(err.message)}</td></tr>`; return; }
  const pintar = () => {
    const q = $('#buscar').value.trim().toLowerCase();
    const tipos = [...new Set(l.map((x) => x.accion))];
    $('#chips').innerHTML = chipsFiltro([['', 'Todas', l.length], ...tipos.map((t) => [t, ACCIONES[t] || t, l.filter((x) => x.accion === t).length])], filtro, '#/admin/actividad');
    const v = l.filter((x) => (!filtro || x.accion === filtro) && (!q || [x.email, x.detalle].some((y) => (y || '').toLowerCase().includes(q))));
    $('#filas').innerHTML = v.length ? v.map((x) => `<tr><td>${fechaHora(x.created_at)}</td><td>${escapar(x.email || '')}</td><td>${escapar(ACCIONES[x.accion] || x.accion)}</td><td>${escapar(x.detalle || '')}</td></tr>`).join('')
      : '<tr><td colspan="4" class="muted">Todavía no hay actividad registrada.</td></tr>';
  };
  pintar();
  $('#buscar').oninput = pintar;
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
          <div class="w12"><button class="btn btn-pri ancho" id="b-login">Ingresar</button></div>
          <div class="w12 centro"><button type="button" class="btn btn-link" id="b-olvide">¿Olvidaste tu contraseña?</button></div>
        </form>
        <div id="acceso-msg"></div>
        ${MODO_DEMO ? '<div class="invitado"><button type="button" class="btn btn-sec ancho" data-invitado="equipo">Entrar sin usuario</button><p class="muted">Solo en esta versión de demostración, con datos ficticios.</p></div>' : ''}
        <p class="acceso-otro">Solo para personal autorizado de Global Funding.</p>
      </div>
    </div>`, { subtitulo: 'Panel interno' });
  document.body.classList.add('modo-flujo', 'modo-acceso');
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#em').value.trim().toLowerCase();
    await unaVez($('#b-login'), async () => { const r = await ingresar(email, $('#pw').value); pasoCodigoIngreso('#login', email, r.demo); });
  };
  enlazarAcceso();
}

async function vistaLista(usuario, filtro) {
  marcoAdmin('fichas', `
    <div class="lista-cab">
      <div><h1>Fichas de clientes</h1><p class="muted">Persona natural. Abre una ficha para revisarla y avanzarla.</p></div>
      <div class="lista-acc">
        <button class="btn btn-sec" id="x-crs">Exportar CRS</button>
        <button class="btn btn-sec" id="x-ubo">Exportar UBO</button>
        <a class="btn btn-pri" href="#/admin/nueva">${ICO.mas} Nueva ficha</a>
      </div>
    </div>
    <div class="filtros-fila"><div id="chips"></div><input type="search" id="buscar" placeholder="Buscar por nombre, documento o folio"></div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Documento</th><th>Folio</th><th>Estado</th><th>Actualizada</th><th></th></tr></thead><tbody id="filas"><tr><td colspan="6">Cargando…</td></tr></tbody></table></div>
    <p class="muted tabla-pie" id="total"></p>`,
  usuario);
  let fichas = [];
  try { fichas = await listarFichas(); } catch (err) { aviso(err.message, 'error'); }
  registrarActividad('lista_vista', 'fichas');
  const pintar = () => {
    const q = $('#buscar').value.trim().toLowerCase();
    $('#chips').innerHTML = chipsFiltro([['', 'Todas', fichas.length], ...ESTADOS.map((e) => [e.value, e.label, fichas.filter((f) => f.estado === e.value).length]).filter(([v, , n]) => n || v === filtro)], filtro, '#/admin/fichas');
    const l = fichas.filter((f) => (!filtro || f.estado === filtro) && (!q || `${f.nombre_completo} ${f.numero_documento} ${f.folio || ''} ${f.email || ''}`.toLowerCase().includes(q)));
    $('#filas').innerHTML = l.length ? l.map((f) => `
      <tr class="fila-link" data-ir="${escapar(f.id)}">
        <td><a href="#/admin/${f.id}">${escapar(f.nombre_completo || '(sin nombre)')}</a><div class="muted">${escapar(f.email || '')}</div></td>
        <td>${escapar([f.tipo_documento, f.numero_documento].filter(Boolean).join(' '))}</td>
        <td>${f.folio ? `<strong>${escapar(f.folio)}</strong>` : '<span class="muted">—</span>'}</td>
        <td><span class="estado e-${escapar(f.estado)}">${escapar(etqEstado(f.estado))}</span></td>
        <td>${fechaHora(f.updated_at)}</td>
        <td class="der"><button class="btn btn-link" data-pdf="${f.id}">PDF</button></td>
      </tr>`).join('') : `<tr><td colspan="6" class="muted">${fichas.length ? 'No hay fichas que coincidan.' : 'No hay fichas todavía.'}</td></tr>`;
    $('#total').textContent = `${l.length} ${l.length === 1 ? 'ficha' : 'fichas'}`;
  };
  pintar();
  $('#buscar').oninput = pintar;
  $('#filas').onclick = async (e) => {
    const id = e.target.dataset.pdf;
    if (!id) { const tr = e.target.closest('[data-ir]'); if (tr && !e.target.closest('a, button')) location.hash = `#/admin/${tr.dataset.ir}`; return; }
    // La lista no trae la ficha completa: se pide al descargarla, y así queda registrado quién la vio
    let f; try { f = await obtenerFicha(id); } catch (err) { aviso(err.message, 'error'); return; }
    registrarActividad('pdf_descargado', `Ficha ${f.folio || f.nombre_completo}`);
    (await pdf()).descargarPDF(f.datos, { id, folio: f.folio, interno: true, estado: etqEstado(f.estado) });
  };
  $('#x-crs').onclick = () => descargar('/interno/reportes/crs');
  $('#x-ubo').onclick = () => descargar('/interno/reportes/ubo');
}

// Avance de la ficha: los pasos y lo que toca hacer en cada estado.
const PASOS_FICHA = [['enviada', 'Recibida'], ['revision', 'En revisión'], ['aprobada', 'Aprobada'], ['en_firma', 'En firma'], ['firmada', 'Firmada']];
const AVANCE_FICHA = {
  borrador: ['Borrador interno. Complétalo y guárdalo para que entre a revisión.', []],
  enviada: ['El cliente envió su ficha y espera la revisión.', [['revision', 'Empezar revisión', 'pri']]],
  revision: ['En revisión. Apruébala si todo está conforme u obsérvala si hay algo por corregir.', [['observada', 'Observar', 'sec'], ['aprobada', 'Aprobar', 'pri']]],
  observada: ['Observada. El asesor(a) a cargo coordina con el cliente la corrección de sus datos.', [['revision', 'Volver a revisión', 'pri']]],
  aprobada: ['Aprobada. El siguiente paso es enviarla a firma por Keynua.', [['firma', 'Enviar a firma (Keynua)', 'pri']]],
  en_firma: ['Ficha enviada a firma. Pasará a Firmada cuando el cliente firme.', []],
  firmada: ['Ficha firmada. El cliente quedó registrado.', []],
};
function htmlAvance(estado) {
  const idx = estado === 'observada' ? 1 : PASOS_FICHA.findIndex(([v]) => v === estado);
  const [txt, acciones] = AVANCE_FICHA[estado] || ['', []];
  return `<ol class="avance">${PASOS_FICHA.map(([, l], i) => `<li class="${i < idx || estado === 'firmada' ? 'hecho' : i === idx ? (estado === 'observada' ? 'actual observada' : 'actual') : ''}"><span>${i < idx || estado === 'firmada' ? '✓' : i + 1}</span>${i === 1 && estado === 'observada' ? 'Observada' : escapar(l)}</li>`).join('')}</ol>
    <div class="avance-pie"><p>${escapar(txt)}</p><div>${acciones.map(([v, l, t]) => `<button type="button" class="btn btn-${t}" data-paso="${v}">${escapar(l)}</button>`).join('')}</div></div>`;
}

async function vistaEditor(id, usuario) {
  let registro = null; // `estado` cambia al avanzar la ficha, para saber si hay cambios sin guardar
  if (id) {
    try { registro = await obtenerFicha(id); } catch (err) { aviso(err.message, 'error'); }
    if (!registro) { location.hash = '#/admin/fichas'; return; }
    registrarActividad('ficha_vista', `${registro.folio || ''} ${registro.nombre_completo || ''}`.trim());
  }
  marcoAdmin('fichas', `
    <div class="lista-cab">
      <div><a href="#/admin/fichas" class="volver">← Fichas</a><h1 id="tit">${escapar(registro?.nombre_completo || 'Nueva ficha')}</h1>${registro ? `<p class="muted">${escapar([registro.tipo_documento, registro.numero_documento].filter(Boolean).join(' '))}${registro.folio ? ` · Folio ${escapar(registro.folio)}` : ''} · recibida el ${fechaCorta(registro.created_at)}</p>` : ''}</div>
      <div class="lista-acc">
        <label class="estado-sel">Estado <select id="estado">${ESTADOS.map((e) => `<option value="${e.value}">${e.label}</option>`).join('')}</select></label>
      </div>
    </div>
    ${registro ? '<section class="tarjeta-avance" id="avance"></section>' : ''}
    <section id="firmas" class="versiones" hidden></section>
    <section id="versiones" class="versiones" hidden></section>
    <form id="ficha" novalidate></form>
    <div class="barra"><div class="barra-in">
      <button type="button" class="btn btn-sec" id="b-pdf">Descargar PDF</button>
      ${id ? '<button type="button" class="btn btn-sec" id="b-firma">Enviar a firma (Keynua)</button>' : ''}
      <button type="button" class="btn btn-pri" id="b-guardar">Guardar</button>
    </div></div>`, usuario);

  const form = crearFormulario($('#ficha'), { interno: true });
  if (registro) form.cargar(await enlacesArchivos(structuredClone(registro.datos)));
  if (registro) pintarVersiones(registro);
  if (registro) pintarFirmas(() => vistaEditor(id, usuario));
  $('#estado').value = registro?.estado || 'borrador';
  // Botones del avance: guardan la ficha con el nuevo estado (y los cambios que se hayan hecho).
  const pintarAvance = (estado) => { const a = $('#avance'); if (a) a.innerHTML = htmlAvance(estado); };
  pintarAvance(registro?.estado);
  const av = $('#avance');
  if (av) av.onclick = async (e) => {
    const b = e.target.closest('[data-paso]'); if (!b) return;
    const nuevo = b.dataset.paso;
    if (nuevo === 'firma') { $('#b-firma')?.click(); return; }
    if (nuevo === 'aprobada') { const er = form.validar(); if (er.length) { aviso(`Faltan ${er.length} campo(s) para aprobarla`, 'error'); return; } }
    if (nuevo === 'observada' && !(await confirmar({ titulo: 'Observar ficha', texto: 'La ficha quedará observada. Coordina con el cliente qué datos debe corregir.', boton: 'Observar' }))) return;
    b.disabled = true;
    try {
      await guardarFicha(id, form.datos, nuevo, form.archivos);
      registro.estado = nuevo; $('#estado').value = nuevo; pintarAvance(nuevo); olvidarDatosAdmin();
      registrarActividad('ficha_estado', `${registro.folio || registro.nombre_completo}: ${etqEstado(nuevo)}`);
      aviso(`Ficha ${etqEstado(nuevo).toLowerCase()}`);
    } catch (err) { aviso(`No se pudo guardar: ${err.message}`, 'error'); b.disabled = false; }
  };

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
      aviso('Ficha guardada'); olvidarDatosAdmin();
      registrarActividad('ficha_guardada', `${registro?.folio || nombreCompleto(form.datos)}: ${etqEstado(estado)}`);
      if (!id) { location.hash = `#/admin/${r.id}`; return; }
      registro.estado = estado; pintarAvance(estado);
      $('#tit').textContent = nombreCompleto(form.datos) || 'Ficha';
    } catch (err) { aviso(`No se pudo guardar: ${err.message}`, 'error'); }
    e.target.disabled = false;
  };
  const bf = $('#b-firma');
  if (bf) bf.onclick = async () => {
    const er = form.validar();
    if (er.length) { aviso(`Completa ${er.length} campo(s) antes de enviar a firma`, 'error'); return; }
    const firma = firmaDeFicha(); const estado = $('#estado').value;
    if (!firma.modo) { aviso('El envío a Keynua se activa cuando estén configuradas sus llaves.', 'error'); return; }
    if (estado !== registro.estado) { aviso('Guarda la ficha antes de enviarla a firma.', 'error'); return; }
    if (!['aprobada', 'en_firma', 'firmada'].includes(estado)) { aviso('Aprueba la ficha antes de enviarla a firma.', 'error'); return; }
    if (!['DNI', 'CE', 'PAS'].includes(form.datos.tipo_documento)) { aviso('Solo se puede firmar con DNI, carné de extranjería o pasaporte. Actualiza el documento del cliente.', 'error'); return; }
    bf.disabled = true;
    let hechos = 0; let total = 0;
    try {
      const pedido = await pedirFirma({ datos: form.datos, estado, firma, ficha: await (await pdf()).pdfBlob(form.datos, { id, estado: 'Para firma' }) });
      if (!pedido) { bf.disabled = false; return; }
      total = pedido.envios.length;
      // Lo que se firma debe ser igual a lo guardado
      if (pedido.envios.some((d) => 'ficha' in d)) await guardarFicha(id, form.datos, estado, form.archivos);
      for (const documentos of pedido.envios) { // uno por uno: si algo falla, no se envía el resto
        bf.textContent = `Enviando ${hechos + 1} de ${total}…`;
        await enviarAFirma(id, { documentos, permiso_migraciones: pedido.permiso });
        hechos += 1;
      }
      aviso(firma.modo === 'simulado' ? `Simulación lista: ${enviosTxt(total)} en firma` : `Enviado a firma. Keynua escribirá a ${form.datos.email}`);
    } catch (err) { aviso(hechos ? `Se ${hechos === 1 ? 'hizo 1 envío' : `hicieron ${hechos} envíos`} de ${total}. El siguiente falló: ${err.message}` : `No se pudo enviar a firma: ${err.message}`, 'error'); }
    olvidarDatosAdmin(); vistaEditor(id, usuario);
  };
  $('#b-pdf').onclick = async () => {
    const incompletos = validar(form.datos, { interno: false }).length;
    if (incompletos) aviso(`El PDF sale con ${incompletos} campo(s) pendientes`, 'error');
    registrarActividad('pdf_descargado', `Ficha ${registro?.folio || nombreCompleto(form.datos)}`);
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
  document.body.classList.remove('modo-flujo', 'modo-acceso', 'modo-plataforma', 'modo-actualizar', 'modo-admin');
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
  else if (/^\/inversion\/[^/]+\/titulo\/[^/]+$/.test(ruta)) vistaTitulo(...ruta.split('/').filter((_, i) => i === 2 || i === 4).map(decodeURIComponent));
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
// El servidor cerró la sesión: se vuelve al ingreso.
window.addEventListener('sesion-terminada', () => { document.querySelectorAll('dialog[open]').forEach((d) => d.remove()); location.hash = EN_INTRANET ? '#/admin' : '#/ingresar'; router(); aviso('Tu sesión terminó. Vuelve a ingresar.', 'error'); });
// Lee el interruptor del código antes de pintar (si falla, queda encendido como antes).
codigoPorCorreo().then((v) => { CON_CODIGO = v; }).catch(() => {}).finally(router);
