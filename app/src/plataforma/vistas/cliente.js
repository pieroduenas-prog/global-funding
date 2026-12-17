// Plataforma del inversionista: resumen, detalle de cada inversión, titularidad y datos del cliente.
import { api } from '../../comun/api.js';
import { confirmarConCodigo } from '../codigo.js';
import { DERECHOS, ESTADOS_SOLICITUD, nombreDerecho } from '../../../compartido/derechos.js';
import { INSTRUMENTOS, PERIODICIDADES, textoDe } from '../../../compartido/operaciones.js';
import { columnas } from '../grafico.js';
import { $, $$, alPulsar, aviso, confirmar, dinero, etiqueta, fecha, html, icono, iniciales, marco, pdf, pintar, porcentaje, tasa, volver } from '../ui.js';

const ESTADO_FICHA = {
  enviada: ['Recibida, en revisión', 'neutro'], revision: ['En revisión', 'neutro'], observada: ['Observada: revisa y corrige', 'alerta'],
  aprobada: ['Aprobada, pronto te llegará para firmar', 'ok'], en_firma: ['Enviada a firma por Keynua', 'alerta'], firmada: ['Firmada', 'ok'], borrador: ['En revisión', 'neutro'],
};
export const ESTADO_CUENTA = { pendiente_cotitulares: ['Pendiente de cotitulares', 'alerta'], por_revisar: ['En revisión', 'neutro'], activa: ['Activa', 'ok'], observada: ['Observada', 'alerta'] };
const FORMA = { Y: 'conjunta (Y)', O: 'indistinta (O)' };
export const tipoCuenta = (c) => (c.tipo === 'mancomunada' ? `Mancomunada ${FORMA[c.forma] || ''}`.trim() : 'Individual');

/** Trae todo lo del cliente. Si aún no tiene ficha, lo lleva a llenarla. */
async function cargar() {
  const p = await api.get('/plataforma');
  if (!p.ficha) { location.replace('#/registro'); return null; }
  return p;
}
const yo = (p) => p.ficha.user_id;
const pendientes = (i) => i.pagos.filter((x) => !x.pagado_el);
const recibidos = (i) => i.pagos.filter((x) => x.pagado_el);
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);
const nombreInversion = (i) => textoDe(INSTRUMENTOS, i.instrumento);
const detalleInversion = (i) => [i.fondo, i.serie].filter(Boolean).join(', ');
const esCuota = (i) => i.instrumento === 'cuotas_participacion';
// Los resultados del fondo son variables: un pago futuro no tiene monto hasta que se confirma
const montoPago = (x, i) => (x.monto == null ? 'Por determinar' : dinero(x.monto, i.moneda));
const resultado = (i) => (esCuota(i) ? 'Variable' : tasa(i.tasa_anual));
const AVISO_RESULTADOS = html`<p class="nota">Las cuotas de participación no pagan intereses. Sus resultados son variables, no están garantizados y se confirman en cada distribución.</p>`;
const avisoEjemplo = (l) => (l.some((i) => i.es_ejemplo) ? html`<p class="demo">Hay datos de ejemplo para revisar la pantalla. No representan un fondo ni un rendimiento real.</p>` : '');

// ---- Avisos que piden una acción del cliente ----
function porAtender(p) {
  const l = [];
  if (p.ficha.estado === 'observada') l.push(html`<li><p><b>Tu ficha tiene observaciones.</b> Corrígela para continuar con tu registro.</p><a class="boton" href="#/registro">Corregir ficha</a></li>`);
  if (p.ficha.estado === 'en_firma') l.push(html`<li><p><b>Falta tu firma.</b> Nuestro equipo te hizo llegar tu ficha por Keynua para que la firmes.</p></li>`);
  for (const c of p.cuentas) {
    const t = c.titulares.find((x) => x.user_id === yo(p));
    if (!t.aceptado_at) l.push(html`<li><p><b>${c.titulares[0].nombre} te agregó como cotitular</b> de una inversión mancomunada ${FORMA[c.forma]}. Revísala antes de aceptar.</p><a class="boton" href="#/titularidad/${c.id}">Revisar</a></li>`);
  }
  for (const x of p.cambios.filter((y) => y.estado === 'pendiente' && !y.aceptaciones.some((a) => a.user_id === yo(p)))) {
    l.push(html`<li><p><b>${x.propuesto_por_nombre} propuso un cambio</b> en una inversión que comparten.</p><a class="boton" href="#/titularidad/${x.cuenta_id}">Revisar</a></li>`);
  }
  return l.length ? html`<ul class="atender" aria-label="Por atender">${l}</ul>` : '';
}

