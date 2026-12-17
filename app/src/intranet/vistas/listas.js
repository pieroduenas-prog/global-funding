// Bandejas de la intranet: fichas, inversiones, actualizaciones, formularios de la web y administración.
import { api } from '../../comun/api.js';
import { ESTADOS_SOLICITUD, nombreDerecho, plazoReclamo } from '../../../compartido/derechos.js';
import { ESTADOS_PROSPECTO, textoRango } from '../../../compartido/prospectos.js';
import { $, $$, alPulsar, aviso, confirmar, crudo, dinero, etiqueta, fecha, fechaHora, html, icono, iniciales, marco, pdf, pintar, porcentaje } from '../../plataforma/ui.js';
import { ESTADO_CUENTA, tipoCuenta } from '../../plataforma/vistas/cliente.js';
import { refrescarPendientes } from '../menu.js';
import { tablaViva } from '../tabla.js';

export const ESTADOS = [['borrador', 'Borrador', 'neutro'], ['enviada', 'Enviada por el cliente', 'alerta'], ['revision', 'En revisión', 'neutro'], ['observada', 'Observada', 'alerta'],
  ['aprobada', 'Aprobada', 'ok'], ['en_firma', 'En firma', 'alerta'], ['firmada', 'Firmada', 'ok']];
export const textoEstado = (v) => ESTADOS.find(([k]) => k === v)[1];
const ESTADOS_ACT = [['por_revisar', 'Por revisar', 'alerta'], ['revisada', 'Revisada', 'ok'], ['observada', 'Observada', 'alerta']];
const ESTADOS_RECLAMO = [['recibido', 'Recibido', 'alerta'], ['en_atencion', 'En atención', 'neutro'], ['respondido', 'Respondido', 'ok']];

export const selector = (atributo, id, opciones, actual, nombre) => html`<select class="selector-estado" data-${atributo}="${id}" aria-label="${nombre}">${opciones.map(([v, t, tono = 'neutro']) => html`<option value="${v}" data-tono="${tono}"${crudo(v === actual ? ' selected' : '')}>${t}</option>`)}</select>`;
const LISTA = html`<div data-lista></div>`;
const pagina = (titulo, activo, cuerpo, acciones = '') => marco(html`<div class="titulo titulo--accion"><h1>${titulo}</h1>${acciones ? html`<div class="acciones">${acciones}</div>` : ''}</div>${cuerpo}`, { titulo, activo });
export const al = (atributo, fn) => $$(`[data-${atributo}]`).forEach((b) => { b.onclick = () => alPulsar(b, () => fn(b.getAttribute(`data-${atributo}`))); });

/** Selectores de estado: si el servidor no acepta el cambio, el selector vuelve a su valor anterior. */
function alCambiarEstado(ruta, datos, clave, contar) {
  $$('[data-estado]').forEach((s) => {
    s.onchange = async () => {
      const fila = datos.find((x) => x[clave] === s.dataset.estado);
      s.disabled = true;
      try { await api.put(ruta(s.dataset.estado), { estado: s.value }); fila.estado = s.value; contar(); refrescarPendientes(); aviso('Estado actualizado'); } catch (e) { s.value = fila.estado; aviso(e.message, 'error'); }
      s.disabled = false;
    };
  });
}
const filtroEstado = (opciones) => ({ t: 'Estado', v: (x) => x.estado, opciones });
const nombreEstado = (opciones) => (x) => opciones.find(([v]) => v === x.estado)?.[1];

