// La parte de «Análisis» de la vista del año: dibuja lo que calcula analisis.js. Son
// tarjetas cortas: un título, una frase con el número que importa y una lista de pocos
// renglones. Lo que se puede ir a ver (un tipo de gasto, los fijos, un comercio) es un
// botón que lleva a la lista de movimientos con eso elegido.

import { el } from '../dom.js?v=9ee4e510';
import { mesCorto } from '../tareas/textos.js?v=9ee4e510';
import { formatearMonto } from './dinero.js?v=9ee4e510';
import { avisosDelAnalisis, focosDelAnalisis, mesEnPalabras, tramoEnPalabras } from './analisis.js?v=9ee4e510';

// En pesos enteros: en un promedio, los centavos sólo distraen.
const enPesos = (centavos) => formatearMonto(Math.round(centavos / 100) * 100);
const conMayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
const conSigno = (numero) => `${numero > 0 ? '+' : numero < 0 ? '−' : ''}${Math.abs(numero)} %`;
const tantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
// '2026-12-11' → "11 dic"
const diaCorto = (fecha) => `${Number(fecha.slice(8, 10))} ${mesCorto(Number(fecha.slice(5, 7))).toLowerCase()}`;

function bloque(titulo, piezas, { ancho = false, nivel = 'h3' } = {}) {
  const seccion = el('section', `analisis-bloque${ancho ? ' analisis-ancho' : ''}`);
  seccion.append(el(nivel, '', titulo), ...piezas.filter(Boolean));
  return seccion;
}

const entrada = (texto) => el('p', 'analisis-entrada', texto);

// Un renglón de una lista: a la izquierda qué es (y un detalle), a la derecha cuánto (y una
// nota). Con `alTocar`, es un botón. Con `parte` (0 a 100), lleva una barra debajo.
function renglon({ nombre, detalle = '', monto, nota = '', alTocar = null, parte = null }) {
  const cuerpo = el(alTocar ? 'button' : 'div', 'analisis-renglon');
  if (alTocar) {
    cuerpo.type = 'button';
    cuerpo.addEventListener('click', alTocar);
  }
  const que = el('span', 'analisis-que');
  que.append(el('span', 'analisis-nombre', nombre));
  if (detalle) que.append(el('small', '', detalle));
  const cuanto = el('span', 'analisis-cuanto');
  cuanto.append(el('b', '', monto));
  if (nota) cuanto.append(el('small', '', nota));
  cuerpo.append(que, cuanto);
  const li = el('li');
  li.append(cuerpo);
  if (parte !== null) {
    const barra = el('span', 'analisis-barra');
    barra.setAttribute('aria-hidden', 'true');
    const relleno = el('span');
    relleno.style.width = `${Math.max(1, parte)}%`;
    barra.append(relleno);
    li.append(barra);
  }
  return li;
}

function lista(renglones) {
  const ul = el('ul', 'analisis-lista');
  ul.append(...renglones);
  return ul;
}

