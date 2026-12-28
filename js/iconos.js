// Íconos de línea dibujados a mano (sin librería), para usar desde el código.

const NS = 'http://www.w3.org/2000/svg';

const TRAZOS = {
  campana: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  sobre: ['M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z', 'M3.5 7.5l8.5 6 8.5-6'],
  repetir: ['M17 2l4 4-4 4', 'M3 11v-1a4 4 0 0 1 4-4h14', 'M7 22l-4-4 4-4', 'M21 13v1a4 4 0 0 1-4 4H3'],
  tilde: ['M5 12.5l4.5 4.5L19 7.5'],
  izquierda: ['M15 6l-6 6 6 6'],
  derecha: ['M9 6l6 6-6 6'],
  cerrar: ['M6 6l12 12', 'M18 6L6 18'],
  lupa: ['M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z', 'M20 20l-3.5-3.5'],
  arriba: ['M12 19V5', 'M6 11l6-6 6 6'],
  abajo: ['M12 5v14', 'M6 13l6 6 6-6'],
  nubeTachada: ['M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1 .5 8.5H7z', 'M4 3l16 18'],
  info: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 11v6', 'M12 7.5h.01'],
  mas: ['M12 5v14', 'M5 12h14'],
  lapiz: ['M16.5 3.5a2.1 2.1 0 0 1 3 3L7.5 18.5l-4 1 1-4L16.5 3.5z'],
  lugar: ['M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z', 'M12 12.4a2.4 2.4 0 1 0 0-4.8a2.4 2.4 0 0 0 0 4.8z'],
  alerta: ['M12 9v4', 'M12 17h.01', 'M10.3 3.9L2.5 17.5a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'],
};

function lienzo(tamano) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', tamano);
  svg.setAttribute('height', tamano);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

export function icono(nombre, tamano = 15, grosor = 2.2) {
  const svg = lienzo(tamano);
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', grosor);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of TRAZOS[nombre]) {
    const trazo = document.createElementNS(NS, 'path');
    trazo.setAttribute('d', d);
    svg.append(trazo);
  }
  return svg;
}

// El de "hecha": un círculo lleno del color del texto con el tilde calado en `colorDelTilde`.
export function iconoHecha(tamano, colorDelTilde) {
  const svg = lienzo(tamano);
  const circulo = document.createElementNS(NS, 'circle');
  circulo.setAttribute('cx', 12);
  circulo.setAttribute('cy', 12);
  circulo.setAttribute('r', 11);
  circulo.setAttribute('fill', 'currentColor');
  const tilde = document.createElementNS(NS, 'path');
  tilde.setAttribute('d', 'M6.5 12.5l3.6 3.6L17.5 8.6');
  tilde.setAttribute('stroke', colorDelTilde);
  tilde.setAttribute('stroke-width', 3);
  tilde.setAttribute('stroke-linecap', 'round');
  tilde.setAttribute('stroke-linejoin', 'round');
  svg.append(circulo, tilde);
  return svg;
}
