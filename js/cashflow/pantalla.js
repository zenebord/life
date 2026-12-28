// Pantalla de la sección Cash flow: el mes que se mira, su resumen, el gráfico de los
// últimos meses y la lista de movimientos. Las cuentas están en modelo.js y dinero.js.

import { el } from '../dom.js?v=9ee4e510';
import { icono } from '../iconos.js?v=9ee4e510';
import { reloj, ahoraLocal, soloFecha, partes } from '../fechas.js?v=9ee4e510';
import { crearColeccion } from '../coleccion.js?v=9ee4e510';
import { mesDe, moverMes, mismoMes } from '../tareas/calendario.js?v=9ee4e510';
import { nombreDelMes, mesCorto, diaCorto } from '../tareas/textos.js?v=9ee4e510';
import {
  limpiarMovimiento, normalizarMovimiento, crearMovimiento, editarMovimiento, renombrarMovimiento, borrarMovimiento,
  movimientosDelMes, totales, serieDeMeses, proporcionDeGastos, aLaVista,
} from './modelo.js?v=9ee4e510';
import { formatearMonto, formatearConSigno, montoParaEditar, montoCorto } from './dinero.js?v=9ee4e510';
import { movimientosDeEjemplo } from './ejemplos.js?v=9ee4e510';
import {
  CATEGORIAS, CATEGORIA_POR_DEFECTO, categoriaDe, categoriaSugerida, categoriaParaGuardar, nombreDeCategoria, gastosPorCategoria,
  categoriasPropias, subcategoriasEnUso, categoriaParaCrear, conOtroTipo, CATEGORIAS_PENDIENTES, faltaCategorizar,
  esDeCategoria, categoriaPadre, esSubcategoria, nombreCortoDeCategoria, SEPARADOR_DE_SUBCATEGORIA,
  gastosPorFuente, fuenteDe, claseDeFuente, nombreBase, nombreSinSufijos, conLosSufijosDe, otrosConElMismoNombre,
  arbolDeCategorias, categoriasDeArriba, categoriasDeSiempre, categoriasApartadas, partesDeCategoria,
  limpiarCategoriasGuardadas, unirCategoriasGuardadas, usarCategoriasGuardadas, volverCategoriasGuardadas,
  editarCategoriaPropia, editarCategoriaDeSiempre, crearCategoria, eliminarCategoria, restaurarCategoria,
  ponerClaseDeCategoria, clasePuestaA, claseDeCategoria,
  usarLoElegido, pistaDe, aRevisar, gastosARevisar, confirmarSugeridos,
} from './categorias.js?v=9ee4e510';
import {
  habitosDeGasto, frecuenciaDe, frecuenciaSugerida, frecuenciaParaGuardar,
  nombreDeFrecuencia, nombreDeVarios, gastosPorFrecuencia, FRECUENCIAS,
} from './frecuencia.js?v=9ee4e510';
import { palabrasDe, coincide, masNuevosPrimero, porMes, porNombre, ordenarPor, alTocarColumna, ORDEN_INICIAL } from './busqueda.js?v=9ee4e510';
import { MOSTRAR_INGRESOS } from '../config.js?v=9ee4e510';
import { serieDelAnio, tramoConDatos, totalesDelAnio, alternarLinea } from './anual.js?v=9ee4e510';
import { dibujarLineas } from './grafico-anual.js?v=9ee4e510';
import { analizarAnio } from './analisis.js?v=9ee4e510';
import { pintarAnalisis } from './analisis-pantalla.js?v=9ee4e510';

export const CLAVE_DE_MOVIMIENTOS = 'life.movimientos.v1';
// Lo que se cambió de las categorías: nombres puestos, eliminadas, creadas a mano.
export const CLAVE_DE_CATEGORIAS = 'life.categorias.v1';

const MESES_DEL_GRAFICO = 6;
// Cuántos tipos de gasto se muestran antes de pedir "ver todos".
const CATEGORIAS_A_LA_VISTA = 6;
// Las tres líneas de la vista del año, en el orden de siempre. `clave` es el dato de cada
// mes (ver serieDelAnio) y `clase` le da el color.
const LINEAS_DEL_ANIO = [
  { clave: 'fijos', clase: 'clase-fijo', nombre: 'Fijos' },
  { clave: 'diarios', clase: 'clase-diario', nombre: 'Día a día' },
  { clave: 'ocasionales', clase: 'clase-ocasional', nombre: 'Ocasionales' },
];
// En el gráfico va además la línea del total del mes. No es una clase: va en el color de
// la tinta, un poco más gruesa.
const LINEA_DEL_TOTAL = { clave: 'gastos', clase: 'clase-total', nombre: 'Total' };
const LINEAS_DEL_GRAFICO = [...LINEAS_DEL_ANIO, LINEA_DEL_TOTAL];
const SEGUNDOS_ENTRE_SINCRONIZACIONES = 60;

// Un número que crece con el tiempo, para comparar meses entre sí.
const orden = ({ anio, mes }) => anio * 12 + mes;