// ---- Resumen ----
const PUNTO = html`<a href="mailto:inversionista@globalfunding.com.pe">inversionista@globalfunding.com.pe</a>`;
const AYUDA = html`<section class="bloque bloque--ayuda"><h2>¿Tienes una consulta?</h2><p>Escríbele a nuestro equipo y te ayudamos con tu inversión.</p><p class="con-icono">${icono('mail')}${PUNTO}</p></section>`;
const diaDe = (f) => { const [d, ...resto] = fecha(f).split(' '); return html`<time class="dia" datetime="${f}"><b>${d}</b><span>${resto.join(' ')}</span></time>`; };
const proximosPagos = (l) => l.flatMap((i) => pendientes(i).map((x) => ({ ...x, i }))).sort((a, b) => a.fecha.localeCompare(b.fecha));
const ultimoPago = (l) => l.flatMap((i) => recibidos(i).map((x) => ({ ...x, i }))).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];

function cifras(lista) {
  const total = (l, f) => [...new Set(l.map((i) => i.moneda))].sort().map((m) => html`<b>${dinero(suma(l.filter((i) => i.moneda === m), f), m)}</b>`);
  const conPagos = lista.filter((i) => i.pagos.length); const vigentes = lista.filter((i) => i.estado === 'vigente').length;
  const [proximo, ...otros] = proximosPagos(lista); const juntos = proximo ? [proximo, ...otros.filter((x) => x.fecha === proximo.fecha)] : [];
  const ultimo = ultimoPago(lista);
  return html`<dl class="cifras">
    <div class="cifras__mayor"><dt>Capital vigente</dt><dd>${total(lista, (i) => (i.estado === 'vigente' ? i.monto : 0))}<small>${vigentes === 1 ? 'En 1 inversión' : `En ${vigentes} inversiones`}</small></dd></div>
    ${conPagos.length ? html`<div><dt>Distribuciones recibidas</dt><dd>${total(conPagos, (i) => suma(recibidos(i), (x) => x.monto))}${ultimo ? html`<small>Última: ${fecha(ultimo.fecha)}</small>` : ''}</dd></div>` : ''}
    ${proximo ? html`<div><dt>Próxima distribución</dt><dd><b>${fecha(proximo.fecha)}</b><small>${juntos.length === 1 ? proximo.i.serie || nombreInversion(proximo.i) : `De ${juntos.length} inversiones`}, ${juntos.length === 1 && proximo.monto != null ? montoPago(proximo, proximo.i) : 'monto por determinar'}</small></dd></div>` : ''}
  </dl>`;
}

const filaInversion = (i) => html`<tr>
    <td data-t="Inversión"><a class="fila-enlace" href="#/inversiones/${i.id}">${nombreInversion(i)}</a><small>${[detalleInversion(i), i.modalidad === 'individual' ? 'individual' : 'mancomunada'].filter(Boolean).join(', ')}</small></td>
    <td data-t="Monto" class="num"><b>${dinero(i.monto, i.moneda)}</b></td>
    <td data-t="Resultado">${resultado(i)}${i.periodicidad_pago ? html`<small>Pago ${textoDe(PERIODICIDADES, i.periodicidad_pago).toLowerCase()}</small>` : ''}</td>
    <td data-t="Vencimiento" class="sin-partir">${i.fecha_vencimiento ? fecha(i.fecha_vencimiento) : 'Sin fecha'}</td>
    <td data-t="Estado">${estadoInversion(i)}</td>
  </tr>`;
