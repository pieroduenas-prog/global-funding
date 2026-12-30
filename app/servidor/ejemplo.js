// Clientes ficticios para revisar la plataforma sin registrarse. Solo existe en modo demostración (nunca en producción).
import { readFile } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { correlativo } from './bd.js';
import { cronogramaDe } from '../compartido/cronograma.js';
import { protegerClave } from './cripto.js';
import { DOCUMENTOS_INVERSION, nombreDocumento } from '../compartido/documentos.js';

const PERSONAS = [
  { email: 'invitado@globalfunding.pe', nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'Rojas', numero_documento: '12345678' },
  { email: 'invitado2@globalfunding.pe', nombres: 'Luis', apellido_paterno: 'Gómez', apellido_materno: 'Díaz', numero_documento: '87654321' },
];
export const EQUIPO = 'equipo@globalfunding.pe';

// Un cliente en cada etapa, para que la plataforma y la intranet se vean con contenido. Todos los datos son inventados.
// dias: hace cuánto envió su ficha. titulos: [instrumento, serie, monto, tasa, periodicidad, emisión, vencimiento, estado]; fechas en días desde hoy.
const ETAPAS = {
  francisco: {
    email: 'francisco@globalfunding.pe', nombres: 'Francisco', apellido_paterno: 'Torres', apellido_materno: 'Quispe', numero_documento: '00000103', celular: '+51 900000103',
    ocupacion: 'Contador', centro_trabajo: 'Torres Contadores', patrimonio_rango: 'mas_1m', moneda_inversion: ['PEN', 'USD'], monto_pen: 800000, monto_usd: 100000, estado: 'firmada', cuenta: 'activa', dias: 200,
    titulos: [
      ['papeles_comerciales', 'Serie de ejemplo B', 200000, 8, 'al_vencimiento', -120, 60, 'vigente'],
      ['bonos_corporativos', 'Serie de ejemplo C', 150000, 7.5, 'mensual', -190, -10, 'pagada'],
    ],
  },
  rosa: {
    email: 'rosa@globalfunding.pe', nombres: 'Rosa', apellido_paterno: 'Campos', apellido_materno: 'Vera', numero_documento: '00000104', celular: '+51 900000104',
    ocupacion: 'Odontóloga', centro_trabajo: 'Consultorio Campos', monto_pen: 45000, estado: 'aprobada', cuenta: 'activa', dias: 12,
  },
  carlos: {
    email: 'carlos@globalfunding.pe', nombres: 'Carlos', apellido_paterno: 'Vega', apellido_materno: 'Luna', numero_documento: '00000105', celular: '+51 900000105',
    ocupacion: 'Comerciante', centro_trabajo: 'Comercial Vega', monto_pen: 38000, estado: 'observada', cuenta: 'observada', dias: 8,
    observaciones: 'Ejemplo: falta confirmar la dirección con un recibo reciente.',
  },
  jorge: {
    email: 'jorge@globalfunding.pe', nombres: 'Jorge', apellido_paterno: 'Silva', apellido_materno: 'Ramos', numero_documento: '00000106', celular: '+51 900000106',
    ocupacion: 'Ingeniero civil', centro_trabajo: 'Silva Ingenieros', monto_pen: 80000, estado: 'revision', cuenta: 'por_revisar', dias: 4,
  },
};
const FONDO = 'Global Funding 1';
// serie, instrumento, monto, periodicidad, emisión y vencimiento; todas al 10 %. La G ya empezó, para ver cupones pagados.
const INVERSIONES_EQUIPO = [
  ['Serie de ejemplo D', 'papeles_comerciales', 100000, 'mensual', '2027-01-18', '2028-01-13'],
  ['Serie de ejemplo E', 'bonos_corporativos', 50000, 'mensual', '2027-01-18', '2028-07-18'],
  ['Serie de ejemplo F', 'papeles_comerciales', 200000, 'al_vencimiento', '2027-01-18', '2028-01-13'],
  ['Serie de ejemplo G', 'papeles_comerciales', 80000, 'mensual', '2026-08-18', '2027-08-13'],
  ['Serie de ejemplo H', 'papeles_comerciales', 100000, 'al_vencimiento', '2026-12-01', '2027-11-26', 'USD'],
];
// Hasta la 1.40 Francisco era María y tenía montos por debajo de lo que se promueve (Kevin, 30/12/2026): [serie, monto de antes, monto de ahora]
const CORREO_ANTERIOR = 'maria@globalfunding.pe';
const MONTOS_NUEVOS = [['Serie de ejemplo B', 40000, 200000], ['Serie de ejemplo C', 20000, 150000], ['Serie de ejemplo F', 35000, 200000], ['Serie de ejemplo H', 10000, 100000]];
const PROSPECTOS = [
  ['ejemplo-prospecto-1', 'nuevo', 1, { nombre: 'Elena Prueba Salas', celular: '+51 900000201', numero_documento: '00000201', monto_rango: 'PEN_35K_100K', email: 'elena@ejemplo.pe' }],
  ['ejemplo-prospecto-2', 'contactado', 5, { nombre: 'Pedro Prueba Ríos', celular: '+51 900000202', numero_documento: '00000202', monto_rango: 'PEN_100K_MAS', email: null, notas: 'Ejemplo: pidió que lo llamen por la tarde.' }],
  ['ejemplo-prospecto-3', 'en_decision', 9, { nombre: 'Lucía Prueba Mora', celular: '+51 900000203', numero_documento: '00000203', monto_rango: 'PEN_MENOS_35K', email: 'lucia@ejemplo.pe' }],
];

