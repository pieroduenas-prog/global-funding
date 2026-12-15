import arteRegistro from './assets/arte-registro.svg?raw';
import arteCrecimiento from './assets/arte-crecimiento.svg?raw';
export const ARTE = { registro: arteRegistro, crecimiento: arteCrecimiento };
import fotoLima from './assets/fotos/lima.webp';
import fotoSala from './assets/fotos/sala.webp';
import fotoOficina from './assets/fotos/oficina.webp';
export const FOTOS = { lima: fotoLima, sala: fotoSala, oficina: fotoOficina };
// Ilustraciones propias de Global Funding para las pantallas de introducción (SVG en línea, colores de marca).
const A = '#0F2D48';   // azul acero profundo
const B = '#34658E';   // azul acero
const C = '#C5CDD6';   // gris claro
const F = '#E6EEF6';   // fondo
const G = '#4D4B4B';   // gris carbón
const W = '#FFFFFF';

const marco = (contenido) => `<svg viewBox="0 0 400 320" xmlns="http://www.w3.org/2000/svg" role="img">
  <defs>
    <linearGradient id="gfg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${A}"/><stop offset="1" stop-color="${B}"/></linearGradient>
  </defs>
  <rect x="10" y="20" width="380" height="280" rx="28" fill="${F}"/>
  <path d="M330 40 l26 15 v30 l-26 15 l-26 -15 v-30z" fill="none" stroke="${C}" stroke-width="3"/>
  <path d="M52 238 l16 9 v18 l-16 9 l-16 -9 v-18z" fill="${C}" opacity=".7"/>
  ${contenido}
</svg>`;

