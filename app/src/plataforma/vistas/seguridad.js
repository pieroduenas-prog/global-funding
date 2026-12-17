// Seguridad de la cuenta: contraseña, dispositivos con sesión abierta y actividad reciente.
import { api } from '../../comun/api.js';
import { $, alPulsar, aviso, fechaHora, html, icono, marco } from '../ui.js';

const ACCIONES = { acceso: 'Iniciaste sesión', acceso_fallido: 'Intento fallido de acceso', acceso_bloqueado: 'Acceso bloqueado por 15 minutos', clave_cambiada: 'Cambiaste tu contraseña', sesiones_cerradas: 'Cerraste las otras sesiones' };
const SISTEMAS = [[/Windows/, 'Windows'], [/Android/, 'Android'], [/iPhone|iPad/, 'iPhone o iPad'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']];
const NAVEGADORES = [[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/Firefox\//, 'Firefox'], [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']];
const buscar = (l, t) => l.find(([r]) => r.test(t || ''))?.[1];
const dispositivo = (a) => [buscar(NAVEGADORES, a), buscar(SISTEMAS, a)].filter(Boolean).join(' en ') || 'Dispositivo sin identificar';

export async function vistaSeguridad() {
  const { sesiones, actividad } = await api.get('/acceso/sesiones');
  marco(html`
    <div class="titulo"><h1>Seguridad</h1><p>Revisa dónde está abierta tu cuenta y cambia tu contraseña.</p></div>
    <div class="dos-zonas"><div>
    <section class="bloque"><h2>Sesiones abiertas</h2><p>Tu sesión se cierra sola después de 15 minutos sin uso.</p>
      <ul class="historial historial--icono">${sesiones.map((s) => html`<li>${icono('monitor-smartphone')}<span>${dispositivo(s.agente)}${s.actual ? html` <b>(este dispositivo)</b>` : ''}</span><span>IP ${s.ip}</span><span>Desde ${fechaHora(new Date(s.creada).toISOString())}</span></li>`)}</ul>
      ${sesiones.length > 1 ? html`<div class="acciones"><button type="button" class="boton boton--linea" data-cerrar>${icono('log-out')}Cerrar las otras sesiones</button></div>` : ''}</section>
    <section class="bloque"><h2>Actividad reciente</h2>${actividad.length ? html`<ul class="historial">${actividad.map((a) => html`<li><span>${fechaHora(a.created_at)}</span><span>${ACCIONES[a.accion]}</span><span>IP ${a.ip}</span></li>`)}</ul>` : html`<p class="vacio">Todavía no hay actividad registrada.</p>`}
</section></div>
    <aside><section class="bloque"><h2>Contraseña</h2><p>Para cambiarla te enviaremos un código por correo. Cerraremos tu sesión en todos los dispositivos.</p><div class="acciones"><a class="boton boton--linea" href="#/recuperar">${icono('key-round')}Cambiar contraseña</a></div></section>
      <section class="bloque bloque--ayuda"><h2>¿Algo no te cuadra?</h2><p>Si ves algo que no reconoces, cambia tu contraseña y escríbenos a <a href="mailto:inversionista@globalfunding.com.pe">inversionista@globalfunding.com.pe</a>. Nunca te pediremos tu contraseña ni tus códigos.</p></section></aside></div>`, { titulo: 'Seguridad', activo: '/seguridad' });
  const b = $('[data-cerrar]');
  if (b) b.onclick = () => alPulsar(b, async () => { const { cerradas } = await api.post('/acceso/sesiones/cerrar-otras'); await vistaSeguridad(); aviso(cerradas === 1 ? 'Cerramos 1 sesión' : `Cerramos ${cerradas} sesiones`); });
}
