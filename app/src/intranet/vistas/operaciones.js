// Panel interno: títulos valor de cada cliente, vinculados a su inversión individual o a una mancomunada.
import { api } from '../../comun/api.js';
import { ESTADOS_OPERACION, INSTRUMENTOS, MONEDAS_OPERACION, PERIODICIDADES, revisarOperacion, textoDe } from '../../../compartido/operaciones.js';
import { $, $$, alPulsar, aviso, confirmar, dinero, etiqueta, fecha, html, icono, iniciales, marco, pintar, tasa, volver } from '../../plataforma/ui.js';
import { tablaViva } from '../tabla.js';
import { tipoCuenta } from '../../plataforma/vistas/cliente.js';

const ACTIVO = '/admin/operaciones';
const cargar = async () => {
  const [fichas, { cuentas }, operaciones] = await Promise.all([api.get('/interno/fichas'), api.get('/interno/cuentas'), api.get('/interno/operaciones')]);
  return { fichas, cuentas, operaciones };
};
const cuentasDe = (ficha, cuentas) => cuentas.filter((c) => c.titulares.some((t) => t.ficha_id === ficha.id)).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.numero - b.numero);
const vigentes = (lista) => MONEDAS_OPERACION.map(([m]) => [m, lista.filter((o) => o.moneda === m && o.estado === 'vigente').reduce((t, o) => t + o.monto, 0)]).filter(([, n]) => n).map(([m, n]) => dinero(n, m)).join(' y ');

export async function vistaOperaciones() {
  const { fichas, cuentas, operaciones } = await cargar();
  const clientes = fichas.filter((f) => f.estado !== 'borrador').map((f) => {
    const suyas = cuentasDe(f, cuentas); const ids = suyas.map((c) => c.id);
    return { f, suyas, titulos: operaciones.filter((o) => ids.includes(o.cuenta_id)) };
  });
  marco(html`<div class="titulo"><h1>Operaciones</h1><p>Elige un cliente para registrar los títulos valor de sus inversiones.</p></div>
    <div data-lista></div>`, { titulo: 'Operaciones', activo: ACTIVO });
  tablaViva($('[data-lista]'), {
    datos: clientes, unidad: ['cliente', 'clientes'], vacio: 'Todavía no hay clientes con ficha enviada.',
    buscar: ({ f }) => `${f.nombre_completo} ${f.numero_documento} ${f.folio}`, ayuda: 'Buscar por nombre, documento o folio',
    columnas: [
      { t: 'Cliente', v: ({ f }) => f.nombre_completo, c: ({ f }) => html`<div class="persona">${iniciales(f.nombre_completo)}<div><a class="fila-enlace" href="#/admin/operaciones/${f.id}">${f.nombre_completo}</a><small>${f.tipo_documento} ${f.numero_documento}</small></div></div>` },
      { t: 'Inversiones', c: ({ suyas }) => suyas.map((c) => c.codigo).filter(Boolean).join(', ') },
      { t: 'Títulos', v: ({ titulos }) => titulos.length, c: ({ titulos }) => titulos.length, clase: 'num' },
      { t: 'Monto vigente', v: ({ titulos }) => titulos.filter((o) => o.estado === 'vigente').reduce((t, o) => t + o.monto, 0), c: ({ titulos }) => vigentes(titulos) || 'Sin títulos vigentes', clase: 'num' },
    ],
  });
}

