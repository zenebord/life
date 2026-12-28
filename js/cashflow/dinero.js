// Plata: cómo se lee lo que escribe la persona y cómo se muestra. Por dentro los montos
// son siempre centavos enteros, para que las sumas no arrastren errores de decimales.

// Lee un monto escrito a mano y lo devuelve en centavos, o null si no se entiende.
// Acepta "125000", "125.000", "125.000,50", "1250,5", "$ 3.500" y también "1250.50".
export function leerMonto(texto) {
  const limpio = String(texto ?? '').replace(/[\s$]/g, '');
  if (!/^\d[\d.,]*$/.test(limpio)) return null;

  const coma = limpio.lastIndexOf(',');
  const punto = limpio.lastIndexOf('.');
  let entero = limpio;
  let decimales = '';

  if (coma !== -1) {
    // Con coma, la coma separa los decimales y los puntos son de miles.
    if (limpio.indexOf(',') !== coma) return null;
    entero = limpio.slice(0, coma).replaceAll('.', '');
    decimales = limpio.slice(coma + 1);
  } else if (punto !== -1) {
    // Sólo puntos: "125.000" son miles; "12.5" o "1250.50" llevan decimales.
    const despues = limpio.slice(punto + 1);
    const variosPuntos = limpio.indexOf('.') !== punto;
    if (variosPuntos || despues.length === 3) {
      if (!/^\d{1,3}(\.\d{3})+$/.test(limpio)) return null;
      entero = limpio.replaceAll('.', '');
    } else {
      entero = limpio.slice(0, punto);
      decimales = despues;
    }
  }

  if (!/^\d+$/.test(entero) || !/^\d{0,2}$/.test(decimales)) return null;
  const centavos = Number(entero) * 100 + Number(decimales.padEnd(2, '0') || 0);
  return Number.isSafeInteger(centavos) ? centavos : null;
}

const conMiles = (entero) => String(entero).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// "$ 125.000" o "$ 125.000,50". Los centavos sólo aparecen si los hay.
export function formatearMonto(centavos) {
  const absoluto = Math.abs(centavos);
  const resto = absoluto % 100;
  const texto = `$ ${conMiles(Math.floor(absoluto / 100))}${resto ? `,${String(resto).padStart(2, '0')}` : ''}`;
  return centavos < 0 ? `−${texto}` : texto;
}

// Con el signo siempre a la vista: "+$ 125.000" o "−$ 80.000".
export function formatearConSigno(centavos) {
  return centavos > 0 ? `+${formatearMonto(centavos)}` : formatearMonto(centavos);
}

// Para escribir en un campo: "125000" o "125000,50", sin signo de pesos ni puntos.
export function montoParaEditar(centavos) {
  const resto = centavos % 100;
  return `${Math.floor(centavos / 100)}${resto ? `,${String(resto).padStart(2, '0')}` : ''}`;
}

// Versión corta para ejes de gráficos: "$ 1,2 M", "$ 850 mil", "$ 900".
export function montoCorto(centavos) {
  const pesos = Math.abs(centavos) / 100;
  const signo = centavos < 0 ? '−' : '';
  const unDecimal = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  if (pesos >= 1_000_000) return `${signo}$ ${unDecimal(pesos / 1_000_000)} M`;
  if (pesos >= 1_000) return `${signo}$ ${unDecimal(pesos / 1_000)} mil`;
  return `${signo}$ ${Math.round(pesos)}`;
}
