// El bloque "Copias de seguridad" de la hoja "Datos y avisos": muestra las copias que la
// app guardó sola, permite recuperar una, y descargar o cargar una copia en un archivo.

import { el } from './dom.js?v=9ee4e510';
import { ahoraLocal, soloFecha, reloj } from './fechas.js?v=9ee4e510';
import { describirCuandoEnFrase, describirDia } from './tareas/textos.js?v=9ee4e510';
import {
  listarRespaldos, tareasDelRespaldo, movimientosDelRespaldo, respaldarAhora,
  armarArchivo, leerArchivo, leerMovimientosDelArchivo,
} from './respaldos.js?v=9ee4e510';

const CUANTAS_MOSTRAR = 6;

const cuantas = (n) => (n === 1 ? '1 tarea' : `${n} tareas`);
const cuantos = (n) => (n === 1 ? '1 movimiento' : `${n} movimientos`);

// "3 tareas", "3 tareas y 12 movimientos" o "12 movimientos".
function contenido(tareas, movimientos) {
  if (movimientos === 0) return cuantas(tareas);
  if (tareas === 0) return cuantos(movimientos);
  return `${cuantas(tareas)} y ${cuantos(movimientos)}`;
}

function nombreDe(respaldo, ahora) {
  if (respaldo.clase === 'dia') {
    const dia = describirDia(respaldo.etiqueta, ahora);
    return `Copia del ${dia.charAt(0).toLowerCase()}${dia.slice(1)}`;
  }
  if (respaldo.clase === 'version') return 'Antes de la última actualización';
  return 'Antes de recuperar una copia';
}

// - `tareas()` devuelve las tareas actuales; `recuperar(lista)` trae de vuelta las de una
//   copia (las dos las da la pantalla de tareas). `movimientos()` y `recuperarMovimientos()`
//   son lo mismo para Cash flow.
// - `avisar(texto, esError)` muestra el resultado en la hoja.
export function iniciarCopias({ deposito = localStorage, tareas, recuperar, movimientos, recuperarMovimientos, avisar }) {
  const $ = (id) => document.getElementById(id);
  const $lista = $('lista-de-copias');
  const $archivo = $('copia-archivo');

  // Antes de recuperar se guarda cómo está todo ahora, para poder volver atrás.
  function recuperarCon(listaDeTareas, listaDeMovimientos, origen) {
    if (listaDeTareas.length === 0 && listaDeMovimientos.length === 0) {
      avisar(`${origen} no tiene nada para recuperar.`, true);
      return;
    }
    const ahora = reloj();
    respaldarAhora(deposito, { etiqueta: ahora.instante, instante: ahora.instante });
    if (listaDeTareas.length > 0) recuperar(listaDeTareas);
    if (listaDeMovimientos.length > 0) recuperarMovimientos(listaDeMovimientos);
    avisar(`Se recuperó la copia: ${contenido(listaDeTareas.length, listaDeMovimientos.length)}. Lo que había antes quedó guardado como otra copia.`);
    pintar();
  }

  function pintar() {
    const ahora = ahoraLocal();
    const respaldos = listarRespaldos(deposito).slice(0, CUANTAS_MOSTRAR);

    if (respaldos.length === 0) {
      $lista.replaceChildren(el('li', 'copias-vacio', 'Todavía no hay copias: la primera se guarda la próxima vez que se abra la app con tareas cargadas.'));
      return;
    }

    $lista.replaceChildren(
      ...respaldos.map((respaldo) => {
        const item = el('li', 'copia');
        const texto = el('span', 'copia-texto');
        const guardada = describirCuandoEnFrase(ahoraLocal(new Date(respaldo.guardada)), ahora);
        texto.append(
          el('strong', '', nombreDe(respaldo, ahora)),
          el('span', '', `${contenido(respaldo.cantidad, respaldo.movimientos)} · guardada ${guardada}`),
        );
        const boton = el('button', 'boton boton-secundario boton-chico', 'Recuperar');
        boton.type = 'button';
        boton.addEventListener('click', () =>
          recuperarCon(tareasDelRespaldo(deposito, respaldo.clave), movimientosDelRespaldo(deposito, respaldo.clave), 'Esa copia'),
        );
        item.append(texto, boton);
        return item;
      }),
    );
  }

  // Descargar: el navegador guarda un archivo con todas las tareas.
  $('copia-descargar').addEventListener('click', () => {
    const ahora = reloj();
    const archivo = new Blob([armarArchivo(tareas(), ahora.instante, movimientos())], { type: 'application/json' });
    const enlace = el('a');
    enlace.href = URL.createObjectURL(archivo);
    enlace.download = `life-copia-${soloFecha(ahora.local)}.json`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
    avisar('Copia descargada. Conviene guardarla fuera de este dispositivo.');
  });

  // Cargar: se elige un archivo descargado antes y sus tareas vuelven a la app.
  $('copia-cargar').addEventListener('click', () => $archivo.click());
  $archivo.addEventListener('change', async () => {
    const [archivo] = $archivo.files;
    $archivo.value = ''; // para poder elegir el mismo archivo otra vez
    if (!archivo) return;
    try {
      const texto = await archivo.text();
      recuperarCon(leerArchivo(texto), leerMovimientosDelArchivo(texto), 'Ese archivo');
    } catch (error) {
      avisar(error.message, true);
    }
  });

  return { pintar };
}
