// Base propia de la plataforma (usuarios, fichas, cuentas). Es independiente de la base de inversiones de la empresa.
// Los datos personales se guardan cifrados (columnas BLOB); lo demás es lo mínimo para buscar y ordenar.
import { DatabaseSync } from 'node:sqlite';

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, clave TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'cliente' CHECK (rol IN ('cliente','interno')),
  activo INTEGER NOT NULL DEFAULT 1, confirmado_at TEXT, privacidad TEXT, fallos INTEGER NOT NULL DEFAULT 0, bloqueado_hasta INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  completa INTEGER NOT NULL, creada INTEGER NOT NULL, ultima INTEGER NOT NULL, confirmada INTEGER,
  ip TEXT, agente TEXT) STRICT;
CREATE INDEX IF NOT EXISTS ix_sesiones_usuario ON sesiones(usuario_id);
CREATE TABLE IF NOT EXISTS codigos (
  id INTEGER PRIMARY KEY, usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, uso TEXT NOT NULL,
  huella TEXT NOT NULL, creado INTEGER NOT NULL, intentos INTEGER NOT NULL DEFAULT 0, cerrado INTEGER NOT NULL DEFAULT 0) STRICT;
CREATE INDEX IF NOT EXISTS ix_codigos ON codigos(usuario_id, uso);
CREATE TABLE IF NOT EXISTS correlativos (prefijo TEXT PRIMARY KEY, ultimo INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS fichas (
  id TEXT PRIMARY KEY, user_id TEXT UNIQUE REFERENCES usuarios(id), folio TEXT UNIQUE, estado TEXT NOT NULL, origen TEXT NOT NULL,
  documento TEXT, datos BLOB NOT NULL, ejemplo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_fichas_documento ON fichas(documento) WHERE documento IS NOT NULL;
CREATE TABLE IF NOT EXISTS borradores (
  user_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, clave TEXT NOT NULL, datos BLOB NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, clave)) STRICT;
CREATE TABLE IF NOT EXISTS actualizaciones (
  id TEXT PRIMARY KEY, ficha_id TEXT NOT NULL REFERENCES fichas(id), user_id TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'por_revisar',
  contenido BLOB NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS cuentas (
  id TEXT PRIMARY KEY, numero INTEGER NOT NULL UNIQUE, codigo TEXT UNIQUE, ficha_id TEXT NOT NULL REFERENCES fichas(id), abierta_por TEXT,
  tipo TEXT NOT NULL, forma TEXT, estado TEXT NOT NULL, inicial INTEGER NOT NULL DEFAULT 0, ejemplo INTEGER NOT NULL DEFAULT 0,
  datos BLOB NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS titulares (
  id TEXT PRIMARY KEY, cuenta_id TEXT NOT NULL REFERENCES cuentas(id), orden INTEGER NOT NULL, rol TEXT NOT NULL,
  documento TEXT NOT NULL, correo TEXT NOT NULL, persona BLOB NOT NULL, porcentaje REAL, user_id TEXT, ficha_id TEXT,
  aceptado_at TEXT, constancia TEXT) STRICT;
CREATE INDEX IF NOT EXISTS ix_titulares ON titulares(cuenta_id);
CREATE INDEX IF NOT EXISTS ix_titulares_usuario ON titulares(user_id);
CREATE TABLE IF NOT EXISTS cambios_cuenta (
  id TEXT PRIMARY KEY, cuenta_id TEXT NOT NULL REFERENCES cuentas(id), propuesto_por TEXT NOT NULL, estado TEXT NOT NULL,
  contenido BLOB NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_cambio_pendiente ON cambios_cuenta(cuenta_id) WHERE estado = 'pendiente';
CREATE TABLE IF NOT EXISTS operaciones (
  id TEXT PRIMARY KEY, cuenta_id TEXT NOT NULL REFERENCES cuentas(id), datos BLOB NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  retirada_at TEXT) STRICT;
CREATE INDEX IF NOT EXISTS ix_operaciones ON operaciones(cuenta_id);
CREATE TABLE IF NOT EXISTS archivos (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES usuarios(id), nombre BLOB NOT NULL, tipo TEXT NOT NULL,
  tamano INTEGER NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS documentos (
  archivo_id TEXT PRIMARY KEY REFERENCES archivos(id), operacion_id TEXT NOT NULL REFERENCES operaciones(id), tipo TEXT NOT NULL,
  created_at TEXT NOT NULL, retirado_at TEXT) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_documento_vigente ON documentos(operacion_id, tipo) WHERE retirado_at IS NULL;
CREATE TABLE IF NOT EXISTS pagos (
  operacion_id TEXT NOT NULL REFERENCES operaciones(id), cupon INTEGER NOT NULL, fecha TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (operacion_id, cupon)) STRICT;
CREATE TABLE IF NOT EXISTS envios_firma (
  id TEXT PRIMARY KEY, ficha_id TEXT NOT NULL REFERENCES fichas(id), documentos TEXT NOT NULL, estado TEXT NOT NULL, simulado INTEGER NOT NULL,
  contrato TEXT UNIQUE, actor TEXT NOT NULL REFERENCES usuarios(id), created_at TEXT NOT NULL, firmado_at TEXT, archivo_id TEXT REFERENCES archivos(id)) STRICT;
CREATE INDEX IF NOT EXISTS ix_envios_firma ON envios_firma(ficha_id);
CREATE TABLE IF NOT EXISTS prospectos (
  id TEXT PRIMARY KEY, estado TEXT NOT NULL DEFAULT 'nuevo', datos BLOB NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS reclamaciones (
  codigo TEXT PRIMARY KEY, estado TEXT NOT NULL DEFAULT 'recibido', datos BLOB NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS solicitudes (
  codigo TEXT PRIMARY KEY, user_id TEXT, estado TEXT NOT NULL DEFAULT 'recibida', vence TEXT NOT NULL, datos BLOB NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, actor TEXT, accion TEXT NOT NULL, objeto TEXT, ip TEXT, detalle TEXT,
  previo TEXT NOT NULL, huella TEXT NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS ix_bitacora_actor ON bitacora(actor);
CREATE TRIGGER IF NOT EXISTS bitacora_fija_u BEFORE UPDATE ON bitacora BEGIN SELECT RAISE(ABORT, 'La bitácora no se modifica'); END;
CREATE TRIGGER IF NOT EXISTS bitacora_fija_d BEFORE DELETE ON bitacora BEGIN SELECT RAISE(ABORT, 'La bitácora no se borra'); END;
`;

export function abrirBd(ruta) {
  const db = new DatabaseSync(ruta);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000; PRAGMA secure_delete = ON;');
  db.exec(ESQUEMA);

  // Bases creadas antes de registrar la aceptación de la Política
  if (!db.prepare('PRAGMA table_info(usuarios)').all().some((c) => c.name === 'privacidad')) db.exec('ALTER TABLE usuarios ADD COLUMN privacidad TEXT');
  if (!db.prepare('PRAGMA table_info(usuarios)').all().some((c) => c.name === 'nombre')) db.exec('ALTER TABLE usuarios ADD COLUMN nombre TEXT');
  // Etapas anteriores al embudo de siete etapas
  db.exec("UPDATE prospectos SET estado = 'contactado' WHERE estado = 'cita_agendada'; UPDATE prospectos SET estado = 'ficha_firma' WHERE estado = 'inscrito';");

  const preparadas = new Map();
  const st = (sql) => {
    if (!preparadas.has(sql)) preparadas.set(sql, db.prepare(sql));
    return preparadas.get(sql);
  };
  return {
    una: (sql, ...p) => st(sql).get(...p),
    todas: (sql, ...p) => st(sql).all(...p),
    correr: (sql, ...p) => st(sql).run(...p),
    // `fn` es síncrona a propósito: nada más se ejecuta entre BEGIN y COMMIT.
    transaccion(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    /** Copia consistente de la base, aunque esté en uso. */
    respaldar: (ruta) => db.prepare('VACUUM INTO ?').run(ruta),
    cerrar: () => db.close(),
  };
}

/** Siguiente código de una serie: GF01000001, GF01000002… Se llama dentro de una transacción. */
export function correlativo(bd, prefijo) {
  const { ultimo } = bd.una('INSERT INTO correlativos VALUES (?, 1) ON CONFLICT(prefijo) DO UPDATE SET ultimo = ultimo + 1 RETURNING ultimo', prefijo);
  return `${prefijo}${String(ultimo).padStart(6, '0')}`;
}
