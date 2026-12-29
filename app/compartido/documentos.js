// Documentos que el equipo carga en cada inversión (Kevin, reunión del 22/12/2026). El cliente ve solo los que ya están cargados.
export const DOCUMENTOS_INVERSION = [['contrato_marco', 'Contrato Marco'], ['contrato_complementario', 'Contrato Complementario'], ['orden_compra', 'Orden de Compra'], ['comunicacion_oferta', 'Comunicación de Oferta']];
// Todos se firman con Keynua, juntos o por separado (Legal, 24/12/2026)
export const DOCUMENTOS_FIRMA = ['ficha', 'contrato_marco', 'contrato_complementario', 'orden_compra'];
export const nombreDocumento = (tipo) => (tipo === 'ficha' ? 'Ficha de registro' : DOCUMENTOS_INVERSION.find(([k]) => k === tipo)?.[1] || '');

const MB = 1024 * 1024;
export const MAXIMO_ENVIO = 4.5 * MB; // tope de Keynua entre todos los documentos de un envío
// Keynua no aclara si mide el PDF o su versión en base64, que pesa un tercio más: pasado esto, el equipo recibe un aviso
export const PESO_SEGURO = 3.3 * MB;
export const DIAS_PARA_FIRMAR = 7;
export const ESTADOS_ENVIO = {
  sin_respuesta: 'Sin respuesta de Keynua', en_firma: 'En firma', firmado: 'Firmado', vencido: 'Venció sin firmar', anulado: 'Anulado', rechazado: 'No aceptado por Keynua',
};
