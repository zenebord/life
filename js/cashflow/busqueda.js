// El buscador de Cash flow: encuentra movimientos por lo que dicen, en cualquier mes.

import { sinAcentos, categoriaDe, nombreDeCategoria, fuenteDe, nombreBase, nombreSinSufijos } from './categorias.js?v=9ee4e510';
import { formatearMonto } from './dinero.js?v=9ee4e510';
import { masNuevoPrimero } from './modelo.js?v=9ee4e510';

// Lo escrito en el buscador, en palabras sueltas, sin acentos ni mayúsculas.
export const palabrasDe = (texto) => sinAcentos(texto).split(/\s+/).filter(Boolean);

// Un movimiento coincide si cada palabra buscada está en su nombre (el de ahora o el
// original, si se lo cambió), en su nota, en lo que dice la cuenta (incluidos el lugar y la
// hora, "18:40"), en su tipo
// de gasto (o "ingreso"), en su fuente o en su monto ("41500" o "41.500"). `ademas` es otro texto
// donde buscar (la clase del gasto, que no sale del movimiento solo). Sin palabras,
// coinciden todos.
export function coincide(movimiento, palabras, ademas = '') {
  if (palabras.length === 0) return true;
  const monto = formatearMonto(movimiento.monto);
  const donde = sinAcentos(
    [
      movimiento.concepto,
      movimiento.original ?? '',
      movimiento.nota ?? '',
      movimiento.datos ?? '',
      movimiento.lugar ?? '',
      movimiento.hora ?? '',
      movimiento.tipo === 'gasto' ? nombreDeCategoria(categoriaDe(movimiento)) : 'ingreso',
      fuenteDe(movimiento),
      monto,
      monto.replace(/[^\d,]/g, ''),
      ademas,
    ].join(' '),
  );
  return palabras.every((palabra) => donde.includes(palabra));
}

// Del más nuevo al más viejo; entre los del mismo día, por la hora.
export function masNuevosPrimero(movimientos) {
  return [...movimientos].sort(masNuevoPrimero);
}

// Las columnas por las que se puede ordenar la lista, y hacia dónde va cada una la primera
// vez que se la elige: los textos de la A a la Z; la fecha y el monto, de lo más nuevo y lo
// más grande para abajo, que es lo que se quiere ver primero.
export const SENTIDO_INICIAL = { nombre: 'asc', tipo: 'asc', clase: 'asc', fuente: 'asc', fecha: 'desc', monto: 'desc' };
export const ORDEN_INICIAL = { columna: 'fecha', sentido: SENTIDO_INICIAL.fecha };

// Al tocar una columna: si ya se ordenaba por ella, se da vuelta; si no, se pasa a ordenar
// por ella hacia su lado de siempre.
export function alTocarColumna(orden, columna) {
  if (orden.columna === columna) return { columna, sentido: orden.sentido === 'asc' ? 'desc' : 'asc' };
  return { columna, sentido: SENTIDO_INICIAL[columna] };
}

// Los movimientos ordenados por una columna. El tipo y la clase de un gasto no salen del
// movimiento solo: `tipoDe` da el nombre del tipo y `claseDe` un número (fijo antes que día
// a día, y este antes que ocasional). A igualdad, primero el más nuevo.
export function ordenarPor(movimientos, { columna, sentido }, { tipoDe = () => '', claseDe = () => 0 } = {}) {
  if (columna === 'fecha') {
    const porFecha = masNuevosPrimero(movimientos);
    return sentido === 'asc' ? porFecha.reverse() : porFecha;
  }
  const texto = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });
  const comparar = {
    nombre: (a, b) => texto(a.concepto, b.concepto),
    tipo: (a, b) => texto(tipoDe(a), tipoDe(b)),
    clase: (a, b) => claseDe(a) - claseDe(b),
    fuente: (a, b) => texto(fuenteDe(a), fuenteDe(b)),
    monto: (a, b) => a.monto - b.monto,
  }[columna];
  const haciaDonde = sentido === 'desc' ? -1 : 1;
  return [...movimientos].sort((a, b) => haciaDonde * comparar(a, b) || masNuevoPrimero(a, b));
}

// Los gastos juntados por nombre (el mismo comercio, aunque cambie la cuota o el monto en
// dólares), del nombre que más suma al que menos:
// [{ clave (nombre base), nombre (como se muestra), total, movimientos: [...] }]
export function porNombre(movimientos) {
  const grupos = new Map();
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto') continue;
    const clave = nombreBase(m.concepto);
    if (!grupos.has(clave)) grupos.set(clave, { clave, nombre: nombreSinSufijos(m.concepto), total: 0, movimientos: [] });
    const grupo = grupos.get(clave);
    grupo.total += m.monto;
    grupo.movimientos.push(m);
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
}

// Los movimientos (ya ordenados) separados por mes, en el orden en que aparecen:
// [{ mes: { anio, mes }, movimientos: [...] }]
export function porMes(movimientos) {
  const grupos = [];
  for (const m of movimientos) {
    const clave = m.fecha.slice(0, 7);
    let grupo = grupos.at(-1);
    if (!grupo || grupo.clave !== clave) {
      grupo = { clave, mes: { anio: Number(clave.slice(0, 4)), mes: Number(clave.slice(5, 7)) }, movimientos: [] };
      grupos.push(grupo);
    }
    grupo.movimientos.push(m);
  }
  return grupos.map(({ mes, movimientos: delMes }) => ({ mes, movimientos: delMes }));
}