// ---- Fichas ----
export async function vistaFichas(estado) {
  const fichas = await api.get('/interno/fichas');
  pagina('Fichas de clientes', '/admin/fichas', LISTA,
    html`<a class="boton boton--linea" href="/api/interno/reportes/crs" download>${icono('download')}Exportar CRS</a><a class="boton boton--linea" href="/api/interno/reportes/ubo" download>${icono('download')}Exportar UBO</a><a class="boton" href="#/admin/nueva">${icono('plus')}Nueva ficha</a>`);
  tablaViva($('[data-lista]'), {
    datos: fichas, filtroInicial: ESTADOS.some(([v]) => v === estado) ? estado : '', unidad: ['ficha', 'fichas'], vacio: 'Todavía no hay fichas. Aparecerán cuando un cliente envíe la suya o cuando crees una.',
    buscar: (f) => `${f.nombre_completo} ${f.numero_documento} ${f.folio} ${f.email}`, ayuda: 'Buscar por nombre, documento o folio', filtro: filtroEstado(ESTADOS),
    columnas: [
      { t: 'Cliente', v: (f) => f.nombre_completo, c: (f) => html`<div class="persona">${iniciales(f.nombre_completo)}<div><a class="fila-enlace" href="#/admin/${f.id}">${f.nombre_completo || 'Sin nombre'}</a><small>${f.email}</small></div></div>` },
      { t: 'Documento', v: (f) => f.numero_documento, c: (f) => `${f.tipo_documento} ${f.numero_documento}` },
      { t: 'Folio', v: (f) => f.folio, c: (f) => f.folio || 'Sin folio' },
      { t: 'Estado', v: nombreEstado(ESTADOS), c: (f) => etiqueta(ESTADOS.find(([v]) => v === f.estado).slice(1)) },
      { t: 'Actualizada', v: (f) => f.updated_at, c: (f) => fechaHora(f.updated_at), clase: 'sin-partir' },
      { t: 'PDF', c: (f) => html`<button type="button" class="enlace" data-ficha-pdf="${f.id}" aria-label="Descargar la ficha de ${f.nombre_completo}">${icono('download')}PDF</button>` },
    ],
    // La lista no trae la ficha completa: se pide al descargarla, y así queda en la bitácora quién la vio
    alPintar: () => al('ficha-pdf', async (id) => { const { ficha } = await api.get(`/interno/fichas/${id}`); await (await pdf()).descargarPDF(ficha.datos, { id, folio: ficha.folio, interno: true, estado: textoEstado(ficha.estado) }); }),
  });
}

// ---- Inversiones (titularidad) ----
export async function vistaCuentas() {
  const [{ cuentas, cambios }, operaciones] = await Promise.all([api.get('/interno/cuentas'), api.get('/interno/operaciones')]);
  const titulos = (c) => operaciones.filter((o) => o.cuenta_id === c.id).length;
  const titular = (c) => (t) => html`<div>${t.ficha_id ? html`<a href="#/admin/${t.ficha_id}">${t.nombre}</a>` : t.nombre}<small>${t.tipo_documento} ${t.numero_documento}${c.tipo === 'mancomunada' ? `, ${porcentaje(t.porcentaje)}` : ''}${t.aceptado_at ? '' : t.user_id ? ', falta aceptar' : ', aún no es cliente'}</small></div>`;
  const ETIQUETA = { pendiente: 'pendiente', aplicado: 'aplicado', rechazado: 'sin efecto' };
  const estados = Object.entries(ESTADO_CUENTA).map(([v, t]) => [v, ...t]);
  pagina('Inversiones', '/admin/cuentas', LISTA);
  tablaViva($('[data-lista]'), {
    datos: cuentas, unidad: ['inversión', 'inversiones'], vacio: 'Todavía no hay inversiones.',
    buscar: (c) => `${c.codigo || ''} ${tipoCuenta(c)} ${c.titulares.map((t) => `${t.nombre} ${t.numero_documento}`).join(' ')}`, ayuda: 'Buscar por código, titular o documento', filtro: filtroEstado(estados),
    columnas: [
      { t: 'Inversión', v: (c) => c.codigo, c: (c) => html`<b>${c.codigo || 'Código pendiente'}</b><small>${tipoCuenta(c)}${c.datos.tiene_apoderado === 'si' ? ', con apoderado' : ''}</small>` },
      { t: 'Titulares', v: (c) => c.titulares[0].nombre, c: (c) => html`<div class="apilados">${c.titulares.map(titular(c))}</div>` },
      { t: 'Estado', v: nombreEstado(estados), c: (c) => selector('estado', c.id, estados, c.estado, `Estado de ${c.codigo || 'la inversión'}`) },
      { t: 'Títulos', v: titulos, c: (c) => (c.codigo && c.titulares[0].ficha_id ? html`<a href="#/admin/operaciones/${c.titulares[0].ficha_id}">${titulos(c) === 1 ? '1 título' : `${titulos(c)} títulos`}</a>` : '') },
      { t: 'Abierta', v: (c) => c.created_at, c: (c) => fecha(c.created_at), clase: 'sin-partir' },
      { t: 'Anexos', c: (c) => html`<div class="apilados"><div><button type="button" class="enlace" data-anexo="${c.id}">${icono('download')}Anexo</button></div>${cambios.filter((x) => x.cuenta_id === c.id).map((x) => html`<div><button type="button" class="enlace" data-cambio="${x.id}">Cambio del ${fecha(x.created_at)}</button><small>${ETIQUETA[x.estado]}${x.estado === 'pendiente' ? `, ${x.aceptaciones.length} de ${c.titulares.length} aceptaron` : ''}</small></div>`)}</div>` },
    ],
    alPintar: (contar) => {
      alCambiarEstado((id) => `/interno/cuentas/${id}/estado`, cuentas, 'id', contar);
      al('anexo', async (id) => (await pdf()).descargarAnexoCuenta(cuentas.find((c) => c.id === id), { interno: true }));
      al('cambio', async (id) => { const x = cambios.find((y) => y.id === id); await (await pdf()).descargarAnexoCambioCuenta({ ...x, cuenta: cuentas.find((c) => c.id === x.cuenta_id) }, { interno: true }); });
    },
  });
}

