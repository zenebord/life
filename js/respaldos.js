// Copias de seguridad de las tareas, guardadas en el mismo dispositivo.
//
// Protegen de un error de la app: si una versión nueva leyera o guardara mal las tareas,
// quedan copias de cómo estaban antes. Se guarda una por día (cómo estaban al abrir la app
// por primera vez ese día) y una cada vez que la app cambia de versión, tomada antes de
// que la versión nueva escriba nada.
//
// No protegen de que se borren los datos del navegador: para eso están la base de datos y
// la copia que se descarga como archivo.

import { CLAVE } from './almacen.js?v=9ee4e510';
import { limpiarTarea } from './tareas/fusion.js?v=9ee4e510';
import { limpiarMovimiento } from './cashflow/modelo.js?v=9ee4e510';

// Dónde guarda la app los movimientos de Cash flow (ver cashflow/pantalla.js).
const CLAVE_DE_MOVIMIENTOS = 'life.movimientos.v1';

const PREFIJO = 'life.respaldo.';
export const CLAVE_DE_VERSION = 'life.version';
const MUY_VIEJA = '1970-01-01T00:00:00.000Z';

// Cuántas copias se conservan de cada clase.
const CUANTAS = { dia: 7, version: 4, manual: 3 };

function claves(deposito) {
  const lista = [];
  for (let i = 0; i < deposito.length; i += 1) {
    const clave = deposito.key(i);
    if (clave?.startsWith(PREFIJO)) lista.push(clave);
  }
  return lista;
}

function leerSobre(deposito, clave) {
  try {
    const sobre = JSON.parse(deposito.getItem(clave));
    return typeof sobre?.crudo === 'string' && typeof sobre.guardada === 'string' ? sobre : null;
  } catch {
    return null;
  }
}

// Las tareas vivas de una copia, ya revisadas.
function tareasDe(crudo) {
  try {
    const datos = JSON.parse(crudo);
    if (!Array.isArray(datos?.tareas)) return [];
    return datos.tareas
      .map((t) => limpiarTarea(t && { modificada: MUY_VIEJA, ...t }))
      .filter((t) => t && !t.borrada);
  } catch {
    return [];
  }
}

// Los movimientos vivos de una copia, ya revisados.
function movimientosDe(crudo) {
  try {
    const datos = JSON.parse(crudo);
    if (!Array.isArray(datos?.elementos)) return [];
    return datos.elementos
      .map((m) => limpiarMovimiento(m && { modificada: MUY_VIEJA, ...m }))
      .filter((m) => m && !m.borrada);
  } catch {
    return [];
  }
}

// Una copia lleva las tareas (`crudo`) y los movimientos de Cash flow (`movimientos`), cada
// cosa tal cual estaba guardada.
function guardar(deposito, clase, etiqueta, instante) {
  try {
    const sobre = {
      guardada: instante,
      clase,
      etiqueta,
      crudo: deposito.getItem(CLAVE) ?? JSON.stringify({ version: 1, tareas: [] }),
      movimientos: deposito.getItem(CLAVE_DE_MOVIMIENTOS),
    };
    deposito.setItem(`${PREFIJO}${clase}.${etiqueta}`, JSON.stringify(sobre));
  } catch {
    // Sin lugar para la copia: la app sigue andando igual.
  }
}

// ¿Hay algo cargado que valga la pena copiar?
function hayAlgo(deposito) {
  return tareasDe(deposito.getItem(CLAVE)).length > 0 || movimientosDe(deposito.getItem(CLAVE_DE_MOVIMIENTOS)).length > 0;
}

function podar(deposito) {
  for (const [clase, cuantas] of Object.entries(CUANTAS)) {
    const deLaClase = claves(deposito)
      .filter((clave) => clave.startsWith(`${PREFIJO}${clase}.`))
      .map((clave) => ({ clave, guardada: leerSobre(deposito, clave)?.guardada ?? '' }))
      .sort((a, b) => b.guardada.localeCompare(a.guardada));
    for (const { clave } of deLaClase.slice(cuantas)) deposito.removeItem(clave);
  }
}

// Se llama al abrir la app, antes de que nada escriba. `hoy` es 'AAAA-MM-DD' y `version`
// la versión de la app que está arrancando.
export function respaldarAlAbrir(deposito, { hoy, version, instante }) {
  const versionAnterior = deposito.getItem(CLAVE_DE_VERSION);

  if (hayAlgo(deposito)) {
    if (deposito.getItem(`${PREFIJO}dia.${hoy}`) === null) guardar(deposito, 'dia', hoy, instante);
    if (versionAnterior !== version) guardar(deposito, 'version', versionAnterior ?? 'anterior', instante);
    podar(deposito);
  }

  if (versionAnterior !== version) {
    try {
      deposito.setItem(CLAVE_DE_VERSION, version);
    } catch {
      // Si no se puede anotar la versión, la próxima vez se copia de nuevo: no hace daño.
    }
  }
}

// Copia a pedido: se toma antes de recuperar una copia vieja, para poder volver atrás.
export function respaldarAhora(deposito, { etiqueta, instante }) {
  if (!hayAlgo(deposito)) return;
  guardar(deposito, 'manual', etiqueta, instante);
  podar(deposito);
}

// Las copias que hay, de la más nueva a la más vieja:
// { clave, clase, etiqueta, guardada, cantidad, movimientos }, con cuántas tareas y cuántos
// movimientos tiene cada una.
export function listarRespaldos(deposito) {
  return claves(deposito)
    .map((clave) => {
      const sobre = leerSobre(deposito, clave);
      if (!sobre) return null;
      return {
        clave,
        clase: sobre.clase,
        etiqueta: sobre.etiqueta,
        guardada: sobre.guardada,
        cantidad: tareasDe(sobre.crudo).length,
        movimientos: movimientosDe(sobre.movimientos).length,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.guardada.localeCompare(a.guardada));
}

export function tareasDelRespaldo(deposito, clave) {
  const sobre = clave.startsWith(PREFIJO) ? leerSobre(deposito, clave) : null;
  return sobre ? tareasDe(sobre.crudo) : [];
}

export function movimientosDelRespaldo(deposito, clave) {
  const sobre = clave.startsWith(PREFIJO) ? leerSobre(deposito, clave) : null;
  return sobre ? movimientosDe(sobre.movimientos) : [];
}

// ---------- Copia en un archivo ----------

// El texto del archivo que se descarga: todas las tareas y todos los movimientos.
export function armarArchivo(tareas, instante, movimientos = []) {
  return JSON.stringify({ app: 'life', formato: 1, exportada: instante, tareas, movimientos }, null, 2);
}

// Los movimientos vivos de un archivo descargado antes. Un archivo de cuando Cash flow no
// existía no trae ninguno.
export function leerMovimientosDelArchivo(texto) {
  try {
    const datos = JSON.parse(texto);
    return Array.isArray(datos?.movimientos) ? movimientosDe(JSON.stringify({ elementos: datos.movimientos })) : [];
  } catch {
    return [];
  }
}

// Las tareas vivas de un archivo descargado antes. Lanza un error con un mensaje para
// mostrar si el archivo no es una copia de Life.
export function leerArchivo(texto) {
  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new Error('Ese archivo no se puede leer: no es una copia de Life.');
  }
  if (!Array.isArray(datos?.tareas)) throw new Error('Ese archivo no es una copia de Life.');
  return tareasDe(JSON.stringify({ tareas: datos.tareas }));
}
