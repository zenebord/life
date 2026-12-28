// Generador de códigos QR, sin dependencias. Hace lo justo para mostrar una dirección
// corta en pantalla: modo byte, corrección de errores baja (nivel L) y versiones 1 a 5,
// que con ese nivel llevan todos los datos en un solo bloque. Entran hasta 106 bytes.
//
// Sigue el estándar ISO/IEC 18004. Las coordenadas son (x, y) = (columna, fila).

// Por versión: cuántos bytes lleva de datos y cuántos de corrección de errores (nivel L).
const VERSIONES = [null, [19, 7], [34, 10], [55, 15], [80, 20], [108, 26]];

// ---------- Corrección de errores (Reed-Solomon sobre el cuerpo de 256 elementos) ----------

function multiplicar(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

// El polinomio por el que se divide: (x - 1)(x - 2)(x - 4)… con `grado` factores.
function divisor(grado) {
  const coeficientes = new Array(grado).fill(0);
  coeficientes[grado - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grado; i += 1) {
    for (let j = 0; j < grado; j += 1) {
      coeficientes[j] = multiplicar(coeficientes[j], raiz);
      if (j + 1 < grado) coeficientes[j] ^= coeficientes[j + 1];
    }
    raiz = multiplicar(raiz, 0x02);
  }
  return coeficientes;
}

// Los bytes de corrección son el resto de dividir los datos por ese polinomio.
function resto(datos, coeficientes) {
  const resultado = new Array(coeficientes.length).fill(0);
  for (const byte of datos) {
    const factor = byte ^ resultado.shift();
    resultado.push(0);
    coeficientes.forEach((coeficiente, i) => {
      resultado[i] ^= multiplicar(coeficiente, factor);
    });
  }
  return resultado;
}

// ---------- Del texto a los bytes que van en el código ----------

// Devuelve { version, datos, correccion }. Se exporta para poder probarlo.
export function palabras(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  const version = VERSIONES.findIndex((v) => v && 4 + 8 + bytes.length * 8 <= v[0] * 8);
  if (version < 1) throw new Error('El texto es demasiado largo para un código QR.');
  const [cantidadDeDatos, cantidadDeCorreccion] = VERSIONES[version];

  const bits = [];
  const agregar = (valor, largo) => {
    for (let i = largo - 1; i >= 0; i -= 1) bits.push((valor >>> i) & 1);
  };
  agregar(0b0100, 4); // modo byte
  agregar(bytes.length, 8);
  for (const byte of bytes) agregar(byte, 8);
  agregar(0, Math.min(4, cantidadDeDatos * 8 - bits.length)); // terminador
  agregar(0, (8 - (bits.length % 8)) % 8); // hasta completar el byte

  const datos = [];
  for (let i = 0; i < bits.length; i += 8) {
    datos.push(bits.slice(i, i + 8).reduce((numero, bit) => (numero << 1) | bit, 0));
  }
  // Lo que sobra se rellena alternando dos bytes fijos.
  for (let relleno = 0xec; datos.length < cantidadDeDatos; relleno ^= 0xec ^ 0x11) datos.push(relleno);

  return { version, datos, correccion: resto(datos, divisor(cantidadDeCorreccion)) };
}

// ---------- El dibujo ----------

// Las ocho máscaras posibles: invierten algunos módulos para que el dibujo no tenga zonas
// lisas ni formas que confundan al lector. Se prueba cada una y queda la que mejor puntúa.
const MASCARAS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Cuánto "molesta" un dibujo al lector, según las cuatro reglas del estándar. Menos es mejor.
function penalizacion(modulos) {
  const n = modulos.length;
  let total = 0;

  const lineas = [];
  for (let i = 0; i < n; i += 1) {
    lineas.push(modulos[i]);
    lineas.push(modulos.map((fila) => fila[i]));
  }
  for (const linea of lineas) {
    // Corridas de cinco o más módulos iguales.
    let corrida = 1;
    for (let i = 1; i <= n; i += 1) {
      if (i < n && linea[i] === linea[i - 1]) {
        corrida += 1;
      } else {
        if (corrida >= 5) total += 3 + (corrida - 5);
        corrida = 1;
      }
    }
    // Dibujos parecidos a los cuadrados de las esquinas.
    const texto = linea.map((oscuro) => (oscuro ? '1' : '0')).join('');
    for (const patron of ['10111010000', '00001011101']) {
      for (let desde = texto.indexOf(patron); desde !== -1; desde = texto.indexOf(patron, desde + 1)) total += 40;
    }
  }

  // Bloques de 2 × 2 del mismo color.
  let oscuros = 0;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (modulos[y][x]) oscuros += 1;
      if (x + 1 < n && y + 1 < n) {
        const color = modulos[y][x];
        if (color === modulos[y][x + 1] && color === modulos[y + 1][x] && color === modulos[y + 1][x + 1]) total += 3;
      }
    }
  }

  // Que oscuros y claros estén parejos.
  total += (Math.ceil(Math.abs(oscuros * 20 - n * n * 10) / (n * n)) - 1) * 10;
  return total;
}