function fichaEjemplo(i, inv) {
  const comun = {
    tipo_documento: 'DNI', tiene_rut: 'no', pais_nacimiento: 'PE', ciudad_nacimiento: 'Lima', nacionalidad: 'PE',
    residente_peru: 'si', pais_residencia: 'PE', departamento: 'Lima', provincia: 'Lima',
    origen_fondos_lugar: 'peru', tiene_automovil: 'si', es_us_person: 'no', es_pep: 'no', conyuge_es_pep: 'no', familiar_es_pep: 'no',
    acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true, dj_veracidad: true, dj_origen_licito: true,
    dj_residencia_fiscal: true, dj_beneficiario_final: true, autoriza_datos: true, autoriza_cuentas: true, lugar_firma: 'Lima',
    tiene_apoderado: 'no',
  };
  if (i === 0) {
    return {
      ...comun, ...inv,
      tiene_ruc: 'si', ruc: '10123456781', fecha_nacimiento: '1988-05-12',
      tiene_otras_nacionalidades: 'si', otras_nacionalidades: [{ pais: 'ES', tipo_documento: 'DNI español', numero_documento: '51234567X' }],
      estado_civil: 'casado', celular: '+51 999888777', telefono_fijo: '014401234',
      distrito: 'San Isidro', tipo_via: 'Calle', direccion: 'Los Laureles 345, dpto. 801', codigo_postal: '15073',
      conyuge_nombre: 'Mendoza Vega Carlos Alberto', conyuge_tipo_documento: 'DNI', conyuge_numero_documento: '41234567',
      conyuge_fecha_nacimiento: '1986-11-03', conyuge_nacionalidad: 'PE', regimen_patrimonial: 'separacion', fecha_matrimonio: '2015-02-14',
      situacion_laboral: 'dependiente', grado_instruccion: 'Postgrado', ocupacion: 'Economista', centro_trabajo: 'Banco Andino S.A.',
      ruc_empleador: '20100047218', cargo: 'Gerente de Finanzas', actividad_empresa: 'Banca y servicios financieros', tiempo_laborando: 'Más de 5 años',
      fuentes_fondos: ['Remuneraciones', 'Ahorros', 'Utilidades / dividendos'], ingreso_rango: '20k_50k', patrimonio_rango: '500k_1m',
      tiene_casa_propia: 'si', tiene_otros_inmuebles: 'si',
      objetivo_inversion: 'crecimiento', perfil_horizonte: '3', perfil_experiencia: ['plazo_fijo', 'fondos_mutuos', 'bonos_acciones'],
      perfil_conocimiento: '3', perfil_porcentaje: '2',
      otra_residencia_fiscal: 'si', residencias_fiscales: [{ pais: 'ES', nit: '51234567X' }],
      autoriza_comercial: true, fecha_firma: '2026-12-01',
      moneda_inversion: ['PEN'], monto_pen: 50000,
      tiene_apoderado: 'si', apoderado_nombre: 'Rojas Salinas Jorge Luis', apoderado_tipo_documento: 'DNI', apoderado_numero_documento: '09876543',
      apoderado_fecha_nacimiento: '1960-08-21', apoderado_nacionalidad: 'PE', apoderado_pais_residencia: 'PE',
      apoderado_direccion: 'Av. Pardo 610, dpto. 302, Miraflores, Lima', apoderado_celular: '+51 998112233', apoderado_email: 'jorge.rojas@ejemplo.pe',
      apoderado_partida: '14567890', apoderado_asiento: 'C00003', apoderado_oficina_registral: 'Lima',
      cuentas_bancarias: [
        { banco: 'BCP - Banco de Crédito del Perú', moneda: 'PEN', tipo_cuenta: 'ahorros', numero_cuenta: '19312345678012', cci: '00219311234567801256', solo_titular: 'si' },
      ],
    };
  }
  return {
    ...comun,
    tiene_ruc: 'no', otra_residencia_fiscal: 'no', fecha_nacimiento: '1985-09-30', tiene_otras_nacionalidades: 'no', estado_civil: 'soltero', celular: '+51 987654321',
    distrito: 'Miraflores', tipo_via: 'Avenida', direccion: 'José Pardo 610, of. 402', codigo_postal: '15074',
    situacion_laboral: 'independiente', grado_instruccion: 'Universitaria', ocupacion: 'Arquitecto', centro_trabajo: 'Estudio Gómez Arquitectos',
    cargo: 'Socio fundador', actividad_empresa: 'Arquitectura y construcción', tiempo_laborando: 'De 3 a 5 años',
    fuentes_fondos: ['Ahorros', 'Venta de inmuebles u otros activos'], ingreso_rango: '10k_20k', patrimonio_rango: '250k_500k',
    tiene_casa_propia: 'si', tiene_otros_inmuebles: 'no',
    objetivo_inversion: 'ingresos', perfil_horizonte: '2', perfil_experiencia: ['plazo_fijo'], perfil_conocimiento: '2', perfil_porcentaje: '2',
    fecha_firma: '2026-12-02',
    moneda_inversion: ['PEN'], monto_pen: 35000,
    cuentas_bancarias: [{ banco: 'Interbank', moneda: 'PEN', tipo_cuenta: 'ahorros', numero_cuenta: '2003001234567', cci: '00320000300123456732', solo_titular: 'si' }],
    ...inv,
  };
}

