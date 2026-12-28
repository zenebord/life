// Copia de las tareas en el navegador de este dispositivo (localStorage).
// Cuando el dispositivo está conectado al servicio, la copia que manda es la de la base de
// datos y esta sirve para abrir la app al instante y para seguir usándola sin conexión.
// Sin conectar, es el único lugar donde viven las tareas.

import { limpiarTarea } from './tareas/fusion.js?v=9ee4e510';

export const CLAVE = 'life.tareas.v1';
const CLAVE_DE_RESPALDO = `${CLAVE}.ilegible`;
const CLAVE_DE_APARTADAS = `${CLAVE}.apartadas`;
const MAXIMO_DE_APARTADAS = 200;

const VERSION = 1;
// Para tareas guardadas sin fecha de cambio: cualquier otra versión les gana.
const MUY_VIEJA = '1970-01-01T00:00:00.000Z';

// Una tarea guardada que la app no logra entender no se muestra, pero tampoco se tira: se
// aparta tal cual estaba, para poder rescatarla a mano.
function apartar(deposito, ilegibles) {
  try {
    const previas = JSON.parse(deposito.getItem(CLAVE_DE_APARTADAS) ?? '[]');
    const todas = new Set(Array.isArray(previas) ? previas : []);
    for (const ilegible of ilegibles) todas.add(JSON.stringify(ilegible));
    deposito.setItem(CLAVE_DE_APARTADAS, JSON.stringify([...todas].slice(-MAXIMO_DE_APARTADAS)));
  } catch {
    // Sin lugar para apartarlas: no hay más que hacer.
  }
}

// `deposito` es localStorage o cualquier cosa con getItem/setItem (en las pruebas, uno falso).
export function leerTareas(deposito) {
  let crudo = null;
  try {
    crudo = deposito.getItem(CLAVE);
    if (!crudo) return [];
    const datos = JSON.parse(crudo);
    if (!Array.isArray(datos?.tareas)) throw new Error('Formato desconocido');
    const tareas = [];
    const ilegibles = [];
    for (const guardada of datos.tareas) {
      const esObjeto = guardada !== null && typeof guardada === 'object';
      const tarea = limpiarTarea(esObjeto ? { modificada: MUY_VIEJA, ...guardada } : null);
      if (tarea) tareas.push(tarea);
      else if (guardada !== null && guardada !== undefined) ilegibles.push(guardada);
    }
    if (ilegibles.length > 0) apartar(deposito, ilegibles);
    return tareas;
  } catch {
    // Si lo guardado no se puede leer, se aparta una copia antes de que el próximo
    // guardado lo pise: así queda algo de donde rescatar los datos a mano.
    try {
      if (crudo) deposito.setItem(CLAVE_DE_RESPALDO, crudo);
    } catch {
      // Sin lugar ni para el respaldo: no hay más que hacer.
    }
    return [];
  }
}

// Devuelve true si se pudo guardar. Puede fallar si el navegador no deja escribir
// (modo privado, almacenamiento lleno).
export function guardarTareas(deposito, tareas) {
  try {
    deposito.setItem(CLAVE, JSON.stringify({ version: VERSION, tareas }));
    return true;
  } catch {
    return false;
  }
}