// Devuelve el código como una grilla: `modulos[y][x]` es true donde va un cuadradito oscuro.
export function matrizQr(texto) {
  const { version, datos, correccion } = palabras(texto);
  const tamano = version * 4 + 17;
  const modulos = Array.from({ length: tamano }, () => new Array(tamano).fill(false));
  // Los módulos "fijos" son parte de la estructura del código, no de los datos.
  const fijos = Array.from({ length: tamano }, () => new Array(tamano).fill(false));
  const fijar = (x, y, oscuro) => {
    modulos[y][x] = oscuro;
    fijos[y][x] = true;
  };

  // Líneas de sincronismo: una fila y una columna que alternan oscuro y claro.
  for (let i = 0; i < tamano; i += 1) {
    fijar(6, i, i % 2 === 0);
    fijar(i, 6, i % 2 === 0);
  }

  // Los tres cuadrados grandes de las esquinas, con su borde claro.
  for (const [cx, cy] of [[3, 3], [tamano - 4, 3], [3, tamano - 4]]) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const x = cx + dx;
        const y = cy + dy;
        const distancia = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < tamano && y >= 0 && y < tamano) fijar(x, y, distancia !== 2 && distancia !== 4);
      }
    }
  }

  // El cuadrado chico de alineación, abajo a la derecha (desde la versión 2).
  if (version >= 2) {
    const centro = tamano - 7;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        fijar(centro + dx, centro + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }

  // La "información de formato": dice el nivel de corrección y la máscara usada. Son 15
  // bits (5 de dato y 10 de control) que van escritos dos veces, junto a las esquinas.
  function dibujarFormato(mascara) {
    const dato = (0b01 << 3) | mascara; // 01 = nivel L
    let control = dato;
    for (let i = 0; i < 10; i += 1) control = (control << 1) ^ ((control >>> 9) * 0x537);
    const bits = ((dato << 10) | control) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) !== 0;

    for (let i = 0; i <= 5; i += 1) fijar(8, i, bit(i));
    fijar(8, 7, bit(6));
    fijar(8, 8, bit(7));
    fijar(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) fijar(14 - i, 8, bit(i));

    for (let i = 0; i < 8; i += 1) fijar(tamano - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) fijar(8, tamano - 15 + i, bit(i));
    fijar(8, tamano - 8, true); // este módulo va siempre oscuro
  }
  dibujarFormato(0); // reserva el lugar; el valor definitivo se escribe al final

  // Los datos se acomodan de a dos columnas, de derecha a izquierda, subiendo y bajando
  // en zigzag y salteando los módulos fijos.
  const bytes = [...datos, ...correccion];
  let i = 0;
  for (let derecha = tamano - 1; derecha >= 1; derecha -= 2) {
    if (derecha === 6) derecha = 5; // la columna 6 es la línea de sincronismo
    for (let paso = 0; paso < tamano; paso += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = derecha - j;
        const haciaArriba = ((derecha + 1) & 2) === 0;
        const y = haciaArriba ? tamano - 1 - paso : paso;
        if (!fijos[y][x] && i < bytes.length * 8) {
          modulos[y][x] = ((bytes[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
          i += 1;
        }
      }
    }
  }

  const aplicar = (mascara) => {
    for (let y = 0; y < tamano; y += 1) {
      for (let x = 0; x < tamano; x += 1) {
        if (!fijos[y][x] && MASCARAS[mascara](x, y)) modulos[y][x] = !modulos[y][x];
      }
    }
  };

  let mejor = 0;
  let menor = Infinity;
  for (let mascara = 0; mascara < MASCARAS.length; mascara += 1) {
    aplicar(mascara);
    dibujarFormato(mascara);
    const puntos = penalizacion(modulos);
    if (puntos < menor) {
      menor = puntos;
      mejor = mascara;
    }
    aplicar(mascara); // aplicarla otra vez la deshace
  }
  aplicar(mejor);
  dibujarFormato(mejor);

  return { tamano, modulos };
}

// El código como dibujo SVG, con el margen blanco que necesitan los lectores.
const MARGEN = 4;

export function svgDeQr(texto) {
  const { tamano, modulos } = matrizQr(texto);
  let trazo = '';
  for (let y = 0; y < tamano; y += 1) {
    for (let x = 0; x < tamano; x += 1) {
      if (modulos[y][x]) trazo += `M${x + MARGEN},${y + MARGEN}h1v1h-1z`;
    }
  }
  const lado = tamano + MARGEN * 2;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${lado} ${lado}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const fondo = document.createElementNS(NS, 'rect');
  fondo.setAttribute('width', lado);
  fondo.setAttribute('height', lado);
  fondo.setAttribute('fill', '#FFFFFF');
  const dibujo = document.createElementNS(NS, 'path');
  dibujo.setAttribute('d', trazo);
  dibujo.setAttribute('fill', '#000000');
  svg.append(fondo, dibujo);
  return svg;
}