const estadoInversion = (i) => etiqueta(i.estado === 'vigente' ? ['Vigente', 'ok'] : ['Pagada', 'neutro']);
const tablaInversiones = (lista) => html`<table class="tabla tabla--apilable tabla--enlaces">
  <thead><tr><th>Inversión</th><th class="num">Monto</th><th>Resultado</th><th>Vencimiento</th><th>Estado</th></tr></thead><tbody>${lista.map(filaInversion)}</tbody></table>`;
const SIN_INVERSIONES = html`<div class="sin-datos">${icono('landmark')}<p><b>Todavía no tienes inversiones registradas.</b></p><p>Cuando Global Funding registre la primera, verás aquí su monto, sus fechas y su estado.</p></div>`;

export async function vistaResumen() {
  const p = await cargar(); if (!p) return;
  const l = p.inversiones;
  const proximos = proximosPagos(l).slice(0, 5);
  const nombre = p.ficha.datos.nombres?.split(' ')[0];
  marco(html`
    <div class="titulo"><h1>${nombre ? `Hola, ${nombre}` : 'Resumen de inversiones'}</h1><p>Así van tus inversiones al ${fecha(new Date().toISOString())}.</p></div>
    ${porAtender(p)}
    ${l.length ? html`${avisoEjemplo(l)}${cifras(l)}
      <div class="dos-zonas"><div>
        <section class="bloque"><h2>${l.length === 1 ? 'Tu inversión' : `Tus ${l.length} inversiones`}</h2>${tablaInversiones(l)}${l.some(esCuota) ? AVISO_RESULTADOS : ''}</section>
        <div data-graficos></div></div>
      <aside>${proximos.length ? html`<section class="bloque"><h2>Próximas fechas</h2><ol class="fechas">${proximos.map((x) => html`<li>${diaDe(x.fecha)}<p><a href="#/inversiones/${x.i.id}">${nombreInversion(x.i)}</a><small>${[x.i.serie, x.monto == null ? 'monto por determinar' : montoPago(x, x.i)].filter(Boolean).join(', ')}</small></p></li>`)}</ol></section>` : ''}${AYUDA}</aside></div>`
    : html`<section class="bloque">${SIN_INVERSIONES}</section>${AYUDA}`}`, { titulo: 'Resumen', activo: '/' });
  if (l.length) graficoDistribuciones(l);
}

/** Un gráfico por moneda, con las últimas ocho fechas en las que hubo una distribución. */
function graficoDistribuciones(l) {
  const zona = $('[data-graficos]');
  for (const m of [...new Set(l.map((i) => i.moneda))].sort()) {
    const porFecha = new Map();
    for (const i of l.filter((x) => x.moneda === m)) for (const x of recibidos(i)) {
      const p = porFecha.get(x.fecha) || { fecha: x.fecha, total: 0, partes: [] };
      p.total += x.monto; p.partes.push({ nombre: i.serie || nombreInversion(i), monto: x.monto });
      porFecha.set(x.fecha, p);
    }
    const puntos = [...porFecha.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-8);
    if (puntos.length < 2) continue;
    const s = document.createElement('section');
    s.className = 'bloque';
    pintar(s, html`<h2>Distribuciones recibidas${m === 'USD' ? ' en dólares' : ''}</h2><div data-columnas></div><p class="nota">Los resultados pasados no garantizan resultados futuros.</p>`);
    zona.append(s);
    columnas($('[data-columnas]', s), puntos, m);
  }
}

