// Lo que comparten la app y el servidor para que las tareas viajen entre dispositivos:
// revisar que una tarea esté bien formada y decidir cuál versión queda cuando hay dos.

import { partes } from '../fechas.js?v=9ee4e510';
import { FRECUENCIAS, FRECUENCIA_POR_DEFECTO } from './recurrencia.js?v=9ee4e510';
import { prioridadValida } from './prioridad.js?v=9ee4e510';
import { anticipacionesValidas } from './anticipacion.js?v=9ee4e510';

const INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

// Un instante es lo que devuelve Date.toISOString(). Al tener ancho fijo, dos instantes
// se comparan como texto.
export const esInstante = (valor) => typeof valor === 'string' && INSTANTE.test(valor);

// Devuelve la tarea sólo con los campos que la app conoce y bien formados, o null si no
// se puede usar. Todo lo que entra de afuera (del servidor, de otro dispositivo, de lo
// guardado en el navegador) pasa por acá.
export function limpiarTarea(t) {
  if (!t || typeof t.id !== 'string' || t.id.length < 1 || t.id.length > 64) return null;
  if (!esInstante(t.modificada)) return null;

  // Una tarea eliminada viaja como "lápida": sólo el id y cuándo se borró.
  if (t.borrada === true) return { id: t.id, borrada: true, modificada: t.modificada };

  const titulo = typeof t.titulo === 'string' ? t.titulo.trim().slice(0, 200) : '';
  if (!titulo || !partes(t.vence)) return null;
  // Lo que no entra en el título: dirección, número de turno, qué llevar. Puede estar vacío.
  const detalle = typeof t.detalle === 'string' ? t.detalle.trim().slice(0, 1000) : '';

  const tipo = t.tipo === 'repetitiva' ? 'repetitiva' : 'unica';
  const frecuencia =
    tipo === 'repetitiva' ? (FRECUENCIAS.includes(t.frecuencia) ? t.frecuencia : FRECUENCIA_POR_DEFECTO) : null;
  const hecha = tipo === 'unica' && t.hecha === true;

  return {
    id: t.id,
    titulo,
    detalle,
    tipo,
    frecuencia,
    vence: t.vence,
    ancla: partes(t.ancla) ? t.ancla : t.vence,
    prioridad: prioridadValida(t.prioridad),
    avisos: { push: t.avisos?.push === true, email: t.avisos?.email === true },
    // Con cuántos minutos de anticipación sale cada aviso (0: a la hora de la tarea). Las
    // tareas guardadas cuando se elegía una sola traen `anticipacion` en vez de la lista.
    anticipaciones: anticipacionesValidas(t.anticipaciones, t.anticipacion),
    hecha,
    hechaEn: hecha && esInstante(t.hechaEn) ? t.hechaEn : null,
    ultimaHecha: esInstante(t.ultimaHecha) ? t.ultimaHecha : null,
    creada: esInstante(t.creada) ? t.creada : t.modificada,
    modificada: t.modificada,
  };
}

// Une varias listas de tareas (lápidas incluidas). De cada tarea queda la versión con
// `modificada` más nueva; si empatan, la de la lista que vino primero.
export function fusionar(...listas) {
  const porId = new Map();
  for (const lista of listas) {
    for (const tarea of lista) {
      const previa = porId.get(tarea.id);
      if (!previa || tarea.modificada > previa.modificada) porId.set(tarea.id, tarea);
    }
  }
  return [...porId.values()];
}

// Une lo que hay en este dispositivo con lo que devolvió el servicio. De cada cosa gana la
// versión más nueva; si es la misma versión, queda la copia del servicio. Eso importa cuando
// la app suma un dato nuevo: un dispositivo que todavía corría la versión anterior guardó
// su copia sin ese dato, y al actualizarse lo recupera del servicio en vez de quedarse con
// la copia recortada. (Por eso el servicio se publica siempre antes que la app.)
export const unirConElServicio = (locales, delServicio) => fusionar(delServicio, locales);

// Las lápidas se guardan un tiempo para que el borrado llegue a todos los dispositivos.
export const DIAS_DE_LAPIDA = 60;

export function sinLapidasViejas(tareas, instante) {
  const limite = new Date(Date.parse(instante) - DIAS_DE_LAPIDA * 86_400_000).toISOString();
  return tareas.filter((t) => !t.borrada || t.modificada >= limite);
}
