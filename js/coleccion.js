// Una colección de cosas que carga quien usa la app (hoy, los movimientos de Cash flow).
// Vive en el navegador de este dispositivo y, si el dispositivo está conectado, se
// sincroniza con la base de datos. Las reglas son las mismas que para las tareas:
//  - entre dos versiones de lo mismo gana la más nueva (`modificada`);
//  - lo eliminado deja una "lápida" para que el borrado llegue a los demás dispositivos;
//  - lo guardado que no se entiende se aparta tal cual, nunca se descarta.

import { unirConElServicio, sinLapidasViejas } from './tareas/fusion.js?v=9ee4e510';

const VERSION = 1;
// Para lo guardado sin fecha de cambio: cualquier otra versión le gana.
const MUY_VIEJA = '1970-01-01T00:00:00.000Z';
const MAXIMO_DE_APARTADOS = 200;

function apartar(deposito, clave, ilegibles) {
  try {
    const previos = JSON.parse(deposito.getItem(`${clave}.apartadas`) ?? '[]');
    const todos = new Set(Array.isArray(previos) ? previos : []);
    for (const ilegible of ilegibles) todos.add(JSON.stringify(ilegible));
    deposito.setItem(`${clave}.apartadas`, JSON.stringify([...todos].slice(-MAXIMO_DE_APARTADOS)));
  } catch {
    // Sin lugar para apartarlos: no hay más que hacer.
  }
}

// `limpiar(elemento)` devuelve el elemento bien formado o null (ver limpiarMovimiento).
export function leerColeccion(deposito, clave, limpiar) {
  let crudo = null;
  try {
    crudo = deposito.getItem(clave);
    if (!crudo) return [];
    const datos = JSON.parse(crudo);
    if (!Array.isArray(datos?.elementos)) throw new Error('Formato desconocido');

    const elementos = [];
    const ilegibles = [];
    for (const guardado of datos.elementos) {
      const esObjeto = guardado !== null && typeof guardado === 'object';
      const elemento = limpiar(esObjeto ? { modificada: MUY_VIEJA, ...guardado } : null);
      if (elemento) elementos.push(elemento);
      else if (guardado !== null && guardado !== undefined) ilegibles.push(guardado);
    }
    if (ilegibles.length > 0) apartar(deposito, clave, ilegibles);
    return elementos;
  } catch {
    // Si no se puede leer, se aparta una copia antes de que el próximo guardado la pise.
    try {
      if (crudo) deposito.setItem(`${clave}.ilegible`, crudo);
    } catch {
      // Sin lugar ni para el respaldo.
    }
    return [];
  }
}

export function guardarColeccion(deposito, clave, elementos) {
  try {
    deposito.setItem(clave, JSON.stringify({ version: VERSION, elementos }));
    return true;
  } catch {
    return false;
  }
}

// - `subir(elementos)`: manda todo al servicio y devuelve cómo quedó allá, o null si este
//   dispositivo no está conectado. Si falla, lanza un error con `estado` (401 = clave).
// - `alCambiar()`: se llama cada vez que cambia lo guardado, para volver a pintar.
export function crearColeccion({ deposito, clave, limpiar, subir, alCambiar = () => {}, ahora = () => new Date().toISOString() }) {
  let elementos = leerColeccion(deposito, clave, limpiar);
  let sincronizando = false;
  let quedoPendiente = false;
  // Resultado de la última sincronización: null (no hubo), 'ok', 'clave' o 'red'.
  let estado = null;

  async function sincronizar() {
    if (sincronizando) {
      // Ya hay una en curso: al terminar se hace otra, para subir lo que cambió mientras tanto.
      quedoPendiente = true;
      return;
    }
    sincronizando = true;
    try {
      const delServicio = await subir(elementos);
      if (delServicio !== null) {
        const limpios = delServicio.map(limpiar).filter(Boolean);
        // Lo que se haya tocado acá mientras viajaba el pedido no se pierde: se une de nuevo.
        const antes = JSON.stringify(elementos);
        elementos = sinLapidasViejas(unirConElServicio(elementos, limpios), ahora());
        if (JSON.stringify(elementos) !== antes) {
          guardarColeccion(deposito, clave, elementos);
          alCambiar();
        }
        estado = 'ok';
      }
    } catch (error) {
      estado = error?.estado === 401 ? 'clave' : 'red';
    } finally {
      sincronizando = false;
      if (quedoPendiente) {
        quedoPendiente = false;
        sincronizar();
      }
    }
  }

  return {
    // Todo, lápidas incluidas (para copias de seguridad y para sincronizar).
    todos: () => elementos,
    // Lo que se muestra.
    vivos: () => elementos.filter((e) => !e.borrada),
    estado: () => estado,
    sincronizar,

    // Pone `elemento` en el lugar del que tiene su mismo id, o lo agrega. Devuelve false
    // si no se pudo guardar en el dispositivo.
    poner(elemento) {
      const existe = elementos.some((e) => e.id === elemento.id);
      elementos = existe ? elementos.map((e) => (e.id === elemento.id ? elemento : e)) : [...elementos, elemento];
      const guardado = guardarColeccion(deposito, clave, elementos);
      alCambiar();
      sincronizar();
      return guardado;
    },

    // Pone varios de una vez (los que ya existen se reemplazan), con la fecha de ahora para
    // que al sincronizar ganen. Sirve para traer de vuelta una copia de seguridad, que no
    // borra nada, y para cambiarles algo a muchos juntos.
    recuperar(deLaCopia) {
      const instante = ahora();
      const porId = new Map(elementos.map((e) => [e.id, e]));
      for (const elemento of deLaCopia) porId.set(elemento.id, { ...elemento, modificada: instante });
      elementos = [...porId.values()];
      guardarColeccion(deposito, clave, elementos);
      alCambiar();
      sincronizar();
      return deLaCopia.length;
    },

    // Si otra pestaña cambió lo guardado, esta se pone al día.
    recargar() {
      elementos = leerColeccion(deposito, clave, limpiar);
      alCambiar();
    },
  };
}
