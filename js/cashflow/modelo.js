// Las reglas de Cash flow: qué es un movimiento y cómo se suman por mes. Sin nada de
// pantalla, para poder probarlo y para que el servidor use lo mismo.

import { partes } from '../fechas.js?v=9ee4e510';
import { esInstante } from '../tareas/fusion.js?v=9ee4e510';
import { moverMes } from '../tareas/calendario.js?v=9ee4e510';
import { leerMonto } from './dinero.js?v=9ee4e510';
import { categoriaLimpia } from './categorias.js?v=9ee4e510';
import { esFrecuencia } from './frecuencia.js?v=9ee4e510';

// Un movimiento es plata que entra o plata que sale.
export const TIPOS_DE_MOVIMIENTO = ['ingreso', 'gasto'];

export const LARGO_MAXIMO_DEL_CONCEPTO = 120;
export const LARGO_MAXIMO_DEL_ORIGEN = 40;
export const LARGO_MAXIMO_DE_LA_NOTA = 500;
export const LARGO_MAXIMO_DE_LOS_DATOS = 300;
export const LARGO_MAXIMO_DEL_LUGAR = 80;
export const LARGO_MAXIMO_DE_LO_SUPUESTO = 200;
const MONTO_MAXIMO = 10 ** 13; // en centavos: cien mil millones de pesos

// Una nota prolija: sin espacios a los costados y no más larga de lo que entra.
const notaLimpia = (texto) => (typeof texto === 'string' ? texto.trim().slice(0, LARGO_MAXIMO_DE_LA_NOTA).trim() : '');

const fechaValida = (fecha) => typeof fecha === 'string' && fecha.length === 10 && Boolean(partes(`${fecha}T00:00`));

// La hora de una operación: 'HH:MM', de 00:00 a 23:59.
const horaValida = (hora) => typeof hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);

// Un texto corto en un solo renglón: sin saltos ni espacios de más.
const enUnRenglon = (texto, largo) => (typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim().slice(0, largo).trim() : '');

// Devuelve el movimiento sólo con los campos conocidos y bien formados, o null si no se
// puede usar. Todo lo que viene de afuera (del servidor, de otro dispositivo, de lo guardado
// en el navegador) pasa por acá.
export function limpiarMovimiento(m) {
  if (!m || typeof m.id !== 'string' || m.id.length < 1 || m.id.length > 64) return null;
  if (!esInstante(m.modificada)) return null;

  // Uno eliminado viaja como "lápida": sólo el id y cuándo se borró.
  if (m.borrada === true) return { id: m.id, borrada: true, modificada: m.modificada };

  const concepto = typeof m.concepto === 'string' ? m.concepto.trim().slice(0, LARGO_MAXIMO_DEL_CONCEPTO) : '';
  if (!concepto || !TIPOS_DE_MOVIMIENTO.includes(m.tipo) || !fechaValida(m.fecha)) return null;
  const original = typeof m.original === 'string' ? m.original.trim().slice(0, LARGO_MAXIMO_DEL_CONCEPTO) : '';
  if (!Number.isSafeInteger(m.monto) || m.monto <= 0 || m.monto > MONTO_MAXIMO) return null;

  return {
    id: m.id,
    tipo: m.tipo,
    concepto,
    // El nombre con que vino de la cuenta, si después se le puso otro más claro ("Compra"
    // pasó a ser "Pago de multas"). Vacío si nunca se le cambió.
    original: original === concepto ? '' : original,
    monto: m.monto, // en centavos, siempre positivo: el tipo dice si entra o sale
    fecha: m.fecha, // 'AAAA-MM-DD'
    // A qué hora fue ('HH:MM') y dónde, si la cuenta de donde se trajo lo dice. Ayudan a
    // acordarse de qué fue el gasto. Los trae el importador; desde la app no se editan.
    hora: horaValida(m.hora) ? m.hora : '',
    lugar: enUnRenglon(m.lugar, LARGO_MAXIMO_DEL_LUGAR),
    // De dónde salió, si se trajo de una cuenta ("Mercado Pago", "Santander"). Vacío en los
    // que se cargan a mano.
    origen: typeof m.origen === 'string' ? m.origen.trim().slice(0, LARGO_MAXIMO_DEL_ORIGEN) : '',
    // Lo demás que dice la cuenta sobre la operación, además del nombre: qué clase de
    // operación fue, con qué se pagó, la dirección del local, el rubro. Ayuda a reconocer
    // el gasto. Lo trae el importador; desde la app no se edita.
    datos: typeof m.datos === 'string' ? m.datos.trim().slice(0, LARGO_MAXIMO_DE_LOS_DATOS) : '',
    // El tipo de gasto elegido a mano: uno de los de siempre o uno propio ("Cochera").
    // Vacío: se usa el que sugiere el nombre (categorias.js).
    categoria: categoriaLimpia(m.categoria),
    // Fijo, del día a día u ocasional, si se eligió a mano. Vacío: lo sugerido
    // (frecuencia.js).
    frecuencia: esFrecuencia(m.frecuencia) ? m.frecuencia : '',
    // Una nota propia sobre el movimiento: qué fue, para acordarse después. No sale de la
    // cuenta de donde se trajo, la escribe quien usa la app.
    nota: notaLimpia(m.nota),
    // Si al cargarlo se le puso un nombre o un tipo por una suposición (por la dirección
    // del local, por ejemplo), acá dice cuál y por qué. Mientras tenga algo, el movimiento
    // está «a revisar»; al darlo por bueno o corregirlo, queda vacío.
    revisar: enUnRenglon(m.revisar, LARGO_MAXIMO_DE_LO_SUPUESTO),
    creada: esInstante(m.creada) ? m.creada : m.modificada,
    modificada: m.modificada,
  };
}