export async function vistaOperacionesCliente(fichaId) {
  const { fichas, cuentas, operaciones } = await cargar();
  const f = fichas.find((x) => x.id === fichaId);
  if (!f) { location.replace('#/admin/operaciones'); return; }
  const suyas = cuentasDe(f, cuentas);
  const bloque = (c) => {
    const l = operaciones.filter((o) => o.cuenta_id === c.id);
    return html`<section class="bloque"><div class="titulo--accion bloque__cab"><div><h2>${tipoCuenta(c)}</h2><p>${c.codigo || 'Código pendiente'}${c.tipo === 'mancomunada' ? `: ${c.titulares.map((t) => t.nombre).join(', ')}` : ''}</p></div>
        ${c.codigo ? html`<button type="button" class="boton boton--chico" data-agregar="${c.id}">${icono('plus')}Agregar título</button>` : ''}</div>
      ${l.length ? html`<table class="tabla tabla--apilable"><thead><tr><th>Instrumento</th><th>Código</th><th>Emisión</th><th>Vencimiento</th><th class="num">Monto</th><th>Tasa anual</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${l.map((o) => html`<tr>
        <td data-t="Instrumento"><b>${textoDe(INSTRUMENTOS, o.instrumento)}</b><small>${[o.fondo, o.serie].filter(Boolean).join(', ')}</small>${o.notas ? html`<small>Nota: ${o.notas}</small>` : ''}</td><td data-t="Código">${o.codigo_valor || 'Sin código'}</td>
        <td data-t="Emisión" class="sin-partir">${fecha(o.fecha_emision)}</td><td data-t="Vencimiento" class="sin-partir">${o.fecha_vencimiento ? fecha(o.fecha_vencimiento) : 'Sin fecha'}</td>
        <td data-t="Monto" class="num">${dinero(o.monto, o.moneda)}${o.numero_valores ? html`<small>${o.numero_valores.toLocaleString('en-US')} valores</small>` : ''}</td>
        <td data-t="Tasa anual">${o.instrumento === 'cuotas_participacion' ? 'Variable' : tasa(o.tasa_anual)}${o.periodicidad_pago ? html`<small>Pago ${textoDe(PERIODICIDADES, o.periodicidad_pago).toLowerCase()}</small>` : ''}</td><td data-t="Estado">${etiqueta(o.estado === 'vigente' ? ['Vigente', 'ok'] : ['Pagada', 'neutro'])}</td>
        <td data-t="Acciones"><span class="acciones"><button type="button" class="enlace" data-editar="${o.id}">${icono('pencil')}Editar</button><button type="button" class="enlace" data-retirar="${o.id}">${icono('trash-2')}Retirar</button></span></td></tr>`)}</tbody></table>${vigentes(l) ? html`<p class="total-vigente">Vigente: <b>${vigentes(l)}</b></p>` : ''}`
        : html`<p class="vacio">${c.codigo ? 'Todavía no tiene títulos registrados.' : 'Podrás agregar títulos cuando todos los titulares acepten la inversión.'}</p>`}</section>`;
  };
  marco(html`${volver('#/admin/operaciones', 'Operaciones')}
    <div class="titulo"><h1>${f.nombre_completo}</h1><p>${f.tipo_documento} ${f.numero_documento}. <a href="#/admin/${f.id}">Ver ficha</a></p></div>${suyas.map(bloque)}`, { titulo: f.nombre_completo, activo: ACTIVO });

  const recargar = async (mensaje) => { await vistaOperacionesCliente(fichaId); aviso(mensaje); };
  $$('[data-agregar]').forEach((b) => { b.onclick = async () => { if (await formularioTitulo(suyas.find((c) => c.id === b.dataset.agregar))) recargar('Título agregado'); }; });
  $$('[data-editar]').forEach((b) => { b.onclick = async () => { const o = operaciones.find((x) => x.id === b.dataset.editar); if (await formularioTitulo(suyas.find((c) => c.id === o.cuenta_id), o)) recargar('Título actualizado'); }; });
  $$('[data-retirar]').forEach((b) => {
    b.onclick = async () => {
      const o = operaciones.find((x) => x.id === b.dataset.retirar);
      const nombre = `${textoDe(INSTRUMENTOS, o.instrumento)} por ${dinero(o.monto, o.moneda)}`;
      const si = await confirmar({ titulo: 'Retirar título', texto: `${nombre}, emitido el ${fecha(o.fecha_emision)}, dejará de verse en el panel y en la plataforma del cliente. Si ya se pagó, cambia su estado a "Pagada" en lugar de retirarlo.`, boton: 'Retirar título' });
      if (si) alPulsar(b, async () => { await api.borrar(`/interno/operaciones/${o.id}`); await recargar('Título retirado'); });
    };
  });
}

