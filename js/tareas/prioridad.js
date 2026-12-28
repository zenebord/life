// La prioridad de una tarea. El orden de esta lista es el orden en que se muestran:
// primero las de prioridad alta.
export const PRIORIDADES = ['alta', 'media', 'baja'];

// Una tarea sin prioridad (las cargadas antes de que existiera) es de prioridad media.
export const PRIORIDAD_POR_DEFECTO = 'media';

export const prioridadValida = (valor) => (PRIORIDADES.includes(valor) ? valor : PRIORIDAD_POR_DEFECTO);

// Número para ordenar: más chico, más arriba.
export const pesoDePrioridad = (tarea) => PRIORIDADES.indexOf(prioridadValida(tarea.prioridad));