// ---- Detalle de una inversión ----
export async function vistaInversion(id) {
  const p = await cargar(); if (!p) return;
  const i = p.inversiones.find((x) => x.id === id);
  if (!i) { aviso('No encontramos esa inversión', 'error'); location.replace('#/'); return; }
  const cuenta = p.cuentas.find((c) => c.id === i.cuenta_id);
  const dato = (titulo, v) => (v ? html`<div><dt>${titulo}</dt><dd>${v}</dd></div>` : '');
  const siguiente = pendientes(i)[0];
  marco(html`
    ${volver('#/', 'Resumen')}
    <div class="titulo"><h1>${nombreInversion(i)}</h1><p>${detalleInversion(i)}${estadoInversion(i)}</p></div>
    ${avisoEjemplo([i])}
    <dl class="cifras">
      <div class="cifras__mayor"><dt>Monto invertido</dt><dd><b>${dinero(i.monto, i.moneda)}</b>${i.numero_valores ? html`<small>${i.numero_valores.toLocaleString('en-US')} ${esCuota(i) ? 'cuotas' : 'valores'}</small>` : ''}</dd></div>
      ${i.pagos.length ? html`<div><dt>Distribuciones recibidas</dt><dd><b>${dinero(suma(recibidos(i), (x) => x.monto), i.moneda)}</b><small>${recibidos(i).length} de ${i.pagos.length} pagos</small></dd></div>` : ''}
      ${siguiente ? html`<div><dt>Próxima distribución</dt><dd><b>${fecha(siguiente.fecha)}</b><small>Monto ${montoPago(siguiente, i).toLowerCase()}</small></dd></div>` : i.fecha_vencimiento ? html`<div><dt>Vencimiento</dt><dd><b>${fecha(i.fecha_vencimiento)}</b></dd></div>` : ''}
    </dl>
    <div class="dos-zonas"><div>
      <section class="bloque"><h2>Cronograma de pagos</h2>${i.pagos.length ? html`
        <div class="avance"><progress value="${recibidos(i).length}" max="${i.pagos.length}" aria-label="Pagos realizados"></progress><span>${recibidos(i).length} de ${i.pagos.length} pagos realizados</span></div>
        <table class="tabla tabla--cronograma"><thead><tr><th>N.°</th><th>Fecha</th><th class="opcional">Concepto</th><th class="num">Monto</th><th>Estado</th></tr></thead>
          <tbody>${i.pagos.map((x) => html`<tr class="${x === siguiente ? 'siguiente' : ''}"><td>${x.nro}</td><td>${fecha(x.fecha)}</td><td class="opcional">${x.concepto}</td><td class="num">${x.monto == null ? html`<span class="tenue">Por determinar</span>` : html`<b>${dinero(x.monto, i.moneda)}</b>`}</td><td>${etiqueta(x.pagado_el ? ['Pagado', 'ok'] : x === siguiente ? ['Próximo', 'alerta'] : ['Previsto', 'neutro'])}</td></tr>`)}</tbody></table>`
    : html`<p class="vacio">El cronograma de esta inversión todavía no está disponible. Si necesitas las fechas de pago, escribe a ${PUNTO}.</p>`}${esCuota(i) ? AVISO_RESULTADOS : ''}</section></div>
    <aside><section class="bloque"><h2>Datos de la inversión</h2><dl class="datos datos--columna">
        ${dato('Emisión', fecha(i.fecha_emision))}${dato('Vencimiento', i.fecha_vencimiento && fecha(i.fecha_vencimiento))}${dato(esCuota(i) ? 'Resultado' : 'Tasa anual', (esCuota(i) || i.tasa_anual != null) && resultado(i))}${dato('Pago de intereses', textoDe(PERIODICIDADES, i.periodicidad_pago))}${dato('Código del valor', i.codigo_valor)}
        ${dato('Titularidad', html`<a href="#/titularidad/${cuenta.inicial ? 'individual' : cuenta.id}">${tipoCuenta(cuenta)}</a>`)}</dl></section>
      <section class="bloque"><h2>Documentos</h2><p class="vacio">Todavía no hay documentos disponibles para esta inversión.</p></section></aside></div>`,
  { titulo: nombreInversion(i), activo: '/' });
}

// ---- Titularidad: individual y mancomunadas ----
const listaTitulares = (c) => html`<ul class="titulares">${c.titulares.map((t) => html`<li>${iniciales(t.nombre)}<span>${t.nombre}</span><span>${c.tipo === 'mancomunada' ? porcentaje(t.porcentaje) : ''}</span><small>${t.aceptado_at ? `Aceptó el ${fecha(t.aceptado_at)}` : 'Falta que acepte'}</small></li>`)}</ul>`;

