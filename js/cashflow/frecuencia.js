// Gastos fijos, del día a día y ocasionales.
//
// - FIJO: lo que se paga todos los meses (la prepaga, los servicios, un seguro, una
//   suscripción, una transferencia mensual).
// - DÍA A DÍA: el supermercado, las comidas y lo que se compra seguido. Se repite, pero no
//   es un compromiso de todos los meses.
// - OCASIONAL: lo de una sola vez o de cada tanto (un arreglo, un viaje, un regalo). Una
//   compra en cuotas también: se hizo una vez, aunque se pague en varios meses.
//
// La clase de un gasto la define su tipo: a cada tipo de gasto se le pone la suya («Cochera»
// es fijo, «Multas» es ocasional, «Verdulería» es del día a día), y una sub-categoría que no
// tiene una propia toma la de la categoría donde está. Mientras a un tipo no se le haya
// puesto ninguna, la clase se deduce de los propios movimientos (las reglas están en
// frecuenciaSugerida). Lo que se elige a mano en un gasto queda guardado en él (`frecuencia`)
// y le gana a todo lo demás: es la excepción.

import { categoriaDe, categoriaPadre, claseDeCategoria, esCategoriaPropia, nombreBase } from './categorias.js?v=9ee4e510';

// clave, nombre de uno, nombre de varios. En el orden en que se muestran.
export const FRECUENCIAS = [
  ['fijo', 'Fijo', 'Fijos'],
  ['diario', 'Día a día', 'Día a día'],
  ['ocasional', 'Ocasional', 'Ocasionales'],
];

export const esFrecuencia = (clave) => FRECUENCIAS.some(([c]) => c === clave);
export const nombreDeFrecuencia = (clave) => FRECUENCIAS.find(([c]) => c === clave)?.[1] ?? '';
export const nombreDeVarios = (clave) => FRECUENCIAS.find(([c]) => c === clave)?.[2] ?? '';

// Un nombre "se repite" si aparece en tres meses o más y, entre la primera y la última
// vez, al menos mes por medio (así un servicio bimestral cuenta, y algo que se compró tres
// veces en dos años no).
export const MESES_PARA_REPETIRSE = 3;
// Un gasto fijo se paga una vez por mes, a lo sumo dos (dos líneas de teléfono). Lo que
// aparece más seguido es del día a día.
const VECES_POR_MES_DE_UN_FIJO = 2;
// Con estas veces ya no es "de una sola vez", aunque no llegue a repetirse mes a mes.
const VECES_PARA_SER_SEGUIDO = 3;
// Tipos de gasto que son del día a día por lo que son, se repitan o no.
const DEL_DIA_A_DIA = ['supermercado', 'comidas'];
// Tipos de gasto que, si se repiten, son un compromiso de todos los meses. Una categoría
// propia también cuenta: si alguien se tomó el trabajo de crearla ("Cochera") y se paga una
// vez por mes, es un gasto fijo.
const SE_PAGAN_POR_MES = ['servicios', 'empleada', 'salud', 'seguros', 'digital', 'educacion', 'impuestos', 'transferencias'];
// Y los que son fijos aunque se paguen varias veces por mes: a la empleada se le puede pagar
// por semana, y sigue siendo un gasto de todos los meses.
const FIJOS_AUNQUE_SEAN_SEGUIDOS = ['empleada'];
// Una sub-categoría también es propia: «Auto y transporte › Cochera».
const sePagaPorMes = (categoria) => SE_PAGAN_POR_MES.includes(categoriaPadre(categoria)) || esCategoriaPropia(categoria);
// Una transferencia a una persona necesita repetirse más para contar como fija: tres meses
// seguidos pueden ser plata que se le devuelve a alguien, no un pago mensual.
const MESES_PARA_UNA_TRANSFERENCIA_FIJA = 4;

// Un número que crece con los meses, para medir cuántos hay entre dos fechas.
const indiceDelMes = (fecha) => Number(fecha.slice(0, 4)) * 12 + Number(fecha.slice(5, 7));

// "(cuota 2 de 6)": una compra que se paga en varios meses. No es un gasto que se repite:
// es una sola compra.
function esCuota(concepto) {
  const hallado = /\(cuota \d+ de (\d+)\)/i.exec(String(concepto ?? ''));
  return Boolean(hallado) && Number(hallado[1]) >= 2;
}