export async function vistaActualizaciones() {
  const l = await api.get('/interno/actualizaciones');
  pagina('Actualizaciones de datos', '/admin/actualizaciones', LISTA);
  tablaViva($('[data-lista]'), {
    datos: l, unidad: ['actualización', 'actualizaciones'], vacio: 'Todavía no hay actualizaciones. Aquí verás cada cambio que un cliente confirme en sus datos.',
    buscar: (a) => `${a.ficha.nombre_completo} ${a.ficha.numero_documento} ${a.cambios.map((c) => c.label).join(' ')}`, ayuda: 'Buscar por cliente, documento o dato', filtro: filtroEstado(ESTADOS_ACT),
    columnas: [
      { t: 'Cliente', v: (a) => a.ficha.nombre_completo, c: (a) => html`<a class="fila-enlace" href="#/admin/${a.ficha_id}">${a.ficha.nombre_completo}</a><small>${a.ficha.tipo_documento} ${a.ficha.numero_documento}</small>` },
      { t: 'Cambios', c: (a) => html`<div class="apilados">${a.cambios.map((c) => html`<div><b>${c.label}</b><small><del>${c.antes || 'Sin dato'}</del> <ins>${c.despues || 'Sin dato'}</ins></small></div>`)}</div>` },
      { t: 'Estado', v: nombreEstado(ESTADOS_ACT), c: (a) => selector('estado', a.id, ESTADOS_ACT, a.estado, `Estado de la actualización de ${a.ficha.nombre_completo}`) },
      { t: 'Fecha', v: (a) => a.created_at, c: (a) => fechaHora(a.created_at), clase: 'sin-partir' },
      { t: 'Anexo', c: (a) => html`<button type="button" class="enlace" data-anexo="${a.id}">${icono('download')}Descargar</button>` },
    ],
    alPintar: (contar) => {
      alCambiarEstado((id) => `/interno/actualizaciones/${id}/estado`, l, 'id', contar);
      al('anexo', async (id) => (await pdf()).descargarAnexoActualizacion(l.find((a) => a.id === id), { interno: true }));
    },
  });
}

