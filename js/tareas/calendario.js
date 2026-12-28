// Lo que necesita la vista de calendario: qué días forman la grilla de un mes y qué tareas
// caen en cada día. Sin nada de pantalla, para poder probarlo.

import { aTexto, partes, diasDelMes, diaDeLaSemana, sumarDias, soloFecha } from '../fechas.js?v=9ee4e510';
import { ocurrenciasEntre } from './recurrencia.js?v=9ee4e510';
import { compararTareas, estaAtrasada } from './modelo.js?v=9ee4e510';

// Un mes es { anio, mes } con mes de 1 a 12.
export function mesDe(fecha) {
  const p = partes(fecha.length === 10 ? `${fecha}T00:00` : fecha);
  return { anio: p.anio, mes: p.mes };
}

export function moverMes({ anio, mes }, pasos) {
  const indice = anio * 12 + (mes - 1) + pasos;
  return { anio: Math.floor(indice / 12), mes: (indice % 12) + 1 };
}

export const mismoMes = (a, b) => a.anio === b.anio && a.mes === b.mes;

// Las semanas, de lunes a domingo, que cubren el mes: entre 4 y 6. Las puntas se completan
// con días del mes anterior y del siguiente (`delMes` en false).
export function semanasDelMes({ anio, mes }) {
  const primero = aTexto({ anio, mes, dia: 1 });
  const corrimiento = (diaDeLaSemana(primero) + 6) % 7; // lunes = 0
  const cantidad = Math.ceil((corrimiento + diasDelMes(anio, mes)) / 7);

  const semanas = [];
  for (let s = 0; s < cantidad; s += 1) {
    const semana = [];
    for (let d = 0; d < 7; d += 1) {
      const fecha = sumarDias(primero, s * 7 + d - corrimiento);
      const p = partes(fecha);
      semana.push({ fecha: soloFecha(fecha), dia: p.dia, delMes: p.anio === anio && p.mes === mes });
    }
    semanas.push(semana);
  }
  return semanas;
}

// Estados posibles de una tarea en un día del calendario.
//  - 'atrasada', 'pendiente', 'hecha': la tarea tal como está cargada, en su fecha.
//  - 'repeticion': una vuelta futura de una repetitiva, que todavía no es la que toca.
const ORDEN_DE_ESTADOS = ['atrasada', 'pendiente', 'repeticion', 'hecha'];

// Qué mostrar en cada día entre `desde` y `hasta` (fechas 'AAAA-MM-DD', las dos incluidas).
// Devuelve un Map de fecha → lista de { tarea, cuando, estado }, ordenada como la lista.
export function tareasPorDia(tareas, desde, hasta, ahora) {
  const dias = new Map();
  const poner = (cuando, tarea, estado) => {
    const fecha = soloFecha(cuando);
    if (fecha < desde || fecha > hasta) return;
    if (!dias.has(fecha)) dias.set(fecha, []);
    dias.get(fecha).push({ tarea, cuando, estado });
  };

  for (const tarea of tareas) {
    if (tarea.borrada) continue;
    poner(tarea.vence, tarea, tarea.hecha ? 'hecha' : estaAtrasada(tarea, ahora) ? 'atrasada' : 'pendiente');

    if (tarea.tipo === 'repetitiva') {
      // Las vueltas de la serie posteriores a la que está pendiente. Las anteriores ya
      // pasaron y no se guardan, así que no se dibujan.
      const principio = `${desde}T00:00`;
      const inicio = principio > tarea.vence ? principio : tarea.vence;
      for (const fecha of ocurrenciasEntre(tarea.ancla, tarea.frecuencia, inicio, `${hasta}T23:59`)) {
        if (fecha > tarea.vence) poner(fecha, tarea, 'repeticion');
      }
    }
  }

  const peso = (entrada) => (entrada.estado === 'hecha' ? 1 : 0);
  for (const lista of dias.values()) {
    lista.sort(
      (a, b) =>
        peso(a) - peso(b) ||
        compararTareas({ ...a.tarea, vence: a.cuando }, { ...b.tarea, vence: b.cuando }),
    );
  }
  return dias;
}

// Las marcas de un día para la grilla, de lo más urgente a lo menos. En la celda entran
// tres cosas: si hay hasta tres tareas, una marca por cada una; si hay más, dos marcas y
// un "+N" con las que quedaron sin marca.
export function marcasDelDia(entradas, lugares = 3) {
  const estados = entradas
    .map((entrada) => entrada.estado)
    .sort((a, b) => ORDEN_DE_ESTADOS.indexOf(a) - ORDEN_DE_ESTADOS.indexOf(b));
  if (estados.length <= lugares) return { marcas: estados, resto: 0 };
  return { marcas: estados.slice(0, lugares - 1), resto: estados.length - (lugares - 1) };
}
