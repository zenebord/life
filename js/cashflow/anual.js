// La vista del año: los gastos de cada mes repartidos por clase (fijos, del día a día y
// ocasionales). Sin nada de pantalla, para poder probarlo; el dibujo está en
// grafico-anual.js.

import { serieDeMeses } from './modelo.js?v=9ee4e510';

// Los doce meses de un año, de enero a diciembre. Cada uno:
//   { mes: { anio, mes }, ingresos, gastos, saldo, fijos, diarios, ocasionales, conDatos }
// `claseDe(gasto)` dice 'fijo', 'diario' u 'ocasional'. `conDatos` es si ese mes tiene
// algún movimiento cargado.
export function serieDelAnio(movimientos, anio, claseDe) {
  const prefijo = `${String(anio).padStart(4, '0')}-`;
  const mesesConAlgo = new Set(
    movimientos.filter((m) => !m.borrada && m.fecha.startsWith(prefijo)).map((m) => Number(m.fecha.slice(5, 7))),
  );
  return serieDeMeses(movimientos, { anio, mes: 12 }, 12, claseDe).map((punto) => ({
    ...punto,
    ocasionales: punto.gastos - punto.fijos - punto.diarios,
    conDatos: mesesConAlgo.has(punto.mes.mes),
  }));
}

// Desde qué mes hasta cuál hay algo cargado: [primero, último], como posiciones de 0 a 11;
// null si el año está vacío. Lo de afuera no se dibuja ni se promedia: no es que ahí se
// gastó cero, es que no hay datos. Un mes vacío en el medio sí cuenta como cero.
export function tramoConDatos(serie) {
  const primero = serie.findIndex((punto) => punto.conDatos);
  if (primero === -1) return null;
  return [primero, serie.findLastIndex((punto) => punto.conDatos)];
}

// Lo del año entero, y cuántos meses abarca (los del tramo con datos), para el promedio.
export function totalesDelAnio(serie) {
  const tramo = tramoConDatos(serie);
  const total = { ingresos: 0, gastos: 0, saldo: 0, fijos: 0, diarios: 0, ocasionales: 0 };
  for (const punto of serie) for (const clave of Object.keys(total)) total[clave] += punto[clave];
  return { ...total, meses: tramo ? tramo[1] - tramo[0] + 1 : 0 };
}

// En el gráfico del año cada línea se puede mostrar u ocultar. `aLaVista` son las claves de
// las que se ven y `todas`, las que hay, en su orden. Devuelve cómo quedan al tocar `clave`:
// si se veía, se oculta, y al revés. Siempre queda al menos una: la última no se oculta.
export function alternarLinea(aLaVista, clave, todas) {
  if (!todas.includes(clave)) return todas.filter((una) => aLaVista.includes(una));
  const quedan = aLaVista.includes(clave) ? aLaVista.filter((una) => una !== clave) : [...aLaVista, clave];
  const enOrden = todas.filter((una) => quedan.includes(una));
  return enOrden.length > 0 ? enOrden : todas.filter((una) => aLaVista.includes(una));
}

// Una escala de números redondos que llega hasta `maximo` con pocas marcas (tres a cinco
// contando el cero): { tope, marcas: [0, paso, 2·paso, …] }. El paso es 1, 2 o 5 por una
// potencia de diez.
export function escalaRedonda(maximo, divisiones = 4) {
  if (!(maximo > 0)) return { tope: 1, marcas: [0, 1] };
  const potencia = 10 ** Math.floor(Math.log10(maximo / divisiones));
  const paso = [1, 2, 5, 10].map((n) => n * potencia).find((p) => maximo / p <= divisiones);
  const cuantas = Math.max(1, Math.ceil(maximo / paso));
  return { tope: cuantas * paso, marcas: Array.from({ length: cuantas + 1 }, (_, i) => i * paso) };
}