export async function vistaTitularidad() {
  const p = await cargar(); if (!p) return;
  marco(html`
    <div class="titulo titulo--accion"><div><h1>Titularidad</h1><p>Cómo inviertes: a tu nombre o con otras personas.</p></div><a class="boton" href="#/cuentas/nueva">${icono('plus')}Agregar mancomunada</a></div>
    <ul class="cuentas">${p.cuentas.map((c) => { const suyas = p.inversiones.filter((i) => i.cuenta_id === c.id && i.estado === 'vigente'); return html`<li>
      <div class="cuentas__cab">${icono(c.tipo === 'mancomunada' ? 'users' : 'user-round')}<div><h2><a class="fila-enlace" href="#/titularidad/${c.inicial ? 'individual' : c.id}">${tipoCuenta(c)}</a></h2><p>${c.codigo || 'Recibirá su código cuando todos acepten'}</p></div>${etiqueta(ESTADO_CUENTA[c.estado])}</div>
      <p class="cuentas__monto"><small>Capital vigente</small>${suyas.length ? [...new Set(suyas.map((i) => i.moneda))].sort().map((m) => html`<b>${dinero(suma(suyas.filter((i) => i.moneda === m), (i) => i.monto), m)}</b>`) : html`<b class="tenue">Sin inversiones</b>`}</p>
      <ul class="cuentas__titulares">${c.titulares.map((t) => html`<li>${iniciales(t.nombre)}<span>${t.nombre}</span>${c.tipo === 'mancomunada' ? html`<span>${porcentaje(t.porcentaje)}</span>` : ''}</li>`)}</ul></li>`; })}</ul>`, { titulo: 'Titularidad', activo: '/titularidad' });
}

const listaCambios = (l) => html`<dl class="cambios">${l.map((x) => html`<div><dt>${x.label}</dt><dd><del>${x.antes || 'Sin dato'}</del><ins>${x.despues || 'Sin dato'}</ins></dd></div>`)}</dl>`;

function bloqueCambios(p, c) {
  const todos = p.cambios.filter((x) => x.cuenta_id === c.id);
  const x = todos.find((y) => y.estado === 'pendiente'); const previos = todos.filter((y) => y.estado === 'aplicado'); // los que quedaron sin efecto solo los ve el equipo
  const acepto = x?.aceptaciones.some((a) => a.user_id === yo(p));
  const faltan = x && c.titulares.filter((t) => !x.aceptaciones.some((a) => a.user_id === t.user_id)).map((t) => t.nombre).join(', ');
  return html`${x ? html`<section class="bloque bloque--atender"><h2>${acepto ? 'Cambio pendiente de los demás titulares' : 'Revisa el cambio propuesto'}</h2>
      <p>Lo propuso ${x.propuesto_por_nombre} el ${fecha(x.created_at)}. Se aplicará cuando todos acepten; falta ${faltan}.</p>${listaCambios(x.cambios)}
      <div class="acciones">${acepto ? '' : html`<button type="button" class="boton" data-aceptar-cambio="${x.id}">Aceptar cambio</button>`}
        <button type="button" class="boton boton--linea" data-pdf-cambio="${x.id}">${icono('download')}Descargar anexo</button><button type="button" class="enlace" data-rechazar="${x.id}">${x.propuesto_por === yo(p) ? 'Cancelar cambio' : 'Rechazar cambio'}</button></div></section>` : ''}
    ${previos.length ? html`<section class="bloque"><h2>Cambios anteriores</h2><ul class="historial">${previos.map((y) => html`<li><span>${fecha(y.created_at)}</span><span>${y.cambios.map((k) => k.label).join(', ')}</span><span>Aplicado</span><button type="button" class="enlace" data-pdf-cambio="${y.id}">${icono('download')}Descargar anexo</button></li>`)}</ul></section>` : ''}`;
}

