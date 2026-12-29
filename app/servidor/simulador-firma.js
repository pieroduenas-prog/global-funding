// Firma simulada de la demostración: recorre el mismo camino que Keynua sin conectarse, sin enviar correos y sin gastar saldo.
import { randomUUID } from 'node:crypto';
import { nombreDocumento } from '../compartido/documentos.js';
import { prepararEnvio } from './keynua.js';

/** PDF de una hoja, solo con texto. Está marcado como PRUEBA para que nadie lo confunda con uno válido. */
export function pdfDePrueba(titulo, lineas = []) {
  const limpio = (t) => String(t).replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&');
  const texto = (t, x, y, tamano, fuente = 'F1') => `BT /${fuente} ${tamano} Tf ${x} ${y} Td (${limpio(t)}) Tj ET`;
  const contenido = [
    '0.88 0.9 0.93 rg', 'q 0.707 0.707 -0.707 0.707 150 210 cm', texto('PRUEBA', 0, 0, 120, 'F2'), 'Q',
    '0.06 0.18 0.28 rg', texto(titulo, 60, 770, 20, 'F2'), texto('Documento de PRUEBA, sin validez legal', 60, 742, 12, 'F2'),
    ...lineas.map((l, i) => texto(l, 60, 706 - i * 20, 11)),
  ].join('\n');
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    ...['Helvetica', 'Helvetica-Bold'].map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`),
  ];
  let pdf = '%PDF-1.4\n';
  const posiciones = objetos.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const indice = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${indice}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

export const simulador = {
  /** Pasa por las mismas revisiones que un envío real. El contrato que no se adjuntó se reemplaza por uno de PRUEBA. */
  async enviar({ ficha, documentos, permisoMigraciones }) {
    prepararEnvio({ ficha, permisoMigraciones, documentos: documentos.map((d) => ({ ...d, base64: d.base64 ?? pdfDePrueba(d.nombre).toString('base64') })) });
    return `simulado-${randomUUID()}`;
  },
  async anular() { /* no hay nada que anular fuera de aquí */ },
  documentoFirmado: (folio, tipos) => pdfDePrueba('Firma simulada', [
    `Folio: ${folio || 'sin folio'}`, `Fecha: ${new Date().toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'short' })}`, '',
    'Documentos del envío:', ...tipos.map((t) => `-  ${nombreDocumento(t)}`), '',
    'No se usó Keynua, no se envió ningún correo y nadie firmó.', 'En un envío real, aquí va el PDF firmado que entrega Keynua.',
  ]),
};