// ---- Formularios de la web ----
export async function vistaProspectos() {
  const l = await api.get('/interno/prospectos');
  pagina('Prospectos de la web', '/admin/prospectos', LISTA, l.length ? html`<a class="boton boton--linea" href="/api/interno/prospectos/exportar" download>${icono('download')}Exportar</a>` : '');
  tablaViva($('[data-lista]'), {
    datos: l, unidad: ['prospecto', 'prospectos'], vacio: 'Todavía nadie ha dejado sus datos en la web.',
    buscar: (p) => `${p.nombre} ${p.numero_documento} ${p.celular} ${p.email}`, ayuda: 'Buscar por nombre, documento o contacto', filtro: filtroEstado(ESTADOS_PROSPECTO),
    columnas: [
      { t: 'Persona', v: (p) => p.nombre, c: (p) => html`<div class="persona">${iniciales(p.nombre)}<div><b>${p.nombre}</b><small>${p.tipo_documento} ${p.numero_documento}</small></div></div>` },
      { t: 'Contacto', c: (p) => html`<a href="https://wa.me/${p.celular.replace(/\D/g, '')}" target="_blank" rel="noopener">${p.celular}</a><small>${p.email}</small>` },
      { t: 'Interés', c: (p) => textoRango(p.monto_rango) },
      { t: 'Recibido', v: (p) => p.created_at, c: (p) => fechaHora(p.created_at), clase: 'sin-partir' },
      { t: 'Estado', v: nombreEstado(ESTADOS_PROSPECTO), c: (p) => selector('estado', p.id, ESTADOS_PROSPECTO, p.estado, `Estado de ${p.nombre}`) },
      { t: 'Notas', c: (p) => html`<textarea class="nota-linea" rows="1" maxlength="1000" placeholder="Agregar nota" data-notas="${p.id}" aria-label="Notas sobre ${p.nombre}">${p.notas || ''}</textarea>` },
    ],
    alPintar: (contar) => {
      alCambiarEstado((id) => `/interno/prospectos/${id}/estado`, l, 'id', contar);
      $$('[data-notas]').forEach((n) => {
        n.onchange = async () => {
          const p = l.find((x) => x.id === n.dataset.notas);
          try { await api.put(`/interno/prospectos/${p.id}/notas`, { notas: n.value }); p.notas = n.value; aviso('Nota guardada'); } catch (e) { aviso(e.message, 'error'); }
        };
      });
    },
  });
}