// Lo que se sabe de cada nombre mirando todos los gastos que hay: un Map de nombre base →
// { meses, veces, seRepite }. Las cuotas no cuentan: que una compra se pague en seis meses
// no quiere decir que en ese comercio se compre seguido.
export function habitosDeGasto(movimientos) {
  const mesesDe = new Map();
  const vecesDe = new Map();
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto' || esCuota(m.concepto)) continue;
    const nombre = nombreBase(m.concepto);
    if (!nombre) continue;
    if (!mesesDe.has(nombre)) mesesDe.set(nombre, new Set());
    mesesDe.get(nombre).add(indiceDelMes(m.fecha));
    vecesDe.set(nombre, (vecesDe.get(nombre) ?? 0) + 1);
  }
  const habitos = new Map();
  for (const [nombre, meses] of mesesDe) {
    const tramo = Math.max(...meses) - Math.min(...meses) + 1;
    habitos.set(nombre, {
      meses: meses.size,
      veces: vecesDe.get(nombre),
      seRepite: meses.size >= MESES_PARA_REPETIRSE && meses.size * 2 >= tramo,
    });
  }
  return habitos;
}

// Lo que le toca a un gasto si nadie eligió otra cosa. `movimiento` alcanza con que tenga
// { concepto, categoria }; `habitos` es lo que devuelve habitosDeGasto().
export function frecuenciaSugerida(movimiento, habitos) {
  const categoria = categoriaDe(movimiento);
  // La clase que se le puso a su tipo de gasto manda sobre lo que se deduce.
  const deSuTipo = claseDeCategoria(categoria);
  if (deSuTipo) return deSuTipo;
  // Una sub-categoría del súper o de las comidas sigue siendo del día a día.
  if (DEL_DIA_A_DIA.includes(categoriaPadre(categoria))) return 'diario';
  // Una compra en cuotas se hizo una sola vez, aunque se pague en varios meses.
  if (esCuota(movimiento.concepto)) return 'ocasional';
  const habito = habitos.get(nombreBase(movimiento.concepto));
  if (!habito) return 'ocasional';
  const unaODosPorMes = habito.veces <= habito.meses * VECES_POR_MES_DE_UN_FIJO || FIJOS_AUNQUE_SEAN_SEGUIDOS.includes(categoriaPadre(categoria));
  const mesesQueHacenFalta = categoriaPadre(categoria) === 'transferencias' ? MESES_PARA_UNA_TRANSFERENCIA_FIJA : MESES_PARA_REPETIRSE;
  if (habito.seRepite && unaODosPorMes && habito.meses >= mesesQueHacenFalta && sePagaPorMes(categoria)) return 'fijo';
  if (habito.seRepite || habito.veces >= VECES_PARA_SER_SEGUIDO) return 'diario';
  return 'ocasional';
}

// La clase de un gasto: la elegida a mano, o la sugerida.
export const frecuenciaDe = (movimiento, habitos) =>
  esFrecuencia(movimiento.frecuencia) ? movimiento.frecuencia : frecuenciaSugerida(movimiento, habitos);

export const esFijo = (movimiento, habitos) => movimiento.tipo === 'gasto' && frecuenciaDe(movimiento, habitos) === 'fijo';

// Cómo se guarda lo elegido: si es lo que ya se sugiere no hace falta guardarlo (queda ''
// y sigue a lo que digan los movimientos).
export const frecuenciaParaGuardar = (movimiento, frecuencia, habitos) =>
  frecuencia === frecuenciaSugerida(movimiento, habitos) ? '' : frecuencia;

// Los gastos repartidos por clase, en el orden de siempre y sin las que no tienen nada:
// [{ clave, nombre, total, cuantos }]. Los ingresos no cuentan.
export function gastosPorFrecuencia(movimientos, habitos) {
  const grupos = new Map(FRECUENCIAS.map(([clave, , nombre]) => [clave, { clave, nombre, total: 0, cuantos: 0 }]));
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto') continue;
    const grupo = grupos.get(frecuenciaDe(m, habitos));
    grupo.total += m.monto;
    grupo.cuantos += 1;
  }
  return [...grupos.values()].filter((g) => g.cuantos > 0);
}

// Lo que ya se eligió a mano, por nombre: Map de nombre base → clase. Si para un nombre se
// eligió más de una, vale el cambio más reciente. Sirve para que lo que llega después con
// ese nombre (otra importación) respete lo elegido.
export function frecuenciasAprendidas(movimientos) {
  const elegidos = movimientos
    .filter((m) => !m.borrada && m.tipo === 'gasto' && esFrecuencia(m.frecuencia) && nombreBase(m.concepto))
    .sort((a, b) => String(a.modificada).localeCompare(String(b.modificada)));
  return new Map(elegidos.map((m) => [nombreBase(m.concepto), m.frecuencia]));
}
