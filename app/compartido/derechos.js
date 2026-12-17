// Derechos del titular de datos personales (Ley N.° 29733) y plazo máximo de respuesta (D.S. 016-2024-JUS, art. 69).
// Los días se cuentan como calendario: es el criterio más exigente, así ninguna respuesta sale tarde.
export const DERECHOS = [
  ['informacion', 'Información', 'Saber para qué se usan sus datos, quién los recibe y por cuánto tiempo se conservan.', 8],
  ['acceso', 'Acceso', 'Obtener una copia de los datos que tenemos de usted.', 20],
  ['rectificacion', 'Rectificación', 'Corregir datos inexactos, incompletos o desactualizados.', 10],
  ['cancelacion', 'Cancelación', 'Pedir que se supriman sus datos cuando ya no sean necesarios o retire su consentimiento.', 10],
  ['oposicion', 'Oposición', 'Oponerse a un uso específico de sus datos, por ejemplo la publicidad.', 10],
  ['revocacion', 'Revocación del consentimiento', 'Retirar una autorización que nos dio antes.', 10],
  ['portabilidad', 'Portabilidad', 'Recibir sus datos en un formato que pueda llevar a otra entidad.', 20],
];
export const ESTADOS_SOLICITUD = [['recibida', 'Recibida', 'alerta'], ['en_atencion', 'En atención'], ['atendida', 'Atendida', 'ok'], ['denegada', 'Denegada']];
export const nombreDerecho = (v) => DERECHOS.find(([k]) => k === v)?.[1] || '';
/** Reclamos: 15 días hábiles, improrrogables (D.S. 101-2022-PCM). No descuenta feriados: la fecha real puede ser posterior, nunca anterior. */
export function plazoReclamo(registro) {
  const d = new Date(registro);
  for (let faltan = 15; faltan;) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) faltan -= 1; }
  return d.toISOString();
}
export const plazoDerecho = (v) => DERECHOS.find(([k]) => k === v)?.[3];