/** Hoja completa del libro, con el espacio para registrar la respuesta. Devuelve true si se guardó. */
function dialogoReclamo(r) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo dialogo--ancho';
    const dato = (k, v) => (v ? html`<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
    pintar(dlg, html`<form novalidate>
      <h2>${r.tipo === 'queja' ? 'Queja' : 'Reclamo'} de ${r.nombres} ${r.apellidos}</h2>
      <p>Hoja ${r.codigo}, recibida el ${fecha(r.created_at)}.</p>
      <dl class="hoja">
        ${dato('Documento', `${r.tipo_documento} ${r.numero_documento}`)}${dato('Correo', r.email)}${dato('Teléfono', r.telefono)}
        ${dato('Domicilio', [r.direccion, r.distrito, r.provincia, r.departamento].filter(Boolean).join(', '))}
        ${dato('Padre, madre o apoderado', r.menor_edad && r.apoderado)}${dato('Bien contratado', r.producto === 'servicio' ? 'Servicio' : 'Producto')}
        ${dato('Fecha del hecho', fecha(r.fecha_hecho))}${dato('Monto reclamado', r.monto && dinero(r.monto, r.moneda || 'PEN'))}
        ${dato('Descripción', r.descripcion)}${dato('Detalle', r.detalle)}${dato('Pedido del consumidor', r.pedido)}
      </dl>
      <div class="par"><label class="campo"><span>Estado</span><select name="estado">${ESTADOS_RECLAMO.map(([v, t]) => html`<option value="${v}"${crudo(v === r.estado ? ' selected' : '')}>${t}</option>`)}</select></label>
        <label class="campo"><span>Fecha de respuesta</span><input type="date" name="fecha_respuesta" value="${r.fecha_respuesta || ''}"></label></div>
      <label class="campo"><span>Observaciones y acciones adoptadas</span><textarea name="respuesta" rows="4" maxlength="4000">${r.respuesta || ''}</textarea></label>
      <p class="campo__error" role="alert" hidden></p>
      <div class="dialogo__pie"><button type="button" class="boton boton--linea" data-cancelar>Cerrar</button><button class="boton">Guardar respuesta</button></div></form>`);
    const form = $('form', dlg); const error = $('.campo__error', dlg);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    $('[data-cancelar]', dlg).onclick = () => cerrar(false);
    dlg.oncancel = (e) => { e.preventDefault(); cerrar(false); };
    form.estado.onchange = () => { if (form.estado.value === 'respondido' && !form.fecha_respuesta.value) form.fecha_respuesta.value = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      error.hidden = true;
      try { await api.put(`/interno/reclamaciones/${r.codigo}`, Object.fromEntries(new FormData(form))); cerrar(true); } catch (err) { error.textContent = err.message; error.hidden = false; }
    };
    document.body.append(dlg);
    dlg.showModal();
  });
}

export async function vistaReclamos() {
  const l = await api.get('/interno/reclamaciones');
  pagina('Libro de reclamaciones', '/admin/reclamos', LISTA);
  tablaViva($('[data-lista]'), {
    datos: l, unidad: ['hoja', 'hojas'], vacio: 'No hay reclamos registrados.',
    buscar: (r) => `${r.codigo} ${r.nombres} ${r.apellidos} ${r.numero_documento} ${r.email}`, ayuda: 'Buscar por hoja, nombre o documento', filtro: filtroEstado(ESTADOS_RECLAMO),
    columnas: [
      { t: 'Hoja', v: (r) => r.codigo, c: (r) => html`<b>${r.codigo}</b><small>${r.tipo === 'queja' ? 'Queja' : 'Reclamo'}, ${fechaHora(r.created_at)}</small>` },
      { t: 'Consumidor', v: (r) => `${r.nombres} ${r.apellidos}`, c: (r) => html`${r.nombres} ${r.apellidos}<small>${r.tipo_documento} ${r.numero_documento}</small><small>${r.telefono}, ${r.email}</small>` },
      { t: 'Detalle y pedido', c: (r) => html`${r.detalle}<small>Pide: ${r.pedido}${r.monto ? ` (${dinero(r.monto, r.moneda || 'PEN')})` : ''}</small>`, clase: 'parte' },
      { t: 'Responder hasta', v: (r) => (r.estado === 'respondido' ? null : plazoReclamo(r.created_at)), c: (r) => (r.estado === 'respondido' ? html`Respondido${r.fecha_respuesta ? html`<small>${fecha(r.fecha_respuesta)}</small>` : ''}` : fecha(plazoReclamo(r.created_at))) },
      { t: 'Estado', v: nombreEstado(ESTADOS_RECLAMO), c: (r) => etiqueta(ESTADOS_RECLAMO.find(([v]) => v === r.estado).slice(1)) },
      { t: 'Hoja completa', c: (r) => html`<button type="button" class="enlace" data-abrir="${r.codigo}" aria-label="Abrir la hoja ${r.codigo}">Abrir</button>` },
    ],
    alPintar: () => al('abrir', async (codigo) => { if (await dialogoReclamo(l.find((r) => r.codigo === codigo))) { await vistaReclamos(); refrescarPendientes(); aviso('Reclamo actualizado'); } }),
  });
}

// ---- Derechos sobre datos personales (Ley N.° 29733) ----
export async function vistaSolicitudes() {
  const l = await api.get('/interno/solicitudes');
  const cerrada = (s) => ['atendida', 'denegada'].includes(s.estado);
  const plazo = (s) => {
    if (cerrada(s)) return 'Cerrada';
    const dias = Math.ceil((new Date(s.vence) - Date.now()) / 86_400_000);
    return html`${fecha(s.vence)}<small class="${dias <= 3 ? 'urgente' : ''}">${dias < 0 ? 'Plazo vencido' : dias === 0 ? 'Vence hoy' : `Faltan ${dias} días`}</small>`;
  };
  pagina('Datos personales', '/admin/solicitudes', html`<p class="nota nota--arriba">Solicitudes de clientes y visitantes para ejercer sus derechos. Confirma la identidad de la persona antes de responder a su correo.</p>
    ${LISTA}`);
  tablaViva($('[data-lista]'), {
    datos: [...l].sort((a, b) => cerrada(a) - cerrada(b) || a.vence.localeCompare(b.vence)), unidad: ['solicitud', 'solicitudes'], vacio: 'No hay solicitudes registradas.',
    buscar: (s) => `${s.codigo} ${s.nombre} ${s.numero_documento} ${s.email}`, ayuda: 'Buscar por código, nombre o documento', filtro: filtroEstado(ESTADOS_SOLICITUD),
    columnas: [
      { t: 'Solicitud', v: (s) => nombreDerecho(s.tipo), c: (s) => html`<b>${nombreDerecho(s.tipo)}</b><small>${s.codigo}, ${fecha(s.created_at)}</small>` },
      { t: 'Persona', v: (s) => s.nombre, c: (s) => html`${s.nombre}<small>${s.tipo_documento} ${s.numero_documento}</small><small>${s.email}</small>` },
      { t: 'Detalle', c: (s) => s.detalle, clase: 'parte' },
      { t: 'Responder hasta', v: (s) => (cerrada(s) ? null : s.vence), c: plazo },
      { t: 'Estado', v: nombreEstado(ESTADOS_SOLICITUD), c: (s) => selector('estado', s.codigo, ESTADOS_SOLICITUD, s.estado, `Estado de ${s.codigo}`) },
    ],
    alPintar: (contar) => alCambiarEstado((id) => `/interno/solicitudes/${id}/estado`, l, 'codigo', contar),
  });
}

// ---- Personas con acceso al panel ----
export async function vistaEquipo() {
  const { personas, yo, ultima_revision: revision } = await api.get('/interno/equipo');
  const proxima = revision && new Date(new Date(revision).setMonth(new Date(revision).getMonth() + 6));
  const vencida = !revision || proxima < new Date();
  pagina('Equipo con acceso', '/admin/equipo', html`
    <section class="bloque${vencida ? ' bloque--atender' : ''}"><h2>Revisión de permisos</h2><p>${revision ? `Última revisión: ${fecha(revision)}. La próxima corresponde antes del ${fecha(proxima.toISOString())}.` : 'Todavía no se ha registrado una revisión.'} La norma pide revisar al menos cada seis meses quién tiene acceso.</p>
      <div class="acciones"><button type="button" class="boton boton--linea" data-revision>${icono('shield-check')}Registrar revisión de hoy</button></div></section>
    ${LISTA}
    <section class="bloque equipo-nuevo"><h2>Dar acceso</h2><p>La persona crea su contraseña en esta misma intranet, con "¿Olvidaste tu contraseña?". Usa su correo de trabajo.</p>
      <form class="equipo-nuevo__form" novalidate><label class="campo"><span>Correo</span><input type="email" name="email" maxlength="254" autocomplete="off"></label><label class="campo"><span>Nombre <small>(opcional)</small></span><input name="nombre" maxlength="100" autocomplete="off"></label><button class="boton">Dar acceso</button></form></section>`);
  $('.equipo-nuevo__form').onsubmit = (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.target));
    alPulsar($('button', e.target), async () => { await api.post('/interno/equipo', datos); await vistaEquipo(); aviso('Acceso otorgado'); });
  };
  const cambiar = (activo, mensaje) => async (id) => { await api.put(`/interno/equipo/${id}`, { activo }); await vistaEquipo(); aviso(mensaje); };
  tablaViva($('[data-lista]'), {
    datos: personas, unidad: ['persona', 'personas'], vacio: 'No hay personas con acceso.',
    columnas: [
      { t: 'Persona', v: (u) => u.email, c: (u) => html`<div class="persona">${iniciales(u.nombre || u.email)}<div><b>${u.nombre || u.email}</b>${u.nombre ? html`<small>${u.email}</small>` : ''}</div></div>` },
      { t: 'Último ingreso', v: (u) => u.ultimo_acceso, c: (u) => (u.ultimo_acceso ? fechaHora(u.ultimo_acceso) : 'Sin ingresos') },
      { t: 'Desde', v: (u) => u.created_at, c: (u) => fecha(u.created_at) },
      { t: 'Estado', v: (u) => (u.activo ? 1 : 2), c: (u) => etiqueta(u.activo ? ['Con acceso', 'ok'] : ['Sin acceso', 'neutro']) },
      { t: 'Acción', c: (u) => (u.id === yo ? 'Tu usuario' : u.activo ? html`<button type="button" class="enlace enlace--peligro" data-quitar="${u.id}">Retirar acceso</button>` : html`<button type="button" class="enlace" data-devolver="${u.id}">Devolver acceso</button>`) },
    ],
    alPintar: () => {
      al('devolver', cambiar(true, 'Acceso devuelto'));
      $$('[data-quitar]').forEach((b) => {
        b.onclick = async () => {
          const { email } = personas.find((u) => u.id === b.dataset.quitar);
          if (await confirmar({ titulo: 'Retirar acceso', texto: `${email} ya no podrá entrar al panel y se cerrarán sus sesiones. Podrás devolverle el acceso después.`, boton: 'Retirar acceso' })) alPulsar(b, () => cambiar(false, 'Acceso retirado')(b.dataset.quitar));
        };
      });
    },
  });
  $('[data-revision]').onclick = (e) => alPulsar(e.currentTarget, async () => { await api.post('/interno/equipo/revision'); await vistaEquipo(); aviso('Revisión registrada'); });
}

export async function vistaBitacora() {
  const { registros, alterado } = await api.get('/interno/bitacora');
  pagina('Bitácora', '/admin/bitacora', html`
    <p class="${alterado ? 'campo__error' : 'nota nota--arriba'}">${alterado ? `La cadena se rompe en el registro ${alterado}: alguien modificó la base por fuera del sistema.` : 'Los registros están completos y sin alteraciones. Se muestran los últimos 200.'}</p>
    ${LISTA}`);
  const acciones = [...new Set(registros.map((r) => r.accion))].sort();
  tablaViva($('[data-lista]'), {
    datos: registros, unidad: ['registro', 'registros'], vacio: 'Todavía no hay registros.',
    buscar: (r) => `${r.email || ''} ${r.detalle || ''} ${r.ip || ''}`, ayuda: 'Buscar por usuario, detalle o IP', filtro: { t: 'Acción', v: (r) => r.accion, opciones: acciones.map((a) => [a, nombreAccion(a)]) },
    columnas: [
      { t: 'Fecha', v: (r) => r.created_at, c: (r) => fechaHora(r.created_at), clase: 'sin-partir' },
      { t: 'Usuario', v: (r) => r.email, c: (r) => r.email || 'Sin usuario' },
      { t: 'Acción', v: (r) => nombreAccion(r.accion), c: (r) => html`<b>${nombreAccion(r.accion)}</b>` },
      { t: 'Detalle', c: (r) => r.detalle, clase: 'parte' },
      { t: 'IP', v: (r) => r.ip, c: (r) => r.ip },
    ],
  });
}
const nombreAccion = (a) => { const t = a.replaceAll('_', ' '); return t[0].toUpperCase() + t.slice(1); };