// Revisa lo que llega del formulario. Devuelve los datos ya limpios y, por cada campo con
// problemas, un mensaje para mostrar.
export function normalizarMovimiento(entrada) {
  const errores = {};

  const concepto = String(entrada.concepto ?? '').trim().slice(0, LARGO_MAXIMO_DEL_CONCEPTO);
  if (!concepto) errores.concepto = 'Falta escribir de qué es el movimiento.';

  const tipo = TIPOS_DE_MOVIMIENTO.includes(entrada.tipo) ? entrada.tipo : 'gasto';

  const monto = leerMonto(entrada.monto);
  if (monto === null || monto <= 0 || monto > MONTO_MAXIMO) errores.monto = 'Falta un monto válido, mayor que cero.';

  const fecha = String(entrada.fecha ?? '');
  const p = fechaValida(fecha) ? partes(`${fecha}T00:00`) : null;
  if (!p || p.anio < 2000 || p.anio > 2200) errores.fecha = 'Falta una fecha válida.';

  // Sólo los gastos llevan categoría. Vacía quiere decir "la que sugiera el nombre".
  const categoria = tipo === 'gasto' ? categoriaLimpia(entrada.categoria) : '';
  // Lo mismo con la clase (fijo, día a día, ocasional): vacía es "la sugerida".
  const frecuencia = tipo === 'gasto' && esFrecuencia(entrada.frecuencia) ? entrada.frecuencia : '';

  return { errores, datos: { tipo, concepto, monto, fecha, categoria, frecuencia, nota: notaLimpia(String(entrada.nota ?? '')) } };
}

// `datos` es lo que devuelve normalizarMovimiento(); `reloj` es { local, instante }.
// Uno cargado a mano no tiene origen: eso es para los que se traen de una cuenta.
export function crearMovimiento(datos, { id, reloj }) {
  return { id, categoria: '', frecuencia: '', nota: '', ...datos, original: '', hora: '', lugar: '', origen: '', datos: '', revisar: '', creada: reloj.instante, modificada: reloj.instante };
}

