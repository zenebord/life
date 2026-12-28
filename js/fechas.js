// Las fechas de las tareas se guardan como texto local 'AAAA-MM-DDTHH:mm', sin zona horaria:
// "el 10 a las 9" es la hora de pared de quien usa la app, esté donde esté.
// Como el formato tiene ancho fijo, dos fechas se comparan con < y > como texto.

const dos = (n) => String(n).padStart(2, '0');

const MS_POR_DIA = 86_400_000;

export function diasDelMes(anio, mes) {
  // El día 0 del mes siguiente es el último día de este mes (mes va de 1 a 12).
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

export function aTexto({ anio, mes, dia, hora = 0, minuto = 0 }) {
  return `${String(anio).padStart(4, '0')}-${dos(mes)}-${dos(dia)}T${dos(hora)}:${dos(minuto)}`;
}

// Devuelve las partes de una fecha local, o null si el texto no es una fecha real
// (formato incorrecto, 31 de febrero, hora 25, etc.).
export function partes(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texto ?? '');
  if (!m) return null;
  const [anio, mes, dia, hora, minuto] = m.slice(1).map(Number);
  if (mes < 1 || mes > 12 || dia < 1 || dia > diasDelMes(anio, mes)) return null;
  if (hora > 23 || minuto > 59) return null;
  return { anio, mes, dia, hora, minuto };
}

// Fecha y hora locales de un instante, en el formato de texto de la app.
export function ahoraLocal(fecha = new Date()) {
  return aTexto({
    anio: fecha.getFullYear(),
    mes: fecha.getMonth() + 1,
    dia: fecha.getDate(),
    hora: fecha.getHours(),
    minuto: fecha.getMinutes(),
  });
}

// El "ahora" en sus dos formas: `local` para comparar con las fechas de las tareas
// e `instante` (ISO en UTC) para registrar cuándo pasó algo.
export function reloj(fecha = new Date()) {
  return { local: ahoraLocal(fecha), instante: fecha.toISOString() };
}

export const soloFecha = (texto) => texto.slice(0, 10);
export const soloHora = (texto) => texto.slice(11, 16);

// Días transcurridos desde la época para una fecha local. Sirve para restar fechas
// contando días de calendario, sin que el horario de verano corra el resultado.
export function numeroDeDia(texto) {
  const p = partes(texto);
  if (!p) throw new Error(`Fecha inválida: ${texto}`);
  return Math.round(Date.UTC(p.anio, p.mes - 1, p.dia) / MS_POR_DIA);
}

// Día de la semana de una fecha local: 0 es domingo, 6 es sábado.
export function diaDeLaSemana(texto) {
  const p = partes(texto);
  if (!p) throw new Error(`Fecha inválida: ${texto}`);
  return new Date(Date.UTC(p.anio, p.mes - 1, p.dia)).getUTCDay();
}

// Suma (o resta) minutos a una fecha local, cruzando de día, de mes y de año. Es cuenta de
// reloj de pared: "un día antes de las 13:30" son las 13:30 del día anterior.
export function sumarMinutos(texto, minutos) {
  const p = partes(texto);
  if (!p) throw new Error(`Fecha inválida: ${texto}`);
  const d = new Date(Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto + minutos));
  return aTexto({
    anio: d.getUTCFullYear(),
    mes: d.getUTCMonth() + 1,
    dia: d.getUTCDate(),
    hora: d.getUTCHours(),
    minuto: d.getUTCMinutes(),
  });
}

// Suma (o resta) días de calendario conservando la hora.
export function sumarDias(texto, dias) {
  const p = partes(texto);
  if (!p) throw new Error(`Fecha inválida: ${texto}`);
  const d = new Date(Date.UTC(p.anio, p.mes - 1, p.dia + dias));
  return aTexto({
    anio: d.getUTCFullYear(),
    mes: d.getUTCMonth() + 1,
    dia: d.getUTCDate(),
    hora: p.hora,
    minuto: p.minuto,
  });
}
