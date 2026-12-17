// Crear usuario, iniciar sesión en dos pasos y recuperar la contraseña.
import { api } from '../../comun/api.js';
import { campoCodigo, codigoDemo, leerCodigo } from '../codigo.js';
import { estado } from '../estado.js';
import { $, alPulsar, aviso, html, icono, marcoSimple, pintar } from '../ui.js';

const LARGO_CLAVE = 12;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const campoClave = (nombre, texto, nueva) => html`<div class="campo"><label for="${nombre}">${texto}</label>
  <div class="clave"><input id="${nombre}" name="${nombre}" type="password" autocomplete="${nueva ? 'new-password' : 'current-password'}" maxlength="128" required>
    <button type="button" class="ver-clave" data-ver="${nombre}" aria-pressed="false" aria-label="Mostrar contraseña" title="Mostrar contraseña">${icono('eye')}</button></div>
  ${nueva ? html`<small class="clave__regla" data-regla>${icono('check')}<span>Al menos ${LARGO_CLAVE} caracteres</span></small><small>Una frase corta es segura y fácil de recordar.</small>` : ''}</div>`;

/** Marca el campo con su mensaje al lado; se borra apenas la persona lo corrige. */
function fallo(campo, texto) {
  campo.setAttribute('aria-invalid', 'true');
  const caja = campo.closest('.campo, .marca');
  let m = caja.nextElementSibling?.matches('.campo__error') ? caja.nextElementSibling : null;
  if (!m) { m = document.createElement('p'); m.className = 'campo__error'; m.id = `error-${campo.name}`; caja.after(m); }
  m.textContent = texto;
  campo.setAttribute('aria-describedby', m.id);
  campo.addEventListener('input', () => { m.remove(); campo.removeAttribute('aria-invalid'); campo.removeAttribute('aria-describedby'); }, { once: true });
  return campo;
}

const visto = (texto) => html`<li>${icono('check')}<span>${texto}</span></li>`;
const VENTAJAS = html`<ul>${visto('Sigue el estado de tu ficha y de tus inversiones.')}${visto('Actualiza tus datos cuando cambien.')}</ul>`;
const VENTAJAS_EQUIPO = html`<ul>${visto('Revisa las fichas de clientes, sus inversiones y actualizaciones.')}${visto('Vincula operaciones y usa las herramientas comerciales.')}</ul>`;
const paso = (n, texto) => html`<li><b>${n}.</b><span>${texto}</span></li>`;
const PASOS = html`<ol>${paso(1, 'Crea tu usuario con tu correo y una contraseña, y confírmalo con el código que te enviaremos.')}
  ${paso(2, 'Llena tu ficha de cliente. Una vez revisada y aprobada, te la haremos llegar por Keynua para que la firmes digitalmente. Una vez firmada, quedarás registrado(a) para invertir de forma individual.')}
  ${paso(3, 'Si quieres invertir con otras personas, agrega una inversión mancomunada desde tu plataforma.')}</ol>`;

/** Página de acceso: a la izquierda de qué se trata, a la derecha el formulario. */
function pagina(titulo, cuerpo, { encabezado = estado.intranet ? 'Panel interno del equipo' : 'Inicia sesión en tu plataforma', detalle = estado.intranet ? VENTAJAS_EQUIPO : VENTAJAS } = {}) {
  marcoSimple(html`<div class="acceso">
    <div class="acceso__texto"><span class="rotulo">${estado.intranet ? 'Intranet Global Funding' : 'Plataforma del inversionista'}</span><h1>${encabezado}</h1>${detalle}</div>
    <section class="acceso__form"><h2>${titulo}</h2><div data-cuerpo>${cuerpo}</div></section></div>`, { titulo, clase: 'con-acceso' });
  $('.acceso__form').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ver]'); if (!b) return;
    const i = document.getElementById(b.dataset.ver); const ver = i.type === 'password';
    i.type = ver ? 'text' : 'password'; pintar(b, icono(ver ? 'eye-off' : 'eye')); b.setAttribute('aria-pressed', String(ver)); b.title = ver ? 'Ocultar contraseña' : 'Mostrar contraseña';
  });
}
const leerCorreo = (f) => {
  const email = f.elements.email.value.trim().toLowerCase();
  if (!CORREO.test(email)) { f.elements.email.focus(); throw new Error('Escribe tu correo completo, por ejemplo nombre@correo.com.'); }
  return email;
};
const alEnviar = (selector, accion) => { $(selector).onsubmit = (e) => { e.preventDefault(); alPulsar(e.submitter || $('button:not([type])', e.target), () => accion(e.target), 'Un momento…'); }; };
const entrar = () => { location.hash = '#/'; window.dispatchEvent(new Event('sesion-iniciada')); };

