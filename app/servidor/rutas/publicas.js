// Formularios de la web que llena cualquier visitante: solicitud de asesor y libro de reclamaciones. Solo escriben, nunca leen.
import { randomBytes, randomUUID } from 'node:crypto';
import { VERSION_LEGAL } from '../../compartido/legal.js';
import { validarCelular } from '../../compartido/prefijos.js';
import { RANGOS } from '../../compartido/prospectos.js';
import { Falla } from '../errores.js';
import { correoValido, leerCampos } from '../validacion.js';

const DOCUMENTO = { DNI: /^\d{8}$/, RUC: /^\d{11}$/, CE: /^[A-Za-z0-9]{6,15}$/, PAS: /^[A-Za-z0-9]{6,15}$/, PTP: /^[A-Za-z0-9]{6,15}$/ };
const TELEFONO = /^\+?[\d\s-]{6,20}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function revisarDocumento({ tipo_documento: t, numero_documento: n }, tipos) {
  if (!tipos.includes(t) || !DOCUMENTO[t].test(n)) throw new Falla(400, 'Revisa el número de documento.', { campo: 'numero_documento' });
}

export async function rutasPublicas(app) {
  const { bd, cripto, correo, solicitudes, config } = app.servicios;
  const limitada = { config: { rateLimit: { max: config.limites.publico, timeWindow: 60_000 } } };
  const ahora = () => new Date().toISOString();
  // Campo oculto que una persona no ve. Si llega lleno, es un programa: se le responde como si todo estuviera bien.
  const esRobot = (req) => Boolean(req.body?.sitio_web);

  app.post('/prospectos', limitada, async (req) => {
    if (esRobot(req)) return { ok: true };
    const b = req.body;
    const p = leerCampos(b, { nombre: [true, 120], celular: [true, 20, TELEFONO], tipo_documento: [true, 4], numero_documento: [true, 15], moneda: [true, 3, /^(PEN|USD)$/], monto_rango: [true, 20] });
    revisarDocumento(p, ['DNI', 'CE', 'PAS', 'PTP']);
    if (validarCelular(p.celular)) throw new Falla(400, 'Revise el número de celular.', { campo: 'celular' });
    if (!RANGOS[p.moneda].some(([v]) => v === p.monto_rango)) throw new Falla(400, 'Elige el monto.', { campo: 'monto_rango' });
    if (b.acepta_terminos !== true || b.acepta_declaracion !== true) throw new Falla(400, 'Para continuar, acepte los términos, la política y la declaración.');
    p.email = b.email ? correoValido(b.email) : null;
    const id = randomUUID();
    const consentimiento = { version: VERSION_LEGAL, fecha: ahora(), ip: req.ip };
    bd.correr('INSERT INTO prospectos (id, datos, created_at) VALUES (?,?,?)', id, cripto.cifrar({ ...p, consentimiento }, `prospectos:${id}`), ahora());
    return { ok: true };
  });

  app.post('/solicitudes', limitada, async (req) => {
    if (esRobot(req)) return { codigo: 'DP-0000', vence: ahora(), dias: 0 };
    const p = leerCampos(req.body, { tipo: [true, 20], nombre: [true, 120], tipo_documento: [true, 4], numero_documento: [true, 15], detalle: [true, 3000] });
    revisarDocumento(p, ['DNI', 'CE', 'PAS', 'PTP']);
    return solicitudes.registrar({ ...p, email: correoValido(req.body.email) }, { ip: req.ip });
  });

  app.post('/reclamaciones', limitada, async (req) => {
    const b = req.body;
    const h = leerCampos(b, {
      nombres: [true, 50], apellidos: [true, 50], telefono: [true, 20, TELEFONO], tipo_documento: [true, 4], numero_documento: [true, 15], departamento: [true, 40], provincia: [true, 60],
      distrito: [true, 60], direccion: [true, 200], apoderado: [b?.menor_edad === true, 100], producto: [true, 10, /^(producto|servicio)$/], fecha_hecho: [true, 10, FECHA],
      moneda: [false, 3, /^(PEN|USD)$/], monto: [false, 15, /^\d+(\.\d{1,2})?$/], descripcion: [true, 2000], tipo: [true, 10, /^(queja|reclamo)$/], detalle: [true, 4000], pedido: [true, 4000],
    });
    revisarDocumento(h, ['DNI', 'CE', 'PAS', 'RUC']);
    if (b.conforme !== true || b.acepta_privacidad !== true) throw new Falla(400, 'Para registrar la hoja, marque las casillas de conformidad y de privacidad.');
    h.email = correoValido(b.email);
    h.menor_edad = b.menor_edad === true;
    h.monto = h.monto && Number(h.monto);
    const codigo = `LR-${new Date().getFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
    bd.correr('INSERT INTO reclamaciones (codigo, datos, created_at) VALUES (?,?,?)', codigo, cripto.cifrar({ ...h, ip: req.ip }, `reclamaciones:${codigo}`), ahora());
    correo(h.email, `Recibimos su ${h.tipo} ${codigo} - Global Funding`,
      `Registramos su hoja de reclamación ${codigo}.\n\nDetalle: ${h.detalle}\n\nPedido: ${h.pedido}\n\nLe responderemos a este correo en un plazo no mayor a 15 días hábiles.`);
    return { codigo };
  });
}
