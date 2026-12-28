// Movimientos de ejemplo, para ver cómo funciona Cash flow antes de cargar nada.
// No se guardan en ningún lado: se arman al momento y desaparecen apenas se carga el primer
// movimiento propio. En pantalla van siempre marcados como ejemplos.

import { moverMes } from '../tareas/calendario.js?v=9ee4e510';

const INSTANTE = '2000-01-01T00:00:00.000Z';

// Lo de un mes típico: [día, tipo, concepto, pesos].
const MES_TIPICO = [
  [1, 'ingreso', 'Sueldo', 1_450_000],
  [3, 'gasto', 'Alquiler', 520_000],
  [5, 'gasto', 'Expensas', 98_000],
  [8, 'gasto', 'Supermercado', 164_000],
  [10, 'gasto', 'Luz', 41_500],
  [10, 'gasto', 'Internet', 32_000],
  [12, 'gasto', 'Cochera', 60_000],
  [15, 'ingreso', 'Trabajo independiente', 280_000],
  [18, 'gasto', 'Gimnasio', 38_000],
  [22, 'gasto', 'Supermercado', 151_000],
  [26, 'gasto', 'Salidas', 87_000],
];

// Un poco de variación de un mes a otro, para que el gráfico no salga plano. Los valores
// son fijos (no al azar): los ejemplos se ven iguales cada vez que se abre la app.
const VARIACION = [1, 0.93, 1.08, 0.97, 1.12, 1.04];

const dos = (n) => String(n).padStart(2, '0');

// Ejemplos para los seis meses que terminan en `mesActual` ({ anio, mes }). En el mes
// actual sólo aparecen los que ya "pasaron" según `diaDeHoy`.
export function movimientosDeEjemplo(mesActual, diaDeHoy = 31) {
  const ejemplos = [];
  for (let atras = 5; atras >= 0; atras -= 1) {
    const { anio, mes } = moverMes(mesActual, -atras);
    const factor = VARIACION[atras];
    MES_TIPICO.forEach(([dia, tipo, concepto, pesos], i) => {
      if (atras === 0 && dia > diaDeHoy) return;
      // El sueldo y el alquiler no cambian mes a mes; el resto varía un poco.
      const fijo = concepto === 'Sueldo' || concepto === 'Alquiler';
      const monto = Math.round((fijo ? pesos : pesos * factor) / 500) * 500 * 100;
      ejemplos.push({
        id: `ejemplo-${anio}-${dos(mes)}-${i}`,
        tipo,
        concepto,
        monto,
        fecha: `${anio}-${dos(mes)}-${dos(dia)}`,
        creada: INSTANTE,
        modificada: INSTANTE,
        ejemplo: true,
      });
    });
  }
  return ejemplos;
}
