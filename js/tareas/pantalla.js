// Pantalla de la sección Tareas: pinta el listado o el calendario, maneja el formulario,
// guarda los cambios y los sincroniza con la base de datos. Las reglas (qué es una tarea,
// cuándo vuelve a tocar una repetitiva) están en modelo.js y recurrencia.js; acá se
// conectan con la página.

import { reloj, ahoraLocal, soloFecha, soloHora } from '../fechas.js?v=9ee4e510';
import { leerTareas, guardarTareas, CLAVE } from '../almacen.js?v=9ee4e510';
import { el } from '../dom.js?v=9ee4e510';
import { icono } from '../iconos.js?v=9ee4e510';
import { estadoDePush } from '../push.js?v=9ee4e510';
import { FRECUENCIA_POR_DEFECTO } from './recurrencia.js?v=9ee4e510';
import { limpiarTarea, unirConElServicio, sinLapidasViejas } from './fusion.js?v=9ee4e510';
import {
  normalizar, crearTarea, editarTarea, completar, reabrir, borrarTarea, agrupar, estaAtrasada, sugerirVence,
} from './modelo.js?v=9ee4e510';
import {
  describirCuandoEnFrase, describirRepeticion, describirAvisos, describirHoy, pastillaDeFecha, explicarAviso,
  NOMBRE_DE_FRECUENCIA, NOMBRE_DE_PRIORIDAD,
} from './textos.js?v=9ee4e510';
import { PRIORIDAD_POR_DEFECTO } from './prioridad.js?v=9ee4e510';
import { anticipacionesDe } from './anticipacion.js?v=9ee4e510';
import { mesDe, moverMes, mismoMes } from './calendario.js?v=9ee4e510';
import { pintarCalendario } from './vista-calendario.js?v=9ee4e510';

const GRUPOS = [
  ['vencidas', 'Vencidas'],
  ['hoy', 'Hoy'],
  ['proximas', 'Próximas'],
  ['hechas', 'Hechas'],
];

const SEGUNDOS_ENTRE_SINCRONIZACIONES = 60;

