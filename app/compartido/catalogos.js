// Catálogos usados por el formulario y el PDF.

const ISO_PAISES =
  'AF AX AL DE AD AO AI AQ AG SA DZ AR AM AW AU AT AZ BS BD BB BH BE BZ BJ BM BY BO BQ BA BW BR BN BG BF BI BT CV KH CM CA QA TD CL CN CY CO KM CG CD KP KR CI CR HR CU CW DK DM EC EG SV AE ER SK SI ES US EE SZ ET PH FI FJ FR GA GM GE GH GI GD GR GL GP GU GT GF GG GN GQ GW GY HT HN HK HU IN ID IQ IR IE BV IM CX NF IS KY CC CK FO GS HM FK MP MH UM PN SB TC VG VI IL IT JM JP JE JO KZ KE KG KI XK KW LA LS LV LB LR LY LI LT LU MO MK MG MY MW MV ML MT MA MQ MU MR YT MX FM MD MC MN ME MS MZ MM NA NR NP NI NE NG NU NO NC NZ OM NL PK PW PS PA PG PY PE PF PL PT PR GB CF CZ DO RE RW RO RU EH WS AS BL KN SM MF PM VC SH LC ST SN RS SC SL SG SX SY SO LK ZA SD SS SE CH SR SJ TH TW TZ TJ IO TF TL TG TK TO TT TN TM TR TV UA UG UY UZ VU VA VE VN WF YE DJ ZM ZW'.split(' ');

let nombresPais;
try {
  nombresPais = new Intl.DisplayNames(['es'], { type: 'region' });
} catch {
  nombresPais = { of: (c) => c };
}

export const PAISES = ISO_PAISES.map((c) => ({ value: c, label: nombresPais.of(c) || c }))
  .sort((a, b) => (a.value === 'PE' ? -1 : b.value === 'PE' ? 1 : a.label.localeCompare(b.label, 'es')));

export const DEPARTAMENTOS_PE = [
  'Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Callao', 'Cusco',
  'Huancavelica', 'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto',
  'Madre de Dios', 'Moquegua', 'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes', 'Ucayali',
].map((d) => ({ value: d, label: d }));

export const TIPOS_DOC = [
  { value: 'DNI', label: 'DNI' },
  { value: 'CE', label: 'Carné de extranjería' },
  { value: 'PAS', label: 'Pasaporte' },
  { value: 'PTP', label: 'PTP / CPP' },
  { value: 'OTRO', label: 'Otro' },
];

export const SI_NO = [
  { value: 'si', label: 'Sí' },
  { value: 'no', label: 'No' },
];

export const BANCOS = [
  'BCP - Banco de Crédito del Perú', 'BBVA Perú', 'Interbank', 'Scotiabank Perú', 'BanBif',
  'Banco Pichincha', 'Banco de la Nación', 'Banco GNB', 'Banco Falabella', 'Banco Ripley',
  'Banco Santander Perú', 'Mibanco', 'Alfin Banco', 'Citibank del Perú', 'ICBC Perú',
  'Caja Arequipa', 'Caja Huancayo', 'Caja Piura', 'Caja Cusco', 'Caja Trujillo', 'Caja Sullana',
  'Caja Ica', 'Caja Metropolitana de Lima', 'Otro (banco del exterior u otro)',
].map((b) => ({ value: b, label: b }));

// Las cuotas del fondo están solo en soles (observación legal 1, dic. 2026)
export const MONEDA_FONDO = [{ value: 'PEN', label: 'Soles (S/)' }];

export const MONEDAS = [
  { value: 'PEN', label: 'Soles (S/)' },
  { value: 'USD', label: 'Dólares (US$)' },
];

export function etiqueta(opciones, valor) {
  if (valor == null || valor === '') return '';
  const o = (opciones || []).find((x) => x.value === valor);
  return o ? o.label : String(valor);
}