export async function vistaCuenta(id) {
  const p = await cargar(); if (!p) return;
  const c = p.cuentas.find((x) => (id === 'individual' ? x.inicial : x.id === id));
  if (!c) { aviso('No encontramos esa inversión', 'error'); location.replace('#/titularidad'); return; }
  const d = c.datos; const inversiones = p.inversiones.filter((i) => i.cuenta_id === c.id);
  const acepte = c.titulares.find((t) => t.user_id === yo(p)).aceptado_at;
  const eliminable = c.tipo === 'mancomunada' && !c.codigo && c.abierta_por === yo(p);
  const modificable = c.tipo === 'mancomunada' && c.codigo && !p.cambios.some((x) => x.cuenta_id === c.id && x.estado === 'pendiente');
  marco(html`
    ${volver('#/titularidad', 'Titularidad')}
    <div class="titulo titulo--accion"><div><h1>${tipoCuenta(c)}</h1><p>${c.codigo || 'Código pendiente'}, agregada el ${fecha(c.created_at)} ${etiqueta(ESTADO_CUENTA[c.estado])}</p></div>
      <div class="acciones">${eliminable ? html`<button type="button" class="enlace enlace--peligro" data-eliminar>${icono('trash-2')}Eliminar inversión</button>` : ''}<button type="button" class="boton boton--linea" data-pdf-cuenta>${icono('download')}Descargar anexo</button>${c.inicial ? html`<a class="boton" href="#/mis-datos">Ver mis datos</a>` : modificable ? html`<a class="boton" href="#/titularidad/${c.id}/modificar">${icono('pencil')}Modificar datos</a>` : ''}</div></div>
    ${acepte ? '' : html`<section class="bloque bloque--atender"><h2>${c.titulares[0].nombre} te agregó como cotitular</h2><p>Revisa los titulares, las cuentas de pago y el anexo. Si estás de acuerdo, acepta con un código que te enviaremos por correo.</p><div class="acciones"><button type="button" class="boton" data-aceptar>Aceptar participación</button></div></section>`}
    ${bloqueCambios(p, c)}
    <div class="dos-zonas"><div>
    <section class="bloque"><h2>Inversiones</h2>${inversiones.length ? tablaInversiones(inversiones) : SIN_INVERSIONES}</section></div>
    <aside><section class="bloque"><h2>Titulares</h2>${listaTitulares(c)}</section>
    <section class="bloque"><h2>Cuentas donde se pagará</h2><ul class="bancos">${(d.cuentas_bancarias || []).map((b) => html`<li>${icono('landmark')}<p><b>${b.banco}</b><small>${b.moneda === 'USD' ? 'Dólares' : 'Soles'}, ${ocultar(b.numero_cuenta).toLowerCase()}</small></p></li>`)}</ul>
      <p class="nota">${d.tiene_apoderado === 'si' ? `Actúa como apoderado: ${d.apoderado_nombre}.` : 'Sin apoderado.'}</p></section></aside></div>`, { titulo: tipoCuenta(c), activo: '/titularidad' });

  const recargar = () => vistaCuenta(id);
  const al = (atributo, fn) => $$(`[${atributo}]`).forEach((b) => { b.onclick = () => alPulsar(b, () => fn(b.getAttribute(atributo))); });
  al('data-pdf-cuenta', async () => (await pdf()).descargarAnexoCuenta(c));
  al('data-pdf-cambio', async (x) => (await pdf()).descargarAnexoCambioCuenta({ ...p.cambios.find((y) => y.id === x), cuenta: c }));
  al('data-eliminar', async () => {
    const otros = c.titulares.filter((t) => t.user_id !== yo(p)).map((t) => t.nombre).join(', ');
    if (!await confirmar({ titulo: 'Eliminar inversión mancomunada', texto: `Se borrará la inversión con ${otros} y su invitación pendiente. No se puede recuperar; si la necesitas, tendrás que agregarla de nuevo.`, boton: 'Eliminar inversión' })) return;
    await api.borrar(`/cuentas/${c.id}`);
    location.replace('#/titularidad');
    aviso('Eliminaste la inversión mancomunada');
  });
  al('data-aceptar', async () => {
    const r = await confirmarConCodigo({ titulo: 'Acepta con tu código', texto: 'Aceptas ser cotitular de esta inversión y que se agregue como anexo a tu ficha de cliente.', accion: () => api.post(`/cuentas/${c.id}/aceptar`) });
    if (r) { await recargar(); aviso('Aceptaste tu participación'); }
  });
  al('data-aceptar-cambio', async (x) => {
    const r = await confirmarConCodigo({ titulo: 'Acepta el cambio con tu código', texto: 'Aceptas los datos nuevos de esta inversión mancomunada. El cambio se aplicará cuando todos los titulares lo acepten.', accion: () => api.post(`/cambios/${x}/aceptar`) });
    if (r) { await recargar(); aviso(r.estado === 'aplicado' ? 'El cambio ya está aplicado' : 'Aceptaste el cambio'); }
  });
  al('data-rechazar', async (x) => { await api.post(`/cambios/${x}/rechazar`); await recargar(); aviso('El cambio quedó sin efecto'); });
}
/** En pantalla basta con reconocer la cuenta; el número completo está en el anexo. */
const ocultar = (n) => `Terminada en ${String(n || '').replace(/\D/g, '').slice(-4)}`;