/** Paso del código, igual para el registro y el ingreso. */
function pasoCodigo({ titulo, email, respuesta, confirmar, reenviar, otro }) {
  $('.acceso__form h2').textContent = titulo;
  pintar($('[data-cuerpo]'), html`<p>Si los datos son correctos, recibirás un código en <b>${email}</b>. Vence en 10 minutos.</p><div data-demo>${codigoDemo(respuesta)}</div>
    <form novalidate>${campoCodigo()}<button class="boton">Continuar</button></form>
    <p class="acceso__otro"><button type="button" class="enlace" data-reenviar>Enviar otro código</button><a href="${otro}" data-otro>Usar otro correo</a></p>`);
  alEnviar('.acceso__form form', async (f) => { await confirmar(leerCodigo(f)); entrar(); });
  $('[data-reenviar]').onclick = (e) => alPulsar(e.target, async () => { pintar($('[data-demo]'), codigoDemo(await reenviar()) || html``); aviso('Enviamos otro código'); });
  $('[data-otro]').onclick = () => window.dispatchEvent(new Event('hashchange'));
  $('[name=codigo]').focus();
}

export function vistaIngreso() {
  const { intranet } = estado;
  pagina('Inicia sesión', html`
    <form novalidate>
      <label class="campo"><span>Correo electrónico</span><input name="email" type="email" autocomplete="username" maxlength="120" required></label>
      ${campoClave('clave', 'Contraseña')}
      <button class="boton">Ingresar</button>
    </form>
    ${intranet ? html`<p class="nota">Solo para personal autorizado de Global Funding.</p>` : ''}
    <p class="acceso__otro"><a href="#/recuperar">¿Olvidaste tu contraseña?</a>${intranet ? html`<a href="/plataforma/">Soy inversionista</a>` : html`<a href="#/registrate">Regístrate</a>`}</p>
    ${estado.demo ? html`<aside class="demo demo--entrar"><p>Modo demostración: entra con datos ficticios.</p>
      <div>${intranet ? html`<button type="button" class="enlace" data-demo-entrar="equipo">Entrar como equipo</button>` : html`<button type="button" class="enlace" data-demo-entrar="ana">Clienta (Ana)</button><button type="button" class="enlace" data-demo-entrar="luis">Cotitular (Luis)</button><a href="/intranet/">Intranet del equipo</a>`}</div></aside>` : ''}`);
  alEnviar('.acceso__form form', async (f) => {
    const email = leerCorreo(f);
    if (!f.elements.clave.value) throw new Error('Escribe tu contraseña.');
    const respuesta = await api.post('/acceso/ingreso', { email, clave: f.elements.clave.value });
    pasoCodigo({
      titulo: 'Escribe el código', email, respuesta, otro: '#/ingresar',
      confirmar: (codigo) => api.post('/acceso/ingreso/codigo', { codigo }), reenviar: () => api.post('/acceso/ingreso/reenviar'),
    });
  });
  document.querySelectorAll('[data-demo-entrar]').forEach((b) => {
    b.onclick = () => alPulsar(b, async () => { await api.post('/demo/entrar', { quien: b.dataset.demoEntrar }); entrar(); });
  });
}

