// Opciones del formulario "Converse con un asesor", compartidas por la web, el panel interno y el servidor.
// Rangos de monto por moneda, iguales a los de la maqueta.
// [valor, texto del botón, texto para el mensaje de WhatsApp]
export const RANGOS = {
  PEN: [['PEN_MENOS_35K', 'Menos de S/ 35,000', 'menos de S/ 35,000'], ['PEN_35K_100K', 'S/ 35,000 – 100,000', 'entre S/ 35,000 y S/ 100,000'], ['PEN_100K_MAS', 'S/ 100,000 a más', 'S/ 100,000 a más']],
  USD: [['USD_MENOS_10K', 'Menos de US$ 10,000', 'menos de US$ 10,000'], ['USD_10K_30K', 'US$ 10,000 – 30,000', 'entre US$ 10,000 y US$ 30,000'], ['USD_30K_MAS', 'US$ 30,000 a más', 'US$ 30,000 a más']],
};
export const textoRango = (v) => Object.values(RANGOS).flat().find(([k]) => k === v)?.[1] || v || '';
// Embudo comercial. [valor, etapa, avanza cuando…]
export const ESTADOS_PROSPECTO = [
  ['nuevo', 'Lead nuevo', 'Responde'],
  ['contactado', 'Contactado', 'La reunión se realizó'],
  ['en_decision', 'En decisión', 'Confirma monto, moneda y plazo'],
  ['ficha_firma', 'Ficha y firma', 'Firma la ficha y la OC'],
  ['en_validacion', 'En validación', 'Operaciones da luz verde'],
  ['pendiente_deposito', 'Pendiente de depósito', 'Operaciones valida el depósito'],
  ['inversion_activa', 'Inversión activa', 'Venta ganada, pasa a postventa'],
  ['descartado', 'Descartado', ''],
];
export const etapaProspecto = (v) => ESTADOS_PROSPECTO.find(([k]) => k === v)?.[1] || v || '';
/** Desde que firmó es cliente: sus datos ya no se borran al año. */
export const PROSPECTO_CLIENTE = ['en_validacion', 'pendiente_deposito', 'inversion_activa'];