export const ILUSTRACIONES = {
  // Documento de identidad con escudo de seguridad
  perfil: marco(`
    <ellipse cx="200" cy="270" rx="130" ry="14" fill="${C}" opacity=".6"/>
    <rect x="88" y="92" width="200" height="132" rx="14" fill="${W}" stroke="${C}" stroke-width="2"/>
    <rect x="88" y="92" width="200" height="30" rx="14" fill="url(#gfg)"/>
    <rect x="88" y="108" width="200" height="14" fill="url(#gfg)"/>
    <circle cx="132" cy="166" r="24" fill="${F}"/>
    <circle cx="132" cy="159" r="9" fill="${B}"/>
    <path d="M114 184 q18 -20 36 0" fill="${B}"/>
    <rect x="170" y="146" width="92" height="9" rx="4.5" fill="${A}"/>
    <rect x="170" y="164" width="72" height="7" rx="3.5" fill="${C}"/>
    <rect x="170" y="180" width="82" height="7" rx="3.5" fill="${C}"/>
    <rect x="110" y="204" width="152" height="6" rx="3" fill="${F}"/>
    <path d="M296 150 l40 14 v30 c0 26 -18 42 -40 52 c-22 -10 -40 -26 -40 -52 v-30z" fill="url(#gfg)"/>
    <path d="M280 196 l12 12 l24 -26" fill="none" stroke="${W}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),

  // Pin de ubicación con casa
  casa: marco(`
    <ellipse cx="200" cy="262" rx="150" ry="26" fill="${C}" opacity=".55"/>
    <ellipse cx="200" cy="262" rx="70" ry="11" fill="${B}" opacity=".25"/>
    <path d="M90 248 q40 -22 80 -6" fill="none" stroke="${B}" stroke-width="3" stroke-dasharray="7 7" opacity=".7"/>
    <path d="M200 256 c-50 -56 -76 -92 -76 -126 a76 76 0 0 1 152 0 c0 34 -26 70 -76 126z" fill="url(#gfg)"/>
    <circle cx="200" cy="130" r="50" fill="${W}"/>
    <path d="M172 134 l28 -24 l28 24 v28 h-56z" fill="${F}" stroke="${A}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M166 138 l34 -30 l34 30" fill="none" stroke="${A}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="192" y="140" width="16" height="22" rx="2" fill="${B}"/>
    <rect x="96" y="220" width="10" height="28" rx="5" fill="${B}"/>
    <circle cx="101" cy="214" r="16" fill="${B}" opacity=".85"/>
    <rect x="300" y="226" width="8" height="22" rx="4" fill="${A}"/>
    <circle cx="304" cy="220" r="12" fill="${A}" opacity=".8"/>`),

  // Gráfico de barras ascendente con monedas
  metas: marco(`
    <line x1="60" y1="258" x2="340" y2="258" stroke="${C}" stroke-width="3"/>
    <rect x="80" y="200" width="34" height="58" rx="6" fill="${C}"/>
    <rect x="130" y="172" width="34" height="86" rx="6" fill="${B}" opacity=".55"/>
    <rect x="180" y="140" width="34" height="118" rx="6" fill="${B}" opacity=".8"/>
    <rect x="230" y="104" width="34" height="154" rx="6" fill="url(#gfg)"/>
    <path d="M86 176 L144 146 L194 120 L262 72" fill="none" stroke="${A}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M246 66 l20 3 l-5 19" fill="none" stroke="${A}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <g>
      <ellipse cx="310" cy="250" rx="26" ry="9" fill="${A}"/>
      <rect x="284" y="226" width="52" height="24" fill="${B}"/>
      <ellipse cx="310" cy="238" rx="26" ry="9" fill="${A}"/>
      <rect x="284" y="214" width="52" height="24" fill="${B}"/>
      <ellipse cx="310" cy="214" rx="26" ry="9" fill="${C}"/>
      <text x="310" y="219" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="14" fill="${A}">S/</text>
    </g>`),

  // Billetera / portafolio con hexágonos de marca
  inversion: marco(`
    <ellipse cx="200" cy="268" rx="130" ry="14" fill="${C}" opacity=".6"/>
    <rect x="92" y="120" width="216" height="140" rx="18" fill="url(#gfg)"/>
    <rect x="92" y="120" width="216" height="36" rx="18" fill="${A}"/>
    <rect x="250" y="172" width="70" height="46" rx="12" fill="${F}"/>
    <circle cx="272" cy="195" r="8" fill="${B}"/>
    <path d="M150 84 l24 14 v28 l-24 14 l-24 -14 v-28z" fill="${W}" stroke="${B}" stroke-width="4"/>
    <path d="M200 60 l30 17 v34 l-30 17 l-30 -17 v-34z" fill="${W}" stroke="${A}" stroke-width="4"/>
    <path d="M250 84 l24 14 v28 l-24 14 l-24 -14 v-28z" fill="${W}" stroke="${B}" stroke-width="4"/>
    <text x="200" y="102" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="22" fill="${A}">%</text>
    <rect x="112" y="226" width="90" height="8" rx="4" fill="${W}" opacity=".5"/>`),

  // Documento con firma y pluma
  firma: marco(`
    <ellipse cx="200" cy="272" rx="120" ry="12" fill="${C}" opacity=".6"/>
    <rect x="120" y="58" width="160" height="206" rx="14" fill="${W}" stroke="${C}" stroke-width="2"/>
    <rect x="142" y="84" width="80" height="10" rx="5" fill="${A}"/>
    <rect x="142" y="106" width="116" height="7" rx="3.5" fill="${C}"/>
    <rect x="142" y="122" width="104" height="7" rx="3.5" fill="${C}"/>
    <rect x="142" y="138" width="116" height="7" rx="3.5" fill="${C}"/>
    <rect x="142" y="154" width="84" height="7" rx="3.5" fill="${C}"/>
    <path d="M146 214 c14 -22 22 6 34 -8 s14 -16 22 2 s14 4 24 -6" fill="none" stroke="${B}" stroke-width="4" stroke-linecap="round"/>
    <line x1="142" y1="228" x2="258" y2="228" stroke="${G}" stroke-width="2"/>
    <g transform="rotate(38 300 170)">
      <rect x="288" y="90" width="24" height="120" rx="8" fill="url(#gfg)"/>
      <path d="M288 210 h24 l-12 28z" fill="${A}"/>
      <rect x="288" y="104" width="24" height="10" fill="${C}"/>
    </g>
    <circle cx="300" cy="80" r="22" fill="${B}"/>
    <path d="M290 80 l7 7 l14 -15" fill="none" stroke="${W}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
};

export const ICONOS = {
  guardar: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${B}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>`,
  documento: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${B}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.8-1.8 5.6-1.8 6.4 0M14 10h4M14 13.5h3"/></svg>`,
};
