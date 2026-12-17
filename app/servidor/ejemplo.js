// Clientes ficticios para revisar la plataforma sin registrarse. Solo existe en modo demostración (nunca en producción).
import { randomBytes, randomUUID } from 'node:crypto';
import { correlativo } from './bd.js';
import { protegerClave } from './cripto.js';

const PERSONAS = [
  { email: 'invitado@globalfunding.pe', nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'Rojas', numero_documento: '12345678' },
  { email: 'invitado2@globalfunding.pe', nombres: 'Luis', apellido_paterno: 'Gómez', apellido_materno: 'Díaz', numero_documento: '87654321' },
];
export const EQUIPO = 'equipo@globalfunding.pe';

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
    ...comun, ...inv,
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
  };
}

export function crearEjemplo({ bd, acceso, bitacora, clientes, cuentas }) {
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

  return {
    /** quien: 'ana', 'luis' o 'equipo'. Devuelve el token de una sesión ya abierta. */
    async entrar(quien, ctx) {
      const [a, b] = [await cliente(0), await cliente(1)];
      mancomunada(a, b);
      const u = quien === 'equipo' ? await usuario(EQUIPO, 'interno') : { id: (quien === 'luis' ? b : a).user_id };
      bitacora.anotar({ actor: u.id, accion: 'acceso', ip: ctx.ip, detalle: 'demostración' });
      return acceso.abrirSesion(u, true, ctx);
    },
  };
}
