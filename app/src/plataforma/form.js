// Renderiza el formulario a partir de SECCIONES y mantiene el estado en un objeto plano.
import { SECCIONES, visible, esRequerido, valoresIniciales, validar, seccionesDe } from '../../compartido/schema.js';
import { api } from '../comun/api.js';
import { PREFIJOS, separarCelular } from '../../compartido/prefijos.js';
import { svg } from './iconos.js';
import { FOTOS } from './ilustraciones.js';

// Índice id de campo → { campo, seccion } para armar pantallas con campos de distintas secciones.
const INDICE = {};
for (const sec of SECCIONES) for (const c of sec.campos) INDICE[c.id] = { campo: c, seccion: sec };

let uid = 0;
/** Columnas para un grupo de opciones, según cuántas son y qué tan largas: así no quedan textos apretados. */
function columnasDe(opciones) {
  const cortas = opciones.every((o) => o.label.length < 17);
  if (opciones.length === 2) return 2;
  if (opciones.length === 3) return cortas ? 3 : 1;
  return cortas && opciones.length > 4 ? 3 : 2;
}
// Un campo es opcional si nunca es obligatorio (req ausente o falso). Los que dependen de otras respuestas no cuentan.
const SIN_ENTRADA = ['note', 'info', 'computed', 'checkbox', 'repeater'];
const quitarOpcionalDelTexto = /\s*\((opcional)\)\s*$/i;
const vacio = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
const conComas = (n) => (vacio(n) ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
// Solo para iconos propios
const dibujo = (nombre, clase) => { const s = h('span', { class: clase, 'aria-hidden': 'true' }); s.innerHTML = svg(nombre); return s; };
const INTERNOS = new Set(SECCIONES.filter((x) => x.interno).flatMap((x) => x.campos.map((c) => c.id)));
function esOpcional(c) { return !SIN_ENTRADA.includes(c.type) && !c.req && !INTERNOS.has(c.id) && !quitarOpcionalDelTexto.test(c.label || ''); }
const h = (tag, attrs = {}, ...hijos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat()) if (c != null) el.append(c);
  return el;
};

