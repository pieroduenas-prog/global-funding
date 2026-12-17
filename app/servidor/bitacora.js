// Bitácora encadenada: cada registro incluye la huella del anterior, así se detecta si alguien altera o borra uno.
export function crearBitacora(bd, cripto) {
  const huella = (f) => cripto.huella('bitacora', f.previo, f.created_at, f.actor, f.accion, f.objeto, f.ip, f.detalle);
  return {
    /** `detalle` nunca debe llevar datos personales, contraseñas ni códigos. */
    anotar({ actor = null, accion, objeto = null, ip = null, detalle = null }) {
      const f = {
        created_at: new Date().toISOString(), actor, accion, objeto, ip, detalle,
        previo: bd.una('SELECT huella FROM bitacora ORDER BY id DESC LIMIT 1')?.huella || '',
      };
      bd.correr('INSERT INTO bitacora (created_at, actor, accion, objeto, ip, detalle, previo, huella) VALUES (?,?,?,?,?,?,?,?)',
        f.created_at, f.actor, f.accion, f.objeto, f.ip, f.detalle, f.previo, huella(f));
    },
    /** Devuelve el id del primer registro alterado, o null si la cadena está completa. */
    revisar() {
      let previo = '';
      for (const f of bd.todas('SELECT * FROM bitacora ORDER BY id')) {
        if (f.previo !== previo || f.huella !== huella(f)) return f.id;
        previo = f.huella;
      }
      return null;
    },
  };
}