// ---- Mis datos ----
export async function vistaMisDatos() {
  const p = await cargar(); if (!p) return;
  const { ficha: f } = p; const d = f.datos;
  const domicilio = d.pais_residencia === 'PE' ? [d.direccion, d.distrito, d.provincia].filter(Boolean).join(', ') : [d.direccion_extranjero, d.ciudad_extranjero].filter(Boolean).join(', ');
  marco(html`
    <div class="titulo titulo--accion"><div><h1>Mis datos</h1><p>Ficha de cliente ${f.folio} ${etiqueta(ESTADO_FICHA[f.estado])}</p></div>
      <div class="acciones"><button type="button" class="boton boton--linea" data-pdf>${icono('download')}Descargar ficha</button><a class="boton" href="${f.estado === 'observada' ? '#/registro' : '#/mis-datos/editar'}">${f.estado === 'observada' ? 'Corregir ficha' : 'Actualizar datos'}</a></div></div>
    <div class="dos-zonas"><div>
    <dl class="datos datos--lista">
      <div><dt>Nombre</dt><dd>${f.nombre_completo}</dd></div><div><dt>Documento</dt><dd>${f.tipo_documento} ${f.numero_documento}</dd></div>
      <div><dt>Correo</dt><dd>${f.email}</dd></div><div><dt>Celular</dt><dd>${d.celular}</dd></div>
      <div><dt>Domicilio</dt><dd>${domicilio}</dd></div><div><dt>Perfil referencial</dt><dd>${d.perfil_tipo || 'Por definir'}</dd></div>
    </dl>
    <section class="bloque"><h2>Historial de actualizaciones</h2>${p.actualizaciones.length ? html`<ul class="historial">${p.actualizaciones.map((a) => html`<li><span>${fecha(a.created_at)}</span><span>${a.cambios.map((c) => c.label).join(', ')}</span><button type="button" class="enlace" data-anexo="${a.id}">${icono('download')}Descargar anexo</button></li>`)}</ul>` : html`<p class="vacio">No has cambiado tus datos desde que enviaste tu ficha.</p>`}</section></div>
    <aside>    <section class="bloque"><h2>Información comercial</h2>
      <label class="interruptor"><input type="checkbox" role="switch" data-publicidad><span><b>Recibir novedades y ofertas de Global Funding y del Grupo Global</b>Puedes cambiarlo cuando quieras. No afecta tus inversiones.</span></label></section>
    <section class="bloque"><h2>Tus derechos sobre tus datos</h2><p>Puedes pedir información, acceso, rectificación, cancelación, oposición o portabilidad de tus datos. Es gratuito y tiene un plazo legal de respuesta. Conoce los detalles en la <a href="#/privacidad" data-legal="privacidad">Política de privacidad</a>.</p>
      ${p.solicitudes.length ? html`<ul class="historial">${p.solicitudes.map((s) => html`<li><span><b>${s.codigo}</b></span><span>${nombreDerecho(s.tipo)}</span><span>${textoDe(ESTADOS_SOLICITUD, s.estado)}</span><span>${['atendida', 'denegada'].includes(s.estado) ? '' : `Responderemos hasta el ${fecha(s.vence)}`}</span></li>`)}</ul>` : ''}
      <div class="acciones"><button type="button" class="boton boton--linea" data-derecho>${icono('file-lock')}Ejercer un derecho</button><a class="boton boton--linea" href="/api/mis-datos" download>${icono('download')}Descargar mis datos</a></div></section></aside></div>`, { titulo: 'Mis datos', activo: '/mis-datos' });
  const publicidad = $('[data-publicidad]');
  publicidad.checked = d.autoriza_comercial === true;
  publicidad.onchange = async () => {
    const acepta = publicidad.checked;
    try { await api.put('/comunicaciones', { acepta }); aviso(acepta ? 'Recibirás nuestras novedades' : 'Ya no te enviaremos publicidad'); } catch (e) { publicidad.checked = !acepta; aviso(e.message, 'error'); }
  };
  $('[data-derecho]').onclick = async () => { const r = await pedirDerecho(); if (r) { await vistaMisDatos(); aviso(`Registramos tu solicitud ${r.codigo}. Responderemos hasta el ${fecha(r.vence)}.`); } };
  $('[data-pdf]').onclick = (e) => alPulsar(e.currentTarget, async () => (await pdf()).descargarPDF(d, { id: f.id, folio: f.folio, estado: ESTADO_FICHA[f.estado][0] }));
  $$('[data-anexo]').forEach((b) => { b.onclick = () => alPulsar(b, async () => (await pdf()).descargarAnexoActualizacion({ ...p.actualizaciones.find((x) => x.id === b.dataset.anexo), ficha: f })); });
}