// grupo: 'cliente' (ficha de registro) o 'cuenta' (apertura de cuenta).
export function crearFormulario(contenedor, { interno = false, onCambio, pantallas = null, ajustes = {}, onPaso, grupo = 'cliente' } = {}) {
  const pasos = !!pantallas;
  const iniciales = () => valoresIniciales(seccionesDe(grupo).flatMap((s) => s.campos));
  let datos = iniciales();
  let paso = 0;
  // Pantallas (modo paso a paso): { p, el, campos: [campo con showIf combinado] }
  let pantEls = [];
  const SOLO_TEXTO = ['note', 'info', 'computed'];
  const pantallaVisible = (x) => {
    if (x.p.showIf && !x.p.showIf(datos)) return false;
    if (x.p.tipo !== 'pregunta') return true;
    return x.campos.some((c) => !SOLO_TEXTO.includes(c.type) && visible(c, datos));
  };
  const pantallasVisibles = () => pantEls.filter(pantallaVisible);
  const idsPantalla = (x) => x.campos.filter((c) => visible(c, datos)).map((c) => c.id);
  let registro = []; // { el, item, fila: () => obj|null, tipo: 'campo'|'seccion'|'computed' }

  const notificar = () => {
    refrescar();
    onCambio && onCambio(datos);
  };

  function refrescar() {
    for (const r of registro) {
      const fila = r.fila ? r.fila() : null;
      const ok = visible(r.item, datos, fila);
      r.el.hidden = !ok;
      if (r.tipo === 'campo' && r.reqMark) {
        const exigido = esRequerido(r.item, datos, fila);
        // Paso a paso casi todo es obligatorio: ahí se señala solo lo opcional. En la ficha completa se usa el asterisco.
        r.reqMark.hidden = pasos || !exigido;
        if (pasos && r.opcional) r.opcional.hidden = exigido;
      }
      if (r.actualizar && ok) r.actualizar();
      if (r.tipo === 'computed') {
        const t = r.item.calc ? r.item.calc(datos) : null;
        r.valor.textContent = t || r.item.vacio || '—';
        r.valor.dataset.perfil = t ? 'ok' : '';
      }
    }
    if (pasos) {
      const vis = pantallasVisibles();
      if (paso > vis.length - 1) paso = vis.length - 1;
      pantEls.forEach((x) => { x.el.hidden = x !== vis[paso]; });
      const actual = vis[paso];
      if (!actual) return; // aún se están construyendo las pantallas
      onPaso && onPaso({ paso, pantallas: vis.map((x) => x.p), datos, pantalla: actual.p, el: actual.el, ultimo: paso === vis.length - 1 });
    }
  }

  function control(c, obj, ruta) {
    const id = `f${++uid}`;
    const set = (v) => {
      obj[c.id] = v;
      // Un campo puede ajustar otros al cambiar (p. ej. país de residencia según domicilio).
      const cambiados = c.alCambiar ? c.alCambiar(obj) || [] : [];
      for (const cid of cambiados) {
        const radios = contenedor.querySelectorAll(`[data-ruta="${CSS.escape(cid)}"] input[type=radio]`);
        if (radios.length) { radios.forEach((r) => { r.checked = r.value === obj[cid]; }); continue; }
        const ctl = contenedor.querySelector(`[data-ruta="${CSS.escape(cid)}"] select, [data-ruta="${CSS.escape(cid)}"] input`);
        if (ctl) ctl.value = obj[cid] ?? '';
      }
      notificar();
    };
    const val = obj[c.id];
    switch (c.type) {
      case 'select': {
        const s = h('select', { id, onchange: (e) => set(e.target.value) });
        // Las opciones pueden depender de otros datos (p. ej. provincias del departamento elegido).
        let clave = null;
        const pintarOpciones = () => {
          const opts = typeof c.options === 'function' ? c.options(datos, obj) : c.options;
          const k = opts.map((o) => o.value).join('|');
          if (k === clave) return;
          clave = k;
          const actual = obj[c.id];
          s.replaceChildren(h('option', { value: '', text: opts.length ? 'Seleccionar…' : 'Elige primero la opción anterior' }),
            ...opts.map((o) => h('option', { value: o.value, text: o.label, selected: o.value === actual })));
          if (actual && !opts.some((o) => o.value === actual)) { obj[c.id] = ''; s.value = ''; }
        };
        pintarOpciones();
        return { input: s, id, actualizar: typeof c.options === 'function' ? pintarOpciones : null };
      }
      case 'radio': {
        const name = `r${uid}`;
        return {
          input: h('div', { class: `opciones opciones--${columnasDe(c.options)}${c.detalles ? ' opciones--detalle' : ''}${c.options.length === 2 && c.options.every((o) => o.label.length < 16) ? ' opciones--cortas' : ''}`, role: 'radiogroup' },
            c.options.map((o) => h('label', { class: 'opcion' },
              h('input', { type: 'radio', name, value: o.value, checked: o.value === val, onchange: () => set(o.value) }),
              h('span', {}, o.label, c.detalles?.[o.value] ? h('small', { text: c.detalles[o.value] }) : null)))),
        };
      }
      case 'checks': {
        const actual = () => (Array.isArray(obj[c.id]) ? obj[c.id] : []);
        // Una opción "exclusiva" (p. ej. "Solo ahorré, no invertí") desmarca y bloquea las demás.
        const exclusivas = c.options.filter((o) => o.exclusiva).map((o) => o.value);
        const cajas = [];
        const sincronizar = () => {
          const a = actual();
          const bloqueo = a.some((x) => exclusivas.includes(x));
          for (const cb of cajas) {
            cb.checked = a.includes(cb.value);
            cb.disabled = bloqueo && !exclusivas.includes(cb.value);
            cb.closest('.opcion').classList.toggle('deshabilitada', cb.disabled);
          }
        };
        const grupo = h('div', { class: `opciones opciones--${columnasDe(c.options)}` },
          c.options.map((o) => h('label', { class: `opcion${o.exclusiva ? ' opcion-exclusiva' : ''}` },
            (() => {
              const cb = h('input', {
                type: 'checkbox', value: o.value, checked: actual().includes(o.value),
                onchange: (e) => {
                  let a = actual().filter((x) => x !== o.value);
                  if (e.target.checked) a = o.exclusiva ? [o.value] : [...a.filter((x) => !exclusivas.includes(x)), o.value];
                  set(c.options.map((x) => x.value).filter((x) => a.includes(x)));
                  sincronizar();
                },
              });
              cajas.push(cb);
              return cb;
            })(),
            h('span', { text: o.label }))));
        sincronizar();
        return { input: grupo };
      }
      case 'file': {
        // El archivo se sube al elegirlo; en los datos solo queda su identificador.
        const estado = h('p', { class: 'archivo__estado', role: 'status' });
        const input = h('input', { id, type: 'file', accept: c.accept || null, class: 'solo-lector' });
        const pintarEstado = () => {
          const v = obj[c.id];
          estado.replaceChildren();
          if (!v?.nombre) return;
          estado.append(h('a', { href: `/api/archivos/${encodeURIComponent(v.id)}`, download: v.nombre, text: v.nombre }),
            h('button', { type: 'button', class: 'enlace', onclick: () => { delete obj[c.id]; input.value = ''; pintarEstado(); notificar(); } }, 'Quitar'));
        };
        const subir = async (f) => {
          if (!f) return;
          if (f.size > 5 * 1024 * 1024) { input.value = ''; estado.textContent = 'El archivo pesa más de 5 MB. Adjunta uno más liviano.'; return; }
          estado.textContent = 'Subiendo el archivo…';
          const cuerpo = new FormData();
          cuerpo.append('archivo', f);
          try { obj[c.id] = await api.post('/archivos', cuerpo); pintarEstado(); notificar(); } catch (e) { input.value = ''; estado.textContent = e.message; }
        };
        input.addEventListener('change', () => subir(input.files[0]));
        pintarEstado();
        const zona = h('label', { class: 'archivo__zona', for: id }, dibujo('upload', 'archivo__icono'), h('span', {}, h('b', { text: 'Elegir archivo' }), ' o arrástralo aquí'));
        zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('encima'); });
        zona.addEventListener('dragleave', () => zona.classList.remove('encima'));
        zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('encima'); subir(e.dataTransfer.files[0]); });
        return { input: h('div', { class: 'archivo' }, input, zona, estado), id: null };
      }
      case 'celular': {
        // Código de país y número por separado; se guarda junto: "+51 987654321"
        const ini = separarCelular(val);
        const pais = h('select', { 'aria-label': 'Código de país', autocomplete: 'tel-country-code' }, PREFIJOS.map(([iso, pre, nombre]) => h('option', { value: iso, 'data-prefijo': pre, text: `${nombre} (${pre})`, selected: iso === ini.pais })));
        const num = h('input', { id, type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', value: ini.numero });
        const guardar = () => {
          num.value = num.value.replace(/\D/g, '').slice(0, pais.value === 'PE' ? 9 : 14);
          obj[c.id] = num.value ? `${pais.selectedOptions[0].dataset.prefijo} ${num.value}` : '';
          refrescar();
          onCambio && onCambio(datos);
        };
        num.addEventListener('input', guardar);
        pais.addEventListener('change', guardar);
        return { input: h('div', { class: 'celular' }, pais, num), id };
      }
      case 'textarea':
        return { input: h('textarea', { id, rows: 3, maxlength: 1000, oninput: (e) => { obj[c.id] = e.target.value; onCambio && onCambio(datos); } }, val || ''), id };
      default: {
        if (c.prefijo) return { input: dinero(c, obj, id), id };
        const tipos = { email: 'email', tel: 'tel', date: 'date', number: 'number' };
        const i = h('input', {
          id, type: tipos[c.type] || 'text', value: val ?? '',
          inputmode: c.type === 'number' ? 'decimal' : c.pattern || c.soloDigitos === true ? 'numeric' : null,
          min: c.type === 'number' ? 0 : null,
          maxlength: c.type === 'number' || c.type === 'date' ? null : 200,
          step: c.type === 'number' ? 'any' : null,
          autocomplete: c.autocompletar || 'off',
        });
        if (c.id === 'fecha_nacimiento') { i.min = '1900-01-01'; i.max = new Date().toISOString().slice(0, 10); }
        // Números de largo fijo (DNI, RUC, CCI): no deja escribir de más y muestra cuánto falta
        const largo = () => (typeof c.digitos === 'function' ? c.digitos(datos, obj) : c.digitos);
        const contador = c.digitos ? h('span', { class: 'contador', 'aria-hidden': 'true' }) : null;
        const contar = () => {
          const n = largo(); const van = i.value.length;
          i.inputMode = n ? 'numeric' : 'text';
          contador.hidden = !n || !van;
          contador.textContent = van === n ? '' : `${van} de ${n}`;
          contador.classList.toggle('contador--listo', van === n);
        };
        i.addEventListener('input', (e) => {
          // Cuentas y CCI: solo dígitos; las cuentas del exterior (IBAN) también llevan letras
          const solo = typeof c.soloDigitos === 'function' ? c.soloDigitos(datos, obj) : c.soloDigitos;
          if (solo) { const limpio = e.target.value.replace(solo === 'alfanumerico' ? /[^0-9A-Za-z]/g : /\D/g, ''); if (limpio !== e.target.value) e.target.value = limpio; }
          if (c.digitos && largo()) e.target.value = e.target.value.slice(0, largo());
          obj[c.id] = c.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value;
          refrescar();
          onCambio && onCambio(datos);
        });
        return contador ? { input: h('div', { class: 'entrada' }, i, contador), id, actualizar: contar } : { input: i, id };
      }
    }
  }

  // Monto con su símbolo: se ve con comas y se guarda como número.
  function dinero(c, obj, id) {
    const i = h('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 15, value: conComas(obj[c.id]) });
    i.addEventListener('input', () => {
      const limpio = i.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
      if (limpio !== i.value) i.value = limpio;
      obj[c.id] = limpio === '' || limpio === '.' ? '' : Number(limpio);
      refrescar();
      onCambio && onCambio(datos);
    });
    i.addEventListener('focus', () => { i.value = obj[c.id] ?? ''; });
    i.addEventListener('blur', () => { i.value = conComas(obj[c.id]); });
    return h('div', { class: 'entrada entrada--prefijo' }, h('span', { text: c.prefijo }), i);
  }

  function campo(c, obj, ruta, filaFn, grupo = null) {
    if (c.type === 'info') {
      const el = h('div', { class: `info w${c.w || 12}`, 'data-ruta': ruta },
        h('div', {}, h('strong', { text: c.titulo || '' }), h('div', { class: 'nota-cuerpo', text: c.text })));
      registro.push({ el, item: c, fila: filaFn, tipo: 'nota', grupo });
      return el;
    }
    if (c.type === 'note') {
      const el = c.resumen
        ? h('details', { class: `nota w${c.w || 12}` }, h('summary', { text: c.resumen }), h('div', { class: 'nota-cuerpo', text: c.text }))
        : h('div', { class: `nota w${c.w || 12}`, text: c.text });
      registro.push({ el, item: c, fila: filaFn, tipo: 'nota', grupo });
      return el;
    }
    if (c.type === 'computed') {
      const valor = h('div', { class: 'perfil-resultado' });
      const el = h('div', { class: `campo w${c.w || 12}` }, h('span', { class: 'label', text: c.label }), valor);
      registro.push({ el, item: c, fila: filaFn, tipo: 'computed', valor, grupo });
      return el;
    }
    if (c.type === 'repeater') return repetidor(c, obj, ruta);
    if (c.type === 'checkbox') {
      const reqMark = h('span', { class: 'req', text: ' *' });
      const el = h('div', { class: `campo w12 declaracion`, 'data-ruta': ruta },
        h('label', { class: 'opcion opcion-larga' },
          h('input', { type: 'checkbox', checked: !!obj[c.id], onchange: (e) => { obj[c.id] = e.target.checked; notificar(); } }),
          h('span', {}, c.label, reqMark)),
        c.link ? h('a', { class: 'enlace-legal', href: c.link.href, text: c.link.text }) : null,
        h('div', { class: 'msg-error' }));
      registro.push({ el, item: c, fila: filaFn, tipo: 'campo', reqMark, grupo });
      return el;
    }
    const { input, id, actualizar } = control(c, obj, ruta);
    const reqMark = h('span', { class: 'req', text: ' *' });
    const opcional = (pasos ? !quitarOpcionalDelTexto.test(c.label) : esOpcional(c)) ? h('span', { class: 'opcional', text: ' (opcional)' }) : null;
    const idGrupo = id ? null : `g${++uid}`;
    const lbl = id ? h('label', { class: 'label', for: id }, c.label, reqMark, opcional) : h('span', { class: 'label', id: idGrupo }, c.label, reqMark, opcional);
    if (idGrupo) { input.setAttribute('aria-labelledby', idGrupo); if (!input.hasAttribute('role')) input.setAttribute('role', 'group'); }
    const ayuda = !c.help ? null : c.ayudaTitulo
      ? h('details', { class: 'ayuda-plegada' }, h('summary', { text: c.ayudaTitulo }), h('p', { class: 'ayuda', text: c.help }))
      : h('div', { class: 'ayuda', id: `a${++uid}`, text: c.help });
    const el = h('div', { class: `campo w${c.w || 12}${c.enFila ? ' campo--fila' : ''}`, 'data-ruta': ruta }, lbl, input, ayuda, h('div', { class: 'msg-error' }));
    if (ayuda?.id) (id ? el.querySelector(`#${id}`) : input).setAttribute('aria-describedby', ayuda.id);
    registro.push({ el, item: c, fila: filaFn, tipo: 'campo', reqMark, opcional, grupo, actualizar });
    return el;
  }

  function repetidor(c, obj, ruta) {
    if (!Array.isArray(obj[c.id])) obj[c.id] = [];
    const filasEl = h('div', { class: 'filas' });
    const reqMark = h('span', { class: 'req', text: ' *' });
    const el = h('div', { class: 'campo w12 repetidor', 'data-ruta': ruta },
      h('span', { class: c.rotuloOculto ? 'solo-lector' : 'label' }, c.label, reqMark), // oculto si repite el título del grupo
      c.help ? h('div', { class: 'ayuda', text: c.help }) : null,
      filasEl,
      h('button', {
        type: 'button', class: 'boton boton--linea boton--chico con-icono',
        onclick: () => { obj[c.id].push(valoresIniciales(c.campos)); pintar(); notificar(); },
      }, dibujo('plus', 'sin-caja'), c.addLabel || 'Agregar'),
      h('div', { class: 'msg-error' }));
    registro.push({ el, item: c, fila: null, tipo: 'campo', reqMark: c.min ? reqMark : null });
    if (!c.min) reqMark.hidden = true;

    let grupo = {};
    function pintar() {
      registro = registro.filter((r) => r.grupo !== grupo);
      grupo = {};
      filasEl.replaceChildren();
      obj[c.id].forEach((f, i) => {
        const grid = h('div', { class: 'grid' }, c.campos.map((sc) => campo(sc, f, `${ruta}.${i}.${sc.id}`, () => f, grupo)));
        filasEl.append(h('div', { class: 'fila' },
          h('div', { class: 'fila-cab' },
            h('b', { text: `${c.nombreFila || 'N.°'} ${i + 1}` }),
            // No se ofrece quitar la única fila cuando hace falta al menos una
            obj[c.id].length > (c.min || 0) ? h('button', {
              type: 'button', class: 'enlace', 'aria-label': `Quitar ${c.nombreFila || 'N.°'} ${i + 1}`,
              onclick: () => { obj[c.id].splice(i, 1); pintar(); notificar(); },
            }, 'Quitar') : null),
          grid));
      });
      refrescar();
    }
    pintar();
    return el;
  }

  function render() {
    registro = [];
    contenedor.replaceChildren();
    if (pasos) return renderPantallas();
    seccionesDe(grupo).forEach((s) => {
      if (s.interno && !interno) return;
      const sec = h('section', { class: `seccion${s.interno ? ' interna' : ''}`, id: `sec-${s.id}` },
        h('h2', { text: s.titulo }),
        s.intro ? h('p', { class: 'intro', text: typeof s.intro === 'function' ? s.intro(datos) : s.intro }) : null,
        h('div', { class: 'grid' }, s.campos.map((c) => campo(c, datos, c.id, null))));
      registro.push({ el: sec, item: s, fila: null, tipo: 'seccion' });
      contenedor.append(sec);
    });
    refrescar();
  }

  // Campo del esquema con los ajustes propios del paso a paso (ancho, trato de "tú", ayudas).
  function campoDePantalla(id) {
    const ix = INDICE[id];
    if (!ix) throw new Error(`Campo desconocido en flujo: ${id}`);
    const sec = ix.seccion; const c = { ...ix.campo, ...ajustes[id] };
    if (c.type === 'repeater') c.campos = c.campos.map((sc) => ({ ...sc, ...ajustes[`${id}.${sc.id}`] }));
    if (sec.showIf) { const propio = c.showIf; c.showIf = (d, f) => visible(sec, d) && (!propio || propio(d, f || {})); }
    return c;
  }

  function renderPantallas() {
    pantEls = [];
    for (const p of pantallas) {
      if (p.tipo === 'revision') { // su contenido lo arma la vista, con las respuestas ya dadas
        const el = h('section', { class: 'pantalla revision' }, h('h2', { tabindex: -1, text: p.titulo }), h('p', { class: 'pantalla__sub', text: p.sub }), h('div', { 'data-resumen': true }), h('div', { class: 'acciones-pantalla' }));
        pantEls.push({ p, el, campos: [] });
        contenedor.append(el);
        continue;
      }
      if (p.tipo === 'intro') {
        const foto = h('div', { class: 'intro__foto', 'aria-hidden': 'true' });
        foto.style.backgroundImage = `url("${FOTOS[p.foto]}")`;
        if (p.fotoPos) foto.style.backgroundPosition = p.fotoPos;
        const el = h('section', { class: 'pantalla intro' }, foto,
          h('h2', { tabindex: -1, text: p.titulo }),
          h('p', { class: 'intro__texto', text: p.texto }),
          p.puntos ? h('div', { class: 'intro__lista' }, h('h3', { text: p.puntosTitulo }), h('ul', { class: 'intro__puntos' }, p.puntos.map((pt) => h('li', {}, dibujo(pt.icono, 'intro__icono'), h('span', { text: pt.texto }))))) : null,
          p.cierre ? h('p', { class: 'intro__cierre' }, dibujo('lock', 'sin-caja'), p.cierre) : null,
          h('div', { class: 'acciones-pantalla' }));
      pantEls.push({ p, el, campos: [] });
        contenedor.append(el);
        continue;
      }
      const grupos = (p.grupos || [{ campos: p.campos }]).map((g) => {
        const campos = g.campos.map(campoDePantalla);
        // En cada grupo, lo obligatorio arriba y lo opcional abajo (se mantiene el orden dentro de cada uno).
        campos.sort((a, b) => Number(esOpcional(a)) - Number(esOpcional(b)));
        const grid = h('div', { class: 'grid' }, conMarcarTodo(campos, campos.map((c) => campo(c, datos, c.id, null))));
        if (!g.titulo) return { campos, el: grid };
        const id = `t${++uid}`;
        const el = h('div', { class: 'tramo', role: 'group', 'aria-labelledby': id }, h('h3', { id, text: g.titulo }), g.texto ? h('p', { class: 'ayuda', text: g.texto }) : null, grid);
        registro.push({ el, item: { showIf: (d) => campos.some((c) => visible(c, d)) }, fila: null, tipo: 'tramo' });
        return { campos, el };
      });
      const campos = grupos.flatMap((g) => g.campos);
      const el = h('section', { class: `pantalla pregunta${p.ocultarEtiquetas ? ' sin-etiquetas' : ''}` },
        h('h2', { tabindex: -1, text: p.titulo }),
        p.sub ? h('p', { class: 'pantalla__sub', text: p.sub }) : null,
        grupos.map((g) => g.el),
        h('div', { class: 'acciones-pantalla' }));
      pantEls.push({ p, el, campos });
      contenedor.append(el);
    }
    refrescar();
  }

  // "Marcar todas" en pantallas con varias declaraciones obligatorias (las opcionales se marcan aparte).
  function marcarTodo(campos) {
    const ids = campos.filter((c) => c.type === 'checkbox' && c.req).map((c) => c.id);
    if (ids.length < 2) return null;
    const cajas = () => ids.map((id) => contenedor.querySelector(`[data-ruta="${id}"] input[type=checkbox]`)).filter(Boolean);
    const maestro = h('input', { type: 'checkbox', checked: ids.every((id) => !!datos[id]), onchange: (e) => {
      const v = e.target.checked;
      for (const cb of cajas()) { if (cb.checked !== v) { cb.checked = v; cb.dispatchEvent(new Event('change', { bubbles: true })); } }
      maestro.checked = v;
    } });
    contenedor.addEventListener('change', (e) => {
      if (e.target !== maestro && ids.some((id) => e.target.closest?.(`[data-ruta="${id}"]`))) maestro.checked = ids.every((id) => !!datos[id]);
    });
    return h('label', { class: 'opcion marcar-todo' }, maestro,
      h('span', {}, h('strong', { text: 'Marcar todas' }), ids.length < campos.filter((c) => c.type === 'checkbox').length ? ' las obligatorias' : ''));
  }

  // Pone "Marcar todas" justo encima de la primera declaración obligatoria (debajo de los demás campos, p. ej. el correo).
  function conMarcarTodo(campos, els) {
    const m = marcarTodo(campos);
    if (!m) return els;
    const i = campos.findIndex((c) => c.type === 'checkbox' && c.req);
    m.classList.add('w12');
    return [...els.slice(0, i), m, ...els.slice(i)];
  }

  // ---- Errores: aparecen al salir de un campo y se van apenas se corrige ----
  const enRuta = (ruta) => contenedor.querySelector(`[data-ruta="${CSS.escape(ruta)}"]`);
  const valorDe = (ruta) => ruta.split('.').reduce((o, k) => o?.[k], datos);
  const revisarTodo = () => validar(datos, { interno, grupo });
  function quitarError(el) {
    el.classList.remove('error');
    const m = el.querySelector(':scope > .msg-error'); if (m) m.textContent = '';
    el.querySelectorAll('[aria-invalid]').forEach((c) => {
      if (c.closest('[data-ruta]') !== el) return;
      c.removeAttribute('aria-invalid');
      if (c.dataset.ayuda) c.setAttribute('aria-describedby', c.dataset.ayuda); else c.removeAttribute('aria-describedby');
    });
  }
  function ponerError(el, msg) {
    const m = el.querySelector(':scope > .msg-error');
    if (m && m.textContent !== msg) m.textContent = msg;
    if (el.classList.contains('error')) return;
    el.classList.add('error');
    const ctl = el.querySelector('input, select, textarea');
    if (!m || !ctl) return;
    m.id ||= `e${++uid}`;
    ctl.dataset.ayuda = ctl.getAttribute('aria-describedby') || '';
    ctl.setAttribute('aria-invalid', 'true');
    ctl.setAttribute('aria-describedby', `${m.id} ${ctl.dataset.ayuda}`.trim());
  }
  function repasar() {
    const marcados = contenedor.querySelectorAll('.campo.error');
    if (!marcados.length) return;
    const errores = revisarTodo();
    marcados.forEach((el) => { const er = errores.find((x) => x.ruta === el.dataset.ruta); if (er) ponerError(el, er.msg); else quitarError(el); });
  }
  contenedor.addEventListener('input', repasar);
  contenedor.addEventListener('change', repasar);
  contenedor.addEventListener('focusout', (e) => {
    const el = e.target.closest('[data-ruta]');
    // Al pulsar un botón no se revisa aquí: el mensaje movería el botón justo cuando se hace clic
    if (!el || el.contains(e.relatedTarget) || e.relatedTarget?.closest('button, a')) return;
    setTimeout(() => {
      if (!el.isConnected || el.hidden || vacio(valorDe(el.dataset.ruta))) return; // lo vacío se avisa al continuar
      const er = revisarTodo().find((x) => x.ruta === el.dataset.ruta);
      if (er) ponerError(el, er.msg);
    }, 160);
  });

  function mostrarErrores(errores) {
    contenedor.querySelectorAll('.campo.error').forEach(quitarError);
    for (const er of errores) { const el = enRuta(er.ruta); if (el && !el.classList.contains('error')) ponerError(el, er.msg); }
    const primero = [...contenedor.querySelectorAll('.campo.error')].find((el) => el.offsetParent && !el.querySelector('.campo.error'));
    if (primero) {
      primero.scrollIntoView({ block: 'center' });
      const f = primero.querySelector('input, select, textarea'); f && f.focus({ preventScroll: true });
    }
  }

  render();
  return {
    get datos() { return datos; },
    cargar(d) {
      datos = { ...iniciales(), ...structuredClone(d || {}) };
      // Fichas antiguas: la residencia fiscal adicional era una casilla; ahora es Sí / No.
      if (typeof datos.otra_residencia_fiscal === 'boolean') datos.otra_residencia_fiscal = datos.otra_residencia_fiscal ? 'si' : 'no';
      render();
    },
    nuevo() { datos = iniciales(); render(); },
    validar() {
      const er = validar(datos, { interno, grupo });
      mostrarErrores(er);
      return er;
    },
    mostrarErrores,
    // Navegación por hojas
    irA(n) { paso = Math.max(0, n); mostrarErrores([]); refrescar(); },
    get paso() { return paso; },
    get totalPasos() { return pantallasVisibles().length; },
    /** Pantallas que aplican según lo respondido, con sus campos visibles. */
    pantallas() { return pantallasVisibles().map((x) => ({ p: x.p, campos: x.campos.filter((c) => visible(c, datos)) })); },
    get pantallaActual() { return pantallasVisibles()[paso]; },
    // Primera pantalla visible de una etapa (para navegar desde la barra de etapas)
    inicioEtapa(e) { return pantallasVisibles().findIndex((x) => x.p.etapa === e); },
    validarPaso() {
      const x = pantallasVisibles()[paso];
      if (!x) return [];
      const ids = new Set(idsPantalla(x));
      const er = validar(datos, { interno, grupo }).filter((e) => ids.has(e.ruta.split('.')[0]));
      mostrarErrores(er);
      return er;
    },
    // Índice de la primera hoja con errores (para el envío final)
    pasoConError(errores) {
      return pantallasVisibles().findIndex((x) => { const ids = idsPantalla(x); return errores.some((e) => ids.includes(e.ruta.split('.')[0])); });
    },
  };
}
