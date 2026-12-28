import { partes, soloHora, numeroDeDia, diaDeLaSemana } from '../fechas.js?v=9ee4e510';
import { NOMBRE_DE_ANTICIPACION, anticipacionesValidas, momentosDeAviso } from './anticipacion.js?v=9ee4e510';

// Textos que ve quien usa la app. Los nombres de días y meses van escritos a mano (y no
// con Intl) para que salgan iguales en cualquier navegador y se puedan probar.

const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_EN_PLURAL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export const NOMBRE_DE_FRECUENCIA = {
  diaria: 'Cada día',
  semanal: 'Cada semana',
  mensual: 'Cada mes',
  anual: 'Cada año',
};

export const NOMBRE_DE_PRIORIDAD = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

export const NOMBRE_DE_TIPO = {
  unica: 'Una sola vez',
  repetitiva: 'Repetitiva',
};

// "Hoy 09:00", "Mañana 17:30", "Ayer 08:00" o "vie 11 dic, 09:00".
// Si la fecha es de otro año, lo agrega: "lun 11 ene 2027, 09:00".
export function describirCuando(fecha, ahora) {
  const hora = soloHora(fecha);
  const diferencia = numeroDeDia(fecha) - numeroDeDia(ahora);
  if (diferencia === 0) return `Hoy ${hora}`;
  if (diferencia === 1) return `Mañana ${hora}`;
  if (diferencia === -1) return `Ayer ${hora}`;

  const p = partes(fecha);
  const anio = p.anio === partes(ahora).anio ? '' : ` ${p.anio}`;
  return `${DIAS_CORTOS[diaDeLaSemana(fecha)]} ${p.dia} ${MESES_CORTOS[p.mes - 1]}${anio}, ${hora}`;
}

// "18 dic", o "18 dic 2027" si no es de este año.
export function diaCorto(fecha, ahora) {
  const p = partes(fecha);
  const anio = p.anio === partes(ahora).anio ? '' : ` ${p.anio}`;
  return `${p.dia} ${MESES_CORTOS[p.mes - 1]}${anio}`;
}

// Lo que va en la pastilla de la derecha de cada tarea pendiente: la hora si es de hoy
// ("14:00"), "Mañana", o el día ("18 dic").
export function pastillaDeFecha(fecha, ahora) {
  const diferencia = numeroDeDia(fecha) - numeroDeDia(ahora);
  if (diferencia === 0) return { texto: soloHora(fecha), esHoy: true };
  if (diferencia === 1) return { texto: 'Mañana', esHoy: false };
  return { texto: diaCorto(fecha, ahora), esHoy: false };
}

// Igual que describirCuando, pero para usar en medio de una frase: "hoy 09:00".
export function describirCuandoEnFrase(fecha, ahora) {
  const texto = describirCuando(fecha, ahora);
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

// Explica en una línea cuándo vuelve a tocar una tarea repetitiva.
export function describirRepeticion(fecha, frecuencia) {
  const p = partes(fecha);
  if (!p) return '';
  const hora = soloHora(fecha);

  if (frecuencia === 'diaria') return `Todos los días a las ${hora}.`;
  if (frecuencia === 'semanal') return `Todos los ${DIAS_EN_PLURAL[diaDeLaSemana(fecha)]} a las ${hora}.`;
  if (frecuencia === 'mensual') {
    const base = `El día ${p.dia} de cada mes a las ${hora}.`;
    return p.dia > 28 ? `${base} En los meses más cortos, el último día.` : base;
  }
  if (frecuencia === 'anual') return `Cada ${p.dia} de ${MESES[p.mes - 1]} a las ${hora}.`;
  return '';
}

// "uno", "uno y dos", "uno, dos y tres".
const enLista = (palabras) =>
  palabras.length <= 1 ? palabras.join('') : `${palabras.slice(0, -1).join(', ')} y ${palabras.at(-1)}`;

// Sólo el aviso de siempre: a la hora de la tarea.
const soloALaHora = (elegidas) => elegidas.length === 1 && elegidas[0] === 0;

// "Push", "Email", "Push y email" o "Sin aviso". Si hay avisos antes de la hora de la tarea,
// los nombra del primero que sale al último: "Push, 1 día antes y a la hora".
export function describirAvisos(avisos, anticipaciones) {
  const canales = avisos?.push && avisos?.email ? 'Push y email' : avisos?.push ? 'Push' : avisos?.email ? 'Email' : '';
  if (!canales) return 'Sin aviso';
  const elegidas = anticipacionesValidas(anticipaciones);
  if (soloALaHora(elegidas)) return canales;
  const cuando = [...elegidas].sort((a, b) => b - a).map((a) => NOMBRE_DE_ANTICIPACION[a].toLowerCase());
  return `${canales}, ${enLista(cuando)}`;
}

// Una línea para el formulario que dice cuándo van a llegar los avisos, cuando no es obvio:
// si alguno sale antes de la hora de la tarea, o si ya no puede salir como se pidió. Para el
// caso de siempre (avisar a la hora de una tarea que todavía no venció) no dice nada.
export function explicarAviso(vence, anticipaciones, ahora) {
  if (!partes(vence)) return '';
  if (vence <= ahora) return 'Esa fecha y hora ya pasaron: no va a salir ningún aviso.';
  const elegidas = anticipacionesValidas(anticipaciones);
  if (soloALaHora(elegidas)) return '';

  const momentos = momentosDeAviso(vence, elegidas);
  const aTiempo = momentos.filter((momento) => momento > ahora);
  if (aTiempo.length === 0) return 'Para avisar con esa anticipación ya es tarde: el aviso sale a la hora de la tarea.';

  const cuando = aTiempo.map((momento) => describirCuandoEnFrase(momento, ahora));
  const frase = aTiempo.length === 1 ? `El aviso sale ${cuando[0]}.` : `Salen ${aTiempo.length} avisos: ${cuando.join(' · ')}.`;
  const tarde = momentos.length - aTiempo.length;
  if (tarde === 0) return frase;
  return `${frase} ${tarde === 1 ? 'Para el de antes ya es tarde.' : 'Para los de antes ya es tarde.'}`;
}

// "Viernes 11 de diciembre", para la cabecera.
export function describirHoy(ahora) {
  const p = partes(ahora);
  const dia = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][diaDeLaSemana(ahora)];
  return `${dia} ${p.dia} de ${MESES[p.mes - 1]}`;
}

// Lo mismo para un día cualquiera ('AAAA-MM-DD'), con el año si no es el actual:
// "Viernes 15 de enero de 2027".
export function describirDia(fecha, ahora) {
  const texto = describirHoy(`${fecha}T00:00`);
  const anio = Number(fecha.slice(0, 4));
  return anio === partes(ahora).anio ? texto : `${texto} de ${anio}`;
}

// "Diciembre 2026", para el título del calendario.
export function nombreDelMes({ anio, mes }) {
  const nombre = MESES[mes - 1];
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`;
}

// "Dic", para el pie de cada columna del gráfico.
export const mesCorto = (mes) => `${MESES_CORTOS[mes - 1].charAt(0).toUpperCase()}${MESES_CORTOS[mes - 1].slice(1)}`;

// Los días de la semana en el orden del calendario, que empieza en lunes.
export const DIAS_DEL_CALENDARIO = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
