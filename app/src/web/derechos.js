// Formulario público para ejercer los derechos sobre los datos personales.
import { DERECHOS } from '../../compartido/derechos.js';
import { api } from '../comun/api.js';
import '../comun/aviso-prueba.js';

document.getElementById('year').textContent = new Date().getFullYear();
const form = document.getElementById('derechos');
const ok = document.getElementById('derechos-ok');
const error = form.querySelector('[role=alert]');
const val = (n) => form.elements[n].value.trim();
const REGLAS = [
  ['nombre', () => val('nombre').length >= 3, 'Escriba sus nombres y apellidos.'],
  ['numero_documento', () => (val('tipo_documento') === 'DNI' ? /^\d{8}$/ : /^[A-Za-z0-9]{6,15}$/).test(val('numero_documento')), 'Revise el número de documento. El DNI tiene 8 dígitos.'],
  ['email', () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email')), 'Revise el correo, por ejemplo nombre@correo.com.'],
  ['detalle', () => val('detalle').length >= 5, 'Cuéntenos qué necesita.'],
];

// Textos propios y fijos: no hay datos de usuarios en esta plantilla
form.querySelector('[data-tipos]').innerHTML = DERECHOS.map(([v, t, d, dias]) => `<label class="opcion"><input type="radio" name="tipo" value="${v}"><span><b>${t}</b>${d} Respuesta en un máximo de ${dias} días.</span></label>`).join('');

const fallar = (texto, campo) => {
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  error.textContent = texto;
  error.hidden = !texto;
  if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
};
form.addEventListener('input', () => fallar(''));
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!form.querySelector('[name=tipo]:checked')) { fallar('Elija qué desea solicitar.', form.querySelector('[name=tipo]')); return; }
  const mal = REGLAS.find(([, cumple]) => !cumple());
  if (mal) { fallar(mal[2], form.elements[mal[0]]); return; }
  const boton = form.querySelector('[type=submit]');
  boton.disabled = true;
  try {
    const r = await api.post('/solicitudes', { ...Object.fromEntries(new FormData(form)), email: val('email').toLowerCase() });
    ok.querySelector('[data-codigo]').textContent = r.codigo;
    ok.querySelector('[data-email]').textContent = val('email');
    ok.querySelector('[data-vence]').textContent = new Date(r.vence).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
    form.hidden = true;
    ok.hidden = false;
    ok.focus();
    window.scrollTo(0, 0);
  } catch (err) { fallar(err.message); }
  boton.disabled = false;
});