export function vistaCrearUsuario() {
  pagina('Crea tu usuario', html`
    <form novalidate>
      <label class="campo"><span>Correo electrónico</span><input name="email" type="email" autocomplete="username" maxlength="120" required></label>
      ${campoClave('clave', 'Contraseña', true)}
      <div class="acepta"><label class="marca"><input type="checkbox" name="acepta_privacidad"><span>He leído y acepto los <a href="#/terminos" data-legal="terminos">Términos y condiciones</a> y la <a href="#/privacidad" data-legal="privacidad">Política de privacidad y tratamiento de datos personales</a>, que incluye mis datos de identificación, contacto, económicos y financieros.</span></label>
      <label class="marca"><input type="checkbox" name="acepta_declaracion"><span>Acepto la <a href="#/declaracion" data-legal="declaracion">Declaración de conocimiento, interés en productos de Global Funding y autorizaciones para el registro digital</a>.</span></label></div>
      <button class="boton">Crear usuario y continuar</button>
    </form>
    <p class="acceso__otro"><span>¿Ya tienes usuario?</span><a href="#/ingresar">Inicia sesión</a></p>`, { encabezado: 'Regístrate como cliente en Global Funding', detalle: PASOS });
  try { $('[name=email]').value = JSON.parse(sessionStorage.getItem('gf_contacto') || '{}').email || ''; } catch { /* sin almacenamiento */ }
  const { email: correo, clave, acepta_privacidad: privacidad, acepta_declaracion: declaracion } = $('.acceso__form form').elements;
  const regla = $('[data-regla]');
  clave.addEventListener('input', () => {
    const faltan = LARGO_CLAVE - clave.value.length;
    regla.classList.toggle('cumple', faltan <= 0);
    $('span', regla).textContent = !clave.value || faltan <= 0 ? `Al menos ${LARGO_CLAVE} caracteres` : `${faltan === 1 ? 'Falta 1 carácter' : `Faltan ${faltan} caracteres`}`;
  });
  alEnviar('.acceso__form form', async (f) => {
    const errores = [
      !CORREO.test(correo.value.trim()) && fallo(correo, 'Escribe tu correo completo, por ejemplo nombre@correo.com.'),
      clave.value.length < LARGO_CLAVE && fallo(clave, `Tu contraseña debe tener al menos ${LARGO_CLAVE} caracteres.`),
      !privacidad.checked && fallo(privacidad, 'Para crear tu usuario, acepta los Términos y la Política de privacidad.'),
      !declaracion.checked && fallo(declaracion, 'Para crear tu usuario, acepta la Declaración.'),
    ].filter(Boolean);
    if (errores.length) { errores[0].focus(); return; }
    const email = leerCorreo(f);
    const respuesta = await api.post('/acceso/registro', { email, clave: f.elements.clave.value, acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true });
    pasoCodigo({
      titulo: 'Confirma tu correo', email, respuesta, otro: '#/registrate',
      confirmar: (codigo) => api.post('/acceso/registro/confirmar', { email, codigo }), reenviar: () => api.post('/acceso/registro/reenviar', { email }),
    });
  });
}

export function vistaRecuperar() {
  pagina('Cambia tu contraseña', html`
    <p>Escribe el correo de tu usuario y te enviaremos un código.</p>
    <form novalidate><label class="campo"><span>Correo electrónico</span><input name="email" type="email" autocomplete="username" maxlength="120" value="${estado.usuario?.email}" required></label><button class="boton">Enviar código</button></form>
    <p class="acceso__otro"><a href="${estado.usuario ? '#/seguridad' : '#/ingresar'}">Volver</a></p>`);
  alEnviar('.acceso__form form', async (f) => {
    const email = leerCorreo(f);
    const respuesta = await api.post('/acceso/clave/codigo', { email });
    pintar($('[data-cuerpo]'), html`<p>Si <b>${email}</b> tiene un usuario, recibirás un código. Al guardar, cerraremos tu sesión en todos los dispositivos.</p>${codigoDemo(respuesta)}
      <form novalidate>${campoCodigo()}${campoClave('clave', 'Contraseña nueva', true)}<button class="boton">Guardar contraseña</button></form>`);
    $('[name=codigo]').focus();
    alEnviar('.acceso__form form', async (g) => {
      await api.post('/acceso/clave', { email, codigo: leerCodigo(g), clave: g.elements.clave.value });
      estado.usuario = null;
      location.hash = '#/ingresar';
      aviso('Guardamos tu contraseña nueva. Inicia sesión.');
    });
  });
}