/** Ventana para agregar o editar un título. Devuelve true si se guardó. */
function formularioTitulo(cuenta, o = null) {
  const v = o || { instrumento: INSTRUMENTOS[0][0], moneda: 'PEN', estado: 'vigente' };
  const campo = (k, texto, atributos = html`type="text"`, opcional = true) => html`<label class="campo" data-campo="${k}"><span>${texto}${opcional ? html` <small>(opcional)</small>` : ''}</span><input name="${k}" ${atributos} value="${v[k]}" autocomplete="off"></label>`;
  const lista = (k, texto, opciones, vacia = false) => html`<label class="campo" data-campo="${k}"><span>${texto}${vacia ? html` <small>(opcional)</small>` : ''}</span><select name="${k}">${vacia ? html`<option value="">Sin definir</option>` : ''}${opciones.map(([x, t]) => (x === v[k] ? html`<option value="${x}" selected>${t}</option>` : html`<option value="${x}">${t}</option>`))}</select></label>`;
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo dialogo--ancho';
    pintar(dlg, html`<form novalidate><h2>${o ? 'Editar título' : 'Agregar título'}</h2><p>${tipoCuenta(cuenta)}, ${cuenta.codigo}</p>
      <div class="dos">${lista('instrumento', 'Instrumento', INSTRUMENTOS)}${campo('fondo', 'Fondo', html`type="text" maxlength="120"`)}
        ${campo('serie', 'Emisión o serie', html`type="text" maxlength="80"`)}${campo('codigo_valor', 'Código del valor (ISIN o CAVALI)', html`type="text" maxlength="30"`)}
        ${campo('fecha_emision', 'Fecha de emisión', html`type="date"`, false)}${campo('fecha_vencimiento', 'Fecha de vencimiento', html`type="date"`)}
        ${lista('moneda', 'Moneda', MONEDAS_OPERACION)}${campo('monto', 'Monto invertido', html`type="text" inputmode="decimal" maxlength="16"`, false)}
        ${campo('tasa_anual', 'Tasa anual (%)', html`type="text" inputmode="decimal" maxlength="8"`)}${lista('periodicidad_pago', 'Periodicidad de pago', PERIODICIDADES, true)}
        ${campo('numero_valores', 'Número de valores', html`type="text" inputmode="numeric" maxlength="10"`)}${lista('estado', 'Estado', ESTADOS_OPERACION)}</div>
      ${campo('notas', 'Notas internas, el cliente no las ve', html`type="text" maxlength="500"`)}
      <p class="campo__error" role="alert" hidden></p>
      <div class="dialogo__pie"><button type="button" class="boton boton--linea" data-cancelar>Cancelar</button><button class="boton">${o ? 'Guardar cambios' : 'Agregar título'}</button></div></form>`);
    const form = $('form', dlg); const error = $('[role=alert]', dlg);
    const cerrar = (r) => { dlg.close(); dlg.remove(); resolver(r); };
    const mostrarErrores = (errores) => {
      $$('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
      errores.forEach(({ ruta }) => form.elements[ruta]?.setAttribute('aria-invalid', 'true'));
      error.textContent = errores.map((e) => e.msg).join(' '); error.hidden = !errores.length;
      form.elements[errores[0]?.ruta]?.focus();
    };
    // Las cuotas del fondo no tienen tasa ni intereses, y están solo en soles
    const ajustar = () => {
      const cuotas = form.elements.instrumento.value === 'cuotas_participacion';
      for (const k of ['tasa_anual', 'periodicidad_pago', 'moneda']) { form.elements[k].disabled = cuotas; if (cuotas) form.elements[k].value = k === 'moneda' ? 'PEN' : ''; }
    };
    form.elements.instrumento.onchange = ajustar;
    ajustar();
    $('[data-cancelar]', dlg).onclick = () => cerrar(false);
    dlg.oncancel = (e) => { e.preventDefault(); cerrar(false); };
    form.oninput = (e) => { e.target.removeAttribute('aria-invalid'); error.hidden = true; };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const bruto = { moneda: form.elements.moneda.value, ...Object.fromEntries(new FormData(form)) };
      // Se puede escribir "40,000.50": las comas son separadores de miles
      for (const k of ['monto', 'numero_valores']) bruto[k] = bruto[k].replace(/,(?=\d{3}(\D|$))/g, '').trim();
      const { datos, errores } = revisarOperacion(bruto);
      if (errores) { mostrarErrores(errores); return; }
      const b = form.querySelector('button:not([type])'); b.disabled = true;
      try {
        await (o ? api.put(`/interno/operaciones/${o.id}`, { datos }) : api.post('/interno/operaciones', { cuenta_id: cuenta.id, datos }));
        cerrar(true);
      } catch (err) { b.disabled = false; mostrarErrores(err.errores.length ? err.errores : [{ ruta: '', msg: err.message }]); }
    };
    document.body.append(dlg);
    dlg.showModal();
  });
}
