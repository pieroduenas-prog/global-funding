// En qué situación está cada cupón, según los pagos que registra el equipo. Una fecha vencida nunca se da por pagada sola.
const DIA = 86_400_000;
const sumar = (iso, dias) => new Date(Date.parse(`${iso}T00:00:00Z`) + dias * DIA).toISOString().slice(0, 10);
export const hoyLima = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

const FERIADOS = ['01-01', '05-01', '06-07', '06-29', '07-23', '07-28', '07-29', '08-06', '08-30', '10-08', '11-01', '12-08', '12-09', '12-25'];
function domingoDePascua(y) {
  const a = y % 19; const b = Math.floor(y / 100); const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}
function esHabil(iso) {
  if ([0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay()) || FERIADOS.includes(iso.slice(5))) return false;
  const pascua = domingoDePascua(Number(iso.slice(0, 4)));
  return iso !== sumar(pascua, -3) && iso !== sumar(pascua, -2); // Jueves y Viernes Santo
}
/** Último día para pagar a tiempo: si la fecha cae en fin de semana o feriado del Perú, el siguiente día hábil. */
export function limiteDePago(fecha) { let f = fecha; while (!esHabil(f)) f = sumar(f, 1); return f; }

export const SITUACIONES = { pagado: 'Pagado', pagado_tarde: 'Pagado con atraso', atrasado: 'Atrasado', en_plazo: 'En plazo', hoy: 'Vence hoy', proximo: 'Próximo', pendiente: 'Pendiente' };

/** Agrega a cada cupón su situación. `pagos` es { número de cupón: fecha en que se pagó }. */
export function situarCupones(cronograma, { estado, pagos = {}, hoy }) {
  let hayProximo = false;
  const filas = cronograma.filas.map((x) => {
    const limite = limiteDePago(x.fecha); const pagado = pagos[x.n];
    if (pagado) return { ...x, pagado, situacion: pagado <= limite ? 'pagado' : 'pagado_tarde' };
    if (estado === 'pagada') return { ...x, situacion: 'pagado' };
    if (hoy > limite) return { ...x, situacion: 'atrasado', dias: Math.round((Date.parse(hoy) - Date.parse(limite)) / DIA) };
    if (hoy === x.fecha) return { ...x, situacion: 'hoy' };
    if (hoy > x.fecha) return { ...x, situacion: 'en_plazo', limite };
    const situacion = hayProximo ? 'pendiente' : 'proximo'; hayProximo = true;
    return { ...x, situacion };
  });
  const cuantos = (...s) => filas.filter((x) => s.includes(x.situacion)).length;
  return { ...cronograma, filas, pagados: cuantos('pagado', 'pagado_tarde'), atrasados: cuantos('atrasado') };
}

/** Lo que ve el inversionista (Kevin, 28/12/2026): Pagado, un solo Próximo y los demás Pendiente. El atraso es información del equipo. */
export function vistaCliente({ atrasados, ...cronograma }) {
  let hayProximo = false;
  const filas = cronograma.filas.map(({ dias, limite, ...cupon }) => {
    const x = { ...cupon, fecha: limiteDePago(cupon.fecha) }; // el día hábil en que se paga (maqueta de Kevin, 29/12/2026)
    if (['pagado', 'pagado_tarde'].includes(x.situacion)) return { ...x, situacion: 'pagado' };
    const situacion = hayProximo ? 'pendiente' : 'proximo'; hayProximo = true;
    return { ...x, situacion };
  });
  // Lo cobrado y lo que falta siempre suman el total del cronograma
  const centimos = (v) => Math.round(v * 100) / 100;
  const cobrado = cronograma.pagados === filas.length ? cronograma.interesNeto : centimos(cronograma.cuponNeto * cronograma.pagados);
  return { ...cronograma, filas, cobrado, porCobrar: centimos(cronograma.interesNeto - cobrado) };
}