function nuevoId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// `servicio` habla con la base de datos; `aviso` es el mensaje con "Deshacer" compartido.
export function iniciarCashflow({ deposito = localStorage, servicio, aviso }) {
  const $ = (id) => document.getElementById(id);
  const $lista = $('flujo-lista');
  const $filtros = [...document.querySelectorAll('[data-flujo]')];
  const $dialogo = $('dialogo-movimiento');
  const $form = $('formulario-movimiento');
  const campos = $form.elements;
  const $eliminar = $('eliminar-movimiento');

  const mesDeHoy = () => mesDe(ahoraLocal());

  const $seccion = $('seccion-cashflow');

  const estado = {
    vista: 'mes', // qué se mira: 'mes' o 'anio'
    enElAnio: 'lista', // del año, qué va en el medio: los movimientos ('lista'), el 'grafico' o el 'analisis'
    anio: mesDeHoy().anio, // el año que se mira en la vista del año
    mesDelAnio: null, // el mes marcado en el gráfico del año (0 a 11); null: el último con datos
    lineasDelAnio: LINEAS_DEL_GRAFICO.map((linea) => linea.clave), // las líneas del gráfico que se ven
    mes: mesDeHoy(), // el mes que se está mirando
    finDelGrafico: mesDeHoy(), // el último mes que muestra el gráfico
    filtro: 'todos', // por tipo de movimiento: 'todos', 'ingreso' o 'gasto'
    fuente: null, // filtro por fuente ("Mercado Pago"), o null
    categoria: null, // filtro por tipo de gasto ('supermercado'), o null
    frecuencia: null, // filtro por 'fijo', 'diario' u 'ocasional', o null
    revisar: false, // si se ven sólo los gastos con un tipo que la app supuso y falta revisar
    agrupar: 'fecha', // cómo se arma la lista: por 'fecha', por 'categoria' o por 'nombre'
    orden: ORDEN_INICIAL, // por qué columna van las filas de cada bloque, y hacia dónde
    todasLasCategorias: false, // si la tarjeta de tipos de gasto está desplegada entera
    busqueda: '', // lo escrito en el buscador
    editando: null, // id del movimiento abierto en el formulario, o null si es nuevo
  };

  // Lo que se cambió de las categorías se guarda en el dispositivo y viaja al servicio junto
  // con los movimientos. Apenas se lee, se pone en uso: de ahí salen los nombres y las listas.
  function categoriasDelDeposito() {
    try {
      return limpiarCategoriasGuardadas(JSON.parse(deposito.getItem(CLAVE_DE_CATEGORIAS) ?? 'null')?.categorias);
    } catch {
      return {};
    }
  }
  let categoriasGuardadas = categoriasDelDeposito();
  usarCategoriasGuardadas(categoriasGuardadas);
  function ponerCategoriasGuardadas(nuevas) {
    categoriasGuardadas = limpiarCategoriasGuardadas(nuevas);
    usarCategoriasGuardadas(categoriasGuardadas);
    try {
      deposito.setItem(CLAVE_DE_CATEGORIAS, JSON.stringify({ version: 1, categorias: categoriasGuardadas }));
    } catch {
      // Sin lugar para guardar: sigue valiendo mientras la página esté abierta.
    }
  }

  const coleccion = crearColeccion({
    deposito,
    clave: CLAVE_DE_MOVIMIENTOS,
    limpiar: limpiarMovimiento,
    // Sin conexión con la base, los movimientos quedan sólo en este dispositivo.
    subir: async (movimientos) => {
      if (!servicio.conectado()) return null;
      const respuesta = await servicio.sincronizarMovimientos(movimientos, categoriasGuardadas);
      // Las categorías como quedaron en la base, unidas con lo que se haya cambiado acá
      // mientras viajaba el pedido.
      if (respuesta?.categorias) {
        const unidas = unirCategoriasGuardadas(respuesta.categorias, categoriasGuardadas);
        if (JSON.stringify(unidas) !== JSON.stringify(categoriasGuardadas)) {
          ponerCategoriasGuardadas(unidas);
          pintar();
          if ($categorias.open) pintarArbolDeCategorias();
        }
      }
      return respuesta?.movimientos ?? [];
    },
    alCambiar: () => pintar(),
  });

  // Con los ingresos ocultos, lo que habla de ellos en la página (la leyenda del gráfico,
  // las columnas de la tabla, la pregunta de si entra o sale plata) no se muestra.
  for (const parte of document.querySelectorAll('[data-solo-con-ingresos]')) parte.hidden = !MOSTRAR_INGRESOS;

  // Mientras no haya ningún movimiento propio, se muestran los de ejemplo. Con los ingresos
  // ocultos, de unos y de otros la pantalla sólo ve los gastos.
  function datos() {
    const propios = coleccion.vivos();
    const hoy = partes(ahoraLocal());
    const sonEjemplos = propios.length === 0;
    const todos = sonEjemplos ? movimientosDeEjemplo(mesDeHoy(), hoy.dia) : propios;
    return { movimientos: aLaVista(todos, { conIngresos: MOSTRAR_INGRESOS }), sonEjemplos };
  }

  // ---------- Pintar ----------

  const esDeLaFuente = (m) => estado.fuente === null || fuenteDe(m) === estado.fuente;
  // Elegir un tipo de gasto deja a la vista sólo gastos: los ingresos no tienen categoría.
  // (Con una categoría de arriba elegida entran también los de sus sub-categorías.)
  const esDeLaCategoria = (m) => estado.categoria === null || esDeCategoria(m, estado.categoria);

  // Cuánto se repite cada nombre, según lo que hay cargado: de ahí sale si un gasto es fijo,
  // del día a día u ocasional. Se rehace cada vez que se pinta.
  let habitos = new Map();
  const esDeLaFrecuencia = (m) => estado.frecuencia === null || (m.tipo === 'gasto' && frecuenciaDe(m, habitos) === estado.frecuencia);

  function pintar() {
    const { movimientos, sonEjemplos } = datos();
    // Lo que ya se eligió a mano es de donde sale lo que la app supone para lo demás.
    usarLoElegido(movimientos);
    habitos = habitosDeGasto(movimientos);

    // Lo que se está mirando: un mes o un año entero. Las tarjetas y la lista salen de ahí.
    const deAnio = estado.vista === 'anio';
    const delPeriodo = deAnio
      ? masNuevosPrimero(movimientos.filter((m) => !m.borrada && m.fecha.startsWith(`${String(estado.anio).padStart(4, '0')}-`)))
      : movimientosDelMes(movimientos, estado.mes);

    $seccion.dataset.mirando = estado.vista;
    // Del año se ve una cosa por vez en el medio: sus movimientos, el gráfico o el análisis.
    $seccion.dataset.anio = estado.enElAnio;
    for (const $boton of $delAnio) $boton.setAttribute('aria-pressed', String($boton.dataset.delAnio === estado.enElAnio));
    $('flujo-mes-anterior').setAttribute('aria-label', deAnio ? 'Año anterior' : 'Mes anterior');
    $('flujo-mes-siguiente').setAttribute('aria-label', deAnio ? 'Año siguiente' : 'Mes siguiente');
    $('flujo-ejemplos').hidden = !sonEjemplos;

    // Un filtro que en este mes (o este año) no tiene nada se suelta solo.
    if (estado.fuente !== null && !delPeriodo.some(esDeLaFuente)) estado.fuente = null;
    if (estado.categoria !== null && !delPeriodo.some(esDeLaCategoria)) {
      estado.categoria = null;
      alCambiarElTipoElegido();
    }
    if (estado.frecuencia !== null && !delPeriodo.some(esDeLaFrecuencia)) estado.frecuencia = null;
    if (estado.revisar && !delPeriodo.some(aRevisar)) {
      estado.revisar = false;
      alCambiarElTipoElegido();
    }
    const hayDeLosDosTipos = delPeriodo.some((m) => m.tipo === 'ingreso') && delPeriodo.some((m) => m.tipo === 'gasto');
    if (!hayDeLosDosTipos && estado.filtro !== 'todos') elegirFiltro('todos', { repintar: false });
    $('flujo-tipos').hidden = !hayDeLosDosTipos;

    // Cada reparto respeta los otros filtros: con una fuente elegida, los tipos de gasto
    // son los de esa fuente, y así con los tres.
    pintarFrecuencias(delPeriodo.filter((m) => esDeLaFuente(m) && esDeLaCategoria(m)));
    pintarFuentes(delPeriodo.filter((m) => esDeLaCategoria(m) && esDeLaFrecuencia(m)));
    pintarCategorias(delPeriodo.filter((m) => esDeLaFuente(m) && esDeLaFrecuencia(m)));
    if (deAnio) {
      // El resumen y el gráfico del año son de lo que quedó elegido en las tarjetas.
      pintarAnio(movimientos.filter((m) => esDeLaFuente(m) && esDeLaCategoria(m) && esDeLaFrecuencia(m)));
    } else {
      $('flujo-mes').textContent = nombreDelMes(estado.mes);
      // El botón para volver al mes de hoy sólo hace falta cuando se está mirando otro.
      $('flujo-mes-actual').hidden = mismoMes(estado.mes, mesDeHoy());
      pintarResumen(totales(delPeriodo));
      pintarGrafico(serieDeMeses(movimientos, estado.finDelGrafico, MESES_DEL_GRAFICO, (m) => frecuenciaDe(m, habitos)));
    }
    pintarFiltrosActivos();
    // Lo que se escribe en el buscador se busca en todos los meses, no sólo en lo que se
    // está mirando: para encontrar un movimiento no hace falta saber de cuándo es.
    const palabras = palabrasDe(estado.busqueda);
    const buscando = palabras.length > 0;
    const dondeBuscar = buscando ? masNuevosPrimero(movimientos.filter((m) => !m.borrada)) : delPeriodo;
    const claseDelGasto = (m) => (m.tipo === 'gasto' ? nombreDeFrecuencia(frecuenciaDe(m, habitos)) : '');
    const visibles = dondeBuscar.filter(
      (m) =>
        (estado.filtro === 'todos' || m.tipo === estado.filtro) &&
        esDeLaFuente(m) && esDeLaCategoria(m) && esDeLaFrecuencia(m) &&
        (!estado.revisar || aRevisar(m)) &&
        coincide(m, palabras, claseDelGasto(m)),
    );
    const hayFiltro = estado.filtro !== 'todos' || estado.fuente !== null || estado.categoria !== null || estado.frecuencia !== null || estado.revisar;
    pintarLista(visibles, { totalDelPeriodo: delPeriodo.length, hayFiltro, buscando, sonEjemplos, deAnio });
  }

  // En la vista del año: pasar de los movimientos al gráfico o al análisis, y volver.
  const $delAnio = [...document.querySelectorAll('[data-del-anio]')];
  for (const $boton of $delAnio) {
    $boton.addEventListener('click', () => {
      estado.enElAnio = $boton.dataset.delAnio;
      pintar();
    });
  }

  // Un renglón de un reparto (por fuente o por tipo de gasto): es un botón que filtra la
  // lista por eso, y que al tocarlo de nuevo quita el filtro.
  function renglonDeReparto({ nombre, total, parte, elegido, hayElegido, alTocar, adelante = null, ancho = null, clase = '', detalle = null }) {
    const boton = el('button', `reparto-fila${clase ? ` ${clase}` : ''}`);
    boton.type = 'button';
    boton.setAttribute('aria-pressed', String(elegido));
    if (hayElegido && !elegido) boton.classList.add('reparto-apagada');
    const titulo = el('span', 'reparto-nombre');
    if (adelante) titulo.append(adelante);
    titulo.append(nombre);
    const linea = el('span', 'reparto-linea');
    linea.append(titulo, el('span', 'reparto-parte', detalle ?? `${parte} %`), el('span', 'reparto-monto', formatearMonto(total)));
    boton.append(linea);
    if (ancho !== null) {
      const barra = el('span', 'reparto-barra');
      barra.setAttribute('aria-hidden', 'true');
      const relleno = el('span');
      relleno.style.width = `${Math.max(1, ancho)}%`;
      barra.append(relleno);
      boton.append(barra);
    }
    boton.addEventListener('click', alTocar);
    const li = el('li');
    li.append(boton);
    return li;
  }

  const porcentaje = (parte, todo) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);

  // ---------- La vista del año ----------

  // Los doce meses que están a la vista, para volver a dibujar si la caja cambia de ancho.
  let serieALaVista = null;

  function pintarAnio(movimientos) {
    $('flujo-mes').textContent = String(estado.anio);
    $('flujo-mes-actual').hidden = estado.anio === mesDeHoy().anio;

    const serie = serieDelAnio(movimientos, estado.anio, (m) => frecuenciaDe(m, habitos));
    const tramo = tramoConDatos(serie);
    serieALaVista = serie;
    pintarResumenDelAnio(serie);

    $('flujo-anual').hidden = !tramo;
    $('flujo-anual-vacio').hidden = Boolean(tramo);
    if (!tramo) {
      const vacio = $('flujo-anual-vacio');
      vacio.replaceChildren(el('strong', '', `Sin movimientos en ${estado.anio}`), 'Con las flechas de arriba se pasa a otro año.');
      const sinNada = el('p', 'vacio');
      sinNada.append(el('strong', '', `Sin movimientos en ${estado.anio}`), 'Con las flechas de arriba se pasa a otro año.');
      $('flujo-analisis').replaceChildren(sinNada);
      return;
    }

    // Con algo elegido en las tarjetas, el título dice de qué son los gastos del gráfico.
    const elegido = [
      estado.categoria !== null ? nombreDeCategoria(estado.categoria) : '',
      estado.frecuencia !== null ? nombreDeVarios(estado.frecuencia).toLowerCase() : '',
      estado.fuente ?? '',
    ].filter(Boolean).join(' · ');
    $('flujo-anual-titulo').textContent = `Gastos de ${estado.anio}, mes por mes${elegido ? `: ${elegido}` : ''}`;
    // El análisis se hace sólo cuando se lo está mirando: es de lo mismo que el gráfico (lo
    // que quedó elegido en las tarjetas).
    if (estado.enElAnio === 'analisis') {
      const analisis = analizarAnio(movimientos, estado.anio, { claseDe: (m) => frecuenciaDe(m, habitos), hoy: mesDeHoy() });
      pintarAnalisis($('flujo-analisis'), analisis, { deQue: elegido, alVer: verDesdeElAnalisis });
    }
    // Sin un mes marcado (o marcado uno sin datos), el último que tiene.
    if (estado.mesDelAnio === null || estado.mesDelAnio < tramo[0] || estado.mesDelAnio > tramo[1]) estado.mesDelAnio = tramo[1];
    pintarLecturaDelAnio(serie[estado.mesDelAnio]);
    dibujarElAnio();

    const hoy = mesDeHoy();
    const enCurso = estado.anio === hoy.anio && serie[hoy.mes - 1].conDatos;
    const [esteMes] = nombreDelMes(hoy).split(' ');
    $('flujo-anual-nota').textContent = enCurso ? `${esteMes} todavía no terminó: por eso su punto va hueco.` : '';
    $('flujo-anual-nota').hidden = !enCurso;

    // Los mismos números, como tabla.
    const fila = (nombre, punto, clase = '') => {
      const tr = el('tr', clase);
      tr.append(
        el(clase ? 'th' : 'td', '', nombre),
        ...LINEAS_DEL_ANIO.map((linea) => el('td', '', formatearMonto(punto[linea.clave]))),
        el('td', '', formatearMonto(punto.gastos)),
      );
      return tr;
    };
    $('flujo-anual-filas').replaceChildren(
      ...serie.slice(tramo[0], tramo[1] + 1).map((punto) => fila(nombreDelMes(punto.mes).split(' ')[0], punto)),
      fila('Total', totalesDelAnio(serie), 'tabla-total'),
    );
  }

  // Desde el análisis se pide ver unos gastos: se pasa a los movimientos del año con eso
  // elegido (un tipo, una clase, lo que hay a revisar) o buscado (un nombre).
  function verDesdeElAnalisis(ver) {
    estado.enElAnio = 'lista';
    if (ver.categoria !== undefined) {
      estado.categoria = ver.categoria;
      estado.revisar = false;
      alCambiarElTipoElegido();
    }
    if (ver.revisar) {
      estado.revisar = true;
      estado.categoria = null;
      alCambiarElTipoElegido();
    }
    if (ver.frecuencia) estado.frecuencia = ver.frecuencia;
    if (ver.buscar) {
      estado.busqueda = ver.buscar;
      $('flujo-buscar').value = ver.buscar;
    }
    pintar();
    traerLaListaALaVista();
  }

  function dibujarElAnio() {
    if (estado.vista !== 'anio' || estado.enElAnio !== 'grafico' || !serieALaVista) return;
    const serie = serieALaVista;
    const hoy = mesDeHoy();
    dibujarLineas($('flujo-anual-dibujo'), {
      serie,
      // Sólo las que se eligió ver. El total va primero: queda debajo de las de cada clase.
      lineas: [LINEA_DEL_TOTAL, ...LINEAS_DEL_ANIO].filter((linea) => estado.lineasDelAnio.includes(linea.clave)),
      elegido: estado.mesDelAnio,
      enCurso: estado.anio === hoy.anio ? hoy.mes - 1 : -1,
      describir: (punto) =>
        `${nombreDelMes(punto.mes)}: ${LINEAS_DEL_GRAFICO.map((l) => `${l.nombre.toLowerCase()} ${formatearMonto(punto[l.clave])}`).join(', ')}.`,
      alMirar: (i) => pintarLecturaDelAnio(serie[i]),
      alElegir: (i) => {
        estado.mesDelAnio = i;
      },
    });
  }

  // El dibujo se hace en píxeles del ancho real: si la caja cambia (se gira el celular, se
  // achica la ventana, o la sección recién aparece), se hace de nuevo.
  let anchoDibujado = 0;
  new ResizeObserver(([caja]) => {
    const ancho = Math.round(caja.contentRect.width);
    if (ancho === anchoDibujado) return;
    anchoDibujado = ancho;
    dibujarElAnio();
  }).observe($('flujo-anual-dibujo'));

  // El mes marcado en el gráfico: su nombre, cuánto fue cada clase y el total, y el botón
  // para ir a verlo. Hace también de leyenda y de filtro: cada línea va con su color y su
  // nombre, y al tocarla se la oculta o se la vuelve a mostrar (siempre queda una a la vista).
  let puntoEnLaLectura = null;
  function pintarLecturaDelAnio(punto) {
    puntoEnLaLectura = punto;
    const [mes] = nombreDelMes(punto.mes).split(' ');
    const ver = el('button', 'ver-mas', `Ver ${mes.toLowerCase()}`);
    ver.type = 'button';
    ver.addEventListener('click', () => {
      elegirVista('mes', { repintar: false });
      irAMes(punto.mes);
    });
    const cabeza = el('div', 'anual-lectura-cabeza');
    cabeza.append(el('strong', '', nombreDelMes(punto.mes)), ver);

    const lista = el('ul');
    lista.setAttribute('aria-label', 'Líneas del gráfico: tocar una la oculta o la muestra');
    for (const linea of LINEAS_DEL_GRAFICO) {
      const seVe = estado.lineasDelAnio.includes(linea.clave);
      const llave = el('button', `anual-llave ${linea.clase}`);
      llave.type = 'button';
      llave.dataset.linea = linea.clave;
      llave.setAttribute('aria-pressed', String(seVe));
      llave.title = `${seVe ? 'Ocultar' : 'Mostrar'} la línea «${linea.nombre}»`;
      llave.append(el('span', 'anual-muestra'), linea.nombre, el('b', '', formatearMonto(punto[linea.clave])));
      llave.addEventListener('click', () => {
        estado.lineasDelAnio = alternarLinea(estado.lineasDelAnio, linea.clave, LINEAS_DEL_GRAFICO.map((una) => una.clave));
        pintarLecturaDelAnio(puntoEnLaLectura);
        dibujarElAnio();
        // La lista se armó de nuevo: el foco vuelve a la misma llave.
        $('flujo-anual-lectura').querySelector(`[data-linea="${linea.clave}"]`)?.focus();
      });
      const li = el('li');
      li.append(llave);
      lista.append(li);
    }
    $('flujo-anual-lectura').replaceChildren(cabeza, lista);
  }

  // Arriba, al costado: lo gastado en el año, cada clase con su total y su promedio por
  // mes, y abajo los ingresos y el saldo.
  function pintarResumenDelAnio(serie) {
    const total = totalesDelAnio(serie);
    const cabeza = el('div', 'saldo-cabeza');
    cabeza.append(el('span', 'saldo-nombre', `Gastos de ${estado.anio}`), el('strong', 'saldo-monto', formatearMonto(total.gastos)));
    const piezas = [cabeza];

    if (total.meses > 0) {
      const lista = el('ul', 'anual-clases');
      for (const linea of LINEAS_DEL_ANIO) {
        const li = el('li');
        li.append(
          el('span', `anual-muestra ${linea.clase}`),
          el('strong', '', linea.nombre),
          el('b', '', formatearMonto(total[linea.clave])),
          // El promedio, en pesos enteros: los centavos acá sólo distraen.
          el('small', '', `${formatearMonto(Math.round(total[linea.clave] / total.meses / 100) * 100)} por mes en promedio`),
        );
        lista.append(li);
      }
      const pie = el('p', 'anual-pie');
      const meses = total.meses === 1 ? '1 mes con datos' : `${total.meses} meses con datos`;
      if (MOSTRAR_INGRESOS) {
        pie.append(el('span', '', `Ingresos ${formatearMonto(total.ingresos)}`), el('span', '', `Saldo ${formatearConSigno(total.saldo)}`));
      }
      pie.append(el('span', '', meses));
      piezas.push(lista, pie);
    }
    $('flujo-anio-resumen').replaceChildren(...piezas);
  }

  // ---------- La vista de un mes ----------

  // Cuánto de lo gastado es fijo (lo que se paga todos los meses), cuánto del día a día y
  // cuánto ocasional. Cada renglón filtra la lista, igual que las fuentes y los tipos.
  function pintarFrecuencias(movimientos) {
    const grupos = gastosPorFrecuencia(movimientos, habitos);
    $('flujo-frecuencias').hidden = grupos.length === 0;
    if (grupos.length === 0) return;
    const total = grupos.reduce((suma, g) => suma + g.total, 0);

    $('flujo-frecuencias-lista').replaceChildren(
      ...grupos.map((g) =>
        renglonDeReparto({
          nombre: g.nombre,
          total: g.total,
          parte: porcentaje(g.total, total),
          ancho: porcentaje(g.total, total),
          elegido: estado.frecuencia === g.clave,
          hayElegido: estado.frecuencia !== null,
          alTocar: () => {
            estado.frecuencia = estado.frecuencia === g.clave ? null : g.clave;
            pintar();
            if (estado.frecuencia !== null) traerLaListaALaVista();
          },
        }),
      ),
    );
  }

  // De qué cuenta salieron los gastos: una barra repartida, con un color por fuente, y
  // debajo cada fuente con su monto.
  function pintarFuentes(movimientos) {
    const grupos = gastosPorFuente(movimientos);
    $('flujo-fuentes').hidden = grupos.length === 0;
    if (grupos.length === 0) return;
    const total = grupos.reduce((suma, g) => suma + g.total, 0);

    $('flujo-fuentes-barra').replaceChildren(
      ...grupos.map((g) => {
        const tramo = el('span', g.clase);
        tramo.style.flexGrow = String(g.total);
        return tramo;
      }),
    );
    $('flujo-fuentes-lista').replaceChildren(
      ...grupos.map((g) =>
        renglonDeReparto({
          nombre: g.fuente,
          total: g.total,
          parte: porcentaje(g.total, total),
          elegido: estado.fuente === g.fuente,
          hayElegido: estado.fuente !== null,
          adelante: el('span', `punto ${g.clase}`),
          alTocar: () => {
            estado.fuente = estado.fuente === g.fuente ? null : g.fuente;
            pintar();
            if (estado.fuente !== null) traerLaListaALaVista();
          },
        }),
      ),
    );
  }

  // En qué se fue la plata: los tipos de gasto, del que más pesa al que menos. La barra de
  // cada uno se mide contra el más grande.
  // En una pantalla ancha la tarjeta de tipos de gasto va siempre entera: hay lugar, y de
  // un golpe de vista se ve en qué se fue la plata. En el celular, que es angosto y la
  // tarjeta queda arriba de la lista, se muestran los que más pesan y el resto a pedido.
  const pantallaAncha = window.matchMedia('(min-width: 900px)');
  pantallaAncha.addEventListener('change', () => pintar());

  function pintarCategorias(movimientos) {
    // Lo que falta categorizar (lo que no tiene categoría y las transferencias a personas)
    // va primero, pese lo que pese: es lo que hay que resolver.
    const porPeso = gastosPorCategoria(movimientos);
    const grupos = [
      ...CATEGORIAS_PENDIENTES.flatMap((pendiente) => porPeso.filter((g) => g.clave === pendiente)),
      ...porPeso.filter((g) => !CATEGORIAS_PENDIENTES.includes(g.clave)),
    ];
    $('flujo-categorias').hidden = grupos.length === 0;
    // Con los movimientos de ejemplo no hay nada propio que editar.
    $('flujo-categorias-editar').hidden = coleccion.vivos().length === 0;
    if (grupos.length === 0) return;
    const total = grupos.reduce((suma, g) => suma + g.total, 0);
    const mayor = Math.max(...grupos.map((g) => g.total));

    // En el celular se muestran los que más pesan; el elegido se ve siempre, aunque sea de
    // los últimos.
    const sobran = !pantallaAncha.matches && grupos.length > CATEGORIAS_A_LA_VISTA + 1;
    const aLaVista = !sobran || estado.todasLasCategorias
      ? grupos
      : grupos.filter((g, i) => i < CATEGORIAS_A_LA_VISTA || g.clave === estado.categoria || g.hijas.some((hija) => hija.clave === estado.categoria));

    const alTocar = (clave) => () => {
      estado.categoria = estado.categoria === clave ? null : clave;
      alCambiarElTipoElegido();
      pintar();
      if (estado.categoria !== null) traerLaListaALaVista();
    };
    // Con una sub-categoría elegida, la de arriba no se apaga: es parte de ella.
    const arribaDeLaElegida = estado.categoria === null ? null : categoriaPadre(estado.categoria);
    // Lo que la app supuso y nadie revisó va primero: ya está sumado en su tipo, más abajo,
    // así que acá dice cuántos son en vez de qué parte del total. Tocarlo los deja a la vista.
    const sinRevisar = gastosARevisar(movimientos);
    const renglonARevisar = sinRevisar.cuantos === 0 ? [] : [
      renglonDeReparto({
        nombre: 'A revisar',
        total: sinRevisar.total,
        detalle: sinRevisar.cuantos === 1 ? '1 gasto' : `${sinRevisar.cuantos} gastos`,
        clase: 'reparto-pendiente reparto-revisar',
        elegido: estado.revisar,
        hayElegido: false,
        alTocar: () => {
          estado.revisar = !estado.revisar;
          alCambiarElTipoElegido();
          pintar();
          if (estado.revisar) traerLaListaALaVista();
        },
      }),
    ];
    $('flujo-categorias-lista').replaceChildren(
      ...renglonARevisar,
      ...aLaVista.flatMap((g) => [
        renglonDeReparto({
          nombre: g.nombre,
          total: g.total,
          parte: porcentaje(g.total, total),
          ancho: porcentaje(g.total, mayor),
          clase: CATEGORIAS_PENDIENTES.includes(g.clave) ? 'reparto-pendiente' : '',
          elegido: estado.categoria === g.clave,
          hayElegido: estado.categoria !== null && arribaDeLaElegida !== g.clave,
          alTocar: alTocar(g.clave),
        }),
        // Sus sub-categorías, más adentro: lo de cada una ya está sumado en la de arriba.
        ...g.hijas.map((hija) =>
          renglonDeReparto({
            nombre: hija.nombre,
            total: hija.total,
            parte: porcentaje(hija.total, total),
            clase: 'reparto-hija',
            elegido: estado.categoria === hija.clave,
            hayElegido: estado.categoria !== null && estado.categoria !== g.clave,
            alTocar: alTocar(hija.clave),
          }),
        ),
      ]),
    );
    const $todas = $('flujo-categorias-todas');
    $todas.hidden = !sobran;
    $todas.textContent = estado.todasLasCategorias ? 'Ver menos' : `Ver los ${grupos.length} tipos`;
  }

  // ---------- Editar las categorías ----------

  // El lápiz de «Gastos por tipo» abre la lista de todas las categorías. A cada una se le
  // puede cambiar el nombre, ponerla dentro de otra (o sacarla), decir de qué clase son sus
  // gastos (fijos, del día a día u ocasionales) y eliminarla; y se pueden crear nuevas,
  // sueltas o dentro de otra. Lo que cambia vale para todos sus gastos, de todos los meses,
  // y se puede deshacer.
  const $categorias = $('dialogo-categorias');
  const $arbol = $('categorias-arbol');
  const $hecho = $('categorias-hecho');
  // Qué hay abierto en el cuadro: null, { editar: clave, paso } (paso 1 y 2: las dos
  // confirmaciones de eliminar) o { nueva: dentroDe } ('' si va suelta).
  let enEdicion = null;

  const tantosGastos = (n) => (n === 1 ? '1 gasto' : `${n} gastos`);
  const SIN_CATEGORIA = nombreDeCategoria(CATEGORIA_POR_DEFECTO);

  function decirLoHecho(texto, deshacer = null) {
    $hecho.replaceChildren(texto);
    if (deshacer) {
      const boton = el('button', 'ver-mas', 'Deshacer');
      boton.type = 'button';
      boton.addEventListener('click', () => {
        deshacer();
        enEdicion = null;
        decirLoHecho('Deshecho: quedó como estaba.');
        pintarArbolDeCategorias();
      });
      $hecho.append(' ', boton);
    }
    $hecho.hidden = !texto;
  }

  // Aplica lo que devolvió una edición ({ guardadas, cambiados }) y deja a mano cómo volver.
  // `decir` arma la frase de lo hecho una vez aplicado (los nombres ya son los nuevos).
  function aplicarACategorias(resultado, decir) {
    const guardadasAntes = categoriasGuardadas;
    const ids = new Set(resultado.cambiados.map((m) => m.id));
    const comoEstaban = coleccion.vivos().filter((m) => ids.has(m.id));
    // Si la lista estaba filtrada por un tipo, puede que ya no exista: se suelta.
    if (estado.categoria !== null) {
      estado.categoria = null;
      alCambiarElTipoElegido();
    }
    // Poner varios movimientos ya repinta y sincroniza; si no cambió ninguno, se hace a mano.
    const poner = (guardadas, movimientos) => {
      ponerCategoriasGuardadas(guardadas);
      if (movimientos.length > 0) coleccion.recuperar(movimientos);
      else {
        pintar();
        coleccion.sincronizar();
      }
    };
    poner(resultado.guardadas, resultado.cambiados);
    enEdicion = null;
    decirLoHecho(decir(), () => poner(volverCategoriasGuardadas(guardadasAntes, categoriasGuardadas, { instante: reloj().instante }), comoEstaban));
    pintarArbolDeCategorias();
  }

  // Cómo se dice que un tipo es de una clase: «Cochera» es un tipo de gasto fijo.
  const DE_ESA_CLASE = { fijo: 'fijo', diario: 'del día a día', ocasional: 'ocasional' };

  // Los campos de una categoría: cómo se llama, dentro de cuál va y de qué clase son sus gastos.
  function camposDeCategoria({ nombre, dentroDe, sinEsta = '', fija = '', clase = '' }) {
    const $nombre = el('input');
    $nombre.id = 'categoria-nombre-nuevo';
    $nombre.type = 'text';
    $nombre.autocomplete = 'off';
    $nombre.maxLength = 30;
    $nombre.value = nombre;
    const campoNombre = el('div', 'campo');
    const rotuloNombre = el('label', '', 'Nombre');
    rotuloNombre.htmlFor = $nombre.id;
    campoNombre.append(rotuloNombre, $nombre);

    const $dentroDe = el('select');
    $dentroDe.id = 'categoria-dentro-de';
    $dentroDe.append(new Option('Ninguna: es una categoría de arriba', ''));
    for (const [clave, nombreDeArriba] of categoriasDeArriba(coleccion.vivos())) {
      if (clave !== sinEsta) $dentroDe.append(new Option(nombreDeArriba, clave));
    }
    $dentroDe.value = dentroDe;
    const campoDentro = el('div', 'campo');
    const rotuloDentro = el('label', '', 'Dentro de');
    rotuloDentro.htmlFor = $dentroDe.id;
    campoDentro.append(rotuloDentro, $dentroDe);
    // Hay sólo dos niveles: una que tiene otras adentro no puede ir dentro de otra.
    if (fija) {
      $dentroDe.disabled = true;
      campoDentro.append(el('p', 'ayuda', fija));
    }

    // La clase de gasto. Sin elegir ninguna: una sub-categoría toma la de la categoría
    // donde está, y una de arriba deja que se vea gasto por gasto.
    const $clase = el('select');
    $clase.id = 'categoria-clase';
    const sinClase = new Option('', '');
    $clase.append(sinClase, ...FRECUENCIAS.map(([clave, deUno]) => new Option(deUno, clave)));
    $clase.value = clase;
    const ayudaDeClase = el('p', 'ayuda');
    const decirSinClase = () => {
      const arriba = $dentroDe.value;
      const laDeArriba = arriba ? clasePuestaA(arriba) : '';
      sinClase.textContent = !arriba
        ? 'Según cada gasto'
        : `La de «${nombreDeCategoria(arriba)}»${laDeArriba ? `: ${nombreDeFrecuencia(laDeArriba).toLowerCase()}` : ''}`;
      ayudaDeClase.textContent = $clase.value
        ? 'Sus gastos son de esa clase, salvo los que tengan otra elegida a mano.'
        : !arriba || !laDeArriba
          ? 'Sin una clase, la app la deduce de cada gasto: si se repite todos los meses, si es seguido o de una sola vez.'
          : 'Sus gastos son de esa clase, salvo los que tengan otra elegida a mano.';
    };
    decirSinClase();
    $dentroDe.addEventListener('change', decirSinClase);
    $clase.addEventListener('change', decirSinClase);
    const campoClase = el('div', 'campo');
    const rotuloClase = el('label', '', 'Clase de gasto');
    rotuloClase.htmlFor = $clase.id;
    campoClase.append(rotuloClase, $clase, ayudaDeClase);
    return { $nombre, $dentroDe, $clase, campos: [campoNombre, campoDentro, campoClase] };
  }

  const botonDe = (clase, texto, alTocar = null) => {
    const boton = el('button', clase, texto);
    boton.type = alTocar ? 'button' : 'submit';
    if (alTocar) boton.addEventListener('click', alTocar);
    return boton;
  };
  const cerrarEdicion = () => {
    enEdicion = null;
    pintarArbolDeCategorias();
  };

  // El formulario de una categoría que ya existe. `nodo` es el suyo en el árbol y `arriba`,
  // la clave de la categoría donde está (null si está arriba).
  function edicionDeCategoria(nodo, { arriba, propia, tieneHijas }) {
    // La de siempre que hay detrás, si la hay: una de arriba, o una que se puso dentro de otra.
    const deSiempre = nodo.deSiempre ?? (propia ? '' : nodo.clave);
    const nombreDeAntes = nombreDeCategoria(nodo.clave);
    const form = el('form', 'categoria-edicion');
    form.noValidate = true;

    // Eliminar pide dos confirmaciones, y dice adónde van a parar sus gastos.
    if (enEdicion.paso > 0) {
      const dondeQuedan = arriba ? nombreDeCategoria(arriba) : SIN_CATEGORIA;
      const loDeSusGastos = nodo.cuantos === 0
        ? 'No tiene gastos.'
        : `${nodo.cuantos === 1 ? 'Su gasto no se borra: queda' : `Sus ${nodo.cuantos} gastos no se borran: quedan`} en «${dondeQuedan}».`;
      const pregunta = enEdicion.paso === 1
        ? `¿Eliminar «${nombreDeAntes}»? ${loDeSusGastos}`
        : `¿Seguro? «${nombreDeAntes}» deja de existir${nodo.cuantos > 0 ? ` y ${nodo.cuantos === 1 ? 'su gasto pasa' : `sus ${nodo.cuantos} gastos pasan`} a «${dondeQuedan}»` : ''}.`;
      const error = el('p', 'error');
      error.hidden = true;
      const acciones = el('div', 'hoja-acciones');
      acciones.append(
        botonDe('boton boton-secundario', enEdicion.paso === 1 ? 'Cancelar' : 'No, dejarla', cerrarEdicion),
        botonDe('boton boton-peligro', enEdicion.paso === 1 ? 'Eliminar' : 'Sí, eliminar'),
      );
      form.append(el('p', 'categoria-pregunta', pregunta), error, acciones);
      form.addEventListener('submit', (evento) => {
        evento.preventDefault();
        if (enEdicion.paso === 1) {
          enEdicion = { ...enEdicion, paso: 2 };
          pintarArbolDeCategorias();
          $arbol.querySelector('.categoria-edicion .boton-secundario')?.focus();
          return;
        }
        const resultado = eliminarCategoria(categoriasGuardadas, coleccion.vivos(), nodo.clave, { instante: reloj().instante, deSiempre });
        if (resultado.error) {
          error.textContent = resultado.error;
          error.hidden = false;
          return;
        }
        aplicarACategorias(resultado, () =>
          `Se eliminó «${nombreDeAntes}»${resultado.cuantos > 0 ? `: ${resultado.cuantos === 1 ? 'su gasto quedó' : `sus ${resultado.cuantos} gastos quedaron`} en «${nombreDeCategoria(resultado.destino)}»` : ''}.`);
      });
      return form;
    }

    const claseDeAntes = clasePuestaA(nodo.clave);
    const { $nombre, $dentroDe, $clase, campos } = camposDeCategoria({
      nombre: nodo.nombre,
      dentroDe: arriba ?? '',
      sinEsta: nodo.clave,
      fija: tieneHijas ? 'Tiene sub-categorías adentro, así que no puede ir dentro de otra.' : '',
      clase: claseDeAntes,
    });
    // A una de siempre que tiene otro nombre: cuál era el suyo, para volver.
    if (nodo.original) {
      const volver = botonDe('ver-mas', `Volver a «${nodo.original}»`, () => {
        $nombre.value = nodo.original;
        $nombre.focus();
      });
      campos[0].append(volver);
    }
    const error = el('p', 'error');
    error.hidden = true;
    const acciones = el('div', 'hoja-acciones');
    acciones.append(
      botonDe('boton boton-peligro categoria-eliminar', 'Eliminar…', () => {
        enEdicion = { ...enEdicion, paso: 1 };
        pintarArbolDeCategorias();
        $arbol.querySelector('.categoria-edicion .boton-secundario')?.focus();
      }),
      botonDe('boton boton-secundario', 'Cancelar', cerrarEdicion),
      botonDe('boton boton-principal', 'Guardar'),
    );
    form.append(...campos, error, acciones);

    form.addEventListener('submit', (evento) => {
      evento.preventDefault();
      const cambio = { nombre: $nombre.value, dentroDe: $dentroDe.value };
      const cuando = { instante: reloj().instante };
      const vivos = coleccion.vivos();
      let resultado = deSiempre
        ? editarCategoriaDeSiempre(categoriasGuardadas, vivos, deSiempre, cambio, cuando)
        : editarCategoriaPropia(categoriasGuardadas, vivos, nodo.clave, cambio, cuando);
      // La clase de gasto, sólo si se la cambió acá: va a la categoría como quedó (con su
      // nombre y su lugar nuevos), y no pisa la de otra con la que se haya juntado.
      const claseNueva = $clase.value;
      const cambiaLaClase = claseNueva !== claseDeAntes;
      if (!resultado.error && cambiaLaClase) {
        const conClase = ponerClaseDeCategoria(resultado.guardadas, resultado.destino, claseNueva, cuando);
        resultado = conClase.error ? conClase : { ...resultado, guardadas: conClase.guardadas };
      }
      if (resultado.error) {
        error.textContent = resultado.error;
        error.hidden = false;
        return;
      }
      aplicarACategorias(resultado, () => {
        const nombreDeAhora = nombreDeCategoria(resultado.destino);
        const dicho = [];
        if (nombreDeAhora !== nombreDeAntes) dicho.push(`«${nombreDeAntes}» pasó a ser «${nombreDeAhora}»${nodo.cuantos > 0 ? `: ${tantosGastos(nodo.cuantos)}` : ''}.`);
        if (cambiaLaClase) {
          const porHerencia = claseNueva ? '' : claseDeCategoria(resultado.destino);
          dicho.push(claseNueva
            ? `«${nombreDeAhora}» es ahora un tipo de gasto ${DE_ESA_CLASE[claseNueva]}.`
            : `«${nombreDeAhora}» ya no tiene una clase propia: ${porHerencia ? `toma la de «${nombreDeCategoria(categoriaPadre(resultado.destino))}»` : 'se ve gasto por gasto'}.`);
        }
        return dicho.join(' ') || 'No cambió nada.';
      });
    });
    return form;
  }

  // El formulario para crear una: suelta, o dentro de la que tenía el ＋ que se tocó.
  function categoriaNueva(dentroDe) {
    const form = el('form', 'categoria-edicion');
    form.noValidate = true;
    const { $nombre, $dentroDe, $clase, campos } = camposDeCategoria({ nombre: '', dentroDe });
    $nombre.placeholder = dentroDe ? 'Por ejemplo: Seguro' : 'Por ejemplo: Mascotas';
    const error = el('p', 'error');
    error.hidden = true;
    const acciones = el('div', 'hoja-acciones');
    acciones.append(botonDe('boton boton-secundario', 'Cancelar', cerrarEdicion), botonDe('boton boton-principal', 'Crear'));
    form.append(...campos, error, acciones);
    form.addEventListener('submit', (evento) => {
      evento.preventDefault();
      const resultado = crearCategoria(categoriasGuardadas, coleccion.vivos(), { nombre: $nombre.value, dentroDe: $dentroDe.value, clase: $clase.value }, { instante: reloj().instante });
      if (resultado.error) {
        error.textContent = resultado.error;
        error.hidden = false;
        return;
      }
      aplicarACategorias(resultado, () => `Se creó «${nombreDeCategoria(resultado.destino)}». Ya se la puede elegir en cualquier gasto.`);
    });
    return form;
  }

  function botonRedondo(clase, nombreDeIcono, rotulo, abierto, alTocar) {
    const boton = el('button', clase);
    boton.type = 'button';
    boton.setAttribute('aria-label', rotulo);
    boton.title = rotulo;
    boton.setAttribute('aria-expanded', String(abierto));
    boton.append(icono(nombreDeIcono, 16, 2.2));
    boton.addEventListener('click', alTocar);
    return boton;
  }

  // La clase de gasto de un tipo, al lado de su nombre: con su color si es la suya, más
  // apagada si la toma de la categoría donde está, y «según cada gasto» si no tiene.
  function claseALaVista(clave, arriba) {
    const suya = clasePuestaA(clave);
    const clase = suya || claseDeCategoria(clave);
    const marca = el('span', `categoria-clase${suya ? '' : ' categoria-clase-apagada'}`);
    if (!clase) {
      marca.textContent = 'según cada gasto';
      marca.title = 'No tiene una clase de gasto: la app la deduce de cada gasto.';
      return marca;
    }
    marca.append(el('span', `anual-muestra clase-${clase}`), nombreDeFrecuencia(clase));
    marca.title = suya ? `Sus gastos son de la clase «${nombreDeFrecuencia(clase)}».` : `Toma la clase de «${nombreDeCategoria(arriba)}».`;
    return marca;
  }

  function nodoDeCategoria(nodo, { propia, arriba = null, tieneHijas = false }) {
    const li = el('li', `categoria-nodo${arriba ? ' categoria-hija' : ''}`);
    const editandola = enEdicion?.editar === nodo.clave;
    const creandoAdentro = !arriba && enEdicion?.nueva === nodo.clave;
    const linea = el('div', 'categoria-linea');
    // El nombre y, debajo, la clase de gasto de ese tipo.
    const titulo = el('span', 'categoria-titulo');
    titulo.append(el('span', 'categoria-nombre', nodo.nombre), claseALaVista(nodo.clave, arriba));
    linea.append(titulo, el('span', 'categoria-cuantos', nodo.cuantos === 0 ? 'sin gastos' : tantosGastos(nodo.cuantos)));
    // Sólo las de arriba pueden tener otras adentro.
    if (!arriba) {
      linea.append(botonRedondo('categoria-lapiz', 'mas', `Crear una categoría dentro de «${nodo.nombre}»`, creandoAdentro, () => {
        enEdicion = creandoAdentro ? null : { nueva: nodo.clave };
        pintarArbolDeCategorias();
        $arbol.querySelector('.categoria-edicion input')?.focus();
      }));
    }
    linea.append(botonRedondo('categoria-lapiz', 'lapiz', `Editar «${nodo.nombre}»`, editandola, () => {
      enEdicion = editandola ? null : { editar: nodo.clave, paso: 0 };
      pintarArbolDeCategorias();
      $arbol.querySelector('.categoria-edicion input')?.select();
    }));
    li.append(linea);
    if (editandola) li.append(edicionDeCategoria(nodo, { arriba, propia, tieneHijas }));
    if (creandoAdentro) li.append(categoriaNueva(nodo.clave));
    return li;
  }

  function pintarArbolDeCategorias() {
    const arbol = arbolDeCategorias(coleccion.vivos());
    $arbol.replaceChildren(
      ...arbol.map((grupo) => {
        const li = nodoDeCategoria(grupo, { propia: grupo.propia, tieneHijas: grupo.hijas.length > 0 });
        if (grupo.hijas.length > 0) {
          const hijas = el('ul');
          hijas.append(...grupo.hijas.map((hija) => nodoDeCategoria(hija, { propia: true, arriba: grupo.clave })));
          li.append(hijas);
        }
        return li;
      }),
    );

    // Crear una suelta: el formulario va debajo del botón.
    const $nueva = $('categorias-nueva');
    const creandoSuelta = enEdicion?.nueva === '';
    $nueva.setAttribute('aria-expanded', String(creandoSuelta));
    $('categorias-nueva-formulario').replaceChildren(...(creandoSuelta ? [categoriaNueva('')] : []));

    // Las de siempre que se eliminaron, para poder traerlas de vuelta.
    const apartadas = categoriasApartadas();
    $('categorias-apartadas').hidden = apartadas.length === 0;
    $('categorias-apartadas-lista').replaceChildren(
      ...apartadas.map(({ clave, nombre, destino }) => {
        const li = el('li', 'categoria-linea');
        li.append(
          el('span', 'categoria-nombre', nombre),
          el('span', 'categoria-cuantos', `lo suyo está en «${nombreDeCategoria(destino)}»`),
          botonDe('ver-mas', 'Restaurar', () => {
            const resultado = restaurarCategoria(categoriasGuardadas, clave, { instante: reloj().instante });
            if (!resultado.error) aplicarACategorias(resultado, () => `«${nombre}» volvió: lo que era de ella vuelve a serlo.`);
          }),
        );
        return li;
      }),
    );
  }

  $('categorias-nueva').addEventListener('click', () => {
    enEdicion = enEdicion?.nueva === '' ? null : { nueva: '' };
    pintarArbolDeCategorias();
    $('categorias-nueva-formulario').querySelector('input')?.focus();
  });

  $('flujo-categorias-editar').addEventListener('click', () => {
    enEdicion = null;
    decirLoHecho('');
    pintarArbolDeCategorias();
    $categorias.showModal();
  });

  // En el celular los repartos quedan arriba de la lista, a más de una pantalla: al elegir
  // una fuente o un tipo de gasto, la lista se trae a la vista para que se vea qué quedó.
  function traerLaListaALaVista() {
    if (estado.vista === 'anio' && estado.enElAnio !== 'lista') return; // con el gráfico del año no hay lista
    const $herramientas = document.querySelector('.herramientas-de-lista');
    const { top } = $herramientas.getBoundingClientRect();
    if (top >= 0 && top < window.innerHeight * 0.6) return; // ya se ve
    const sinAnimar = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $herramientas.scrollIntoView({ behavior: sinAnimar ? 'auto' : 'smooth', block: 'start' });
  }

  // Arriba de la lista: qué filtros hay puestos, cada uno con su botón para quitarlo.
  function pintarFiltrosActivos() {
    const puestos = [];
    if (estado.fuente !== null) puestos.push(['Fuente', estado.fuente, () => { estado.fuente = null; }]);
    if (estado.categoria !== null) puestos.push(['Tipo', nombreDeCategoria(estado.categoria), () => { estado.categoria = null; }]);
    if (estado.frecuencia !== null) puestos.push(['Gastos', nombreDeVarios(estado.frecuencia).toLowerCase(), () => { estado.frecuencia = null; }]);
    if (estado.revisar) puestos.push(['Tipo', 'a revisar', () => { estado.revisar = false; }]);
    const $caja = $('flujo-filtros-activos');
    $caja.hidden = puestos.length === 0;
    $caja.replaceChildren(
      ...puestos.map(([que, cual, quitar]) => {
        const boton = el('button', 'filtro-puesto');
        boton.type = 'button';
        boton.setAttribute('aria-label', `Quitar el filtro de ${que.toLowerCase()}: ${cual}`);
        boton.append(el('span', 'filtro-puesto-que', `${que}:`), cual, icono('cerrar', 14, 2.6));
        boton.addEventListener('click', () => {
          quitar();
          alCambiarElTipoElegido();
          pintar();
        });
        return boton;
      }),
    );
  }

  // La barra del resumen: de todo lo que entró (el largo completo), cuánto se fue en gastos.
  function proporcion({ ingresos, gastos }) {
    if (ingresos === 0 && gastos === 0) return null;
    const porcentaje = proporcionDeGastos({ ingresos, gastos });
    if (porcentaje === null) return { ancho: 100, frase: 'Este mes no tiene ingresos cargados' };
    if (gastos === 0) return { ancho: 0, frase: 'Este mes no tiene gastos cargados' };
    const cuanto = porcentaje < 1 ? 'menos del 1 %' : `el ${porcentaje} %`;
    // Lo que tiene algún valor siempre se ve, aunque sea muy chico.
    return { ancho: Math.max(2, Math.min(100, porcentaje)), frase: `Los gastos son ${cuanto} de los ingresos` };
  }

  // La tarjeta de arriba: el saldo del mes bien grande, la barra y los dos totales. Con los
  // ingresos ocultos, sólo lo gastado en el mes.
  function pintarResumen({ ingresos, gastos, saldo }) {
    const [nombre, anio] = nombreDelMes(estado.mes).split(' ');
    const deOtroAnio = estado.mes.anio !== mesDeHoy().anio;
    const delMes = `${nombre.toLowerCase()}${deOtroAnio ? ` de ${anio}` : ''}`;
    const cabeza = el('div', 'saldo-cabeza');
    if (!MOSTRAR_INGRESOS) {
      cabeza.append(el('span', 'saldo-nombre', `Gastos de ${delMes}`), el('strong', 'saldo-monto', formatearMonto(gastos)));
      $('flujo-resumen').replaceChildren(cabeza);
      return;
    }
    cabeza.append(
      el('span', 'saldo-nombre', `Saldo de ${delMes}`),
      el('strong', 'saldo-monto', formatearConSigno(saldo)),
    );
    const piezas = [cabeza];

    const barra = proporcion({ ingresos, gastos });
    if (barra) {
      const dibujo = el('div', 'saldo-barra');
      dibujo.setAttribute('aria-hidden', 'true'); // la frase de abajo dice lo mismo
      if (barra.ancho > 0) {
        const gastado = el('span', barra.ancho >= 100 ? 'saldo-barra-llena' : '');
        gastado.style.width = `${barra.ancho}%`;
        dibujo.append(gastado);
      }
      const bloque = el('div', 'saldo-proporcion');
      bloque.append(dibujo, el('p', 'saldo-frase', barra.frase));
      piezas.push(bloque);
    }

    const total = (nombreDelTotal, monto, muestra) => {
      const etiqueta = el('dt');
      etiqueta.append(el('span', `grafico-muestra grafico-${muestra}`), nombreDelTotal);
      const div = el('div');
      div.append(etiqueta, el('dd', '', monto));
      return div;
    };
    const desglose = el('dl', 'saldo-partes');
    desglose.append(
      total('Ingresos', formatearMonto(ingresos), 'ingresos'),
      total('Gastos', formatearMonto(gastos), 'gastos'),
    );
    piezas.push(desglose);

    $('flujo-resumen').replaceChildren(...piezas);
  }

  // Una frase con los números de un mes, para leer debajo del gráfico.
  const lectura = (punto) => {
    const clases = punto.gastos > 0 ? ` (fijos ${formatearMonto(punto.fijos)}, día a día ${formatearMonto(punto.diarios)})` : '';
    if (!MOSTRAR_INGRESOS) return `${nombreDelMes(punto.mes)}: gastos ${formatearMonto(punto.gastos)}${clases}.`;
    return `${nombreDelMes(punto.mes)}: ingresos ${formatearMonto(punto.ingresos)}, gastos ${formatearMonto(punto.gastos)}${clases}, saldo ${formatearConSigno(punto.saldo)}.`;
  };

  // Columnas agrupadas: por cada mes, cuánto entró y cuánto salió, las dos con la misma
  // escala. Tocar un mes lleva a ese mes.
  function pintarGrafico(serie) {
    const tope = Math.max(1, ...serie.flatMap((punto) => [punto.ingresos, punto.gastos]));
    const elegido = serie.find((punto) => mismoMes(punto.mes, estado.mes));
    const $lectura = $('flujo-grafico-lectura');
    const mostrarLectura = (punto) => {
      $lectura.textContent = punto ? lectura(punto) : '';
    };

    $('flujo-grafico-tope').textContent = `La columna más alta es ${montoCorto(tope)}.`;

    $('flujo-grafico-dibujo').replaceChildren(
      ...serie.map((punto) => {
        const mes = el('button', 'grafico-mes');
        mes.type = 'button';
        mes.setAttribute('aria-pressed', String(punto === elegido));
        mes.setAttribute('aria-label', lectura(punto));

        const barras = el('span', 'grafico-barras');
        // Lo que tiene algún valor siempre se ve, aunque sea muy chico al lado del resto.
        const alto = (valor) => (valor > 0 ? `max(3px, ${(valor / tope) * 100}%)` : '0');
        const ingresos = el('span', 'grafico-barra grafico-ingresos');
        ingresos.style.height = alto(punto.ingresos);
        // La columna de gastos va partida: arriba los ocasionales, en el medio los del día
        // a día y abajo los fijos.
        const gastos = el('span', 'grafico-barra grafico-pila');
        gastos.style.height = alto(punto.gastos);
        const ocasionales = punto.gastos - punto.fijos - punto.diarios;
        for (const [clase, valor] of [['ocasionales', ocasionales], ['diarios', punto.diarios], ['fijos', punto.fijos]]) {
          if (valor <= 0) continue;
          const tramo = el('span', `grafico-${clase}`);
          tramo.style.flexGrow = String(valor);
          gastos.append(tramo);
        }
        if (MOSTRAR_INGRESOS) barras.append(ingresos);
        barras.append(gastos);
        mes.append(barras, el('span', 'grafico-etiqueta', mesCorto(punto.mes.mes)));

        // Al pasar por arriba (o con el teclado) se leen los números de ese mes; al salir,
        // vuelven los del mes elegido.
        mes.addEventListener('pointerenter', () => mostrarLectura(punto));
        mes.addEventListener('focus', () => mostrarLectura(punto));
        mes.addEventListener('pointerleave', () => mostrarLectura(elegido));
        mes.addEventListener('blur', () => mostrarLectura(elegido));
        mes.addEventListener('click', () => irAMes(punto.mes));
        return mes;
      }),
    );
    mostrarLectura(elegido);

    // Los mismos números, como tabla.
    $('flujo-grafico-filas').replaceChildren(
      ...serie.map((punto) => {
        const tr = el('tr');
        const gastos = el('td', '', formatearMonto(punto.gastos));
        if (punto.gastos > 0) {
          gastos.append(
            el('small', '', `fijos ${formatearMonto(punto.fijos)}`),
            el('small', '', `día a día ${formatearMonto(punto.diarios)}`),
          );
        }
        tr.append(el('td', '', nombreDelMes(punto.mes)));
        if (MOSTRAR_INGRESOS) tr.append(el('td', '', formatearMonto(punto.ingresos)));
        tr.append(gastos);
        if (MOSTRAR_INGRESOS) tr.append(el('td', '', formatearConSigno(punto.saldo)));
        return tr;
      }),
    );
  }

  // `clase` dice qué dato es (`dato-tipo`, `dato-fecha`…): en pantallas anchas la lista se
  // arma como tabla y cada uno va a su columna.
  function dato(nombreDeIcono, texto, clase = '') {
    const span = el('span', `tarea-dato${clase ? ` ${clase}` : ''}`);
    if (nombreDeIcono) span.append(icono(nombreDeIcono));
    span.append(texto);
    return span;
  }

  function fila(movimiento) {
    const esEjemplo = movimiento.ejemplo === true;
    const esIngreso = movimiento.tipo === 'ingreso';
    const fuente = fuenteDe(movimiento);
    const li = el('li', `tarea movimiento${esEjemplo ? ' movimiento-ejemplo' : ''}`);

    // Los de ejemplo se ven pero no se abren: no existen de verdad.
    const cuerpo = el(esEjemplo ? 'div' : 'button', 'tarea-cuerpo');
    if (!esEjemplo) {
      cuerpo.type = 'button';
      cuerpo.addEventListener('click', () => abrirFormulario(movimiento.id));
    }

    // El redondel lleva el color de la fuente, y la flecha dice si la plata entra o sale.
    const redondel = el('span', `redondel redondel-fuente ${claseDeFuente(fuente)}`);
    redondel.setAttribute('aria-hidden', 'true'); // al lado dice todo con palabras
    redondel.append(icono(esIngreso ? 'arriba' : 'abajo', 18, 2.4));

    const titulo = el('span', 'tarea-titulo');
    if (!esEjemplo) titulo.append(el('span', 'solo-lectores', 'Editar: '));
    titulo.append(movimiento.concepto);
    // Si se le cambió el nombre, el que traía de la cuenta va al lado, entre paréntesis.
    // (Sin la cuota ni el monto en dólares, que ya están en el nombre de ahora.)
    if (movimiento.original) titulo.append(el('span', 'nombre-original', ` (${nombreSinSufijos(movimiento.original)})`));
    // Si al cargarlo se le supuso algo (el nombre, el tipo) y nadie lo revisó: la marca.
    if (movimiento.revisar && !esEjemplo) {
      const marca = el('span', 'marca-revisar', '?');
      marca.setAttribute('aria-hidden', 'true');
      titulo.append(marca, el('span', 'solo-lectores', ' (a revisar)'));
    }

    const meta = el('span', 'tarea-meta');
    // El tipo del gasto. Una sub-categoría va con la de arriba adelante («Auto y transporte ›
    // Seguro»); si no entra todo, se acorta la de arriba y la suya se lee siempre entera.
    const tipo = dato(null, '', 'dato-tipo');
    const { padre: arribaDelTipo, hija: hijaDelTipo } = partesDeCategoria(esIngreso ? '' : categoriaDe(movimiento));
    if (esIngreso) tipo.append('Ingreso');
    else if (!hijaDelTipo) tipo.append(nombreDeCategoria(arribaDelTipo));
    else {
      tipo.classList.add('dato-miga');
      tipo.append(el('span', 'miga-arriba', nombreDeCategoria(arribaDelTipo)), el('span', 'miga-hoja', `› ${hijaDelTipo}`));
    }
    // Lo que falta categorizar se marca: es algo pendiente.
    if (faltaCategorizar(movimiento)) tipo.classList.add('dato-pendiente');
    // Y lo que la app supuso y nadie revisó: tiene su tipo, con una marca de que falta mirarlo.
    const pista = esIngreso || esEjemplo ? null : pistaDe(movimiento);
    if (pista) {
      tipo.classList.add('dato-revisar');
      const marca = el('span', 'marca-revisar', '?');
      marca.setAttribute('aria-hidden', 'true');
      tipo.append(marca, el('span', 'solo-lectores', ' (a revisar)'));
    }
    // Cuándo fue: el día y, si la cuenta lo dice, la hora.
    const cuando = dato(null, diaCorto(`${movimiento.fecha}T00:00`, ahoraLocal()), 'dato-fecha');
    if (movimiento.hora) cuando.append(' ', el('span', 'dato-hora', movimiento.hora));
    meta.append(tipo, cuando);
    if (movimiento.origen) meta.append(dato(null, movimiento.origen, 'dato-fuente'));
    if (!esIngreso) meta.append(dato(null, nombreDeFrecuencia(frecuenciaDe(movimiento, habitos)), 'dato-clase'));
    if (esEjemplo) meta.append(dato(null, 'Ejemplo', 'dato-ejemplo'));

    const texto = el('span', 'tarea-texto');
    texto.append(titulo);
    // Dónde fue, si la cuenta lo dice: junto con la hora, lo que más ayuda a acordarse.
    if (movimiento.lugar) {
      const lugar = el('span', 'movimiento-lugar');
      lugar.append(icono('lugar', 13, 2), el('span', 'solo-lectores', 'Lugar: '), movimiento.lugar);
      texto.append(lugar);
    }
    // La nota propia, si tiene: lo que se anotó para acordarse de qué fue.
    if (movimiento.nota) texto.append(el('span', 'tarea-detalle', movimiento.nota));
    // Mientras falte categorizarlo, también lo demás que dice la cuenta: es lo que ayuda a
    // reconocer qué fue.
    if (movimiento.datos && faltaCategorizar(movimiento)) texto.append(el('span', 'tarea-detalle', movimiento.datos));
    // A revisar: por qué la app supuso ese tipo.
    if (pista) texto.append(el('span', 'tarea-detalle detalle-revisar', `Tipo supuesto por la app: ${pista.motivo}. Falta revisarlo.`));
    if (movimiento.revisar && !esEjemplo) texto.append(el('span', 'tarea-detalle detalle-revisar', `${movimiento.revisar}. Falta revisarlo.`));
    texto.append(meta);
    cuerpo.append(
      redondel,
      texto,
      el('span', 'movimiento-monto', formatearConSigno(esIngreso ? movimiento.monto : -movimiento.monto)),
    );

    li.append(cuerpo);
    return li;
  }

  // Las filas de un bloque van por la columna que se eligió en el encabezado de la tabla
  // (de entrada, por fecha). Los bloques no cambian de lugar: se ordena adentro de cada uno.
  const CLASES_EN_ORDEN = FRECUENCIAS.map(([clave]) => clave);
  const enElOrdenElegido = (movimientos) =>
    ordenarPor(movimientos, estado.orden, {
      tipoDe: (m) => (m.tipo === 'gasto' ? nombreDeCategoria(categoriaDe(m)) : 'Ingreso'),
      claseDe: (m) => (m.tipo === 'gasto' ? CLASES_EN_ORDEN.indexOf(frecuenciaDe(m, habitos)) : CLASES_EN_ORDEN.length),
    });

  // Un bloque de la lista: un título con cuántos son (y cuánto suman, si se pide) y las filas.
  function grupoDeFilas(titulo, movimientos, conTotal) {
    const seccion = el('section', 'grupo');
    const gastos = movimientos.filter((m) => m.tipo === 'gasto').reduce((suma, m) => suma + m.monto, 0);
    const ingresos = movimientos.filter((m) => m.tipo === 'ingreso').reduce((suma, m) => suma + m.monto, 0);
    const partes = [titulo, String(movimientos.length)];
    if (conTotal) partes.push(formatearConSigno(ingresos - gastos));
    seccion.append(el('h2', '', partes.join(' · ')));
    const ul = el('ul');
    for (const movimiento of enElOrdenElegido(movimientos)) ul.append(fila(movimiento));
    seccion.append(ul);
    return seccion;
  }

  // Con la lista agrupada por nombre: un bloque por cada nombre, con su tipo de gasto en
  // una lista para cambiarlo ahí mismo. El cambio vale para todos los movimientos de ese
  // nombre, los de todos los meses.
  function grupoDeNombre(grupo, sonEjemplos) {
    const seccion = grupoDeFilas(grupo.nombre, grupo.movimientos, true);
    if (sonEjemplos) return seccion;

    const tipos = new Set(grupo.movimientos.map((m) => categoriaDe(m)));
    const elDeTodos = tipos.size === 1 ? [...tipos][0] : '';
    const lista = el('select');
    lista.setAttribute('aria-label', `Tipo de gasto de ${grupo.nombre}`);
    const opciones = opcionesDeCategoria(elDeTodos);
    // Si no todos son del mismo tipo, no se marca ninguno.
    if (!elDeTodos) {
      const varios = new Option('Varios tipos', '');
      varios.disabled = true;
      opciones.unshift(varios);
    }
    lista.append(...opciones);
    lista.value = elDeTodos;
    lista.addEventListener('change', () => {
      // Para una categoría nueva hace falta escribir el nombre: se abre el formulario de
      // uno de sus movimientos, ya en ese renglón.
      if (lista.value === NUEVA_CATEGORIA) {
        lista.value = elDeTodos;
        abrirFormulario(grupo.movimientos[0].id, { conCategoriaNueva: true });
        return;
      }
      ponerleOtroTipo(grupo, lista.value);
    });
    const renglon = el('label', 'tipo-del-grupo');
    renglon.append('Tipo', lista);
    const linea = el('div', 'tipo-del-grupo-linea');
    linea.append(renglon);
    seccion.querySelector('h2').after(linea);
    // Si el tipo de este comercio lo supuso la app: un botón para darlo por bueno (elegir
    // otro en la lista de al lado también lo deja revisado).
    if (grupo.movimientos.some(aRevisar)) {
      const estaBien = el('button', 'boton boton-secundario confirmar-tipo', 'Está bien');
      estaBien.type = 'button';
      estaBien.setAttribute('aria-label', `Está bien el tipo de ${grupo.nombre}`);
      estaBien.addEventListener('click', () => darPorBueno(grupo));
      linea.append(estaBien);
    }
    return seccion;
  }

  // Da por bueno el tipo que la app supuso para un comercio: queda elegido a mano en todos
  // sus gastos a revisar, los de todos los meses.
  function darPorBueno(grupo) {
    const vivos = coleccion.vivos();
    const cambiados = confirmarSugeridos(vivos, grupo.clave);
    if (cambiados.length === 0) return;
    const ids = new Set(cambiados.map((m) => m.id));
    const comoEstaban = vivos.filter((m) => ids.has(m.id));
    const tipo = nombreDeCategoria(categoriaDe(cambiados[0]));
    coleccion.recuperar(cambiados);
    const cuantos = cambiados.length === 1 ? '1 movimiento' : `${cambiados.length} movimientos, de todos los meses`;
    aviso.mostrar(`«${grupo.nombre}» quedó revisado, como ${tipo}: ${cuantos}.`, () => coleccion.recuperar(comoEstaban));
  }

  function ponerleOtroTipo(grupo, categoria) {
    const vivos = coleccion.vivos();
    const cambiados = conOtroTipo(vivos, grupo.clave, categoria);
    if (cambiados.length === 0) return;
    const ids = new Set(cambiados.map((m) => m.id));
    const comoEstaban = vivos.filter((m) => ids.has(m.id));
    coleccion.recuperar(cambiados);
    const cuantos = cambiados.length === 1 ? '1 movimiento' : `${cambiados.length} movimientos, de todos los meses`;
    aviso.mostrar(`«${grupo.nombre}» pasó a ${nombreDeCategoria(categoria)}: ${cuantos}.`, () => coleccion.recuperar(comoEstaban));
  }

  function pintarLista(visibles, { totalDelPeriodo, hayFiltro, buscando, sonEjemplos, deAnio }) {
    if (visibles.length === 0) {
      const vacio = el('p', 'vacio');
      if (buscando) {
        vacio.append(el('strong', '', 'Nada por aquí'), `Ningún movimiento, de ningún mes, coincide con «${estado.busqueda.trim()}»${hayFiltro ? ' y los filtros puestos' : ''}.`);
      } else if (totalDelPeriodo === 0 && deAnio) {
        vacio.append(el('strong', '', `Sin movimientos en ${estado.anio}`), 'Con las flechas de arriba se pasa a otro año.');
      } else if (totalDelPeriodo === 0) {
        vacio.append(el('strong', '', 'Sin movimientos este mes'), 'Con el botón «Nuevo movimiento» se carga el primero.');
      } else {
        vacio.append(el('strong', '', 'Nada por aquí'), `Ningún movimiento del ${deAnio ? 'año' : 'mes'} coincide con lo que se filtró.`);
      }
      $lista.replaceChildren(vacio);
      return;
    }

    // Los rótulos de las columnas: sólo se ven cuando la lista tiene lugar para ser una
    // tabla. Cada uno ordena las filas por esa columna; tocarlo de nuevo las da vuelta.
    const columnas = el('div', 'columnas-de-lista');
    columnas.setAttribute('role', 'group');
    columnas.setAttribute('aria-label', 'Ordenar los movimientos');
    for (const [rotulo, columna] of [['Nombre', 'nombre'], ['Tipo', 'tipo'], ['Clase', 'clase'], ['Fuente', 'fuente'], ['Fecha', 'fecha'], ['Monto', 'monto']]) {
      const elegida = estado.orden.columna === columna;
      const boton = el('button', `dato-${columna}`);
      boton.type = 'button';
      boton.setAttribute('aria-pressed', String(elegida));
      boton.append(rotulo);
      if (elegida) {
        const sube = estado.orden.sentido === 'asc';
        boton.append(icono(sube ? 'arriba' : 'abajo', 11, 2.8), el('span', 'solo-lectores', sube ? ', de menor a mayor' : ', de mayor a menor'));
      }
      boton.title = elegida ? 'Dar vuelta el orden' : `Ordenar por ${rotulo.toLowerCase()}`;
      boton.addEventListener('click', () => {
        estado.orden = alTocarColumna(estado.orden, columna);
        pintar();
        // La lista se arma de nuevo: el foco vuelve a la columna que se tocó.
        $lista.querySelector(`.columnas-de-lista .dato-${columna}`)?.focus();
      });
      columnas.append(boton);
    }

    // Buscando, arriba de todo va cuántos se encontraron y cuánto suman, porque vienen de
    // todos los meses.
    const bloques = [columnas];
    if (buscando) {
      const gastos = visibles.filter((m) => m.tipo === 'gasto').reduce((suma, m) => suma + m.monto, 0);
      const ingresos = visibles.filter((m) => m.tipo === 'ingreso').reduce((suma, m) => suma + m.monto, 0);
      const cuantos = visibles.length === 1 ? '1 movimiento' : `${visibles.length} movimientos`;
      bloques.push(el('p', 'resultado-de-busqueda', `En todos los meses: ${cuantos} · ${formatearConSigno(ingresos - gastos)}`));
    }

    // Agrupada (por tipo o por nombre) cada bloque dice lo suyo: arriba va el total de todo
    // lo que se ve, para poder compararlo con las tarjetas del costado. Lo mismo con el año,
    // que va mes por mes.
    if (!buscando && (deAnio || estado.agrupar === 'categoria' || estado.agrupar === 'nombre')) {
      const gastos = visibles.filter((m) => m.tipo === 'gasto').reduce((suma, m) => suma + m.monto, 0);
      const ingresos = visibles.filter((m) => m.tipo === 'ingreso').reduce((suma, m) => suma + m.monto, 0);
      const cuantos = visibles.length === 1 ? '1 movimiento' : `${visibles.length} movimientos`;
      bloques.push(el('p', 'resultado-de-busqueda', `${deAnio ? `En ${estado.anio}` : 'En total'}: ${cuantos} · ${formatearConSigno(ingresos - gastos)}`));
    }

    if (estado.agrupar === 'categoria') {
      // Por tipo de gasto: un bloque por cada uno, del que más pesa al que menos, y al
      // final los ingresos.
      bloques.push(
        ...gastosPorCategoria(visibles).map((g) =>
          grupoDeFilas(g.nombre, visibles.filter((m) => esDeCategoria(m, g.clave)), true),
        ),
      );
      const ingresos = visibles.filter((m) => m.tipo === 'ingreso');
      if (ingresos.length > 0) bloques.push(grupoDeFilas('Ingresos', ingresos, true));
    } else if (estado.agrupar === 'nombre') {
      // Por nombre: un bloque por comercio, del que más suma al que menos, cada uno con su
      // tipo de gasto para cambiarlo; al final, los ingresos.
      bloques.push(...porNombre(visibles).map((g) => grupoDeNombre(g, sonEjemplos)));
      const ingresos = visibles.filter((m) => m.tipo === 'ingreso');
      if (ingresos.length > 0) bloques.push(grupoDeFilas('Ingresos', ingresos, true));
    } else if ((buscando || deAnio) && estado.orden.columna === 'fecha') {
      // Lo encontrado, o lo del año, mes por mes (al derecho o al revés).
      const meses = porMes(visibles);
      if (estado.orden.sentido === 'asc') meses.reverse();
      bloques.push(...meses.map((g) => grupoDeFilas(nombreDelMes(g.mes), g.movimientos, true)));
    } else if (buscando || deAnio) {
      // Ordenado por otra cosa, va todo junto: separarlo por mes lo desarmaría.
      bloques.push(grupoDeFilas('Movimientos', visibles, false));
    } else {
      // Con algo filtrado, el título dice también cuánto suma lo que quedó.
      bloques.push(grupoDeFilas('Movimientos', visibles, hayFiltro));
    }
    $lista.replaceChildren(...bloques);
  }

  // ---------- Moverse entre meses ----------

  function irAMes(mes) {
    estado.mes = mes;
    // El gráfico se corre lo justo para que el mes elegido quede a la vista.
    if (orden(mes) > orden(estado.finDelGrafico)) estado.finDelGrafico = mes;
    if (orden(mes) < orden(estado.finDelGrafico) - (MESES_DEL_GRAFICO - 1)) {
      estado.finDelGrafico = moverMes(mes, MESES_DEL_GRAFICO - 1);
    }
    pintar();
  }

  function irAAnio(anio) {
    estado.anio = anio;
    estado.mesDelAnio = null;
    pintar();
  }

  // Las flechas y «Hoy» mueven lo que se esté mirando: el mes o el año.
  $('flujo-mes-anterior').addEventListener('click', () => {
    if (estado.vista === 'anio') irAAnio(estado.anio - 1);
    else irAMes(moverMes(estado.mes, -1));
  });
  $('flujo-mes-siguiente').addEventListener('click', () => {
    if (estado.vista === 'anio') irAAnio(estado.anio + 1);
    else irAMes(moverMes(estado.mes, 1));
  });
  $('flujo-mes-actual').addEventListener('click', () => {
    if (estado.vista === 'anio') return irAAnio(mesDeHoy().anio);
    estado.finDelGrafico = mesDeHoy();
    return irAMes(mesDeHoy());
  });

  // Mes o año. Al pasar al año se abre en el del mes que se estaba mirando, con ese mes marcado.
  // (Los botones son `data-mirar`: `data-vista` ya lo usa Tareas para Listado y Calendario.)
  const $vistas = [...document.querySelectorAll('[data-mirar]')];
  function elegirVista(vista, { repintar = true } = {}) {
    if (vista === 'anio' && estado.vista !== 'anio') {
      estado.anio = estado.mes.anio;
      estado.mesDelAnio = estado.mes.mes - 1;
    }
    estado.vista = vista;
    for (const $boton of $vistas) $boton.setAttribute('aria-pressed', String($boton.dataset.mirar === vista));
    if (repintar) pintar();
  }
  for (const $boton of $vistas) $boton.addEventListener('click', () => elegirVista($boton.dataset.mirar));

  for (const $boton of $filtros) {
    $boton.addEventListener('click', () => elegirFiltro($boton.dataset.flujo));
  }

  function elegirFiltro(filtro, { repintar = true } = {}) {
    estado.filtro = filtro;
    for (const $boton of $filtros) $boton.setAttribute('aria-pressed', String($boton.dataset.flujo === filtro));
    if (repintar) pintar();
  }

  // Cómo se arma la lista: por fecha, por tipo de gasto o por nombre.
  const $agrupar = [...document.querySelectorAll('[data-agrupar]')];
  function elegirAgrupacion(agrupar) {
    estado.agrupar = agrupar;
    for (const $boton of $agrupar) $boton.setAttribute('aria-pressed', String($boton.dataset.agrupar === agrupar));
  }
  for (const $boton of $agrupar) {
    $boton.addEventListener('click', () => {
      agrupadaSola = false;
      elegirAgrupacion($boton.dataset.agrupar);
      pintar();
    });
  }

  // Lo que está en «Sin categoría» o en «Transferencias a personas» falta categorizarlo. Al
  // elegir uno de los dos, la lista se agrupa sola por nombre, que es la forma de hacerlo
  // rápido; al soltarlo, vuelve a como estaba.
  const TIPOS_PARA_CATEGORIZAR = CATEGORIAS_PENDIENTES;
  let agrupadaSola = false;
  function alCambiarElTipoElegido() {
    const paraCategorizar = TIPOS_PARA_CATEGORIZAR.includes(estado.categoria) || estado.revisar;
    if (paraCategorizar && estado.agrupar === 'fecha') {
      elegirAgrupacion('nombre');
      agrupadaSola = true;
    } else if (!paraCategorizar && agrupadaSola) {
      elegirAgrupacion('fecha');
      agrupadaSola = false;
    }
  }

  $('flujo-categorias-todas').addEventListener('click', () => {
    estado.todasLasCategorias = !estado.todasLasCategorias;
    pintar();
  });

  // El buscador filtra mientras se escribe.
  $('flujo-buscar').addEventListener('input', (evento) => {
    estado.busqueda = evento.target.value;
    pintar();
  });

  // ---------- Formulario ----------

  function mostrarErrores(errores) {
    const pares = [
      ['error-concepto', errores.concepto ?? '', [campos.concepto]],
      // El monto y la fecha comparten renglón: se muestra el primer problema de los dos.
      ['error-monto', errores.monto ?? errores.fecha ?? '', [errores.monto ? campos.monto : null, errores.fecha ? campos.fecha : null]],
      ['error-categoria', errores.categoria ?? '', [campos['categoria-nueva']]],
    ];
    for (const entrada of [campos.concepto, campos.monto, campos.fecha, campos['categoria-nueva']]) entrada.removeAttribute('aria-invalid');
    for (const [id, texto, entradas] of pares) {
      $(id).textContent = texto;
      $(id).hidden = !texto;
      if (texto) for (const entrada of entradas) entrada?.setAttribute('aria-invalid', 'true');
    }
  }

  // El tipo de gasto en el formulario. Mientras nadie lo elija a mano, sigue al nombre: se
  // va acomodando solo a medida que se escribe.
  const $categoria = campos.categoria;
  const $categoriaNueva = campos['categoria-nueva'];
  // La última opción de la lista no es una categoría: abre el renglón para escribir una nueva.
  const NUEVA_CATEGORIA = '__nueva__';
  let categoriaElegidaAMano = false;

  // La lista de tipos de gasto: los de siempre, después los propios que estén en uso (y el
  // de este movimiento, si es propio), y al final la opción para crear uno.
  function opcionesDeCategoria(laElegida = '') {
    const vivos = coleccion.vivos();
    const propias = categoriasPropias(vivos);
    const subs = subcategoriasEnUso(vivos);
    // La del movimiento tiene que estar, aunque nadie más la use.
    const arriba = categoriaPadre(laElegida);
    if (arriba && !CATEGORIAS.some(([clave]) => clave === arriba) && !propias.includes(arriba)) propias.push(arriba);
    const deSiempre = categoriasDeSiempre();
    if (esSubcategoria(laElegida)) {
      const suya = laElegida.slice(arriba.length + SEPARADOR_DE_SUBCATEGORIA.length);
      const hermanas = subs.get(arriba) ?? [];
      if (!hermanas.includes(suya)) subs.set(arriba, [...hermanas, suya]);
    }
    // Una categoría y, debajo, sus sub-categorías con el camino entero («Auto y transporte ›
    // Seguro»): así también se lee de cuál es cuando queda elegida y la lista está cerrada.
    const conSusHijas = (clave, nombre) => [
      new Option(nombre, clave),
      ...(subs.get(clave) ?? []).map((hija) => new Option(`${nombre}${SEPARADOR_DE_SUBCATEGORIA}${hija}`, `${clave}${SEPARADOR_DE_SUBCATEGORIA}${hija}`)),
    ];
    // «Sin categoría» va primero en la lista: es de donde se parte, no un tipo para elegir.
    const opciones = [
      ...deSiempre.filter(([clave]) => clave === CATEGORIA_POR_DEFECTO),
      ...deSiempre.filter(([clave]) => clave !== CATEGORIA_POR_DEFECTO),
    ].flatMap(([clave, nombre]) => conSusHijas(clave, nombre));
    if (propias.length > 0) {
      const grupo = el('optgroup');
      grupo.label = 'Tus categorías';
      grupo.append(...propias.flatMap((nombre) => conSusHijas(nombre, nombre)));
      opciones.push(grupo);
    }
    opciones.push(new Option('＋ Nueva categoría…', NUEVA_CATEGORIA));
    return opciones;
  }

  // Al crear una categoría: dentro de cuál va. La primera opción es que vaya suelta.
  const $dentroDe = campos['categoria-dentro'];
  function llenarDentroDe(elegida = '') {
    const opciones = [new Option('Ninguna: va suelta', '')];
    opciones.push(...categoriasDeArriba(coleccion.vivos()).map(([clave, nombre]) => new Option(nombre, clave)));
    $dentroDe.replaceChildren(...opciones);
    $dentroDe.value = [...$dentroDe.options].some((opcion) => opcion.value === elegida) ? elegida : '';
  }
  const llenarCategorias = (laDelMovimiento = '') => $categoria.replaceChildren(...opcionesDeCategoria(laDelMovimiento));
  llenarCategorias();

  // El tipo de gasto que quedó elegido: uno de la lista o el nombre de la categoría nueva
  // (vacío mientras no se haya escrito).
  const categoriaDelFormulario = () =>
    $categoria.value === NUEVA_CATEGORIA ? categoriaParaCrear($categoriaNueva.value, coleccion.vivos(), $dentroDe.value) : $categoria.value;

  // La clase del gasto (fijo, del día a día u ocasional). Igual que el tipo de gasto:
  // mientras nadie la elija a mano, sigue a lo sugerido para ese nombre y ese tipo.
  let frecuenciaElegidaAMano = false;
  // El movimiento que se abrió para editar (null si es nuevo).
  let abierto = null;
  // Con qué nombre se sugieren el tipo y la clase. Al editar uno que ya tiene tipo, con el
  // nombre que tenía: ponerle un nombre más claro no le cambia ni el tipo ni la clase. Si
  // es nuevo, o está sin categoría, con lo que se va escribiendo ("Pago de multas" sugiere
  // Multas).
  const nombreParaElTipo = () => (abierto && !faltaCategorizar(abierto) ? abierto.concepto : campos.concepto.value);
  // El gasto del formulario como si nadie le hubiera elegido el tipo: de ahí sale lo que la
  // app sugiere o supone para él (por su nombre y por lo que dice su cuenta).
  // Lleva también cuándo fue: una de las pistas es qué se pagó cerca de esa hora.
  const gastoSinTipoElegido = () => ({
    id: abierto?.id ?? '',
    tipo: 'gasto',
    concepto: nombreParaElTipo(),
    categoria: '',
    datos: abierto?.datos ?? '',
    origen: abierto?.origen ?? '',
    fecha: abierto?.fecha ?? campos.fecha.value,
    hora: abierto?.hora ?? '',
  });
  const gastoDelFormulario = () => ({ concepto: abierto ? abierto.concepto : campos.concepto.value, categoria: categoriaDelFormulario() });

  // Debajo del nombre: si se le cambia a uno traído de una cuenta, el original no se pierde.
  function actualizarOriginal() {
    const escrito = campos.concepto.value.trim();
    let texto = '';
    if (abierto?.original) texto = `Nombre original: «${abierto.original}». Se conserva, y el buscador lo encuentra.`;
    else if (abierto?.origen && escrito && escrito !== abierto.concepto) texto = `El nombre original, «${abierto.concepto}», se conserva: queda al lado, entre paréntesis.`;
    $('ayuda-original').textContent = texto;
    $('ayuda-original').hidden = !texto;
    // Lo que dice la cuenta: a qué hora fue, dónde y lo demás.
    const deLaCuenta = [abierto?.hora ? `a las ${abierto.hora}` : '', abierto?.lugar ? `en ${abierto.lugar}` : '', abierto?.datos ?? ''].filter(Boolean).join(' · ');
    $('ayuda-datos').textContent = deLaCuenta ? `Lo que dice la cuenta: ${deLaCuenta}` : '';
    $('ayuda-datos').hidden = !deLaCuenta;
    // Mientras no se sepa qué fue (falta categorizarlo o es una suposición): qué más se
    // pagó ese día, primero lo más cercano en la hora. Suele alcanzar para acordarse.
    const hayQueAcordarse = Boolean(abierto) && abierto.tipo === 'gasto' && (faltaCategorizar(abierto) || aRevisar(abierto));
    const deEseDia = hayQueAcordarse ? loDeEseDia(abierto) : [];
    $('ayuda-contexto').textContent = deEseDia.length > 0 ? `Ese día también: ${deEseDia.join(' · ')}.` : '';
    $('ayuda-contexto').hidden = deEseDia.length === 0;
  }

  // Los otros movimientos del mismo día que uno, lo más cercano en la hora primero: hasta
  // cinco, cada uno con su hora, su nombre y su monto.
  const CUANTOS_DE_ESE_DIA = 5;
  function loDeEseDia(movimiento) {
    const enMinutos = (hora) => (hora ? Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) : null);
    const suya = enMinutos(movimiento.hora);
    const lejania = (m) => (suya === null || enMinutos(m.hora) === null ? Infinity : Math.abs(enMinutos(m.hora) - suya));
    return datos().movimientos
      .filter((m) => !m.borrada && m.id !== movimiento.id && m.fecha === movimiento.fecha)
      .sort((a, b) => lejania(a) - lejania(b) || b.monto - a.monto)
      .slice(0, CUANTOS_DE_ESE_DIA)
      .map((m) => `${m.hora ? `${m.hora} ` : ''}${nombreSinSufijos(m.concepto)}${m.lugar ? ` (${m.lugar})` : ''}, ${formatearMonto(m.monto)}`);
  }

  // Qué se eligió en este formulario desde que se abrió. Si se cambió el tipo o la clase del
  // gasto, después de guardar se pregunta si aplicarlo también a los demás movimientos con
  // el mismo nombre (el mismo comercio).
  let categoriaCambiadaAhora = false;
  let frecuenciaCambiadaAhora = false;
  // Si en este formulario se tocó «Está bien» sobre algo supuesto.
  let dadoPorBueno = false;

  function actualizarCategoria() {
    const esGasto = campos.tipo.value === 'gasto';
    $('bloque-categoria').hidden = !esGasto;
    $('bloque-frecuencia').hidden = !esGasto;
    if (!categoriaElegidaAMano) {
      // Lo sugerido puede ser una sub-categoría que todavía no usa ningún movimiento (la
      // primera multa): se suma a la lista para poder marcarla.
      const sugerida = categoriaDe(gastoSinTipoElegido());
      if (![...$categoria.options].some((opcion) => opcion.value === sugerida)) llenarCategorias(sugerida);
      $categoria.value = sugerida;
    }
    // Si ese tipo es una suposición de la app, o al cargarlo se supuso algo, se dice por qué
    // y se puede dar por bueno.
    const pista = esGasto && !categoriaElegidaAMano ? pistaDe(gastoSinTipoElegido()) : null;
    const supuestoAlCargar = abierto?.revisar && !dadoPorBueno ? abierto.revisar : '';
    $('ayuda-sugerida').hidden = !pista && !supuestoAlCargar;
    if (supuestoAlCargar) $('ayuda-sugerida-texto').textContent = `${supuestoAlCargar}. Hasta que alguien lo dé por bueno o lo corrija, queda a revisar.`;
    else if (pista) $('ayuda-sugerida-texto').textContent = `La app supuso este tipo: ${pista.motivo}. Si nadie lo elige, queda a revisar.`;
    $('bloque-categoria-nueva').hidden = !esGasto || $categoria.value !== NUEVA_CATEGORIA;
    if (!frecuenciaElegidaAMano) campos.frecuencia.value = frecuenciaSugerida(gastoDelFormulario(), habitos);
  }
  // El tipo que estaba elegido antes de pasar a «Nueva categoría…»: es dentro de cuál se
  // propone crearla (si era «Supermercado y almacén», la nueva va adentro de esa).
  let tipoAnterior = '';
  function proponerDentroDe() {
    const arriba = categoriaPadre(tipoAnterior);
    // Si venía de algo que falta categorizar, la nueva se propone suelta, no adentro de eso.
    llenarDentroDe(CATEGORIAS_PENDIENTES.includes(arriba) ? '' : arriba);
  }
  // «Está bien»: el tipo supuesto queda elegido, y al guardar se ofrece para los demás de
  // ese nombre.
  $('ayuda-sugerida-bien').addEventListener('click', () => {
    categoriaElegidaAMano = true;
    categoriaCambiadaAhora = true;
    dadoPorBueno = true;
    actualizarCategoria();
  });
  $categoria.addEventListener('change', () => {
    categoriaElegidaAMano = true;
    categoriaCambiadaAhora = true;
    if ($categoria.value === NUEVA_CATEGORIA) proponerDentroDe();
    else tipoAnterior = $categoria.value;
    // La clase sugerida depende del tipo de gasto: el súper es del día a día.
    actualizarCategoria();
    if ($categoria.value === NUEVA_CATEGORIA) $categoriaNueva.focus();
  });
  $dentroDe.addEventListener('change', actualizarCategoria);
  // Mientras se escribe el nombre de la categoría nueva, la clase sugerida la va siguiendo
  // (y se va el aviso de que faltaba escribirlo).
  $categoriaNueva.addEventListener('input', () => {
    $('error-categoria').hidden = true;
    $categoriaNueva.removeAttribute('aria-invalid');
    actualizarCategoria();
  });
  for (const $opcion of $form.querySelectorAll('input[name="frecuencia"]')) {
    $opcion.addEventListener('change', () => {
      frecuenciaElegidaAMano = true;
      frecuenciaCambiadaAhora = true;
    });
  }
  campos.concepto.addEventListener('input', () => {
    actualizarCategoria();
    actualizarOriginal();
  });
  for (const $tipo of $form.querySelectorAll('input[name="tipo"]')) $tipo.addEventListener('change', actualizarCategoria);

  // `conCategoriaNueva`: se abre ya con «Nueva categoría…» elegida, listo para escribir el nombre.
  function abrirFormulario(id = null, { conCategoriaNueva = false } = {}) {
    const movimiento = id ? coleccion.vivos().find((m) => m.id === id) : null;
    if (id && !movimiento) return;

    estado.editando = movimiento ? movimiento.id : null;
    abierto = movimiento;
    $('movimiento-titulo').textContent = movimiento ? 'Editar movimiento' : 'Nuevo movimiento';

    // Uno nuevo propone la fecha de hoy; si se está mirando otro mes, el día 1 de ese mes.
    const hoy = soloFecha(ahoraLocal());
    const { anio, mes } = estado.mes;
    const fechaSugerida = mismoMes(estado.mes, mesDeHoy()) ? hoy : `${anio}-${String(mes).padStart(2, '0')}-01`;

    campos.tipo.value = movimiento?.tipo ?? (estado.filtro === 'ingreso' ? 'ingreso' : 'gasto');
    campos.concepto.value = movimiento?.concepto ?? '';
    campos.monto.value = movimiento ? montoParaEditar(movimiento.monto) : '';
    campos.fecha.value = movimiento?.fecha ?? fechaSugerida;
    campos.nota.value = movimiento?.nota ?? '';
    actualizarOriginal();
    // Si el movimiento ya tiene un tipo de gasto elegido a mano, se respeta; si no, el sugerido.
    llenarCategorias(movimiento?.categoria ?? '');
    $categoriaNueva.value = '';
    categoriaElegidaAMano = Boolean(movimiento?.categoria);
    if (categoriaElegidaAMano) $categoria.value = movimiento.categoria;
    frecuenciaElegidaAMano = Boolean(movimiento?.frecuencia);
    if (frecuenciaElegidaAMano) campos.frecuencia.value = movimiento.frecuencia;
    categoriaCambiadaAhora = false;
    frecuenciaCambiadaAhora = false;
    dadoPorBueno = false;
    // De qué tipo se parte: sirve para proponer dentro de cuál crear una categoría nueva.
    tipoAnterior = movimiento && movimiento.tipo === 'gasto' ? categoriaDe(movimiento) : '';
    llenarDentroDe();
    if (conCategoriaNueva && campos.tipo.value === 'gasto') {
      $categoria.value = NUEVA_CATEGORIA;
      categoriaElegidaAMano = true;
      categoriaCambiadaAhora = true;
      proponerDentroDe();
    }
    actualizarCategoria();
    $eliminar.hidden = !movimiento;

    mostrarErrores({});
    aviso.ocultar();
    $dialogo.showModal();
    if (!movimiento) campos.concepto.focus();
    else if (conCategoriaNueva) $categoriaNueva.focus();
  }

  $form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    // Si el tipo de gasto elegido es el que ya sugiere el nombre, no hace falta guardarlo:
    // queda "el sugerido", y si la regla mejora, el movimiento la sigue.
    // Lo mismo con la clase del gasto (fijo, del día a día u ocasional).
    const esGasto = campos.tipo.value === 'gasto';
    const elegida = esGasto ? categoriaDelFormulario() : '';
    // Cómo se guarda el tipo: nada si es el que sugiere el nombre; y tampoco si es sólo lo
    // que la app supuso y nadie lo eligió ni lo dio por bueno, para que siga «a revisar».
    const tipoParaGuardar = (tipo) => {
      if (!tipo || categoriaParaGuardar(campos.concepto.value, tipo) === '') return '';
      const supuesto = pistaDe({ ...gastoSinTipoElegido(), concepto: campos.concepto.value });
      return !categoriaElegidaAMano && supuesto?.categoria === tipo ? '' : tipo;
    };
    const faltaElNombre = esGasto && $categoria.value === NUEVA_CATEGORIA && elegida === '';
    const frecuenciaElegida = esGasto ? campos.frecuencia.value : '';
    // El tipo y la clase se guardan contra lo que sugiere el nombre que queda: si se le
    // cambió el nombre y lo sugerido ya no es lo mismo, quedan guardados tal como se ven.
    const { errores, datos: limpios } = normalizarMovimiento({
      tipo: campos.tipo.value,
      concepto: campos.concepto.value,
      monto: campos.monto.value,
      fecha: campos.fecha.value,
      nota: campos.nota.value,
      categoria: tipoParaGuardar(elegida),
      frecuencia: frecuenciaElegida
        ? frecuenciaParaGuardar({ concepto: campos.concepto.value, categoria: elegida }, frecuenciaElegida, habitos)
        : '',
    });

    // Los demás con el mismo nombre a los que les cambiaría algo, y cómo quedarían. No se
    // tocan todavía: después de guardar se pregunta. "El mismo nombre" es el que tenía
    // antes de este cambio.
    const previo = estado.editando ? coleccion.vivos().find((m) => m.id === estado.editando) : null;
    const nombreDeAntes = previo ? previo.concepto : limpios.concepto;
    const cambioElNombre = Boolean(previo) && limpios.concepto !== '' && nombreBase(previo.concepto) !== nombreBase(limpios.concepto);
    const cambioElTipo = categoriaCambiadaAhora && elegida !== '';
    const cambioLaClase = frecuenciaCambiadaAhora && frecuenciaElegida !== '';
    // Lo supuesto al cargar deja de estar a revisar si se lo dio por bueno, o si se le
    // corrigió el nombre o el tipo.
    const seReviso = dadoPorBueno || cambioElNombre || cambioElTipo;
    const iguales = otrosConElMismoNombre(coleccion.vivos(), { id: estado.editando, concepto: nombreDeAntes, tipo: limpios.tipo }).filter(
      (m) =>
        cambioElNombre ||
        (cambioElTipo && (categoriaDe(m) !== elegida || aRevisar(m))) ||
        (seReviso && Boolean(m.revisar)) ||
        (cambioLaClase && frecuenciaDe(m, habitos) !== frecuenciaElegida),
    );
    const paraLosIguales = (m) => {
      let nuevo = m;
      if (cambioElNombre) {
        // Cada uno conserva lo suyo (su cuota, su monto en dólares) y su nombre original.
        nuevo = renombrarMovimiento(m, conLosSufijosDe(m.concepto, limpios.concepto));
        if (m.tipo === 'gasto') {
          // El tipo que tenía no se pierde por el cambio de nombre, salvo que estuviera sin
          // categoría: ahí vale lo que sugiera el nombre nuevo. La clase no hace falta
          // tocarla: todos los de ese nombre se mudan juntos, así que se repiten igual que
          // antes.
          const tipo = faltaCategorizar(m) ? categoriaSugerida(nuevo.concepto) : categoriaDe(m);
          nuevo = { ...nuevo, categoria: categoriaParaGuardar(nuevo.concepto, tipo) };
        }
      }
      if (cambioElTipo) nuevo = { ...nuevo, categoria: categoriaParaGuardar(nuevo.concepto, elegida) };
      if (cambioLaClase) nuevo = { ...nuevo, frecuencia: frecuenciaParaGuardar(nuevo, frecuenciaElegida, habitos) };
      // Lo que se les había supuesto al cargarlos queda revisado con este.
      if (seReviso && nuevo.revisar) nuevo = { ...nuevo, revisar: '' };
      return nuevo;
    };

    if (faltaElNombre) errores.categoria = 'Falta escribir el nombre de la categoría nueva.';
    mostrarErrores(errores);
    if (errores.concepto) return campos.concepto.focus();
    if (errores.categoria) return $categoriaNueva.focus();
    if (errores.monto) return campos.monto.focus();
    if (errores.fecha) return campos.fecha.focus();

    const ahora = reloj();
    const guardado = previo
      ? editarMovimiento(previo, limpios, { reloj: ahora })
      : crearMovimiento(limpios, { id: nuevoId(), reloj: ahora });
    const movimiento = seReviso && guardado.revisar ? { ...guardado, revisar: '' } : guardado;

    // Que lo recién guardado quede a la vista: su mes, y sin un filtro que lo esconda.
    if (estado.filtro !== 'todos' && estado.filtro !== movimiento.tipo) elegirFiltro('todos', { repintar: false });
    estado.mes = mesDe(movimiento.fecha);
    estado.anio = estado.mes.anio;
    if (orden(estado.mes) > orden(estado.finDelGrafico)) estado.finDelGrafico = estado.mes;
    if (orden(estado.mes) < orden(estado.finDelGrafico) - (MESES_DEL_GRAFICO - 1)) {
      estado.finDelGrafico = moverMes(estado.mes, MESES_DEL_GRAFICO - 1);
    }

    $dialogo.close();
    if (!coleccion.poner(movimiento)) {
      aviso.mostrar('No se pudo guardar en este dispositivo.');
      return;
    }

    // ¿Lo mismo para los demás con ese nombre? Se muestran, y se aplica sólo si se acepta.
    if (iguales.length > 0) {
      const cambios = [];
      if (cambioElNombre) cambios.push(`nombre «${nombreSinSufijos(movimiento.concepto)}»`);
      if (cambioElTipo) cambios.push(`tipo ${nombreDeCategoria(elegida)}`);
      if (cambioLaClase) cambios.push(`clase ${nombreDeFrecuencia(frecuenciaElegida)}`);
      preguntarPorLosIguales({
        nombre: nombreSinSufijos(nombreDeAntes),
        // "nombre «A», tipo B y clase C"
        cambio: cambios.length > 1 ? `${cambios.slice(0, -1).join(', ')} y ${cambios.at(-1)}` : cambios[0],
        iguales,
        comoQuedan: paraLosIguales,
      });
    }
  });

  // ---------- Después de guardar: ¿lo mismo para los demás con ese nombre? ----------

  const $iguales = $('dialogo-iguales');
  // Lo que hace «Aplicar» mientras la pregunta está abierta.
  let aplicarALosIguales = null;
  $('iguales-aplicar').addEventListener('click', () => {
    const aplicar = aplicarALosIguales;
    $iguales.close();
    aplicar?.();
  });
  $iguales.addEventListener('close', () => {
    aplicarALosIguales = null;
  });

  // "18 dic 2026"
  function fechaEntera(fecha) {
    const { anio, mes, dia } = partes(`${fecha}T00:00`);
    return `${dia} ${mesCorto(mes).toLowerCase()} ${anio}`;
  }

  // `iguales` son los otros movimientos con el mismo nombre, como están ahora;
  // `comoQuedan(movimiento)` devuelve cada uno con el cambio hecho.
  function preguntarPorLosIguales({ nombre, cambio, iguales, comoQuedan }) {
    const n = iguales.length;
    $('iguales-titulo').textContent = n === 1 ? '¿Aplicarlo al otro movimiento?' : `¿Aplicarlo a los otros ${n} movimientos?`;
    $('iguales-cambio').replaceChildren(
      el('strong', '', `«${nombre}»`),
      ` quedó con ${cambio}. ${n === 1 ? 'Hay otro' : `Hay otros ${n}`} con el mismo nombre:`,
    );
    $('iguales-lista').replaceChildren(
      ...masNuevosPrimero(iguales).map((m) => {
        const li = el('li');
        li.append(
          el('span', 'iguales-fecha', `${fechaEntera(m.fecha)}${m.hora ? ` · ${m.hora}` : ''}`),
          // Primero el lugar: es lo que más ayuda a ver si es el mismo gasto.
          el('span', 'iguales-dato', [m.lugar, fuenteDe(m), nombreDeCategoria(categoriaDe(m))].filter(Boolean).join(' · ')),
          el('span', 'iguales-monto', formatearMonto(m.monto)),
        );
        return li;
      }),
    );
    $('iguales-aplicar').textContent = n === 1 ? 'Aplicar' : `Aplicar a los ${n}`;
    aplicarALosIguales = () => {
      coleccion.recuperar(iguales.map(comoQuedan));
      const cuantos = n === 1 ? 'otro movimiento' : `otros ${n} movimientos`;
      aviso.mostrar(`Aplicado a ${cuantos} con el mismo nombre.`, () => coleccion.recuperar(iguales));
    };
    $iguales.showModal();
    // El foco va al botón, no a la lista (que por tener barra de desplazamiento lo tomaría).
    $('iguales-aplicar').focus();
  }

  $eliminar.addEventListener('click', () => {
    const movimiento = coleccion.vivos().find((m) => m.id === estado.editando);
    $dialogo.close();
    if (!movimiento) return;
    coleccion.poner(borrarMovimiento(movimiento, { reloj: reloj() }));
    // Al deshacer, lo recuperado lleva la fecha de ahora para ganarle al borrado.
    aviso.mostrar('Movimiento eliminado.', () => coleccion.poner({ ...movimiento, modificada: reloj().instante }));
  });

  // ---------- Mantenerse al día ----------

  setInterval(() => {
    if (document.visibilityState === 'visible') coleccion.sincronizar();
  }, SEGUNDOS_ENTRE_SINCRONIZACIONES * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') coleccion.sincronizar();
  });
  window.addEventListener('online', () => coleccion.sincronizar());
  // Si la app está abierta en otra pestaña y allá cambia algo, esta se pone al día.
  window.addEventListener('storage', (evento) => {
    if (evento.key === CLAVE_DE_MOVIMIENTOS) coleccion.recargar();
  });

  $('flujo-ejemplos-icono').replaceChildren(icono('info', 20));
  pintar();
  coleccion.sincronizar();

  return {
    // Abre el formulario para cargar un movimiento (lo llama el botón de abajo).
    nuevo: () => abrirFormulario(),
    alCambiarLaConexion: () => coleccion.sincronizar(),
    // Para las copias de seguridad.
    todos: () => coleccion.todos(),
    recuperar: (movimientos) => coleccion.recuperar(movimientos),
  };
}
