// Dibuja la vista de calendario: el mes en una grilla, con marcas en los días que tienen
// tareas, y abajo las tareas del día elegido. Qué cae en cada día lo decide calendario.js.

import { el } from '../dom.js?v=9ee4e510';
import { icono } from '../iconos.js?v=9ee4e510';
import { soloFecha } from '../fechas.js?v=9ee4e510';
import { semanasDelMes, tareasPorDia, marcasDelDia } from './calendario.js?v=9ee4e510';
import { nombreDelMes, describirDia, DIAS_DEL_CALENDARIO } from './textos.js?v=9ee4e510';

const LEYENDA = [
  ['pendiente', 'Pendiente'],
  ['atrasada', 'Vencida'],
  ['hecha', 'Hecha'],
  ['repeticion', 'Se repite'],
];

const cuantas = (n) => (n === 0 ? 'sin tareas' : n === 1 ? '1 tarea' : `${n} tareas`);

function boton(clase, id, alTocar) {
  const b = el('button', clase);
  b.type = 'button';
  // `id` y `rol` le sirven a la pantalla para devolver el foco después de volver a pintar.
  b.dataset.id = id;
  b.dataset.rol = 'calendario';
  b.addEventListener('click', alTocar);
  return b;
}

// - `tareas`: las que hay que mostrar (ya filtradas por tipo).
// - `mes`: { anio, mes } que se está mirando. `diaElegido`: 'AAAA-MM-DD'.
// - `filaDe(entrada)`: arma la fila de una tarea del día elegido (la provee pantalla.js).
export function pintarCalendario(contenedor, { tareas, ahora, mes, diaElegido, alElegirDia, alMoverMes, alIrAHoy, filaDe }) {
  const semanas = semanasDelMes(mes);
  const porDia = tareasPorDia(tareas, semanas[0][0].fecha, semanas.at(-1)[6].fecha, ahora);
  const hoy = soloFecha(ahora);

  // Cabecera: mes anterior, nombre del mes, mes siguiente, volver a hoy.
  const cabecera = el('div', 'calendario-cabecera');
  const anterior = boton('boton-icono', 'mes-anterior', () => alMoverMes(-1));
  anterior.setAttribute('aria-label', 'Mes anterior');
  anterior.append(icono('izquierda', 20, 2.5));
  const siguiente = boton('boton-icono', 'mes-siguiente', () => alMoverMes(1));
  siguiente.setAttribute('aria-label', 'Mes siguiente');
  siguiente.append(icono('derecha', 20, 2.5));
  const titulo = el('h2', 'calendario-mes', nombreDelMes(mes));
  titulo.setAttribute('aria-live', 'polite');
  const irAHoy = boton('boton boton-secundario boton-chico', 'ir-a-hoy', alIrAHoy);
  irAHoy.textContent = 'Hoy';
  cabecera.append(anterior, titulo, siguiente, irAHoy);

  // Grilla: una fila con los nombres de los días y una fila por semana.
  const grilla = el('div', 'calendario-grilla');
  const nombres = el('div', 'calendario-fila calendario-nombres');
  nombres.setAttribute('aria-hidden', 'true'); // cada día ya dice su nombre completo
  for (const nombre of DIAS_DEL_CALENDARIO) nombres.append(el('span', '', nombre));
  grilla.append(nombres);

  for (const semana of semanas) {
    const fila = el('div', 'calendario-fila');
    for (const dia of semana) {
      const entradas = porDia.get(dia.fecha) ?? [];
      const clases = ['dia', !dia.delMes && 'dia-fuera', dia.fecha === hoy && 'dia-hoy'].filter(Boolean).join(' ');
      const celda = boton(clases, dia.fecha, () => alElegirDia(dia.fecha));
      celda.setAttribute('aria-pressed', String(dia.fecha === diaElegido));
      celda.setAttribute('aria-label', `${describirDia(dia.fecha, ahora)}, ${cuantas(entradas.length)}`);
      if (dia.fecha === hoy) celda.setAttribute('aria-current', 'date');

      const marcas = el('span', 'dia-marcas');
      const { marcas: estados, resto } = marcasDelDia(entradas);
      for (const estado of estados) marcas.append(el('span', `marca marca-${estado}`));
      if (resto > 0) marcas.append(el('span', 'marca-resto', `+${resto}`));

      celda.append(el('span', 'dia-numero', String(dia.dia)), marcas);
      fila.append(celda);
    }
    grilla.append(fila);
  }

  // Qué significa cada marca.
  const leyenda = el('ul', 'calendario-leyenda');
  for (const [estado, nombre] of LEYENDA) {
    const item = el('li');
    item.append(el('span', `marca marca-${estado}`), nombre);
    leyenda.append(item);
  }

  const calendario = el('section', 'calendario');
  calendario.setAttribute('aria-label', 'Calendario');
  calendario.append(cabecera, grilla, leyenda);

  // Las tareas del día elegido.
  const delDia = porDia.get(diaElegido) ?? [];
  const seccion = el('section', 'grupo');
  seccion.append(el('h2', '', `${describirDia(diaElegido, ahora)} · ${delDia.length}`));
  if (delDia.length === 0) {
    seccion.append(el('p', 'vacio', 'Nada para este día.'));
  } else {
    const ul = el('ul');
    for (const entrada of delDia) ul.append(filaDe(entrada));
    seccion.append(ul);
  }

  contenedor.replaceChildren(calendario, seccion);
}
