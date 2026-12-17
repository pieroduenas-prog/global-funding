// Código de 6 dígitos por correo: campo reutilizable y ventana para confirmar una operación.
import { api } from '../comun/api.js';
import { estado } from './estado.js';
import { $, alPulsar, html, pintar } from './ui.js';

export const campoCodigo = () => html`<label class="campo"><span>Código de 6 dígitos</span>
  <input class="codigo" name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>`;

/** En modo demostración no se envían correos: el código se muestra en la pantalla. */
export const codigoDemo = (r) => (r?.codigo_demo ? html`<p class="demo">Modo demostración: tu código es <b>${r.codigo_demo}</b></p>` : '');

export function leerCodigo(form) {
  const c = form.elements.codigo.value.replace(/\D/g, '');
  if (c.length !== 6) throw new Error('Ingresa los 6 dígitos del código.');
  return c;
}

/** Pide el código y ejecuta `accion`. Devuelve su resultado, o null si se cancela. */
export function confirmarConCodigo({ titulo, texto, detalle = '', accion }) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo';
    pintar(dlg, html`<form method="dialog" novalidate>
      <h2>${titulo}</h2><p>${texto}</p>${detalle}
      <div data-envio aria-live="polite"><p>Enviando el código a tu correo…</p></div>
      ${campoCodigo()}
      <p class="campo__error" role="alert" hidden></p>
      <div class="dialogo__pie"><button type="button" class="enlace" data-reenviar>Enviar otro código</button>
        <button type="button" class="boton boton--linea" data-cancelar>Cancelar</button><button class="boton">Confirmar</button></div>
    </form>`);
    const form = $('form', dlg); const error = $('[role=alert]', dlg); const envio = $('[data-envio]', dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    const fallar = (e) => { error.textContent = e.message; error.hidden = false; };
    let confirmado = false;
    const enviar = async () => {
      confirmado = false; error.hidden = true;
      try { pintar(envio, html`<p>Lo enviamos a <b>${estado.usuario.email}</b>. Vence en 10 minutos.</p>${codigoDemo(await api.post('/acceso/confirmacion'))}`); } catch (e) { pintar(envio, html``); fallar(e); }
    };
    $('[data-cancelar]', dlg).onclick = () => cerrar(null);
    $('[data-reenviar]', dlg).onclick = (e) => alPulsar(e.target, enviar);
    dlg.oncancel = (e) => { e.preventDefault(); cerrar(null); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const b = form.querySelector('button:not([type])');
      b.disabled = true; error.hidden = true;
      try {
        // Si el código ya se aceptó y lo que falló fue la operación, no se vuelve a pedir
        if (!confirmado) { await api.post('/acceso/confirmacion/codigo', { codigo: leerCodigo(form) }); confirmado = true; }
        cerrar(await accion());
      } catch (err) { fallar(err); b.disabled = false; }
    };
    document.body.append(dlg);
    dlg.showModal();
    form.elements.codigo.focus();
    enviar();
  });
}