// Documentos de ejemplo por serie. La E no tiene ninguno, para ver que entonces el apartado no aparece.
const DOCUMENTOS_EJEMPLO = { 'Serie de ejemplo D': DOCUMENTOS_INVERSION.map(([k]) => k), 'Serie de ejemplo G': ['contrato_marco', 'orden_compra'], 'Serie de ejemplo M': ['contrato_marco', 'contrato_complementario', 'orden_compra'] };

// El PDF de ejemplo que envió Kevin: dice "DOCUMENTO EJEMPLO" y sirve para los cuatro tipos
const PDF_EJEMPLO = new URL('./ejemplo/documento.pdf', import.meta.url);

export function crearEjemplo({ bd, cripto, acceso, bitacora, clientes, cuentas, operaciones }) {
  const hace = (dias) => new Date(Date.now() - dias * 86_400_000).toISOString();

  async function usuario(email, rol) {
    const previo = bd.una('SELECT * FROM usuarios WHERE email = ?', email);
    if (previo) return previo;
    // Contraseña al azar que nadie conoce: a estos usuarios solo se entra con el botón de demostración
    bd.correr('INSERT INTO usuarios (id, email, clave, rol, confirmado_at, created_at) VALUES (?,?,?,?,?,?)',
      randomUUID(), email, await protegerClave(randomBytes(24).toString('hex')), rol, hace(5), hace(5));
    return bd.una('SELECT * FROM usuarios WHERE email = ?', email);
  }

  async function cliente(i) {
    const u = await usuario(PERSONAS[i].email, 'cliente');
    if (!clientes.deUsuario(u.id)) {
      const { id } = clientes.enviar({ usuario_id: u.id, email: u.email }, fichaEjemplo(i, PERSONAS[i]), null);
      bd.correr('UPDATE fichas SET ejemplo = 1 WHERE id = ?', id);
    }
    return clientes.deUsuario(u.id);
  }

  // Ana y Luis comparten una inversión mancomunada ya aceptada por ambos, para probar "Modificar datos".
  function mancomunada(a, b) {
    if (bd.una('SELECT 1 FROM cuentas WHERE ejemplo = 1')) return;
    const id = randomUUID();
    const persona = (f, extra) => ({ tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, nombre: f.nombre_completo, email: f.email, ...extra });
    const constancia = (f, dias) => ({ metodo: 'codigo_correo', email: f.email, codigo_verificado_at: hace(dias), aceptado_at: hace(dias) });
    const relacion = { relacion: 'Hermano(a)' };
    bd.transaccion(() => {
      bd.correr("INSERT INTO cuentas (id, numero, codigo, ficha_id, abierta_por, tipo, forma, estado, ejemplo, datos, created_at) VALUES (?,?,?,?,?,'mancomunada','O','activa',1,?,?)",
        id, cuentas.siguienteNumero(), correlativo(bd, 'GF02'), a.id, a.user_id, cuentas.cifrar(id, {
          tipo_titularidad: 'mancomunada', tipo_mancomunada: 'O', porcentaje_titular: 60, cotitulares: [{ ...persona(b, relacion), porcentaje: 40 }],
          tiene_apoderado: 'no', moneda_inversion: ['PEN'], monto_pen: 70000,
          cuentas_bancarias: [{ banco: 'BBVA Perú', moneda: 'PEN', tipo_cuenta: 'ahorros', numero_cuenta: '001108140212345678', cci: '01181400021234567812' }],
          acepta_anexo: true,
        }), hace(3));
      cuentas.agregarTitular(id, 0, { rol: 'titular', persona: persona(a), porcentaje: 60, user_id: a.user_id, ficha_id: a.id, constancia: constancia(a, 3) });
      cuentas.agregarTitular(id, 1, { rol: 'cotitular', persona: persona(b, relacion), porcentaje: 40, user_id: b.user_id, ficha_id: b.id, constancia: constancia(b, 2) });
    });
  }

  /** Pasa por las mismas reglas que una ficha real; al final solo se ajustan las fechas para que parezca de días distintos. */
  async function enEtapa({ estado, cuenta, dias, titulos = [], observaciones, ...persona }, interno) {
    const u = await usuario(persona.email, 'cliente');
    if (clientes.deUsuario(u.id)) return; // ya existe: se respeta lo que hayan cambiado al probar
    const { id } = clientes.enviar({ usuario_id: u.id, email: u.email }, fichaEjemplo(1, persona), null);
    const { datos } = clientes.porId(id, { interno: true });
    clientes.guardar({ usuario_id: interno.id }, id, {
      ...datos, ejecutivo: 'Asesor de ejemplo', riesgo_laft: 'Bajo', debida_diligencia: 'General', verificacion_listas: 'si', ubo_tipo_propiedad: 'Directa', ubo_tipo_control: 'Propiedad', observaciones,
    }, estado);
    const { id: cuentaId } = bd.una('SELECT id FROM cuentas WHERE ficha_id = ? AND inicial = 1', id);
    cuentas.cambiarEstado(cuentaId, cuenta);
    const dia = (n) => hace(-n).slice(0, 10);
    for (const [instrumento, serie, monto, tasa_anual, periodicidad_pago, emision, vencimiento, situacion] of titulos) {
      operaciones.crear(cuentaId, { instrumento, serie, monto, tasa_anual, periodicidad_pago, moneda: 'PEN', fecha_emision: dia(emision), fecha_vencimiento: dia(vencimiento), estado: situacion, notas: 'Título de ejemplo.' });
    }
    bd.correr('UPDATE usuarios SET created_at = ? WHERE id = ?', hace(dias), u.id);
    bd.correr('UPDATE fichas SET ejemplo = 1, created_at = ?, updated_at = ? WHERE id = ?', hace(dias), hace(Math.max(1, dias - 2)), id);
    bd.correr('UPDATE cuentas SET created_at = ? WHERE id = ?', hace(dias), cuentaId);
    bd.correr("UPDATE titulares SET aceptado_at = ?, constancia = json_set(constancia, '$.aceptado_at', ?) WHERE cuenta_id = ?", hace(dias), hace(dias), cuentaId);
  }

  /** Donde María ya existía, pasa a ser Francisco con su misma ficha, inversiones y documentos. */
  function renombrarAnterior() {
    const u = bd.una('SELECT id FROM usuarios WHERE email = ?', CORREO_ANTERIOR);
    if (!u) return;
    const { estado, cuenta, dias, titulos, ...persona } = ETAPAS.francisco;
    bd.transaccion(() => {
      bd.correr('UPDATE usuarios SET email = ? WHERE id = ?', persona.email, u.id);
      const previa = clientes.deUsuario(u.id, { interno: true });
      if (!previa) return;
      bd.correr('UPDATE fichas SET datos = ? WHERE id = ?', cripto.cifrar({ ...previa.datos, ...persona }, `ficha:${previa.id}`), previa.id);
      const ficha = clientes.deUsuario(u.id);
      cuentas.sincronizarIndividual(ficha);
      for (const t of bd.todas('SELECT id, persona, constancia FROM titulares WHERE user_id = ?', u.id)) {
        bd.correr('UPDATE titulares SET correo = ?, persona = ?, constancia = ? WHERE id = ?', cripto.huella('correo', persona.email),
          cripto.cifrar({ ...cripto.descifrar(t.persona, `titular:${t.id}`), nombre: ficha.nombre_completo, email: persona.email }, `titular:${t.id}`),
          t.constancia && JSON.stringify({ ...JSON.parse(t.constancia), email: persona.email }), t.id);
      }
    });
  }

  /** Inversiones de ejemplo del equipo (Kevin, 22/12/2026). Cuenta también las retiradas: si alguien quita una al probar, no vuelve a aparecer. */
  async function inversionesEjemplo(interno) {
    const cuenta = bd.una('SELECT c.id FROM cuentas c JOIN fichas f ON f.id = c.ficha_id JOIN usuarios u ON u.id = f.user_id WHERE u.email = ? AND c.inicial = 1', ETAPAS.francisco.email);
    if (!cuenta) return;
    const seriesDe = (id) => new Set(bd.todas('SELECT id, datos FROM operaciones WHERE cuenta_id = ?', id).map((o) => cripto.descifrar(o.datos, `operacion:${o.id}`).serie));
    // La A era de cuotas de participación, sin tasa ni periodicidad, y confundía: se retira de la muestra (Kevin, 29/12/2026)
    for (const o of operaciones.deCuenta(cuenta.id)) if (o.serie === 'Serie de ejemplo A' && o.instrumento === 'cuotas_participacion') operaciones.retirar(o.id);
    // Con pagos registrados no se toca: habría que quitarlos primero
    for (const o of operaciones.deCuenta(cuenta.id)) {
      const nuevo = MONTOS_NUEVOS.find(([serie, antes]) => serie === o.serie && antes === o.monto);
      if (nuevo && !Object.keys(o.pagos).length) operaciones.editar(o.id, { ...o, monto: nuevo[2] });
    }
    const series = seriesDe(cuenta.id);
    for (const [serie, instrumento, monto, periodicidad_pago, fecha_emision, fecha_vencimiento, moneda = 'PEN'] of INVERSIONES_EQUIPO) {
      if (!series.has(serie)) operaciones.crear(cuenta.id, { instrumento, fondo: FONDO, serie, monto, tasa_anual: 10, periodicidad_pago, moneda, fecha_emision, fecha_vencimiento, estado: 'vigente', notas: 'Título de ejemplo.' });
    }
    // Una en la mancomunada de Ana y Luis: los dos ven el mismo cronograma
    const comun = bd.una("SELECT id FROM cuentas WHERE ejemplo = 1 AND tipo = 'mancomunada'");
    if (comun && !seriesDe(comun.id).has('Serie de ejemplo M')) {
      operaciones.crear(comun.id, { instrumento: 'bonos_corporativos', fondo: FONDO, serie: 'Serie de ejemplo M', monto: 70000, tasa_anual: 10, periodicidad_pago: 'mensual', moneda: 'PEN', fecha_emision: '2026-09-15', fecha_vencimiento: '2028-09-15', estado: 'vigente', notas: 'Título de ejemplo.' });
    }
    // Datos que se agregaron después a las de ejemplo: fondo, emisión, programa y certificado
    for (const o of [cuenta, comun].filter(Boolean).flatMap((c) => operaciones.deCuenta(c.id))) {
      if (!o.serie?.startsWith('Serie de ejemplo') || (o.fondo && o.codigo_valor && o.periodicidad_pago !== 'trimestral')) continue;
      operaciones.editar(o.id, { ...o, fondo: FONDO, codigo_valor: `EJEMPLO-${o.serie.at(-1)}`, numero_emision: '1', programa: '1', periodicidad_pago: o.periodicidad_pago === 'trimestral' ? 'mensual' : o.periodicidad_pago });
    }
    // G: los tres a tiempo, como en la maqueta de Kevin. M: a tiempo, el primero en lunes porque venció domingo.
    for (const o of [cuenta, comun].filter(Boolean).flatMap((c) => operaciones.deCuenta(c.id))) {
      const pagos = { 'Serie de ejemplo G': ['2026-09-25', '2026-10-26', '2026-11-25'], 'Serie de ejemplo M': ['2026-10-26', '2026-11-25'] }[o.serie];
      const hechos = Object.keys(o.pagos).length; // la 1.29 dejaba solo dos pagos en la G
      if (!pagos || (hechos && !(hechos === 2 && pagos.length === 3 && o.pagos[1] === pagos[0] && o.pagos[2] === pagos[1]) && !(hechos === 3 && o.pagos[2] === '2026-10-28')) || bd.una("SELECT 1 FROM bitacora WHERE accion = 'pago_quitado' AND objeto = ?", o.id)) continue;
      const { filas } = cronogramaDe(o, { residentePeru: 'si' });
      pagos.forEach((fecha, i) => operaciones.registrarPagos(o.id, filas, [i + 1], fecha));
    }
    const pdf = await readFile(PDF_EJEMPLO);
    for (const o of [cuenta, comun].filter(Boolean).flatMap((c) => operaciones.deCuenta(c.id))) {
      // La 1.21 generaba un PDF propio de menos de 2 KB: se cambia por el de Kevin. Lo que alguien haya cargado o quitado a mano se respeta.
      const nuevos = bd.una('SELECT 1 FROM documentos WHERE operacion_id = ?', o.id) ? o.documentos.filter((d) => d.formato === 'PDF' && d.tamano > 600 && d.tamano < 2000).map((d) => d.tipo) : DOCUMENTOS_EJEMPLO[o.serie] || [];
      for (const tipo of nuevos) {
        const { id } = await clientes.subirArchivo(interno.id, `${nombreDocumento(tipo)}.pdf`, pdf, { documento: true, porDia: 300 });
        operaciones.adjuntar(o.id, tipo, id);
      }
    }
  }

  /** Lo que llega de la página web: prospectos, un reclamo y una solicitud sobre datos personales. */
  function formularios() {
    const datosDe = (tabla, clave, datos) => cripto.cifrar(datos, `${tabla}:${clave}`);
    for (const [id, estado, dias, p] of PROSPECTOS) {
      bd.correr('INSERT OR IGNORE INTO prospectos (id, estado, datos, created_at) VALUES (?,?,?,?)', id, estado, datosDe('prospectos', id, { tipo_documento: 'DNI', ...p }), hace(dias));
    }
    const persona = { tipo_documento: 'DNI', numero_documento: '00000204', email: 'reclamo@ejemplo.pe' };
    bd.correr('INSERT OR IGNORE INTO reclamaciones (codigo, datos, created_at) VALUES (?,?,?)', 'LR-2026-0000000001', datosDe('reclamaciones', 'LR-2026-0000000001', {
      ...persona, nombres: 'Andrés', apellidos: 'Prueba Soto', telefono: '+51 900000204', departamento: 'Lima', provincia: 'Lima', distrito: 'Surco', direccion: 'Calle de ejemplo 123', menor_edad: false,
      producto: 'servicio', fecha_hecho: hace(4).slice(0, 10), moneda: null, monto: null, descripcion: 'Atención de un asesor', tipo: 'queja', detalle: 'Ejemplo: no me devolvieron la llamada.', pedido: 'Ejemplo: que me contacten.',
    }), hace(3));
    bd.correr('INSERT OR IGNORE INTO solicitudes (codigo, vence, datos, created_at) VALUES (?,?,?,?)', 'DP-2026-00000001', hace(-8), datosDe('solicitudes', 'DP-2026-00000001', {
      ...persona, tipo: 'rectificacion', nombre: 'Andrés Prueba Soto', detalle: 'Ejemplo: mi número de celular cambió.',
    }), hace(2));
  }

  async function preparar() {
    const interno = await usuario(EQUIPO, 'interno');
    const [a, b] = [await cliente(0), await cliente(1)];
    mancomunada(a, b);
    renombrarAnterior();
    for (const etapa of Object.values(ETAPAS)) await enEtapa(etapa, interno);
    await inversionesEjemplo(interno);
    formularios();
    const correos = { ana: PERSONAS[0].email, luis: PERSONAS[1].email, equipo: EQUIPO, ...Object.fromEntries(Object.entries(ETAPAS).map(([k, e]) => [k, e.email])) };
    return (quien) => bd.una('SELECT * FROM usuarios WHERE email = ?', Object.hasOwn(correos, quien) ? correos[quien] : correos.ana);
  }
  let listo; // una sola preparación, aunque entren dos personas a la vez

  return {
    /** quien: 'ana', 'luis', 'equipo' o un nombre de ETAPAS. Devuelve el token de una sesión ya abierta. */
    async entrar(quien, ctx) {
      listo ??= preparar().catch((e) => { listo = null; throw e; });
      const u = (await listo)(String(quien));
      bitacora.anotar({ actor: u.id, accion: 'acceso', ip: ctx.ip, detalle: 'demostración' });
      return acceso.abrirSesion(u, true, ctx);
    },
  };
}