/** Ventana para ejercer un derecho. La identidad la pone el servidor a partir de la ficha. */
function pedirDerecho() {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo';
    pintar(dlg, html`<form novalidate><h2>Ejercer un derecho</h2>
      <label class="campo"><span>Derecho</span><select name="tipo">${DERECHOS.map(([v, t, , dias]) => html`<option value="${v}">${t} (hasta ${dias} días)</option>`)}</select></label>
      <label class="campo"><span>Cuéntanos qué necesitas</span><textarea name="detalle" rows="4" maxlength="3000"></textarea></label>
      <p class="campo__error" role="alert" hidden></p>
      <div class="dialogo__pie"><button type="button" class="boton boton--linea" data-cancelar>Cancelar</button><button class="boton">Enviar solicitud</button></div></form>`);
    const form = $('form', dlg); const error = $('[role=alert]', dlg);
    const cerrar = (r) => { dlg.close(); dlg.remove(); resolver(r); };
    $('[data-cancelar]', dlg).onclick = () => cerrar(null);
    dlg.oncancel = (e) => { e.preventDefault(); cerrar(null); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const detalle = form.elements.detalle.value.trim();
      const b = form.querySelector('button:not([type])'); b.disabled = true;
      try {
        if (detalle.length < 5) throw new Error('Cuéntanos qué necesitas.');
        cerrar(await api.post('/mis-solicitudes', { tipo: form.elements.tipo.value, detalle }));
      } catch (err) { error.textContent = err.message; error.hidden = false; b.disabled = false; form.elements.detalle.focus(); }
    };
    document.body.append(dlg);
    dlg.showModal();
  });
}

export const resumenCambios = (l) => html`<dl class="cambios">${l.slice(0, 6).map((x) => html`<div><dt>${x.label}</dt><dd><ins>${x.despues || 'Sin dato'}</ins></dd></div>`)}</dl>${l.length > 6 ? html`<p>Y ${l.length - 6} más.</p>` : ''}`;
