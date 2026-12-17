// Títulos valor que el equipo vincula a la inversión de un cliente. El cliente solo los consulta.
import { randomUUID } from 'node:crypto';
import { revisarOperacion } from '../compartido/operaciones.js';
import { Falla } from './errores.js';

export function crearOperaciones({ bd, cripto }) {
  const leer = (o) => ({ id: o.id, cuenta_id: o.cuenta_id, created_at: o.created_at, updated_at: o.updated_at, ...cripto.descifrar(o.datos, `operacion:${o.id}`) });
  const ordenar = (l) => l.sort((a, b) => b.fecha_emision.localeCompare(a.fecha_emision));
  const vigente = (id) => {
    const o = bd.una('SELECT * FROM operaciones WHERE id = ? AND retirada_at IS NULL', id);
    if (!o) throw new Falla(404, 'No encontramos ese título valor.');
    return o;
  };
  const revisar = (bruto) => {
    const { datos, errores } = revisarOperacion(bruto);
    if (errores) throw new Falla(400, errores[0].msg, { errores });
    return datos;
  };

  return {
    todas: () => ordenar(bd.todas('SELECT * FROM operaciones WHERE retirada_at IS NULL').map(leer)),
    deCuenta: (id) => ordenar(bd.todas('SELECT * FROM operaciones WHERE cuenta_id = ? AND retirada_at IS NULL', id).map(leer)),

    crear(cuentaId, bruto) {
      const datos = revisar(bruto);
      const cuenta = bd.una('SELECT codigo FROM cuentas WHERE id = ?', String(cuentaId));
      if (!cuenta) throw new Falla(404, 'No encontramos esa inversión.');
      if (!cuenta.codigo) throw new Falla(409, 'La inversión aún no tiene código: falta que todos los titulares la acepten.');
      const id = randomUUID(); const ahora = new Date().toISOString();
      bd.correr('INSERT INTO operaciones (id, cuenta_id, datos, created_at, updated_at) VALUES (?,?,?,?,?)', id, cuentaId, cripto.cifrar(datos, `operacion:${id}`), ahora, ahora);
      return { id };
    },
    /** Devuelve los campos que cambiaron, para la bitácora. */
    editar(id, bruto) {
      const antes = leer(vigente(id)); const datos = revisar(bruto);
      bd.correr('UPDATE operaciones SET datos = ?, updated_at = ? WHERE id = ?', cripto.cifrar(datos, `operacion:${id}`), new Date().toISOString(), id);
      return Object.keys(datos).filter((k) => datos[k] !== antes[k]);
    },
    /** No se borra: deja de mostrarse y queda el registro de que existió. */
    retirar(id) {
      vigente(id);
      bd.correr('UPDATE operaciones SET retirada_at = ? WHERE id = ?', new Date().toISOString(), id);
    },
  };
}
