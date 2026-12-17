// Exporta las fichas a los formatos de los reportes CRS y UBO (mismas columnas que las plantillas de Excel).
import { etiqueta, PAISES, TIPOS_DOC } from './catalogos.js';
import { ESTADO_CIVIL, nombreCompleto, tieneOtraResidencia } from './schema.js';

const pais = (c) => etiqueta(PAISES, c);
const doc = (t, otro) => (t === 'OTRO' ? otro || 'Otro' : etiqueta(TIPOS_DOC, t));
const fecha = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const siNo = (v) => (v === 'si' ? 'Sí' : v === 'no' ? 'No' : '');
const REGIMEN = { gananciales: 'Sociedad de gananciales', separacion: 'Separación de patrimonios' };

function direccion(d) {
  return d.pais_residencia === 'PE'
    ? [d.direccion, d.distrito, d.provincia, d.departamento].filter(Boolean).join(', ')
    : [d.direccion_extranjero || d.direccion, d.ciudad_extranjero, d.region_extranjero, d.codigo_postal].filter(Boolean).join(', ');
}

export const COLUMNAS_CRS = ['Partícipe (R)', 'Fecha de nacimiento', 'País natal', 'Ciudad natal', 'Tipo Documento', 'N° Documento',
  'ID / RUC en país natal', 'Banco Descripción', 'Número Cuenta', 'CCI', 'Correo Electrónico', 'Teléfono', 'Direccion Participe',
  'País', 'Departamento', 'Provincia', 'Distrito',
  // Columnas adicionales útiles para CRS (D.S. 256-2018-EF):
  'Residencia fiscal', 'NIT / TIN', 'US Person (FATCA)'];

export function filasCRS(fichas) {
  return fichas.map(({ datos: d }) => {
    const c = (d.cuentas_bancarias || [])[0] || {};
    const res = tieneOtraResidencia(d) ? (d.residencias_fiscales || []) : [];
    const extranjero = d.pais_residencia !== 'PE';
    return [
      nombreCompleto(d), fecha(d.fecha_nacimiento), pais(d.pais_nacimiento), d.ciudad_nacimiento_ext || d.ciudad_nacimiento,
      doc(d.tipo_documento, d.tipo_documento_otro), d.numero_documento,
      d.pais_nacimiento === 'PE' ? d.ruc || d.numero_documento : d.id_tributario_pais_natal,
      c.banco, c.numero_cuenta, c.cci, d.email, d.celular || d.telefono_fijo, direccion(d),
      pais(d.pais_residencia), extranjero ? d.region_extranjero : d.departamento, extranjero ? d.ciudad_extranjero : d.provincia, extranjero ? '' : d.distrito,
      ['Perú', ...res.map((r) => pais(r.pais))].filter((v, i, a) => a.indexOf(v) === i).join(' / '),
      res.map((r) => r.nit || (r.motivo_sin_nit === 'A' ? 'País no emite NIT' : r.motivo_detalle || 'Sin NIT')).join(' / '),
      siNo(d.es_us_person),
    ];
  });
}

export const COLUMNAS_UBO = ['Es residente', 'Tipo de Documento', 'Número de Documento', 'Apellidos y Nombres', 'País de Residencia',
  'Fecha de nacimiento', 'Nacionalidad', 'Domicilio', 'Relación con PPJJ / Ente Jurídico', 'Teléfono', 'Correo Electrónico',
  'Estado Civil', 'Documento Identidad Cónyugue', 'Regimen Patrimonial Conyugue', 'Tipo de Propiedad',
  'Relación Pariente / Cónyugue / Mandatario', 'Tipo Documento Titular', 'Numero Documento Titular', 'Tipo de Control',
  'Descripción del Tipo de Control', 'Componente Ente Jurídico', 'Tipo Valor', 'Número de Valores', '%Participación PJ',
  'Valor Unitario Nominal', 'Tipo de Acciones', 'Fecha Cierta', 'Lugar de Depósito o Custodia',
  'Fecha de presentación del formato o envío de la comunicación'];

export function filasUBO(fichas) {
  const out = [];
  for (const { datos: d } of fichas) {
    const tieneConyuge = ['casado', 'conviviente'].includes(d.estado_civil);
    out.push([
      siNo(d.residente_peru), doc(d.tipo_documento, d.tipo_documento_otro), d.numero_documento, nombreCompleto(d),
      pais(d.pais_residencia), fecha(d.fecha_nacimiento), pais(d.nacionalidad), direccion(d), d.ubo_relacion,
      d.celular || d.telefono_fijo, d.email, etiqueta(ESTADO_CIVIL, d.estado_civil),
      tieneConyuge ? [doc(d.conyuge_tipo_documento), d.conyuge_numero_documento].filter(Boolean).join(' ') : '',
      tieneConyuge ? REGIMEN[d.regimen_patrimonial] || '' : '', d.ubo_tipo_propiedad,
      '', '', '', d.ubo_tipo_control, d.ubo_descripcion_control, d.ubo_componente_ente, d.ubo_tipo_valor,
      d.ubo_numero_valores, d.ubo_porcentaje, d.ubo_valor_nominal, d.ubo_tipo_acciones, fecha(d.ubo_fecha_cierta),
      d.ubo_lugar_custodia, fecha(d.ubo_fecha_presentacion),
    ]);
    const relacionado = (rel, tipo, num, nombre, nac, fnac) => out.push([
      '', doc(tipo), num, nombre, '', fecha(fnac), pais(nac), '', '', '', '', '', '', '', '',
      rel, doc(d.tipo_documento, d.tipo_documento_otro), d.numero_documento, '', '', '', '', '', '', '', '', '', '', '',
    ]);
    if (tieneConyuge) relacionado(d.estado_civil === 'casado' ? 'Cónyuge' : 'Conviviente', d.conyuge_tipo_documento, d.conyuge_numero_documento, d.conyuge_nombre, d.conyuge_nacionalidad, d.conyuge_fecha_nacimiento);
    if (d.tipo_titularidad === 'apoderado') relacionado('Mandatario', d.apoderado_tipo_documento, d.apoderado_numero_documento, d.apoderado_nombre, d.apoderado_nacionalidad, d.apoderado_fecha_nacimiento);
  }
  return out;
}

/** Arma el CSV con ";" y BOM, para que Excel en español lo abra con tildes y columnas correctas. */
export function csv(columnas, filas) {
  const celda = (v) => {
    let s = v == null ? '' : String(v);
    // Celular con código de país: como texto, para que Excel no lo tome por una suma.
    if (/^\+\d[\d -]*$/.test(s)) s = `="${s}"`;
    // Un texto que empieza como fórmula se ejecutaría al abrir el archivo en Excel: se antepone un apóstrofo.
    else if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    // Evita que Excel borre ceros a la izquierda o use notación científica (DNI, CCI, cuentas, RUC).
    else if (/^0\d+$|^\d{8,}$/.test(s)) s = `="${s}"`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${[columnas, ...filas].map((f) => f.map(celda).join(';')).join('\r\n')}`;
}
