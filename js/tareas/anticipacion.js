// Cuándo salen los avisos de una tarea: a la hora, un rato antes, o las dos cosas. Se puede
// elegir más de un momento, y sale un aviso por cada uno. Lo usan la app (para ofrecer las
// opciones y explicar cuándo llegan los avisos) y el servidor (para saber cuándo mandarlos).

import { sumarMinutos } from '../fechas.js?v=9ee4e510';

// En minutos antes de la hora de la tarea. La primera es la de siempre: avisar a la hora.
export const ANTICIPACIONES = [0, 60, 1440];
export const ANTICIPACION_POR_DEFECTO = 0;

export const NOMBRE_DE_ANTICIPACION = {
  0: 'A la hora',
  60: '1 hora antes',
  1440: '1 día antes',
};

// Deja sólo las anticipaciones conocidas, sin repetir y siempre en el mismo orden. Nunca
// devuelve una lista vacía: sin nada elegido, el aviso sale a la hora.
// `anterior` es el dato de las tareas guardadas cuando se elegía una sola anticipación (el
// campo `anticipacion`); las de antes de que existiera la opción no traen ninguno de los dos.
export function anticipacionesValidas(lista, anterior) {
  if (Array.isArray(lista)) {
    const elegidas = ANTICIPACIONES.filter((a) => lista.includes(a));
    if (elegidas.length > 0) return elegidas;
  }
  return [ANTICIPACIONES.includes(anterior) ? anterior : ANTICIPACION_POR_DEFECTO];
}

// Las anticipaciones de una tarea, esté guardada con la forma de hoy o con la anterior.
export const anticipacionesDe = (tarea) => anticipacionesValidas(tarea?.anticipaciones, tarea?.anticipacion);

// Los momentos (hora local, en texto) en que sale cada aviso de una tarea, del primero al
// último.
export function momentosDeAviso(vence, anticipaciones) {
  return anticipacionesValidas(anticipaciones)
    .map((minutos) => sumarMinutos(vence, -minutos))
    .sort();
}

// El primer aviso elegido que todavía no pasó, o null si no queda ninguno.
export function siguienteAviso(vence, anticipaciones, ahoraLocal) {
  return momentosDeAviso(vence, anticipaciones).find((momento) => momento > ahoraLocal) ?? null;
}

// Cuándo toca el próximo aviso de una tarea recién guardada. Si se pidieron sólo avisos
// adelantados y ya pasaron todos —la tarea se cargó con menos margen que el pedido—, el
// aviso sale a la hora de la tarea: mejor a último momento que nunca. Null si ya venció.
export function proximoAviso(vence, anticipaciones, ahoraLocal) {
  if (vence <= ahoraLocal) return null;
  return siguienteAviso(vence, anticipaciones, ahoraLocal) ?? vence;
}
