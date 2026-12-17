// Renderiza el formulario a partir de SECCIONES y mantiene el estado en un objeto plano.
import { SECCIONES, visible, esRequerido, valoresIniciales, validar, seccionesDe } from '../../compartido/schema.js';
import { ILUSTRACIONES, ICONOS, ARTE, FOTOS } from './ilustraciones.js';
import { PREFIJOS, separarCelular } from '../../compartido/prefijos.js';

// Índice id de campo → { campo, seccion } para armar pantallas con campos de distintas secciones.
const INDICE = {};
for (const sec of SECCIONES) for (const c of sec.campos) INDICE[c.id] = { campo: c, seccion: sec };

let uid = 0;
// Un campo es opcional si nunca es obligatorio (req ausente o falso). Los que dependen de otras respuestas no cuentan.
const SIN_ENTRADA = ['note', 'info', 'computed', 'checkbox', 'repeater'];
const quitarOpcionalDelTexto = /\s*\((opcional)\)\s*$/i;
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
export function crearFormulario(contenedor, { interno = false, onCambio, pantallas = null, etapas = [], onPaso, grupo = 'cliente' } = {}) {
  const pasos = !!pantallas;
  const iniciales = () => valoresIniciales(seccionesDe(grupo).flatMap((s) => s.campos));
  let datos = iniciales();
  let paso = 0;
  let secEls = []; // { s, el, num }
  const seccionesVisibles = () => secEls.filter((x) => visible(x.s, datos));
  // Pantallas (modo paso a paso): { p, el, campos: [campo con showIf combinado] }
  let pantEls = [];
  const SOLO_TEXTO = ['note', 'info', 'computed'];
  const pantallaVisible = (x) => {
    if (x.p.showIf && !x.p.showIf(datos)) return false;
    if (x.p.tipo === 'intro') return true;
    return x.campos.some((c) => !SOLO_TEXTO.includes(c.type) && visible(c, datos));
  };
  const pantallasVisibles = () => pantEls.filter(pantallaVisible);
  const idsPantalla = (x) => x.campos.filter((c) => visible(c, datos)).map((c) => c.id);
  let registro = []; // { el, item, fila: () => obj|null, tipo: 'campo'|'seccion'|'computed' }
  const archivos = new Map(); // id de campo → File pendiente de subir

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
      if (r.actualizar && ok) r.actualizar();
      if (r.tipo === 'computed') {
        const t = r.item.calc ? r.item.calc(datos) : null;
        r.valor.textContent = t || r.item.vacio || '—';
        r.valor.dataset.perfil = t ? 'ok' : '';
      }
    }
    const vis = seccionesVisibles();
    vis.forEach((x, i) => { x.num.textContent = String(i + 1).padStart(2, '0'); });
    if (pasos) {
      const vis = pantallasVisibles();
      if (paso > vis.length - 1) paso = vis.length - 1;
      pantEls.forEach((x) => { x.el.hidden = x !== vis[paso]; });
      const actual = vis[paso];
      if (!actual) return; // aún se están construyendo las pantallas
      onPaso && onPaso({ paso, total: vis.length, pantalla: actual.p, el: actual.el, ultimo: paso === vis.length - 1 });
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
          s.replaceChildren(h('option', { value: '', text: opts.length ? 'Seleccione…' : 'Elija primero la opción anterior' }),
            ...opts.map((o) => h('option', { value: o.value, text: o.label, selected: o.value === actual })));
          if (actual && !opts.some((o) => o.value === actual)) { obj[c.id] = ''; s.value = ''; }
        };
        pintarOpciones();
        return { input: s, id, actualizar: typeof c.options === 'function' ? pintarOpciones : null };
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
        const grupo = h('div', { class: 'opciones' },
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
        // El archivo se guarda en memoria y se sube al enviar o guardar la ficha.
        if (obj[c.id]?.pendiente && !archivos.has(c.id)) delete obj[c.id];
        const estado = h('div', { class: 'archivo-estado' });
        const input = h('input', { id, type: 'file', accept: c.accept || null, class: 'archivo-input' });
        const pintarEstado = () => {
          const v = obj[c.id];
          estado.replaceChildren();
          if (!v || !v.nombre) return;
          const nombre = v.url ? h('a', { href: v.url, target: '_blank', rel: 'noopener', text: v.nombre }) : h('span', { text: v.nombre });
          estado.append(h('span', { class: 'archivo-chip' }, '📎 ', nombre,
            h('button', { type: 'button', class: 'btn-quitar', 'aria-label': 'Quitar archivo', onclick: () => { archivos.delete(c.id); delete obj[c.id]; input.value = ''; pintarEstado(); notificar(); } }, '×')));
        };
        input.addEventListener('change', () => {
          const f = input.files && input.files[0];
          if (!f) return;
          if (f.size > 5 * 1024 * 1024) { input.value = ''; estado.replaceChildren(h('span', { class: 'msg-error', text: 'El archivo supera 5 MB. Adjunta uno más liviano.' })); return; }
          archivos.set(c.id, f);
          obj[c.id] = { nombre: f.name, tamano: f.size, tipo: f.type, pendiente: true };
          pintarEstado(); notificar();
        });
        const boton = h('label', { class: 'btn btn-sec btn-mini archivo-btn', for: id, text: 'Elegir archivo o tomar foto' });
        pintarEstado();
        return { input: h('div', { class: 'archivo' }, input, boton, estado), id: null };
      }
      case 'celular': {
        // Código de país + número. Se guarda como "+51 987654321" (igual que en la página web).
        const ini = separarCelular(val);
        const sel = h('select', { class: 'celular-pais', 'aria-label': 'Código de país', autocomplete: 'tel-country-code' },
          PREFIJOS.map(([iso, pre, nombre]) => h('option', { value: iso, 'data-prefijo': pre, text: `${nombre} (${pre})`, selected: iso === ini.pais })));
        const num = h('input', { id, type: 'tel', inputmode: 'numeric', autocomplete: 'off', value: ini.numero });
        const guardar = () => {
          num.value = num.value.replace(/\D/g, '').slice(0, sel.value === 'PE' ? 9 : 14);
          obj[c.id] = num.value ? `${sel.selectedOptions[0].dataset.prefijo} ${num.value}` : '';
          refrescar();
          onCambio && onCambio(datos);
        };
        num.addEventListener('input', guardar);
        sel.addEventListener('change', guardar);
        return { input: h('div', { class: 'celular-grupo' }, sel, num), id };
      }
      case 'textarea':
        return { input: h('textarea', { id, rows: 3, oninput: (e) => { obj[c.id] = e.target.value; onCambio && onCambio(datos); } }, val || ''), id };
      default: {
        const tipos = { email: 'email', tel: 'tel', date: 'date', number: 'number' };
        // soloDigitos: true | (datos, fila) => bool. Quita guiones, espacios y letras mientras se escribe;
        // con 'alfanumerico' (cuentas del exterior) deja letras y números.
        const filtro = () => { const v = typeof c.soloDigitos === 'function' ? c.soloDigitos(datos, obj) : c.soloDigitos; return v === 'alfanumerico' ? /[^0-9A-Za-z]/g : v ? /\D/g : null; };
        const i = h('input', {
          id, type: tipos[c.type] || 'text', value: val ?? '',
          inputmode: c.type === 'number' ? 'decimal' : (c.soloDigitos === true ? 'numeric' : null),
          step: c.type === 'number' ? 'any' : null,
          autocomplete: 'off',
        });
        i.addEventListener('input', (e) => {
          const re = c.soloDigitos ? filtro() : null;
          if (re && re.test(e.target.value)) e.target.value = e.target.value.replace(re, '');
          obj[c.id] = c.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value;
          refrescar();
          onCambio && onCambio(datos);
        });
        return { input: i, id };
      }
    }
  }

  function campo(c, obj, ruta, filaFn, grupo = null) {
    if (c.type === 'info') {
      const el = h('div', { class: `info w${c.w || 12}`, 'data-ruta': ruta },
        h('span', { class: 'info-icono', 'aria-hidden': 'true', text: 'i' }),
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
    const opcional = esOpcional(c) ? h('span', { class: 'opcional', text: ' (opcional)' }) : null;
    const lbl = id ? h('label', { class: 'label', for: id }, c.label, reqMark, opcional) : h('span', { class: 'label' }, c.label, reqMark, opcional);
    const el = h('div', { class: `campo w${c.w || 12}`, 'data-ruta': ruta },
      lbl, input, c.help ? h('div', { class: 'ayuda', text: c.help }) : null, h('div', { class: 'msg-error' }));
    registro.push({ el, item: c, fila: filaFn, tipo: 'campo', reqMark, grupo, actualizar });
    return el;
  }

  function repetidor(c, obj, ruta) {
    if (!Array.isArray(obj[c.id])) obj[c.id] = [];
    const filasEl = h('div', { class: 'filas' });
    const reqMark = h('span', { class: 'req', text: ' *' });
    const el = h('div', { class: 'campo w12 repetidor', 'data-ruta': ruta },
      h('span', { class: 'label' }, c.label, reqMark),
      c.help ? h('div', { class: 'ayuda', text: c.help }) : null,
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
    if (pasos) return renderPantallas();
    secEls = [];
    seccionesDe(grupo).forEach((s) => {
      if (s.interno && !interno) return;
      const sec = h('section', { class: `seccion${s.interno ? ' interna' : ''}`, id: `sec-${s.id}` },
        h('header', {},
          h('span', { class: 'num' }),
          h('h2', { text: s.titulo })),
        s.intro ? h('p', { class: 'intro', text: typeof s.intro === 'function' ? s.intro(datos) : s.intro }) : null,
        h('div', { class: 'grid' }, s.campos.map((c) => campo(c, datos, c.id, null))));
      registro.push({ el: sec, item: s, fila: null, tipo: 'seccion' });
      secEls.push({ s, el: sec, num: sec.querySelector('.num') });
      contenedor.append(sec);
    });
    refrescar();
  }

  function renderPantallas() {
    secEls = [];
    pantEls = [];
    for (const p of pantallas) {
      if (p.tipo === 'intro') {
        const el = h('section', { class: 'pantalla intro' },
          h('div', { class: 'intro-texto' },
            h('span', { class: 'etapa', text: etapas[p.etapa] || '' }),
            h('h1', { text: p.titulo }),
            h('p', { class: 'intro-p', text: p.texto }),
            p.puntos ? h('ul', { class: 'puntos' }, p.puntos.map((pt) => {
              const li = h('li', {}, h('span', { class: 'punto-icono' }), h('span', { text: pt.texto }));
              li.firstChild.innerHTML = ICONOS[pt.icono] || '';
              return li;
            })) : null,
            h('div', { class: 'acciones-pantalla', 'data-acciones': '' })),
          h('div', { class: 'intro-ilustracion', 'aria-hidden': 'true' }));
        const ilus = el.querySelector('.intro-ilustracion');
        if (p.foto && FOTOS[p.foto]) {
          ilus.classList.add('intro-foto');
          ilus.style.backgroundImage = `url("${FOTOS[p.foto]}")`;
          if (p.fotoPos) ilus.style.backgroundPosition = p.fotoPos;
          ilus.innerHTML = '<span class="foto-sello"></span>';
        } else ilus.innerHTML = ILUSTRACIONES[p.ilustracion] || '';
        pantEls.push({ p, el, campos: [] });
        contenedor.append(el);
        continue;
      }
      const campos = p.campos.map((id) => {
        const ix = INDICE[id];
        if (!ix) throw new Error(`Campo desconocido en flujo: ${id}`);
        const { campo: c, seccion: sec } = ix;
        return sec.showIf || c.showIf ? { ...c, showIf: (d, f) => visible(sec, d) && visible(c, d, f) } : c;
      });
      // Obligatorios arriba y opcionales abajo (se mantiene el orden dentro de cada grupo).
      // Un campo con alFinal va después de todo (p. ej. la residencia fiscal, debajo del código postal).
      const orden = (c) => (c.alFinal ? 2 : Number(esOpcional(c)));
      campos.sort((a, b) => orden(a) - orden(b));
      const el = h('section', { class: `pantalla pregunta${p.ocultarEtiquetas ? ' sin-etiquetas' : ''}` },
        h('div', { class: 'pantalla-cuerpo' },
          h('span', { class: 'etapa', text: etapas[p.etapa] || '' }),
          h('h1', { text: p.titulo }),
          p.sub ? h('p', { class: 'sub', text: p.sub }) : null,
          h('div', { class: 'grid' }, conMarcarTodo(campos, campos.map((c) => campo(c, datos, c.id, null))))),
        h('div', { class: 'acciones-pantalla', 'data-acciones': '' }));
      if (p.arte || p.foto) {
        el.classList.add('con-arte');
        const arte = h('div', { class: `arte-panel${p.foto ? ' arte-foto' : ''}`, 'aria-hidden': 'true' });
        if (p.foto && FOTOS[p.foto]) {
          arte.style.backgroundImage = `url("${FOTOS[p.foto]}")`;
          if (p.fotoPos) arte.style.backgroundPosition = p.fotoPos;
        } else arte.innerHTML = ARTE[p.arte] || '';
        el.append(arte);
      }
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
    get archivos() { return archivos; },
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
    limpiarErrores() { mostrarErrores([]); },
    // Navegación por hojas
    irA(n) { paso = Math.max(0, n); mostrarErrores([]); refrescar(); },
    get paso() { return paso; },
    get totalPasos() { return pantallasVisibles().length; },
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
