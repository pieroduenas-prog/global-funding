// Títulos valor que el equipo vincula a la inversión de un cliente. El cliente solo los consulta.
import { randomUUID } from 'node:crypto';
import { DOCUMENTOS_INVERSION } from '../compartido/documentos.js';
import { revisarOperacion } from '../compartido/operaciones.js';
import { hoyLima, limiteDePago } from '../compartido/pagos.js';
import { Falla } from './errores.js';

// Cambiarlos movería los cupones ya pagados
const CONDICIONES = ['instrumento', 'moneda', 'monto', 'tasa_anual', 'periodicidad_pago', 'fecha_emision', 'fecha_vencimiento'];

export function crearOperaciones({ bd, cripto }) {
  const leer = (o) => ({ id: o.id, cuenta_id: o.cuenta_id, created_at: o.created_at, updated_at: o.updated_at, ...cripto.descifrar(o.datos, `operacion:${o.id}`), documentos: documentosDe(o.id), pagos: pagosDe(o.id) });
  const pagosDe = (id) => Object.fromEntries(bd.todas('SELECT cupon, fecha FROM pagos WHERE operacion_id = ?', id).map((p) => [p.cupon, p.fecha]));
  const ORDEN = DOCUMENTOS_INVERSION.map(([k]) => k);
  const documentosDe = (id) => bd.todas('SELECT d.archivo_id, d.tipo, d.created_at, a.tamano, a.tipo AS mime FROM documentos d JOIN archivos a ON a.id = d.archivo_id WHERE d.operacion_id = ? AND d.retirado_at IS NULL', id)
    .map((d) => ({ id: d.archivo_id, tipo: d.tipo, tamano: d.tamano, formato: d.mime === 'application/pdf' ? 'PDF' : 'Word', created_at: d.created_at })).sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo));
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
    una: (id) => leer(vigente(id)),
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
      if (Object.keys(antes.pagos).length && CONDICIONES.some((k) => (datos[k] ?? null) !== (antes[k] ?? null))) throw new Falla(409, 'Esta inversión ya tiene pagos registrados. Para cambiar su monto, tasa o fechas, primero quita esos pagos.');
      bd.correr('UPDATE operaciones SET datos = ?, updated_at = ? WHERE id = ?', cripto.cifrar(datos, `operacion:${id}`), new Date().toISOString(), id);
      return Object.keys(datos).filter((k) => datos[k] !== (antes[k] ?? null));
    },
    /** Se llama antes de guardar el archivo, para no dejar archivos sueltos. */
    admiteDocumento(id, tipo) {
      if (!ORDEN.includes(tipo)) throw new Falla(400, 'Ese tipo de documento no existe.');
      vigente(id);
    },
    /** Cargar otro del mismo tipo reemplaza al anterior, que queda guardado como registro. */
    adjuntar(id, tipo, archivoId) {
      const ahora = new Date().toISOString();
      bd.transaccion(() => {
        vigente(id);
        bd.correr('UPDATE documentos SET retirado_at = ? WHERE operacion_id = ? AND tipo = ? AND retirado_at IS NULL', ahora, id, tipo);
        bd.correr('INSERT INTO documentos (archivo_id, operacion_id, tipo, created_at) VALUES (?,?,?,?)', archivoId, id, tipo, ahora);
      });
    },
    quitarDocumento(id, tipo) {
      if (!bd.correr('UPDATE documentos SET retirado_at = ? WHERE operacion_id = ? AND tipo = ? AND retirado_at IS NULL', new Date().toISOString(), id, tipo).changes) throw new Falla(404, 'No encontramos ese documento.');
    },
    /** Registra cupones pagados. Sin `fecha`, cada uno queda pagado en su día hábil de pago. `filas` es el cronograma de esta operación. */
    registrarPagos(id, filas, cupones, fecha) {
      const hoy = hoyLima(); const o = leer(vigente(id));
      if (!Array.isArray(cupones) || !cupones.length || new Set(cupones).size !== cupones.length) throw new Falla(400, 'Elige qué cupón se pagó.');
      const pagos = cupones.map((n) => {
        const fila = filas?.find((x) => x.n === n);
        if (!fila) throw new Falla(400, 'Ese cupón no existe en el cronograma.');
        const f = fecha ?? (fila.fecha > hoy ? fila.fecha : [limiteDePago(fila.fecha), hoy].sort()[0]); // a tiempo: su día hábil
        if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(Date.parse(f)) || new Date(f).toISOString().slice(0, 10) !== f) throw new Falla(400, 'Indica la fecha en que se pagó.');
        if (f > hoy) throw new Falla(400, 'La fecha de pago no puede ser futura.');
        if (f < o.fecha_emision) throw new Falla(400, 'La fecha de pago no puede ser anterior a la emisión.');
        return [n, f];
      });
      const ahora = new Date().toISOString();
      bd.transaccion(() => pagos.forEach(([n, f]) => bd.correr('INSERT INTO pagos (operacion_id, cupon, fecha, created_at) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET fecha = excluded.fecha, created_at = excluded.created_at', id, n, f, ahora)));
      return pagos.map(([n, f]) => `cupón ${n}: ${f}`).join(', ');
    },
    /** La bitácora conserva qué se había registrado. */
    quitarPago(id, cupon) {
      vigente(id);
      const p = bd.una('DELETE FROM pagos WHERE operacion_id = ? AND cupon = ? RETURNING fecha', id, Number(cupon) || 0);
      if (!p) throw new Falla(404, 'Ese pago no está registrado.');
      return `cupón ${cupon}: ${p.fecha}`;
    },
    /** No se borra: deja de mostrarse y queda el registro de que existió. */
    retirar(id) {
      vigente(id);
      bd.correr('UPDATE operaciones SET retirada_at = ? WHERE id = ?', new Date().toISOString(), id);
    },
  };
}
