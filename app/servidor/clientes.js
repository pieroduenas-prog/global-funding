// Ficha de cliente, actualizaciones de datos, borradores y archivos adjuntos.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BLOQUEADOS, DE_LA_FIRMA, cambiosFicha, lleno } from '../compartido/cambios.js';
import { VERSION_LEGAL } from '../compartido/legal.js';
import { nombreCompleto, seccionesDe } from '../compartido/schema.js';
import { correlativo } from './bd.js';
import { Falla } from './errores.js';
import { revisarFormulario, sinInternos, soloInternos } from './validacion.js';

const ESTADOS_FICHA = ['borrador', 'enviada', 'revision', 'observada', 'aprobada', 'en_firma', 'firmada'];
const ESTADOS_ACTUALIZACION = ['por_revisar', 'revisada', 'observada'];
const CAMPOS_ARCHIVO = [...seccionesDe('cliente'), ...seccionesDe('cuenta')].flatMap((s) => s.campos).filter((c) => c.type === 'file').map((c) => c.id);
const BORRADOR = /^(ficha|actualizacion|cuenta|cambio:[0-9a-f-]{36})$/;
const ahora = () => new Date().toISOString();

export function crearClientes({ bd, cripto, config, acceso, bitacora, cuentas }) {
  const carpetaArchivos = join(config.carpeta, 'archivos');
  mkdirSync(carpetaArchivos, { recursive: true });

  const huellaDocumento = (d) => (d.numero_documento ? cripto.huella('documento', d.tipo_documento, String(d.numero_documento).trim().toUpperCase()) : null);
  const cifrarFicha = (id, d) => cripto.cifrar(d, `ficha:${id}`);

  /** PDF ya firmados con Keynua (o simulados en la demostración), del más reciente al más antiguo. */
  const firmados = (id) => bd.todas("SELECT archivo_id, documentos, simulado FROM envios_firma WHERE ficha_id = ? AND estado = 'firmado' AND archivo_id IS NOT NULL ORDER BY firmado_at DESC", id)
    .map((e) => ({ archivo: e.archivo_id, documentos: e.documentos.split(','), simulado: Boolean(e.simulado) }));

  function leer(f, { interno = false } = {}) {
    if (!f) return null;
    const todos = cripto.descifrar(f.datos, `ficha:${f.id}`);
    return {
      id: f.id, user_id: f.user_id, folio: f.folio, estado: f.estado, origen: f.origen, ejemplo: Boolean(f.ejemplo), created_at: f.created_at, updated_at: f.updated_at, firmados: firmados(f.id),
      email: todos.email || null, tipo_documento: todos.tipo_documento || null, numero_documento: todos.numero_documento || null, nombre_completo: nombreCompleto(todos),
      datos: interno ? todos : sinInternos(todos),
    };
  }
  const deUsuario = (uid, opciones) => leer(bd.una('SELECT * FROM fichas WHERE user_id = ?', uid), opciones);
  const porId = (id, opciones) => leer(bd.una('SELECT * FROM fichas WHERE id = ?', id), opciones);
  const sinRepetir = (fn) => {
    try { return fn(); } catch (e) {
      if (String(e.message).includes('fichas.documento')) throw new Falla(409, 'Ya hay una ficha registrada con ese documento. Escríbenos a inversionista@globalfunding.com.pe para ayudarte.');
      throw e;
    }
  };

  /** Documento vigente de una inversión vigente de la que esta persona es titular. */
  const esDocumentoSuyo = (uid, archivoId) => Boolean(bd.una(`SELECT 1 FROM documentos d JOIN operaciones o ON o.id = d.operacion_id JOIN titulares t ON t.cuenta_id = o.cuenta_id
    WHERE d.archivo_id = ? AND d.retirado_at IS NULL AND o.retirada_at IS NULL AND t.user_id = ?`, archivoId, uid));

  /** Cada adjunto debe existir y ser de quien lo envía (o ya estar en los datos anteriores). Se guarda lo que dice la base, no el navegador. */
  function vincularArchivos(datos, uid, anteriores = {}) {
    for (const campo of CAMPOS_ARCHIVO) {
      const id = datos[campo]?.id;
      if (!id) { delete datos[campo]; continue; }
      const a = bd.una('SELECT * FROM archivos WHERE id = ?', id);
      if (!a || (a.user_id !== uid && anteriores[campo]?.id !== id)) throw new Falla(400, 'No encontramos el archivo adjunto. Vuelve a subirlo.');
      datos[campo] = { id, nombre: cripto.descifrar(a.nombre, `archivo:${id}`), tipo: a.tipo, tamano: a.tamano };
    }
    return datos;
  }

  /** Términos, Política y Declaración se aceptan al crear el usuario. Quien lo creó antes solo aceptó la Política. */
  const aceptoTextos = (uid) => {
    const u = bd.una('SELECT privacidad FROM usuarios WHERE id = ?', uid);
    return Boolean(u?.privacidad && JSON.parse(u.privacidad).textos?.includes('declaracion'));
  };

  return {
    deUsuario, porId, vincularArchivos, aceptoTextos,

    /** La ficha se envía una sola vez, o de nuevo si el equipo la observó. Al enviarla se abre la inversión individual. */
    enviar(s, bruto, ip) {
      // Lo aceptado al crear el usuario (queda en usuarios.privacidad) no se vuelve a pedir en la ficha
      const aceptado = aceptoTextos(s.usuario_id) ? { acepta_terminos: true, acepta_declaracion: true } : {};
      const datos = revisarFormulario({ ...bruto, ...aceptado, email: s.email, acepta_privacidad: true }, { grupo: 'cliente' });
      return sinRepetir(() => bd.transaccion(() => {
        const previa = deUsuario(s.usuario_id, { interno: true });
        if (previa && previa.estado !== 'observada') throw new Falla(409, 'Ya enviaste tu ficha de cliente.');
        vincularArchivos(datos, s.usuario_id, previa?.datos);
        const id = previa?.id || randomUUID();
        const todos = { ...datos, ...soloInternos(previa?.datos) };
        if (previa) bd.correr("UPDATE fichas SET estado = 'enviada', documento = ?, datos = ?, updated_at = ? WHERE id = ?", huellaDocumento(todos), cifrarFicha(id, todos), ahora(), id);
        else {
          bd.correr("INSERT INTO fichas (id, user_id, folio, estado, origen, documento, datos, created_at, updated_at) VALUES (?,?,?,'enviada','web',?,?,?,?)",
            id, s.usuario_id, correlativo(bd, 'GF01'), huellaDocumento(todos), cifrarFicha(id, todos), ahora(), ahora());
        }
        bd.correr("DELETE FROM borradores WHERE user_id = ? AND clave = 'ficha'", s.usuario_id);
        const ficha = porId(id);
        cuentas.sincronizarIndividual(ficha);
        bitacora.anotar({ actor: s.usuario_id, accion: 'ficha_enviada', objeto: id, ip, detalle: `textos legales ${VERSION_LEGAL}` });
        return { id, folio: ficha.folio };
      }));
    },

    /** El cliente cambia sus datos con un código. Lo que cambió lo calcula el servidor. */
    actualizar(s, bruto, ip) {
      return bd.transaccion(() => {
        const previa = deUsuario(s.usuario_id, { interno: true });
        if (!previa) throw new Falla(409, 'Primero envía tu ficha de cliente.');
        if (previa.estado === 'observada') throw new Falla(409, 'Tu ficha está observada. Corrígela antes de actualizar tus datos.');
        const antes = sinInternos(previa.datos);
        const fijos = Object.fromEntries([...BLOQUEADOS.filter((k) => lleno(antes[k])), ...DE_LA_FIRMA].filter((k) => k in antes).map((k) => [k, antes[k]]));
        const datos = vincularArchivos(revisarFormulario({ ...bruto, ...fijos, email: s.email }, { grupo: 'cliente' }), s.usuario_id, antes);
        const cambios = cambiosFicha(antes, datos);
        if (!cambios.length) throw new Falla(400, 'No cambiaste ningún dato.');
        const constancia = acceso.consumirConfirmacion(s, ip);
        const id = randomUUID();
        const todos = { ...datos, ...soloInternos(previa.datos) };
        bd.correr('INSERT INTO actualizaciones (id, ficha_id, user_id, contenido, created_at) VALUES (?,?,?,?,?)', id, previa.id, s.usuario_id,
          cripto.cifrar({ datos_anteriores: antes, datos_nuevos: datos, cambios, constancia }, `actualizacion:${id}`), constancia.aceptado_at);
        bd.correr('UPDATE fichas SET documento = ?, datos = ?, updated_at = ? WHERE id = ?', huellaDocumento(todos), cifrarFicha(previa.id, todos), constancia.aceptado_at, previa.id);
        bd.correr("DELETE FROM borradores WHERE user_id = ? AND clave = 'actualizacion'", s.usuario_id);
        cuentas.sincronizarIndividual(porId(previa.id));
        bitacora.anotar({ actor: s.usuario_id, accion: 'ficha_actualizada', objeto: previa.id, ip, detalle: cambios.map((c) => c.id).join(',') });
        return { id, created_at: constancia.aceptado_at, cambios, constancia };
      });
    },

    permitirPublicidad(uid, acepta) {
      const f = deUsuario(uid, { interno: true });
      if (!f) throw new Falla(409, 'Primero envía tu ficha de cliente.');
      bd.correr('UPDATE fichas SET datos = ?, updated_at = ? WHERE id = ?', cifrarFicha(f.id, { ...f.datos, autoriza_comercial: acepta }), ahora(), f.id);
    },

    /** Actualizaciones por usuario, por ficha o todas (panel interno). */
    actualizaciones({ user_id, ficha_id } = {}) {
      const filas = user_id ? bd.todas('SELECT * FROM actualizaciones WHERE user_id = ? ORDER BY created_at DESC', user_id)
        : ficha_id ? bd.todas('SELECT * FROM actualizaciones WHERE ficha_id = ? ORDER BY created_at', ficha_id)
          : bd.todas('SELECT * FROM actualizaciones ORDER BY created_at DESC LIMIT 500');
      return filas.map((a) => {
        const f = porId(a.ficha_id);
        return {
          id: a.id, ficha_id: a.ficha_id, user_id: a.user_id, estado: a.estado, created_at: a.created_at, ...cripto.descifrar(a.contenido, `actualizacion:${a.id}`),
          ficha: { nombre_completo: f.nombre_completo, tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, email: f.email, folio: f.folio },
        };
      });
    },
    marcarActualizacion(id, estado) {
      if (!ESTADOS_ACTUALIZACION.includes(estado)) throw new Falla(400, 'Ese estado no existe.');
      if (!bd.correr('UPDATE actualizaciones SET estado = ? WHERE id = ?', estado, id).changes) throw new Falla(404, 'No encontramos esa actualización.');
    },

    // ---- Panel interno ----
    listar: () => bd.todas('SELECT * FROM fichas ORDER BY updated_at DESC').map((f) => { const { datos, ...resumen } = leer(f); return resumen; }),
    todasConDatos: () => bd.todas('SELECT * FROM fichas ORDER BY created_at').map((f) => leer(f, { interno: true })),
    guardar(s, id, bruto, estado) {
      if (!ESTADOS_FICHA.includes(estado)) throw new Falla(400, 'Ese estado no existe.');
      const datos = revisarFormulario(bruto, { grupo: 'cliente', interno: true, completo: estado !== 'borrador' });
      return sinRepetir(() => bd.transaccion(() => {
        const previa = id ? porId(id, { interno: true }) : null;
        if (id && !previa) throw new Falla(404, 'No encontramos esa ficha.');
        // El correo es el usuario del cliente: cambiarlo aquí los dejaría desparejos.
        if (previa?.user_id) datos.email = previa.email;
        vincularArchivos(datos, s.usuario_id, previa?.datos);
        const fichaId = id || randomUUID();
        if (previa) bd.correr('UPDATE fichas SET estado = ?, documento = ?, datos = ?, updated_at = ? WHERE id = ?', estado, huellaDocumento(datos), cifrarFicha(fichaId, datos), ahora(), fichaId);
        else {
          bd.correr("INSERT INTO fichas (id, estado, origen, documento, datos, created_at, updated_at) VALUES (?,?,'interno',?,?,?,?)",
            fichaId, estado, huellaDocumento(datos), cifrarFicha(fichaId, datos), ahora(), ahora());
        }
        if (estado !== 'borrador' && !porId(fichaId).folio) bd.correr('UPDATE fichas SET folio = ? WHERE id = ?', correlativo(bd, 'GF01'), fichaId);
        return { id: fichaId, folio: porId(fichaId).folio };
      }));
    },

    // ---- Borradores: se guardan cifrados en el servidor, no en el navegador ----
    borrador(uid, clave) {
      const b = BORRADOR.test(clave) && bd.una('SELECT datos FROM borradores WHERE user_id = ? AND clave = ?', uid, clave);
      return b ? cripto.descifrar(b.datos, `borrador:${uid}:${clave}`) : null;
    },
    guardarBorrador(uid, clave, datos) {
      if (!BORRADOR.test(clave) || !datos || typeof datos !== 'object') throw new Falla(400, 'Borrador no válido.');
      const { n } = bd.una('SELECT count(*) AS n FROM borradores WHERE user_id = ? AND clave <> ?', uid, clave);
      if (n >= 20) throw new Falla(409, 'Tienes demasiados borradores sin terminar.');
      bd.correr('INSERT INTO borradores VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET datos = excluded.datos, updated_at = excluded.updated_at',
        uid, clave, cripto.cifrar(datos, `borrador:${uid}:${clave}`), ahora());
    },
    borrarBorrador: (uid, clave) => bd.correr('DELETE FROM borradores WHERE user_id = ? AND clave = ?', uid, clave),

    // ---- Archivos ----
    async subirArchivo(uid, nombre, bytes, { documento = false, porDia = 30 } = {}) {
      const tipo = documento ? tipoDocumento(bytes) : tipoReal(bytes);
      if (documento && !tipo) throw new Falla(400, 'Adjunta el documento en PDF o en Word (.docx, sin macros).');
      if (!tipo) throw new Falla(400, 'Adjunta un PDF o una foto en JPG, PNG o WebP.');
      const hoy = bd.una('SELECT count(*) AS n FROM archivos WHERE user_id = ? AND created_at > ?', uid, new Date(Date.now() - 86_400_000).toISOString());
      if (hoy.n >= porDia) throw new Falla(429, 'Subiste muchos archivos hoy. Inténtalo mañana.');
      const id = randomUUID();
      const limpio = String(nombre || 'archivo').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(-100) || 'archivo';
      await writeFile(join(carpetaArchivos, id), cripto.cifrarBytes(bytes, `contenido:${id}`), { flag: 'wx', mode: 0o600 });
      bd.correr('INSERT INTO archivos VALUES (?,?,?,?,?,?)', id, uid, cripto.cifrar(limpio, `archivo:${id}`), tipo, bytes.length, ahora());
      return { id, nombre: limpio, tipo, tamano: bytes.length };
    },
    async abrirArchivo(s, id) {
      const a = bd.una('SELECT * FROM archivos WHERE id = ?', id);
      if (!a || (a.user_id !== s.usuario_id && s.rol !== 'interno' && !esDocumentoSuyo(s.usuario_id, id))) throw new Falla(404, 'No encontramos ese archivo.');
      return { nombre: cripto.descifrar(a.nombre, `archivo:${id}`), tipo: a.tipo, delEquipo: Boolean(bd.una('SELECT 1 FROM documentos WHERE archivo_id = ?', id)), bytes: cripto.descifrarBytes(await readFile(join(carpetaArchivos, a.id)), `contenido:${id}`) };
    },
  };
}

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** Documentos que carga el equipo: PDF o Word sin macros. */
function tipoDocumento(b) {
  if (tipoReal(b) === 'application/pdf') return 'application/pdf';
  const zip = b.subarray(0, 4).toString('latin1') === 'PK\x03\x04';
  return zip && b.includes('word/document.xml') && !b.includes('vbaProject') ? WORD : null;
}

/** El tipo se decide por el contenido: la extensión y lo que diga el navegador se pueden falsear. */
function tipoReal(b) {
  const texto = (i, n) => b.subarray(i, i + n).toString('latin1');
  if (texto(0, 5) === '%PDF-') return 'application/pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (texto(1, 3) === 'PNG' && b[0] === 0x89) return 'image/png';
  if (texto(0, 4) === 'RIFF' && texto(8, 4) === 'WEBP') return 'image/webp';
  return null;
}