// Gentilicios (forma masculina) por código ISO. Se guardan los códigos de país (necesarios para UBO/CRS)
// y se muestra el gentilicio. Países no listados: "Nacional de <país>".
const GENTILICIOS = {
  PE: 'Peruano', AR: 'Argentino', BO: 'Boliviano', BR: 'Brasileño', CL: 'Chileno', CO: 'Colombiano', EC: 'Ecuatoriano',
  PY: 'Paraguayo', UY: 'Uruguayo', VE: 'Venezolano', MX: 'Mexicano', CR: 'Costarricense', PA: 'Panameño', SV: 'Salvadoreño',
  GT: 'Guatemalteco', HN: 'Hondureño', NI: 'Nicaragüense', CU: 'Cubano', DO: 'Dominicano', PR: 'Puertorriqueño', HT: 'Haitiano',
  JM: 'Jamaiquino', BZ: 'Beliceño', GY: 'Guyanés', SR: 'Surinamés', TT: 'Trinitense', BS: 'Bahameño', BB: 'Barbadense',
  US: 'Estadounidense', CA: 'Canadiense', ES: 'Español', PT: 'Portugués', FR: 'Francés', IT: 'Italiano', DE: 'Alemán',
  GB: 'Británico', IE: 'Irlandés', NL: 'Neerlandés', BE: 'Belga', LU: 'Luxemburgués', CH: 'Suizo', AT: 'Austriaco',
  SE: 'Sueco', NO: 'Noruego', DK: 'Danés', FI: 'Finlandés', IS: 'Islandés', PL: 'Polaco', CZ: 'Checo', SK: 'Eslovaco',
  HU: 'Húngaro', RO: 'Rumano', BG: 'Búlgaro', GR: 'Griego', HR: 'Croata', SI: 'Esloveno', RS: 'Serbio', UA: 'Ucraniano',
  RU: 'Ruso', BY: 'Bielorruso', LT: 'Lituano', LV: 'Letón', EE: 'Estonio', MT: 'Maltés', CY: 'Chipriota', MC: 'Monegasco',
  AD: 'Andorrano', TR: 'Turco', IL: 'Israelí', PS: 'Palestino', LB: 'Libanés', SY: 'Sirio', JO: 'Jordano', SA: 'Saudí',
  AE: 'Emiratí', QA: 'Catarí', KW: 'Kuwaití', IR: 'Iraní', IQ: 'Iraquí', EG: 'Egipcio', MA: 'Marroquí', DZ: 'Argelino',
  TN: 'Tunecino', ZA: 'Sudafricano', NG: 'Nigeriano', KE: 'Keniano', GH: 'Ghanés', AO: 'Angoleño', IN: 'Indio',
  PK: 'Pakistaní', BD: 'Bangladesí', LK: 'Ceilanés', NP: 'Nepalí', CN: 'Chino', HK: 'Hongkonés', TW: 'Taiwanés',
  JP: 'Japonés', KR: 'Surcoreano', KP: 'Norcoreano', PH: 'Filipino', VN: 'Vietnamita', TH: 'Tailandés', MY: 'Malasio',
  SG: 'Singapurense', ID: 'Indonesio', AU: 'Australiano', NZ: 'Neozelandés',
};
const femenino = (m) => m.replace(/o$/, 'a').replace(/ol$/, 'ola').replace(/és$/, 'esa').replace(/án$/, 'ana').replace(/ín$/, 'ina').replace(/ón$/, 'ona');
export function gentilicio(codigo, { fem = false } = {}) {
  if (!codigo) return '';
  const m = GENTILICIOS[codigo];
  if (!m) return `Nacional de ${nombresPais.of(codigo) || codigo}`;
  return fem ? femenino(m) : m;
}
export const NACIONALIDADES = PAISES.map((p) => ({ value: p.value, label: gentilicio(p.value, { fem: true }) })) // "nacionalidad peruana"
  .sort((a, b) => (a.value === 'PE' ? -1 : b.value === 'PE' ? 1 : a.label.localeCompare(b.label, 'es')));

// Ubigeo (INEI): provincias y distritos por departamento.
import UBIGEO from './ubigeo.json' with { type: 'json' };
const claveDep = (dep) => String(dep || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const opcion = (v) => ({ value: v, label: v });
export function provinciasDe(dep) {
  return Object.keys(UBIGEO[claveDep(dep)] || {}).sort((a, b) => a.localeCompare(b, 'es')).map(opcion);
}
export function distritosDe(dep, prov) {
  return ((UBIGEO[claveDep(dep)] || {})[prov] || []).map(opcion);
}