function nuevoId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// `servicio` habla con la base de datos (ver servicio.js). `abrirAjustes` abre la hoja de
// "Datos y avisos". `aviso` es el mensaje con "Deshacer" que comparten las secciones.
export function iniciarTareas({ deposito = localStorage, servicio, abrirAjustes, aviso }) {
  const mostrarAviso = aviso.mostrar;
  const ocultarAviso = aviso.ocultar;
  const $ = (id) => document.getElementById(id);
  const $lista = $('lista');
  const $filtros = [...document.querySelectorAll('[data-filtro]')];
  const $vistas = [...document.querySelectorAll('[data-vista]')];
  const $dialogo = $('dialogo-tarea');
  const $form = $('formulario-tarea');
  const campos = $form.elements;
  const $eliminar = $('eliminar-tarea');
  // Las casillas de "¿Cuándo avisar?": se puede marcar una o varias.
  const $anticipaciones = [...$form.querySelectorAll('input[name="anticipacion"]')];
  const anticipacionesElegidas = () => $anticipaciones.filter((c) => c.checked).map((c) => Number(c.value));

  const estado = {
    // Incluye las "lápidas" de las tareas borradas; en pantalla se usan sólo las vivas.
    tareas: leerTareas(deposito),
    filtro: 'todas',
    // La app abre siempre en el listado; el calendario es una vista a la que se cambia.
    vista: 'lista',
    mes: mesDe(ahoraLocal()), // el mes que muestra el calendario
    dia: soloFecha(ahoraLocal()), // el día elegido en el calendario
    editando: null, // id de la tarea abierta en el formulario, o null si es nueva
    // Resultado de la última sincronización: null (todavía no hubo), 'ok', 'clave' o 'red'.
    sincronizacion: null,
    push: 'inactivo',
  };

  const vivas = () => estado.tareas.filter((t) => !t.borrada);

  // ---------- Lista ----------

  // Lo que cambia solo con el paso del tiempo: el día (qué es "hoy") y qué tareas quedaron
  // atrasadas. Si esto no cambió, no hace falta volver a pintar.
  let firmaPintada = '';
  const firma = (ahora) =>
    `${soloFecha(ahora)}|${estado.tareas.filter((t) => estaAtrasada(t, ahora)).map((t) => t.id).join(',')}`;

  function pintar() {
    const ahora = ahoraLocal();
    $('fecha-hoy').textContent = describirHoy(ahora);
    pintarResumen(agrupar(vivas(), ahora));
    // En el calendario, el panorama lo da la grilla: los tres números le sacarían lugar.
    $('resumen').hidden = estado.vista === 'calendario';

    // Al volver a pintar se pierde el foco del teclado: se anota dónde estaba para devolverlo.
    const activo = document.activeElement;
    const foco = activo && $lista.contains(activo) ? { id: activo.dataset.id, rol: activo.dataset.rol } : null;

    const visibles = vivas().filter((t) => estado.filtro === 'todas' || t.tipo === estado.filtro);
    $lista.replaceChildren();

    if (estado.vista === 'calendario') {
      pintarCalendario($lista, {
        tareas: visibles,
        ahora,
        mes: estado.mes,
        diaElegido: estado.dia,
        alElegirDia: elegirDia,
        alMoverMes: moverMesVisible,
        alIrAHoy: irAHoy,
        filaDe: (entrada) =>
          entrada.estado === 'repeticion' ? filaDeRepeticion(entrada.tarea, entrada.cuando, ahora) : fila(entrada.tarea, ahora),
      });
    } else if (visibles.length === 0) {
      $lista.append(listaVacia());
    } else {
      const grupos = agrupar(visibles, ahora);
      for (const [clave, titulo] of GRUPOS) {
        if (grupos[clave].length === 0) continue;
        const seccion = el('section', 'grupo');
        seccion.append(el('h2', '', `${titulo} · ${grupos[clave].length}`));
        const ul = el('ul');
        for (const tarea of grupos[clave]) ul.append(fila(tarea, ahora));
        seccion.append(ul);
        $lista.append(seccion);
      }
    }

    if (foco?.id) {
      const mismo = [...$lista.querySelectorAll('button')].find(
        (b) => b.dataset.id === foco.id && b.dataset.rol === foco.rol,
      );
      mismo?.focus();
    }
    firmaPintada = firma(ahora);
  }

  // Los tres números de arriba: lo que pide atención se ve antes de leer la lista.
  function pintarResumen(grupos) {
    const datos = [
      ['Vencida', 'Vencidas', grupos.vencidas.length, 'resumen-rojo'],
      ['Para hoy', 'Para hoy', grupos.hoy.length, ''],
      ['Próxima', 'Próximas', grupos.proximas.length, ''],
    ];
    $('resumen').replaceChildren(
      ...datos.map(([una, varias, cantidad, clase]) => {
        const li = el('li', `resumen-dato ${cantidad === 0 ? 'resumen-cero' : clase}`.trim());
        li.append(el('strong', '', String(cantidad)), cantidad === 1 ? una : varias);
        return li;
      }),
    );
  }

  function listaVacia() {
    const p = el('p', 'vacio');
    if (vivas().length === 0) {
      p.append(el('strong', '', 'Todavía no hay tareas'), 'Con el botón «Nueva tarea» se carga la primera.');
    } else {
      p.append(el('strong', '', 'Nada por aquí'), 'No hay tareas de este tipo.');
    }
    return p;
  }

  function dato(nombreDeIcono, texto, clase = '') {
    const span = el('span', `tarea-dato ${clase}`.trim());
    if (nombreDeIcono) span.append(icono(nombreDeIcono));
    span.append(texto);
    return span;
  }

  // La pastilla de la derecha de una tarea pendiente: la hora si es de hoy, el día si no.
  function pastilla(fecha, ahora) {
    const { texto, esHoy } = pastillaDeFecha(fecha, ahora);
    return el('span', esHoy ? 'pastilla pastilla-hoy' : 'pastilla', texto);
  }

  // Cuando la pastilla muestra el día, la hora va escrita debajo del título.
  const horaSiNoEsHoy = (fecha, ahora) => (soloFecha(fecha) === soloFecha(ahora) ? null : dato(null, soloHora(fecha)));

  function fila(tarea, ahora) {
    const atrasada = estaAtrasada(tarea, ahora);
    const avisos = tarea.avisos ?? {};
    const li = el('li', ['tarea', tarea.hecha && 'tarea-hecha', atrasada && 'tarea-atrasada'].filter(Boolean).join(' '));

    // El círculo de la izquierda marca la tarea como hecha, o la vuelve a pendiente.
    const marca = el('button', 'tarea-marca');
    marca.type = 'button';
    marca.dataset.id = tarea.id;
    marca.dataset.rol = 'marca';
    marca.setAttribute('aria-label', `${tarea.hecha ? 'Volver a pendiente' : 'Marcar como hecha'}: ${tarea.titulo}`);
    const circulo = el('span', 'tarea-circulo');
    if (tarea.hecha) circulo.append(icono('tilde', 14, 3.5));
    marca.append(circulo);
    marca.addEventListener('click', () => alternar(tarea.id));

    // El resto de la tarjeta abre la tarea para editarla.
    const cuerpo = el('button', 'tarea-cuerpo');
    cuerpo.type = 'button';
    cuerpo.dataset.id = tarea.id;
    cuerpo.dataset.rol = 'cuerpo';

    const texto = el('span', 'tarea-texto');
    // Para lectores de pantalla: avisa que tocar la tarea la abre para editarla.
    const titulo = el('span', 'tarea-titulo');
    titulo.append(el('span', 'solo-lectores', 'Editar: '), tarea.titulo);

    const meta = el('span', 'tarea-meta');
    if (tarea.hecha) {
      const cuando = new Date(tarea.hechaEn);
      meta.append(
        dato(null, Number.isNaN(cuando.getTime()) ? 'Hecha' : `Hecha ${describirCuandoEnFrase(ahoraLocal(cuando), ahora)}`),
      );
    } else {
      // Que esté atrasada se dice con palabras, no sólo con el color.
      const cuando = atrasada
        ? dato(null, `Venció ${describirCuandoEnFrase(tarea.vence, ahora)}`, 'tarea-cuando')
        : horaSiNoEsHoy(tarea.vence, ahora);
      if (cuando) meta.append(cuando);
      // La prioridad media es la de siempre y no se marca: sólo se señalan las que se salen.
      if (tarea.prioridad === 'alta' || tarea.prioridad === 'baja') {
        const etiqueta = el('span', `etiqueta etiqueta-${tarea.prioridad}`);
        etiqueta.append(
          icono(tarea.prioridad === 'alta' ? 'arriba' : 'abajo', 12, 2.8),
          el('span', 'solo-lectores', 'Prioridad '),
          NOMBRE_DE_PRIORIDAD[tarea.prioridad],
        );
        const prioridad = el('span', 'tarea-dato');
        prioridad.append(etiqueta);
        meta.append(prioridad);
      }
      if (tarea.tipo === 'repetitiva') meta.append(dato('repetir', NOMBRE_DE_FRECUENCIA[tarea.frecuencia] ?? 'Se repite'));
      if (avisos.push || avisos.email) {
        meta.append(dato(avisos.push ? 'campana' : 'sobre', describirAvisos(avisos, tarea.anticipaciones)));
      }
    }
    texto.append(titulo);
    if (tarea.detalle) texto.append(el('span', 'tarea-detalle', tarea.detalle));
    if (meta.childNodes.length > 0) texto.append(meta);
    cuerpo.append(texto);
    if (!tarea.hecha && !atrasada) cuerpo.append(pastilla(tarea.vence, ahora));
    cuerpo.addEventListener('click', () => abrirFormulario(tarea.id));

    li.append(marca, cuerpo);
    return li;
  }

  // Una vuelta futura de una repetitiva, en el calendario. Se puede abrir para editar la
  // tarea, pero no marcar como hecha: todavía no es la que toca.
  function filaDeRepeticion(tarea, cuando, ahora) {
    const li = el('li', 'tarea tarea-repeticion');

    const cuerpo = el('button', 'tarea-cuerpo');
    cuerpo.type = 'button';
    cuerpo.dataset.id = `${tarea.id}@${cuando}`;
    cuerpo.dataset.rol = 'cuerpo';

    const titulo = el('span', 'tarea-titulo');
    titulo.append(el('span', 'solo-lectores', 'Editar: '), tarea.titulo);
    const meta = el('span', 'tarea-meta');
    const hora = horaSiNoEsHoy(cuando, ahora);
    if (hora) meta.append(hora);
    meta.append(
      dato('repetir', NOMBRE_DE_FRECUENCIA[tarea.frecuencia] ?? 'Se repite'),
      dato(null, 'Repetición futura'),
    );
    const texto = el('span', 'tarea-texto');
    texto.append(titulo);
    if (tarea.detalle) texto.append(el('span', 'tarea-detalle', tarea.detalle));
    texto.append(meta);

    cuerpo.append(texto, pastilla(cuando, ahora));
    cuerpo.addEventListener('click', () => abrirFormulario(tarea.id));
    li.append(cuerpo);
    return li;
  }

  // ---------- Calendario ----------

  const primerDiaDe = ({ anio, mes }) => `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-01`;

  function mostrarMes(mes) {
    const hoy = soloFecha(ahoraLocal());
    estado.mes = mes;
    // Al cambiar de mes queda elegido hoy, si cae en ese mes, o si no el día 1.
    estado.dia = mismoMes(mesDe(hoy), mes) ? hoy : primerDiaDe(mes);
    pintar();
  }

  const moverMesVisible = (pasos) => mostrarMes(moverMes(estado.mes, pasos));
  const irAHoy = () => mostrarMes(mesDe(ahoraLocal()));

  function elegirDia(fecha) {
    estado.dia = fecha;
    // Tocar un día gris, de los que completan la grilla, lleva a su mes.
    estado.mes = mesDe(fecha);
    pintar();
  }

  function elegirVista(vista) {
    estado.vista = vista;
    for (const $boton of $vistas) {
      $boton.setAttribute('aria-pressed', String($boton.dataset.vista === vista));
    }
    // El calendario siempre se abre en el mes actual, con hoy elegido.
    if (vista === 'calendario') irAHoy();
    else pintar();
  }

  for (const $boton of $vistas) {
    $boton.addEventListener('click', () => elegirVista($boton.dataset.vista));
  }

  // Fecha y hora que propone el formulario para una tarea nueva. Desde el calendario, la
  // del día que se está mirando.
  function venceSugerido() {
    const ahora = ahoraLocal();
    if (estado.vista === 'calendario' && estado.dia !== soloFecha(ahora)) return `${estado.dia}T09:00`;
    return sugerirVence(ahora);
  }

  // ---------- Cambios ----------

  function guardarLocal() {
    const guardado = guardarTareas(deposito, estado.tareas);
    if (!guardado) mostrarAviso('No se pudo guardar en este dispositivo.');
    return guardado;
  }

  // Pone `nueva` en el lugar de la tarea con su mismo id (o la agrega), guarda y sincroniza.
  // Con `mensaje`, lo muestra con un "Deshacer" que vuelve a dejar la tarea como `anterior`.
  function aplicar(nueva, { mensaje = '', anterior = null } = {}) {
    const existe = estado.tareas.some((t) => t.id === nueva.id);
    estado.tareas = existe ? estado.tareas.map((t) => (t.id === nueva.id ? nueva : t)) : [...estado.tareas, nueva];
    const guardado = guardarLocal();
    pintar();
    sincronizar();
    if (guardado && mensaje) {
      // Al deshacer, la versión recuperada lleva la fecha de ahora: si no, al sincronizar
      // le ganaría el cambio que se quiso deshacer.
      mostrarAviso(mensaje, anterior && (() => aplicar({ ...anterior, modificada: reloj().instante })));
    }
  }

  function alternar(id) {
    const tarea = vivas().find((t) => t.id === id);
    if (!tarea) return;
    const ahora = reloj();

    if (tarea.hecha) {
      aplicar(reabrir(tarea, { reloj: ahora }), { mensaje: 'Volvió a pendientes.', anterior: tarea });
      return;
    }
    const despues = completar(tarea, { reloj: ahora });
    const mensaje =
      tarea.tipo === 'repetitiva'
        ? `Hecha. La próxima es ${describirCuandoEnFrase(despues.vence, ahora.local)}.`
        : 'Tarea hecha.';
    aplicar(despues, { mensaje, anterior: tarea });
  }

  // ---------- Sincronización con la base de datos ----------

  let sincronizando = false;
  let quedoPendiente = false;

  async function sincronizar() {
    if (!servicio.conectado()) return;
    if (sincronizando) {
      // Ya hay una en curso: al terminar se hace otra, para subir lo que cambió mientras tanto.
      quedoPendiente = true;
      return;
    }
    sincronizando = true;
    try {
      const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const respuesta = await servicio.sincronizar(estado.tareas, zona);
      const delServicio = (respuesta?.tareas ?? []).map(limpiarTarea).filter(Boolean);

      // Lo que se haya tocado acá mientras viajaba el pedido no se pierde: se une de nuevo.
      const antes = JSON.stringify(estado.tareas);
      estado.tareas = sinLapidasViejas(unirConElServicio(estado.tareas, delServicio), reloj().instante);
      if (JSON.stringify(estado.tareas) !== antes) {
        guardarLocal();
        pintar();
      }
      estado.sincronizacion = 'ok';
    } catch (error) {
      estado.sincronizacion = error.estado === 401 ? 'clave' : 'red';
    } finally {
      sincronizando = false;
      pintarEstado();
      if (quedoPendiente) {
        quedoPendiente = false;
        sincronizar();
      }
    }
  }

  // ---------- Aviso de guardado y notificaciones ----------

  // Una sola tarjeta arriba de la lista que dice, si hay algo que resolver, lo más
  // importante: dónde se están guardando las tareas y si este dispositivo recibe avisos.
  function pintarEstado() {
    let aviso = null;
    if (!servicio.disponible()) {
      aviso = { color: 'ambar', icono: 'nubeTachada', texto: 'Lo cargado se guarda sólo en este dispositivo y los avisos todavía no se envían.' };
    } else if (!servicio.conectado()) {
      aviso = { color: 'ambar', icono: 'nubeTachada', texto: 'Lo cargado se guarda sólo en este dispositivo.', accion: 'Conectar con la base de datos' };
    } else if (estado.sincronizacion === 'clave') {
      aviso = { color: 'rojo', icono: 'alerta', texto: 'La clave guardada en este dispositivo ya no sirve.', accion: 'Volver a conectar' };
    } else if (estado.sincronizacion === 'red') {
      aviso = { color: 'ambar', icono: 'nubeTachada', texto: 'Sin conexión con la base de datos. Los cambios quedan aquí y se suben al volver la conexión.' };
    } else if (estado.push === 'inactivo') {
      aviso = { color: 'azul', icono: 'campana', texto: 'Este dispositivo todavía no recibe avisos.', accion: 'Activar avisos' };
    } else if (estado.push === 'bloqueado') {
      aviso = { color: 'ambar', icono: 'campana', texto: 'Las notificaciones están bloqueadas en este navegador.', accion: 'Ver cómo activarlas' };
    }

    $('estado').hidden = !aviso;
    if (!aviso) return;
    const $icono = $('estado-icono');
    $icono.className = `redondel redondel-${aviso.color}`;
    $icono.replaceChildren(icono(aviso.icono, 20));
    $('estado-mensaje').textContent = aviso.texto;
    $('estado-accion').textContent = aviso.accion ?? '';
    $('estado-accion').hidden = !aviso.accion;
  }

  async function refrescarEstado() {
    estado.push = await estadoDePush().catch(() => 'no-soportado');
    pintarEstado();
  }

  $('estado-accion').addEventListener('click', () => abrirAjustes());
  $('abrir-ajustes').addEventListener('click', () => abrirAjustes());

  // ---------- Formulario ----------

  function abrirFormulario(id = null) {
    const tarea = id ? vivas().find((t) => t.id === id) : null;
    if (id && !tarea) return;

    estado.editando = tarea ? tarea.id : null;
    $('dialogo-titulo').textContent = tarea ? 'Editar tarea' : 'Nueva tarea';

    const vence = tarea ? tarea.vence : venceSugerido();
    campos.titulo.value = tarea?.titulo ?? '';
    campos.detalle.value = tarea?.detalle ?? '';
    // Si se está mirando sólo las repetitivas, lo natural es que la nueva también lo sea.
    campos.tipo.value = tarea?.tipo ?? (estado.filtro === 'repetitiva' ? 'repetitiva' : 'unica');
    campos.frecuencia.value = tarea?.frecuencia ?? FRECUENCIA_POR_DEFECTO;
    campos.fecha.value = soloFecha(vence);
    campos.hora.value = soloHora(vence);
    campos.prioridad.value = tarea?.prioridad ?? PRIORIDAD_POR_DEFECTO;
    campos['aviso-push'].checked = tarea ? Boolean(tarea.avisos?.push) : true;
    campos['aviso-email'].checked = tarea ? Boolean(tarea.avisos?.email) : false;
    const elegidas = anticipacionesDe(tarea);
    for (const $casilla of $anticipaciones) $casilla.checked = elegidas.includes(Number($casilla.value));
    $eliminar.hidden = !tarea;

    mostrarErrores({});
    actualizarFormulario();
    ocultarAviso();
    $dialogo.showModal();
    if (!tarea) campos.titulo.focus();
  }

  // Muestra u oculta lo que depende del tipo, y explica cuándo se repite.
  function actualizarFormulario() {
    const repetitiva = campos.tipo.value === 'repetitiva';
    $('bloque-frecuencia').hidden = !repetitiva;
    $('etiqueta-fecha').textContent = repetitiva ? 'Próxima fecha' : 'Fecha';

    const texto = repetitiva
      ? describirRepeticion(`${campos.fecha.value}T${campos.hora.value}`, campos.frecuencia.value)
      : '';
    $('ayuda-repeticion').textContent = texto;
    $('ayuda-repeticion').hidden = !texto;

    // Cuándo avisar sólo tiene sentido si hay algún aviso elegido.
    const conAviso = campos['aviso-push'].checked || campos['aviso-email'].checked;
    $('bloque-anticipacion').hidden = !conAviso;
    const aviso = conAviso
      ? explicarAviso(`${campos.fecha.value}T${campos.hora.value}`, anticipacionesElegidas(), ahoraLocal())
      : '';
    $('ayuda-aviso').textContent = aviso;
    $('ayuda-aviso').hidden = !aviso;
  }

  function mostrarErrores(errores) {
    const pares = [
      ['titulo', $('error-titulo'), [campos.titulo]],
      ['fecha', $('error-fecha'), [campos.fecha, campos.hora]],
    ];
    for (const [clave, $error, entradas] of pares) {
      const texto = errores[clave] ?? '';
      $error.textContent = texto;
      $error.hidden = !texto;
      for (const entrada of entradas) {
        if (texto) entrada.setAttribute('aria-invalid', 'true');
        else entrada.removeAttribute('aria-invalid');
      }
    }
  }

  // Siempre queda al menos un momento marcado: para no recibir avisos se desmarcan Push y
  // Email, no esto.
  for (const $casilla of $anticipaciones) {
    $casilla.addEventListener('change', () => {
      if (anticipacionesElegidas().length === 0) $casilla.checked = true;
    });
  }

  $form.addEventListener('input', actualizarFormulario);
  $form.addEventListener('change', actualizarFormulario);

  $form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const { errores, datos } = normalizar({
      titulo: campos.titulo.value,
      detalle: campos.detalle.value,
      tipo: campos.tipo.value,
      frecuencia: campos.frecuencia.value,
      fecha: campos.fecha.value,
      hora: campos.hora.value,
      prioridad: campos.prioridad.value,
      avisos: { push: campos['aviso-push'].checked, email: campos['aviso-email'].checked },
      anticipaciones: anticipacionesElegidas(),
    });

    mostrarErrores(errores);
    if (errores.titulo) return campos.titulo.focus();
    if (errores.fecha) return campos.fecha.focus();

    const ahora = reloj();
    const previa = estado.editando ? vivas().find((t) => t.id === estado.editando) : null;
    const tarea = previa
      ? editarTarea(previa, datos, { reloj: ahora })
      : crearTarea(datos, { id: nuevoId(), reloj: ahora });

    // Que la tarea recién guardada no quede escondida por el filtro.
    if (estado.filtro !== 'todas' && estado.filtro !== datos.tipo) elegirFiltro('todas', { repintar: false });

    $dialogo.close();
    aplicar(tarea);
  });

  $eliminar.addEventListener('click', () => {
    const tarea = vivas().find((t) => t.id === estado.editando);
    $dialogo.close();
    if (tarea) aplicar(borrarTarea(tarea, { reloj: reloj() }), { mensaje: 'Tarea eliminada.', anterior: tarea });
  });


  // ---------- Filtro ----------

  function elegirFiltro(filtro, { repintar = true } = {}) {
    estado.filtro = filtro;
    for (const $boton of $filtros) {
      $boton.setAttribute('aria-pressed', String($boton.dataset.filtro === filtro));
    }
    if (repintar) pintar();
  }

  for (const $boton of $filtros) {
    $boton.addEventListener('click', () => elegirFiltro($boton.dataset.filtro));
  }

  // ---------- Mantenerse al día ----------

  // Con la app abierta pasa el tiempo: una tarea queda atrasada, cambia el día.
  const repintarSiCambio = () => {
    if (firma(ahoraLocal()) !== firmaPintada) pintar();
  };
  setInterval(repintarSiCambio, 30_000);
  setInterval(() => {
    if (document.visibilityState === 'visible') sincronizar();
  }, SEGUNDOS_ENTRE_SINCRONIZACIONES * 1000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    repintarSiCambio();
    sincronizar();
    refrescarEstado();
  });
  window.addEventListener('online', sincronizar);

  // Si la app está abierta en otra pestaña y allá cambia algo, esta se pone al día.
  window.addEventListener('storage', (evento) => {
    if (evento.key !== CLAVE) return;
    estado.tareas = leerTareas(deposito);
    pintar();
  });

  pintar();
  pintarEstado();
  refrescarEstado();
  sincronizar();

  return {
    // Para la hoja de "Conexión y avisos": después de conectar, desconectar o cambiar el push.
    alCambiarLaConexion() {
      estado.sincronizacion = null;
      refrescarEstado();
      return sincronizar();
    },
    estadoDeSincronizacion: () => estado.sincronizacion,

    // Abre el formulario para cargar una tarea nueva (lo llama el botón de abajo).
    nueva: () => abrirFormulario(),

    // Todas las tareas tal como están guardadas, para armar una copia.
    tareas: () => estado.tareas,

    // Trae de vuelta las tareas de una copia: las que falten o hayan cambiado vuelven a
    // como estaban en la copia. No borra nada; las tareas que la copia no tiene quedan
    // como están. Llevan la fecha de ahora para que al sincronizar gane lo recuperado.
    recuperar(tareasDeLaCopia) {
      const instante = reloj().instante;
      const porId = new Map(estado.tareas.map((t) => [t.id, t]));
      for (const tarea of tareasDeLaCopia) porId.set(tarea.id, { ...tarea, modificada: instante });
      estado.tareas = [...porId.values()];
      guardarLocal();
      pintar();
      sincronizar();
      return tareasDeLaCopia.length;
    },
  };
}
