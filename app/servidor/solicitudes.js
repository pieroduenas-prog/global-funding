// Solicitudes de derechos sobre datos personales, con su fecha límite de respuesta.
import { randomBytes } from 'node:crypto';
import { nombreDerecho, plazoDerecho } from '../compartido/derechos.js';
import { Falla } from './errores.js';

const DIA = 86_400_000;

export function crearSolicitudes({ bd, cripto, correo, bitacora }) {
  return {
    registrar({ tipo, nombre, tipo_documento, numero_documento, email, detalle }, { user_id = null, ip }) {
      const dias = plazoDerecho(tipo);
      if (!dias) throw new Falla(400, 'Elige el derecho que quieres ejercer.', { campo: 'tipo' });
      const ahora = new Date();
      const vence = new Date(ahora.getTime() + dias * DIA).toISOString();
      const codigo = `DP-${ahora.getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`;
      bd.correr('INSERT INTO solicitudes (codigo, user_id, vence, datos, created_at) VALUES (?,?,?,?,?)', codigo, user_id, vence,
        cripto.cifrar({ tipo, nombre, tipo_documento, numero_documento, email, detalle, ip }, `solicitudes:${codigo}`), ahora.toISOString());
      bitacora.anotar({ actor: user_id, accion: 'derecho_solicitado', objeto: codigo, detalle: tipo, ip });
      correo(email, `Recibimos tu solicitud ${codigo} - Global Funding`,
        `Registramos tu solicitud de ${nombreDerecho(tipo).toLowerCase()} con el código ${codigo}. Te responderemos a este correo en un máximo de ${dias} días.\n\nSi no atendemos tu solicitud, puedes acudir a la Autoridad Nacional de Protección de Datos Personales.`);
      return { codigo, vence, dias };
    },
    deUsuario: (uid) => bd.todas('SELECT * FROM solicitudes WHERE user_id = ? ORDER BY created_at DESC', uid).map((s) => {
      const { tipo, detalle } = cripto.descifrar(s.datos, `solicitudes:${s.codigo}`);
      return { codigo: s.codigo, estado: s.estado, vence: s.vence, created_at: s.created_at, tipo, detalle };
    }),
  };
}
