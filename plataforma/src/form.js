// Renderiza el formulario a partir de SECCIONES y mantiene el estado en un objeto plano.
import { SECCIONES, HOJAS, visible, esRequerido, valoresIniciales, validar } from './schema.js';

let uid = 0;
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

export function crearFormulario(contenedor, { interno = false, onCambio, pasos = false, onPaso } = {}) {
  let datos = valoresIniciales();
  let paso = 0;
  let secEls = []; // { s, el, num }
  const seccionesVisibles = () => secEls.filter((x) => visible(x.s, datos));
  // Hojas con sus secciones (solo en modo paso a paso)
  const hojas = () => HOJAS.map((hj) => ({ titulo: hj.titulo, secs: secEls.filter((x) => hj.secciones.includes(x.s.id)) }));
  const camposHoja = (hj) => hj.secs.filter((x) => visible(x.s, datos)).flatMap((x) => x.s.campos.map((c) => c.id));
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
      if (r.tipo === 'campo' && r.reqMark) r.reqMark.hidden = !esRequerido(r.item, datos, fila);
      if (r.tipo === 'computed') {
        const t = r.item.calc ? r.item.calc(datos) : null;
        r.valor.textContent = t || r.item.vacio || '—';
        r.valor.dataset.perfil = t ? 'ok' : '';
      }
    }
    const vis = seccionesVisibles();
    vis.forEach((x, i) => { x.num.textContent = String(i + 1).padStart(2, '0'); });
    if (pasos) {
      const hs = hojas();
      if (paso > hs.length - 1) paso = hs.length - 1;
      secEls.forEach((x) => { if (!hs[paso].secs.includes(x)) x.el.hidden = true; });
      onPaso && onPaso({ paso, total: hs.length, titulos: hs.map((x) => x.titulo) });
    }
  }

  function control(c, obj, ruta) {
    const id = `f${++uid}`;
    const set = (v) => { obj[c.id] = v; notificar(); };
    const val = obj[c.id];
    switch (c.type) {
      case 'select': {
        const s = h('select', { id, onchange: (e) => set(e.target.value) },
          h('option', { value: '', text: 'Seleccione…' }),
          c.options.map((o) => h('option', { value: o.value, text: o.label, selected: o.value === val })));
        return { input: s, id };
      }
      case 'radio': {
        const name = `r${uid}`;
        return {
          input: h('div', { class: 'opciones', role: 'radiogroup' },
            c.options.map((o) => h('label', { class: 'opcion' },
              h('input', { type: 'radio', name, value: o.value, checked: o.value === val, onchange: () => set(o.value) }),
              h('span', { text: o.label })))),
        };
      }
      case 'checks': {
        const actual = () => (Array.isArray(obj[c.id]) ? obj[c.id] : []);
        return {
          input: h('div', { class: 'opciones' },
            c.options.map((o) => h('label', { class: 'opcion' },
              h('input', {
                type: 'checkbox', value: o.value, checked: actual().includes(o.value),
                onchange: (e) => {
                  const a = actual().filter((x) => x !== o.value);
                  if (e.target.checked) a.push(o.value);
                  set(c.options.map((x) => x.value).filter((x) => a.includes(x)));
                },
              }),
              h('span', { text: o.label })))),
        };
      }
      case 'textarea':
        return { input: h('textarea', { id, rows: 3, oninput: (e) => { obj[c.id] = e.target.value; onCambio && onCambio(datos); } }, val || ''), id };
      default: {
        const tipos = { email: 'email', tel: 'tel', date: 'date', number: 'number' };
        const i = h('input', {
          id, type: tipos[c.type] || 'text', value: val ?? '',
          inputmode: c.type === 'number' ? 'decimal' : null,
          step: c.type === 'number' ? 'any' : null,
          autocomplete: 'off',
        });
        i.addEventListener('input', (e) => {
          obj[c.id] = c.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value;
          refrescar();
          onCambio && onCambio(datos);
        });
        return { input: i, id };
      }
    }
  }

  function campo(c, obj, ruta, filaFn, grupo = null) {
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
        h('div', { class: 'msg-error' }));
      registro.push({ el, item: c, fila: filaFn, tipo: 'campo', reqMark, grupo });
      return el;
    }
    const { input, id } = control(c, obj, ruta);
    const reqMark = h('span', { class: 'req', text: ' *' });
    const lbl = id ? h('label', { class: 'label', for: id }, c.label, reqMark) : h('span', { class: 'label' }, c.label, reqMark);
    const el = h('div', { class: `campo w${c.w || 12}`, 'data-ruta': ruta },
      lbl, input, c.help ? h('div', { class: 'ayuda', text: c.help }) : null, h('div', { class: 'msg-error' }));
    registro.push({ el, item: c, fila: filaFn, tipo: 'campo', reqMark, grupo });
    return el;
  }

  function repetidor(c, obj, ruta) {
    if (!Array.isArray(obj[c.id])) obj[c.id] = [];
    const filasEl = h('div', { class: 'filas' });
    const reqMark = h('span', { class: 'req', text: ' *' });
    const el = h('div', { class: 'campo w12 repetidor', 'data-ruta': ruta },
      h('span', { class: 'label' }, c.label, reqMark),
      filasEl,
      h('button', {
        type: 'button', class: 'btn btn-sec btn-mini',
        onclick: () => { obj[c.id].push(valoresIniciales(c.campos)); pintar(); notificar(); },
      }, `+ ${c.addLabel || 'Agregar'}`),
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
            h('span', { text: `${i + 1}` }),
            h('button', {
              type: 'button', class: 'btn-quitar', title: 'Quitar', 'aria-label': 'Quitar registro',
              onclick: () => { obj[c.id].splice(i, 1); pintar(); notificar(); },
            }, '×')),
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
    secEls = [];
    SECCIONES.forEach((s) => {
      if (s.interno && !interno) return;
      const sec = h('section', { class: `seccion${s.interno ? ' interna' : ''}`, id: `sec-${s.id}` },
        h('header', {},
          h('span', { class: 'num' }),
          h('h2', { text: s.titulo })),
        s.intro ? h('p', { class: 'intro', text: s.intro }) : null,
        h('div', { class: 'grid' }, s.campos.map((c) => campo(c, datos, c.id, null))));
      registro.push({ el: sec, item: s, fila: null, tipo: 'seccion' });
      secEls.push({ s, el: sec, num: sec.querySelector('.num') });
      contenedor.append(sec);
    });
    refrescar();
  }

  function mostrarErrores(errores) {
    contenedor.querySelectorAll('.campo.error').forEach((e) => {
      e.classList.remove('error');
      const m = e.querySelector(':scope > .msg-error'); if (m) m.textContent = '';
    });
    for (const er of errores) {
      const el = contenedor.querySelector(`[data-ruta="${CSS.escape(er.ruta)}"]`);
      if (!el) continue;
      el.classList.add('error');
      const m = el.querySelector(':scope > .msg-error');
      if (m && !m.textContent) m.textContent = er.msg;
    }
    const primero = contenedor.querySelector('.campo.error');
    if (primero) {
      primero.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const f = primero.querySelector('input, select, textarea'); f && f.focus({ preventScroll: true });
    }
  }

  render();
  return {
    get datos() { return datos; },
    cargar(d) { datos = { ...valoresIniciales(), ...structuredClone(d || {}) }; render(); },
    nuevo() { datos = valoresIniciales(); render(); },
    validar() {
      const er = validar(datos, { interno });
      mostrarErrores(er);
      return er;
    },
    limpiarErrores() { mostrarErrores([]); },
    // Navegación por hojas
    irA(n) { paso = Math.max(0, n); mostrarErrores([]); refrescar(); },
    get paso() { return paso; },
    get totalPasos() { return HOJAS.length; },
    validarPaso() {
      const hj = hojas()[paso];
      if (!hj) return [];
      const ids = new Set(camposHoja(hj));
      const er = validar(datos, { interno }).filter((e) => ids.has(e.ruta.split('.')[0]));
      mostrarErrores(er);
      return er;
    },
    // Índice de la primera hoja con errores (para el envío final)
    pasoConError(errores) {
      return hojas().findIndex((hj) => { const ids = camposHoja(hj); return errores.some((e) => ids.includes(e.ruta.split('.')[0])); });
    },
  };
}
