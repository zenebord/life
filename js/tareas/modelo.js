import { partes, aTexto, soloFecha, sumarDias } from '../fechas.js?v=9ee4e510';
import { FRECUENCIAS, FRECUENCIA_POR_DEFECTO, siguienteOcurrencia } from './recurrencia.js?v=9ee4e510';
import { prioridadValida, pesoDePrioridad } from './prioridad.js?v=9ee4e510';
import { anticipacionesValidas } from './anticipacion.js?v=9ee4e510';

// Los dos tipos de tarea: la que se hace una sola vez y la que vuelve a aparecer.
export const TIPOS = ['unica', 'repetitiva'];

export const LARGO_MAXIMO_TITULO = 120;
export const LARGO_MAXIMO_DETALLE = 500;

// Revisa lo que llega del formulario. Devuelve los datos ya limpios y, por cada campo
// con problemas, un mensaje para mostrar. Si `errores` viene vacío, se puede guardar.
export function normalizar(entrada) {
  const errores = {};

  const titulo = String(entrada.titulo ?? '').trim().slice(0, LARGO_MAXIMO_TITULO);
  if (!titulo) errores.titulo = 'Falta escribir qué hay que hacer.';

  // Opcional: lo que acompaña al título sin cargarlo (dónde es, qué número, qué llevar).
  const detalle = String(entrada.detalle ?? '').trim().slice(0, LARGO_MAXIMO_DETALLE);

  const tipo = TIPOS.includes(entrada.tipo) ? entrada.tipo : 'unica';

  const vence = `${entrada.fecha ?? ''}T${entrada.hora ?? ''}`;
  const p = partes(vence);
  if (!p || p.anio < 2000 || p.anio > 2200) errores.fecha = 'Falta una fecha y una hora válidas.';

  let frecuencia = null;
  if (tipo === 'repetitiva') {
    frecuencia = FRECUENCIAS.includes(entrada.frecuencia) ? entrada.frecuencia : FRECUENCIA_POR_DEFECTO;
  }

  const avisos = {
    push: Boolean(entrada.avisos?.push),
    email: Boolean(entrada.avisos?.email),
  };

  // Cuándo salen los avisos: uno o varios momentos. Sin nada elegido, a la hora.
  const anticipaciones = anticipacionesValidas(
    Array.isArray(entrada.anticipaciones) ? entrada.anticipaciones.map(Number) : undefined,
  );

  const prioridad = prioridadValida(entrada.prioridad);

  return { errores, datos: { titulo, detalle, tipo, frecuencia, vence, prioridad, avisos, anticipaciones } };
}

// `datos` es lo que devuelve normalizar(); `reloj` es { local, instante } (ver fechas.js).
export function crearTarea(datos, { id, reloj }) {
  return {
    id,
    ...datos,
    // Fecha de la que parte la serie de una repetitiva (ver recurrencia.js).
    ancla: datos.vence,
    hecha: false,
    hechaEn: null,
    ultimaHecha: null,
    creada: reloj.instante,
    modificada: reloj.instante,
  };
}

export function editarTarea(tarea, datos, { reloj }) {
  // Si cambia la fecha, la frecuencia o el tipo, la serie vuelve a empezar desde la fecha nueva.
  const cambiaLaSerie =
    datos.vence !== tarea.vence || datos.frecuencia !== tarea.frecuencia || datos.tipo !== tarea.tipo;
  // Una repetitiva nunca queda "hecha": al completarla pasa a su próxima fecha.
  const sigueHecha = datos.tipo === 'unica' && tarea.hecha;

  return {
    ...tarea,
    ...datos,
    ancla: cambiaLaSerie ? datos.vence : tarea.ancla,
    hecha: sigueHecha,
    hechaEn: sigueHecha ? tarea.hechaEn : null,
    modificada: reloj.instante,
  };
}

// Marca una tarea como hecha. La de una sola vez queda cerrada; la repetitiva pasa a su
// próxima fecha. Si se completa antes de tiempo, la próxima es la que sigue a la fecha
// que tenía; si se completa tarde, es la primera que todavía no pasó.
export function completar(tarea, { reloj }) {
  if (tarea.tipo === 'repetitiva') {
    const desde = tarea.vence > reloj.local ? tarea.vence : reloj.local;
    return {
      ...tarea,
      vence: siguienteOcurrencia(tarea.ancla, tarea.frecuencia, desde),
      ultimaHecha: reloj.instante,
      modificada: reloj.instante,
    };
  }
  return { ...tarea, hecha: true, hechaEn: reloj.instante, modificada: reloj.instante };
}

export function reabrir(tarea, { reloj }) {
  return { ...tarea, hecha: false, hechaEn: null, modificada: reloj.instante };
}

// Una tarea eliminada no desaparece enseguida: queda una "lápida" con su id, para que el
// borrado llegue a los demás dispositivos en vez de que la tarea vuelva a aparecer.
export function borrarTarea(tarea, { reloj }) {
  return { id: tarea.id, borrada: true, modificada: reloj.instante };
}

export function estaAtrasada(tarea, ahora) {
  return !tarea.borrada && !tarea.hecha && tarea.vence < ahora;
}

// El orden en que se muestran las tareas pendientes: primero las de prioridad más alta y,
// entre dos de la misma prioridad, la que vence antes.
export function compararTareas(a, b) {
  return (
    pesoDePrioridad(a) - pesoDePrioridad(b) ||
    a.vence.localeCompare(b.vence) ||
    a.titulo.localeCompare(b.titulo, 'es')
  );
}

// Reparte las tareas en los bloques de la pantalla. `ahora` es fecha local en texto.
export function agrupar(tareas, ahora) {
  const hoy = soloFecha(ahora);
  const grupos = { vencidas: [], hoy: [], proximas: [], hechas: [] };

  for (const tarea of tareas) {
    if (tarea.borrada) continue;
    const dia = soloFecha(tarea.vence);
    if (tarea.hecha) grupos.hechas.push(tarea);
    else if (dia < hoy) grupos.vencidas.push(tarea);
    else if (dia === hoy) grupos.hoy.push(tarea);
    else grupos.proximas.push(tarea);
  }

  grupos.vencidas.sort(compararTareas);
  grupos.hoy.sort(compararTareas);
  grupos.proximas.sort(compararTareas);
  // Las hechas, de la más reciente a la más vieja.
  grupos.hechas.sort((a, b) => String(b.hechaEn).localeCompare(String(a.hechaEn)));

  return grupos;
}

// Fecha y hora que propone el formulario para una tarea nueva: la próxima hora en punto,
// o mañana a las 9 si ya no queda otra hora en el día. Así una tarea recién cargada no
// nace atrasada.
export function sugerirVence(ahora) {
  const p = partes(ahora);
  if (!p) throw new Error(`Fecha inválida: ${ahora}`);
  if (p.hora >= 23) return sumarDias(aTexto({ ...p, hora: 9, minuto: 0 }), 1);
  return aTexto({ ...p, hora: p.hora + 1, minuto: 0 });
}