// Le pone otro nombre a un movimiento sin perder el que traía de la cuenta: ese queda en
// `original`. Si ya se lo había renombrado antes, el original sigue siendo el primero; si
// se le vuelve a poner el nombre original, deja de haber dos. Los cargados a mano no
// tienen un nombre "de la cuenta" que guardar.
export function renombrarMovimiento(movimiento, concepto) {
  const nuevo = String(concepto ?? '').trim().slice(0, LARGO_MAXIMO_DEL_CONCEPTO);
  if (!nuevo || nuevo === movimiento.concepto) return movimiento;
  const original = movimiento.original || (movimiento.origen ? movimiento.concepto : '');
  return { ...movimiento, concepto: nuevo, original: original === nuevo ? '' : original };
}

export function editarMovimiento(movimiento, datos, { reloj }) {
  const renombrado = renombrarMovimiento(movimiento, datos.concepto ?? movimiento.concepto);
  return { ...renombrado, ...datos, concepto: renombrado.concepto, modificada: reloj.instante };
}

// Al eliminar queda una lápida, para que el borrado llegue a los demás dispositivos.
export function borrarMovimiento(movimiento, { reloj }) {
  return { id: movimiento.id, borrada: true, modificada: reloj.instante };
}

const esDelMes = (movimiento, { anio, mes }) =>
  movimiento.fecha.startsWith(`${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-`);

// Lo que la pantalla muestra y cuenta: todo, o sólo los gastos cuando los ingresos están
// ocultos. No toca lo guardado: los ingresos siguen estando, sólo que no se ven.
export const aLaVista = (movimientos, { conIngresos }) => (conIngresos ? movimientos : movimientos.filter((m) => m.tipo !== 'ingreso'));

// Para ordenar del más reciente al más viejo: por día, dentro del día por la hora (los que
// no la tienen van al final de su día) y, a igualdad, primero el último que se cargó.
export const masNuevoPrimero = (a, b) =>
  b.fecha.localeCompare(a.fecha) ||
  String(b.hora ?? '').localeCompare(String(a.hora ?? '')) ||
  String(b.creada).localeCompare(String(a.creada));

// Los movimientos de un mes, del más reciente al más viejo.
export function movimientosDelMes(movimientos, mes) {
  return movimientos.filter((m) => !m.borrada && esDelMes(m, mes)).sort(masNuevoPrimero);
}

// Cuánto entró, cuánto salió y cuánto quedó. Todo en centavos.
export function totales(movimientos) {
  let ingresos = 0;
  let gastos = 0;
  for (const m of movimientos) {
    if (m.borrada) continue;
    if (m.tipo === 'ingreso') ingresos += m.monto;
    else gastos += m.monto;
  }
  return { ingresos, gastos, saldo: ingresos - gastos };
}

// Qué parte de lo que entró se fue en gastos, en porcentaje redondeado. Null si no entró
// nada: sin ingresos no hay contra qué comparar.
export function proporcionDeGastos({ ingresos, gastos }) {
  if (ingresos <= 0) return null;
  return Math.round((gastos / ingresos) * 100);
}

// Los totales de varios meses seguidos, terminando en `ultimoMes`, para el gráfico. Con
// `claseDe(gasto)` (que dice 'fijo', 'diario' u 'ocasional') cada mes trae además cuánto de
// sus gastos son fijos (`fijos`) y cuánto del día a día (`diarios`); el resto es ocasional.
export function serieDeMeses(movimientos, ultimoMes, cantidad = 6, claseDe = null) {
  const serie = [];
  for (let i = cantidad - 1; i >= 0; i -= 1) {
    const mes = moverMes(ultimoMes, -i);
    const delMes = movimientos.filter((m) => !m.borrada && esDelMes(m, mes));
    const punto = { mes, ...totales(delMes) };
    if (claseDe) {
      const suma = (clase) => delMes.filter((m) => m.tipo === 'gasto' && claseDe(m) === clase).reduce((total, m) => total + m.monto, 0);
      punto.fijos = suma('fijo');
      punto.diarios = suma('diario');
    }
    serie.push(punto);
  }
  return serie;
}
