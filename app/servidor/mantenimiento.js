// Tareas diarias: borra los datos cuyo plazo venció y hace un respaldo verificado (D.S. 016-2024-JUS, arts. 46 a 51).
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PROSPECTO_CLIENTE } from '../compartido/prospectos.js';

const DIA = 86_400_000;
const hace = (dias) => new Date(Date.now() - dias * DIA).toISOString();

export function crearMantenimiento({ bd, config, bitacora }) {
  const carpeta = join(config.carpeta, 'respaldos');

  /** Lo que no llegó a ser cliente no se guarda para siempre. Los plazos figuran en la Política de privacidad. */
  function depurar() {
    const { conservacion: c } = config;
    const borrar = (que, sql, dias) => {
      const n = Number(bd.correr(sql, hace(dias)).changes);
      if (n) bitacora.anotar({ accion: 'datos_depurados', detalle: `${que}: ${n}` });
    };
    borrar('usuarios sin confirmar', 'DELETE FROM usuarios WHERE confirmado_at IS NULL AND created_at < ?', c.sinConfirmar);
    borrar('borradores sin enviar', 'DELETE FROM borradores WHERE updated_at < ?', c.borradores);
    borrar('prospectos', `DELETE FROM prospectos WHERE estado NOT IN (${PROSPECTO_CLIENTE.map((e) => `'${e}'`).join()}) AND created_at < ?`, c.prospectos);
  }

  async function respaldar() {
    await mkdir(carpeta, { recursive: true, mode: 0o700 });
    const nombre = `plataforma-${new Date().toISOString().slice(0, 10)}.db`;
    const ruta = join(carpeta, nombre);
    await rm(ruta, { force: true });
    bd.respaldar(ruta);
    const copia = new DatabaseSync(ruta, { readOnly: true });
    const { integrity_check: estado } = copia.prepare('PRAGMA integrity_check').get();
    copia.close();
    // Los adjuntos no cambian después de subirse: basta con copiar los nuevos
    await cp(join(config.carpeta, 'archivos'), join(carpeta, 'archivos'), { recursive: true, force: false, errorOnExist: false });
    const viejos = (await readdir(carpeta)).filter((f) => /^plataforma-.*\.db$/.test(f)).sort().slice(0, -config.conservacion.respaldos);
    for (const f of viejos) await rm(join(carpeta, f));
    bitacora.anotar({ accion: estado === 'ok' ? 'respaldo_verificado' : 'respaldo_con_error', detalle: nombre });
    return estado === 'ok';
  }

  return { depurar, respaldar };
}
