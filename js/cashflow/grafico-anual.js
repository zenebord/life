// El gráfico de líneas de la vista del año: una línea por clase de gasto y otra con el
// total, mes por mes. Se dibujan las que se le pidan, y la escala se ajusta a esas.
//
// Se dibuja en píxeles del tamaño real de la caja (no escala un dibujo fijo), para que las
// letras se lean igual en el celular que en la compu. Por eso hay que volver a llamarlo
// cuando la caja cambia de ancho.

import { el } from '../dom.js?v=9ee4e510';
import { mesCorto } from '../tareas/textos.js?v=9ee4e510';
import { montoCorto } from './dinero.js?v=9ee4e510';
import { escalaRedonda, tramoConDatos } from './anual.js?v=9ee4e510';

const SVG = 'http://www.w3.org/2000/svg';

function trazo(etiqueta, atributos = {}, texto = null) {
  const nodo = document.createElementNS(SVG, etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) nodo.setAttribute(nombre, String(valor));
  if (texto !== null) nodo.textContent = texto;
  return nodo;
}

// - `serie`: los doce meses (ver serieDelAnio).
// - `lineas`: [{ clave: 'fijos', clase: 'clase-fijo' }], las que se ven; la primera queda
//   debajo de las demás donde se cruzan.
// - `elegido`: la posición (0 a 11) del mes marcado.
// - `enCurso`: la posición del mes que todavía no terminó, o -1.
// - `describir(punto)`: el texto de ese mes para quien no ve el dibujo.
// - `alMirar(posición)`: se pasa por arriba de un mes (o se le da foco); al salir, vuelve
//   con la del elegido. `alElegir(posición)`: se toca un mes.
export function dibujarLineas($caja, { serie, lineas, elegido, enCurso, describir, alMirar, alElegir }) {
  const ancho = Math.round($caja.clientWidth);
  // Con la sección oculta la caja no mide nada: se dibuja cuando aparezca.
  if (ancho === 0) return;
  const tramo = tramoConDatos(serie);
  if (!tramo) {
    $caja.replaceChildren();
    return;
  }
  const [primero, ultimo] = tramo;

  const alto = ancho < 420 ? 210 : ancho < 900 ? 250 : 340;
  // A la izquierda entra el monto más largo de la escala ("$ 500 mil").
  const borde = { arriba: 12, derecha: 12, abajo: 28, izquierda: 66 };
  const base = alto - borde.abajo;
  const paso = (ancho - borde.izquierda - borde.derecha) / 12;
  const x = (i) => borde.izquierda + paso * (i + 0.5);

  const enTramo = serie.slice(primero, ultimo + 1);
  const { tope, marcas } = escalaRedonda(Math.max(...enTramo.flatMap((punto) => lineas.map((l) => punto[l.clave]))));
  const y = (valor) => base - (valor / tope) * (base - borde.arriba);

  const dibujo = trazo('svg', { width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}`, 'aria-hidden': 'true' });

  // Las marcas de la escala: un hilo por cada una, con su monto a la izquierda.
  for (const marca of marcas) {
    dibujo.append(
      trazo('line', { class: marca === 0 ? 'anual-piso' : 'anual-grilla', x1: borde.izquierda, x2: ancho - borde.derecha, y1: y(marca), y2: y(marca) }),
      trazo('text', { class: 'anual-eje', x: borde.izquierda - 8, y: y(marca) + 4, 'text-anchor': 'end' }, montoCorto(marca)),
    );
  }
  // Los meses, abajo. Si no entran las tres letras (en el celular), va la inicial.
  const nombreDelMes = (mes) => (paso < 30 ? mesCorto(mes).charAt(0) : mesCorto(mes));
  serie.forEach((punto, i) => {
    dibujo.append(trazo('text', { class: 'anual-eje', x: x(i), y: alto - 8, 'text-anchor': 'middle' }, nombreDelMes(punto.mes.mes)));
  });

  // La línea que marca el mes que se está mirando.
  const cruz = trazo('line', { class: 'anual-cruz', y1: borde.arriba, y2: base });
  dibujo.append(cruz);

  // Una línea por clase, sólo por los meses que tienen datos, y un punto en cada mes. El
  // mes en curso va hueco: todavía no terminó.
  for (const linea of lineas) {
    const camino = enTramo.map((punto, n) => `${n === 0 ? 'M' : 'L'}${x(primero + n).toFixed(1)} ${y(punto[linea.clave]).toFixed(1)}`).join(' ');
    dibujo.append(trazo('path', { class: `anual-linea ${linea.clase}`, d: camino }));
  }
  for (const linea of lineas) {
    enTramo.forEach((punto, n) => {
      const hueco = primero + n === enCurso ? ' anual-punto-en-curso' : '';
      dibujo.append(trazo('circle', { class: `anual-punto ${linea.clase}${hueco}`, cx: x(primero + n), cy: y(punto[linea.clave]), r: 4 }));
    });
  }

  // Arriba del dibujo, un botón por mes: es lo que se toca (toda la franja, no sólo el punto).
  const botones = serie.map((punto, i) => {
    const boton = el('button');
    boton.type = 'button';
    boton.style.left = `${borde.izquierda + paso * i}px`;
    boton.style.width = `${paso}px`;
    boton.style.height = `${alto}px`;
    if (i < primero || i > ultimo) {
      boton.disabled = true;
      boton.setAttribute('aria-label', `${mesCorto(punto.mes.mes)}: sin datos`);
      return boton;
    }
    boton.setAttribute('aria-label', describir(punto));
    boton.addEventListener('pointerenter', () => mirar(i));
    boton.addEventListener('focus', () => mirar(i));
    boton.addEventListener('pointerleave', () => mirar(marcado));
    boton.addEventListener('blur', () => mirar(marcado));
    boton.addEventListener('click', () => {
      marcado = i;
      for (const [n, otro] of botones.entries()) otro.setAttribute('aria-pressed', String(n === marcado));
      mirar(i);
      alElegir(i);
    });
    return boton;
  });

  let marcado = Math.min(Math.max(elegido, primero), ultimo);
  function mirar(i) {
    cruz.setAttribute('x1', x(i));
    cruz.setAttribute('x2', x(i));
    alMirar(i);
  }
  for (const [n, boton] of botones.entries()) if (!boton.disabled) boton.setAttribute('aria-pressed', String(n === marcado));
  cruz.setAttribute('x1', x(marcado));
  cruz.setAttribute('x2', x(marcado));

  const toques = el('div', 'anual-toques');
  toques.append(...botones);
  $caja.replaceChildren(dibujo, toques);
}