// - `a`: lo que devuelve analizarAnio (o null si ese año no hay gastos).
// - `deQue`: de qué son los gastos cuando hay algo elegido en las tarjetas ('' si es todo).
// - `alVer(ver)`: se pidió ir a ver unos gastos; `ver` es { categoria }, { frecuencia },
//   { buscar } o { revisar: true }.
export function pintarAnalisis($caja, a, { deQue = '', alVer }) {
  if (!a) {
    $caja.replaceChildren();
    return;
  }
  const { completos, conDatos } = a.meses;
  const piezas = [];

  // ----- El año en números
  const cifra = (rotulo, valor, detalle) => {
    const caja = el('div');
    caja.append(el('dt', '', rotulo), el('dd', '', valor), el('small', '', detalle));
    return caja;
  };
  const cifras = el('dl', 'analisis-cifras');
  cifras.append(
    cifra('Gastaste', enPesos(a.total), `${tantos(a.cuantos, 'gasto', 'gastos')} en ${tantos(conDatos.length, 'mes', 'meses')}`),
    cifra('Por mes', enPesos(a.porMes), `promedio de ${tantos(completos.length, 'mes completo', 'meses completos')}`),
  );
  if (a.masCaro && a.masBarato) {
    cifras.append(
      cifra('Mes más caro', conMayuscula(mesEnPalabras(a.masCaro.mes)), enPesos(a.masCaro.total)),
      cifra('Mes más barato', conMayuscula(mesEnPalabras(a.masBarato.mes)), enPesos(a.masBarato.total)),
    );
  }
  const reparto = a.clases
    .filter((clase) => clase.total > 0)
    .map((clase) => `${{ fijo: 'fijos', diario: 'día a día', ocasional: 'ocasionales' }[clase.clave]} ${clase.parte} %`)
    .join(' · ');
  const deMitades = a.mitades && a.mitades.cambio !== null
    ? `De ${tramoEnPalabras(a.mitades.antes)} a ${tramoEnPalabras(a.mitades.despues)}, lo gastado por mes pasó de ${enPesos(a.mitades.porMesAntes)} a ${enPesos(a.mitades.porMesDespues)} (${conSigno(a.mitades.cambio)}).`
    : '';
  const avisos = el('ul', 'analisis-avisos');
  avisos.append(...avisosDelAnalisis(a).map((texto) => el('li', '', texto)));
  piezas.push(bloque(`Análisis de ${a.anio}${deQue ? `: ${deQue}` : ''}`, [cifras, entrada(`${deMitades} Reparto: ${reparto}.`.trim()), avisos], { ancho: true, nivel: 'h2' }));

  // ----- Por dónde empezar
  const focos = focosDelAnalisis(a);
  if (focos.length > 0) {
    const ol = el('ol', 'analisis-focos');
    for (const foco of focos) {
      const li = el('li');
      li.append(el('strong', '', foco.titulo), el('p', '', foco.texto));
      if (foco.probar.length > 0) {
        const probar = el('ul', 'analisis-probar');
        probar.setAttribute('aria-label', 'Para probar');
        probar.append(...foco.probar.map((idea) => el('li', '', idea)));
        li.append(el('span', 'analisis-probar-rotulo', 'Para probar'), probar);
      }
      if (foco.ver) {
        const ver = el('button', 'ver-mas', 'Ver esos gastos');
        ver.type = 'button';
        ver.addEventListener('click', () => alVer(foco.ver));
        li.append(ver);
      }
      ol.append(li);
    }
    piezas.push(bloque('Dónde enfocarse', [entrada('De lo que mueve más plata a lo que menos, con algo para probar en cada uno. Son ideas generales a partir de tus números: vos sabés qué se puede tocar y qué no. Con uno o dos por mes alcanza.'), ol], { ancho: true }));
  }

  // ----- En qué se va
  if (a.tipos.length > 0) {
    const mayor = a.tipos[0].total;
    piezas.push(bloque('En qué se va', [
      a.tipos.length > 3 ? entrada(`Los tres primeros son el ${a.deLosTresPrimeros} % de lo que gastás.`) : null,
      lista(a.tipos.map((tipo) => renglon({
        nombre: tipo.nombre,
        detalle: `${tantos(tipo.cuantos, 'gasto', 'gastos')} · ${enPesos(tipo.porMes)} por mes`,
        monto: enPesos(tipo.total),
        nota: `${tipo.parte} %`,
        parte: Math.round((tipo.total / mayor) * 100),
        alTocar: () => alVer({ categoria: tipo.clave }),
      }))),
    ]));
  }

  // ----- Lo que subió y lo que bajó
  if (a.mitades && a.suben.length + a.bajan.length > 0) {
    const deCambio = (tipo) => renglon({
      nombre: tipo.nombre,
      detalle: `de ${enPesos(tipo.antes)} a ${enPesos(tipo.despues)} por mes`,
      monto: tipo.cambio === null ? 'nuevo' : conSigno(tipo.cambio),
      nota: `${tipo.diferencia > 0 ? '+' : '−'}${enPesos(Math.abs(tipo.diferencia))} por mes`,
      alTocar: () => alVer({ categoria: tipo.clave }),
    });
    piezas.push(bloque('Lo que subió y lo que bajó', [
      entrada(`De ${tramoEnPalabras(a.mitades.antes)} a ${tramoEnPalabras(a.mitades.despues)}${a.mitades.cambio === null || a.unSoloTipo ? '' : `; el total cambió ${conSigno(a.mitades.cambio)}`}.`),
      lista([...a.suben, ...a.bajan].map(deCambio)),
    ]));
  }

  // ----- Los fijos
  if (a.fijos.lista.length > 0) {
    piezas.push(bloque('Tus gastos fijos', [
      entrada(`${enPesos(a.fijos.porMes)} por mes, el ${a.fijos.parte} % de lo que gastás. Los más caros hoy:`),
      lista(a.fijos.lista.map((fijo) => renglon({
        nombre: fijo.nombre,
        detalle: fijo.tipo,
        monto: enPesos(fijo.ahora),
        nota: fijo.cambio === null ? 'por mes' : fijo.cambio === 0 ? 'por mes · sin cambios' : `por mes · ${conSigno(fijo.cambio)} en el año`,
        alTocar: () => alVer({ buscar: fijo.nombre }),
      }))),
    ]));
  }

  // ----- Lo que se compra seguido
  if (a.seguidos.length > 0) {
    piezas.push(bloque('Donde comprás seguido', [
      entrada('Sin contar los fijos. Cada compra es chica; juntas, no.'),
      lista(a.seguidos.map((lugar) => renglon({
        nombre: lugar.nombre,
        detalle: `${lugar.veces} veces · ${enPesos(lugar.cadaUna)} cada una`,
        monto: enPesos(lugar.total),
        alTocar: () => alVer({ buscar: lugar.nombre }),
      }))),
    ]));
  }

  // ----- Los gastos sueltos más grandes
  if (a.grandes.length > 0) {
    piezas.push(bloque('Los gastos sueltos más grandes', [
      entrada('No se repiten, pero explican los meses caros.'),
      lista(a.grandes.map((gasto) => renglon({ nombre: gasto.nombre, detalle: `${diaCorto(gasto.fecha)} · ${gasto.tipo}`, monto: enPesos(gasto.monto) }))),
    ]));
  }

  // ----- Plata que no compra nada
  if (a.noCompraNada.total > 0) {
    piezas.push(bloque('Plata que no compró nada', [
      entrada(`${enPesos(a.noCompraNada.total)} en el año.`),
      lista(a.noCompraNada.grupos.map((grupo) => renglon({
        nombre: grupo.nombre,
        detalle: `${tantos(grupo.cuantos, 'cargo', 'cargos')} en ${tantos(grupo.meses, 'mes', 'meses')}`,
        monto: enPesos(grupo.total),
      }))),
    ]));
  }

  // ----- Suscripciones
  if (a.suscripciones.lista.length > 0) {
    const { porMes, impuestos } = a.suscripciones;
    piezas.push(bloque('Suscripciones', [
      entrada(`${enPesos(porMes)} por mes en las que se cobran todos los meses${impuestos > 0 ? `, más ${enPesos(impuestos)} de impuestos` : ''}.`),
      lista(a.suscripciones.lista.map((s) => renglon({
        nombre: s.nombre,
        detalle: s.mensual ? `${tantos(s.meses, 'mes', 'meses')}${s.vigente ? '' : ` · el último, en ${mesEnPalabras(s.ultimoMes)}`}` : `un solo cobro, en ${mesEnPalabras(s.ultimoMes)}`,
        monto: enPesos(s.mensual ? s.ahora : s.enElUltimo),
        nota: s.mensual ? 'por mes' : '',
        alTocar: () => alVer({ buscar: s.nombre }),
      }))),
    ]));
  }

  // ----- Lo que el análisis no ve
  const { sinCategoria, transferencias, aRevisar } = a.pendientes;
  const pendientes = [
    sinCategoria.cuantos > 0 ? renglon({ nombre: 'Sin categoría', detalle: tantos(sinCategoria.cuantos, 'gasto', 'gastos'), monto: enPesos(sinCategoria.total), alTocar: () => alVer({ categoria: 'otros' }) }) : null,
    transferencias.cuantos > 0 ? renglon({ nombre: 'Transferencias a personas', detalle: tantos(transferencias.cuantos, 'gasto', 'gastos'), monto: enPesos(transferencias.total), alTocar: () => alVer({ categoria: 'transferencias' }) }) : null,
    aRevisar.cuantos > 0 ? renglon({ nombre: 'A revisar', detalle: `${tantos(aRevisar.cuantos, 'gasto', 'gastos')} con el tipo supuesto`, monto: enPesos(aRevisar.total), alTocar: () => alVer({ revisar: true }) }) : null,
  ].filter(Boolean);
  if (pendientes.length > 0) {
    piezas.push(bloque('Lo que este análisis no ve', [
      entrada(`Lo que no tiene un tipo no entra en ninguna cuenta de arriba${a.pendientes.parte > 0 ? `: es el ${a.pendientes.parte} % de tus gastos` : ''}. Al tocar uno se abre la lista para categorizarlo.`),
      lista(pendientes),
    ]));
  }

  const caja = el('div', 'analisis');
  caja.append(...piezas, el('p', 'analisis-pie', 'Son cuentas hechas con los gastos que cargaste, para ayudarte a mirar. No es asesoramiento financiero.'));
  $caja.replaceChildren(caja);
}
