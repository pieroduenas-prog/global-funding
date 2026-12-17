// Simulador de renta fija para el equipo comercial. Los cálculos están en compartido/simulador.js.
import { AVISO_SIMULACION, PLAZOS, PRODUCTOS, SIMBOLOS, TIPOS_INVERSIONISTA, frecuenciasPara, irTxt, plazosPara, simular } from '../../../compartido/simulador.js';
import { $, alPulsar, dinero, fecha, html, icono, marco, pdf, pintar } from '../../plataforma/ui.js';

const hoy = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD en hora local
// Se conserva al cambiar de pantalla, pero no se guarda en el navegador: lleva el nombre de una persona.
let datos = { nombre: '', tipo: 'pn_domiciliada', producto: 'icp', moneda: 'PEN', monto: '100000', plazo: '12', frecuencia: 'mensual', emision: hoy(), tasa: '10' };

const conMiles = (v) => {
  const [entero, ...decimales] = String(v ?? '').replace(/[^\d.]/g, '').split('.');
  const e = entero.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimales.length ? `${e}.${decimales.join('').slice(0, 2)}` : e;
};
const opciones = (lista, actual) => html`${lista.map(([v, t]) => (v === actual ? html`<option value="${v}" selected>${t}</option>` : html`<option value="${v}">${t}</option>`))}`;
const pct = (x) => `${(x * 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
const plazoTxt = (v) => PLAZOS.find((x) => x.value === String(v)).label;

export function vistaSimulador() {
  const lista = (k, texto, l) => html`<label class="campo"><span>${texto}</span><select name="${k}">${opciones(l, datos[k])}</select></label>`;
  marco(html`
    <div class="titulo"><h1>Simulador de renta fija</h1><p>Instrumentos de corto plazo y bonos corporativos. El resultado es referencial y no es una oferta.</p></div>
    <div class="simulador"><form class="bloque" novalidate autocomplete="off">
        <label class="campo"><span>Nombre del inversionista <small>(opcional)</small></span><input name="nombre" maxlength="120" placeholder="Ingresar nombre del prospecto" value="${datos.nombre}"></label>
        ${lista('tipo', 'Tipo de inversionista', Object.entries(TIPOS_INVERSIONISTA))}
        ${lista('producto', 'Producto', Object.entries(PRODUCTOS))}
        <div class="dos">${lista('moneda', 'Moneda', [['PEN', 'Soles (S/)'], ['USD', 'Dólares (US$)']])}
          <label class="campo"><span>Monto a invertir</span><span class="entrada entrada--prefijo"><span data-simbolo></span><input name="monto" inputmode="decimal" maxlength="18" value="${conMiles(datos.monto)}"></span></label>
          ${lista('plazo', 'Plazo', [])}${lista('frecuencia', 'Pago de intereses', [])}
          <label class="campo"><span>Fecha de emisión</span><input name="emision" type="date" value="${datos.emision}"></label>
          <label class="campo"><span>Tasa nominal anual</span><span class="entrada entrada--sufijo"><input name="tasa" inputmode="decimal" maxlength="6" value="${datos.tasa}"><span>%</span></span></label></div>
      </form><div data-resultado></div></div>`, { titulo: 'Simulador', activo: '/admin/simulador' });

  const form = $('.simulador form'); const caja = $('[data-resultado]'); const el = form.elements;
  // El plazo depende del producto, y la frecuencia del plazo
  const ajustarListas = () => {
    const plazos = plazosPara(el.producto.value).map((x) => [x.value, x.label]);
    if (!plazos.some(([v]) => v === datos.plazo)) datos.plazo = plazos[0][0];
    pintar(el.plazo, opciones(plazos, datos.plazo));
    const frecuencias = frecuenciasPara(Number(datos.plazo)).map((x) => [x.value, x.label]);
    if (!frecuencias.some(([v]) => v === datos.frecuencia)) datos.frecuencia = frecuencias[0][0];
    pintar(el.frecuencia, opciones(frecuencias, datos.frecuencia));
    $('[data-simbolo]').textContent = SIMBOLOS[el.moneda.value];
  };
  const calcular = () => {
    datos = Object.fromEntries(new FormData(form));
    const r = datos.tasa !== '' && Number(datos.tasa) <= 100 ? simular(datos) : null;
    if (!r) {
      pintar(caja, html`<section class="bloque"><div class="sin-datos">${icono('calculator')}<p>Completa el monto, la tasa y la fecha de emisión para ver la simulación.</p></div></section>`);
      return;
    }
    const m = (v) => dinero(v, datos.moneda); const n2 = (v) => m(v).replace(/^\S+ /, ''); const n = r.filas.length;
    pintar(caja, html`
      <dl class="cifras">
        <div class="cifras__mayor"><dt>Cupón neto</dt><dd><b>${m(r.cuponNeto)}</b><small>${n === 1 ? '1 cupón' : `${n} cupones iguales`}${r.tasaIR ? `, después de la retención de IR (${irTxt(r.tasaIR)})` : ', sin retención de IR'}</small></dd></div>
        <div><dt>Ganancia total neta</dt><dd><b>${m(r.interesNeto)}</b><small>Intereses en todo el plazo${r.tasaIR ? ', después de la retención de IR' : ''}</small></dd></div>
      </dl>
      <section class="bloque"><div class="bloque__cab titulo--accion"><div><h2>Cronograma de pagos, en ${datos.moneda === 'USD' ? 'dólares' : 'soles'}</h2><p>${m(r.monto)} a ${plazoTxt(r.plazoMeses)}, ${pct(r.tasa)} nominal anual. Vence el ${fecha(r.vencimiento)}.</p></div>
        <button type="button" class="boton boton--linea" data-pdf>${icono('download')}Descargar PDF</button></div>
        <table class="tabla tabla--apilable tabla--simulacion"><thead><tr><th>N.°</th><th>Fecha de pago</th><th class="num">Cupón bruto</th><th class="num">IR ${irTxt(r.tasaIR)}</th><th class="num">Cupón neto</th><th class="num">Capital</th><th class="num">Total a recibir</th></tr></thead>
          <tbody>${r.filas.map((x) => html`<tr><td data-t="N.°">${x.n}</td><td data-t="Fecha de pago" class="sin-partir">${fecha(x.fecha)}${x.capital ? html` <span class="sello">Vencimiento</span>` : ''}</td><td data-t="Cupón bruto" class="num">${n2(x.bruto)}</td><td data-t="Retención de IR" class="num">${n2(x.ir)}</td><td data-t="Cupón neto" class="num">${n2(x.neto)}</td><td data-t="Capital" class="num">${x.capital ? n2(x.capital) : ''}</td><td data-t="Total a recibir" class="num"><b>${n2(x.totalNeto)}</b></td></tr>`)}</tbody>
          <tfoot><tr><td colspan="2" data-t="Total">${n === 1 ? '1 pago' : `${n} pagos`}</td><td data-t="Cupón bruto" class="num">${n2(r.interesBruto)}</td><td data-t="Retención de IR" class="num">${n2(r.irTotal)}</td><td data-t="Cupón neto" class="num">${n2(r.interesNeto)}</td><td data-t="Capital" class="num">${n2(r.monto)}</td><td data-t="Total a recibir" class="num">${n2(r.totalNeto)}</td></tr></tfoot></table>
        <p class="nota">${AVISO_SIMULACION}</p></section>`);
    $('[data-pdf]').onclick = (e) => alPulsar(e.currentTarget, async () => (await pdf()).descargarSimulacion({ d: datos, r }));
  };
  form.oninput = ({ target }) => {
    if (target.name === 'monto') {
      // Comas mientras se escribe, sin que el cursor salte de su dígito
      const antes = target.value.slice(0, target.selectionStart).replace(/[^\d.]/g, '').length;
      target.value = conMiles(target.value);
      let pos = 0;
      for (let vistos = 0; pos < target.value.length && vistos < antes; pos += 1) if (/[\d.]/.test(target.value[pos])) vistos += 1;
      target.setSelectionRange(pos, pos);
    }
    if (target.name === 'tasa') target.value = target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
    datos = Object.fromEntries(new FormData(form));
    if (['producto', 'plazo', 'moneda'].includes(target.name)) ajustarListas();
    calcular();
  };
  form.onsubmit = (e) => e.preventDefault();
  ajustarListas();
  calcular();
}
