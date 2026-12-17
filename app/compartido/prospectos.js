// Opciones del formulario "Converse con un asesor", compartidas por la web, el panel interno y el servidor.
// Solo en soles: es la moneda de las cuotas del fondo.
// [valor, texto del botón, texto para el mensaje de WhatsApp]
export const RANGOS = [['PEN_MENOS_35K', 'Menos de S/ 35,000', 'menos de S/ 35,000'], ['PEN_35K_100K', 'S/ 35,000 a 100,000', 'entre S/ 35,000 y S/ 100,000'], ['PEN_100K_MAS', 'S/ 100,000 a más', 'S/ 100,000 a más']];
export const textoRango = (v) => RANGOS.find(([k]) => k === v)?.[1] || v || '';
export const ESTADOS_PROSPECTO = [['nuevo', 'Nuevo', 'alerta'], ['contactado', 'Contactado'], ['cita_agendada', 'Cita agendada'], ['inscrito', 'Inscrito', 'ok'], ['descartado', 'Descartado']];
