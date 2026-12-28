// Arranque de la app: pone en marcha cada sección y maneja el cambio de una a otra.

import { VERSION } from './version.js?v=9ee4e510';
import { crearServicio } from './servicio.js?v=9ee4e510';
import { registrarServiceWorker, suscripcionGuardada } from './push.js?v=9ee4e510';
import { crearAviso } from './aviso.js?v=9ee4e510';
import { iniciarAjustes } from './ajustes.js?v=9ee4e510';
import { iniciarCopias } from './copias.js?v=9ee4e510';
import { respaldarAlAbrir, CLAVE_DE_VERSION } from './respaldos.js?v=9ee4e510';
import { reloj, soloFecha } from './fechas.js?v=9ee4e510';
import { iniciarTareas } from './tareas/pantalla.js?v=9ee4e510';
import { iniciarCashflow } from './cashflow/pantalla.js?v=9ee4e510';

// Las secciones de la app. La primera es la que se abre si la dirección no dice otra cosa.
const SECCIONES = {
  tareas: { titulo: 'Tareas', nuevo: 'Nueva tarea' },
  cashflow: { titulo: 'Cash flow', nuevo: 'Nuevo movimiento' },
};

// Después de una publicación, el navegador puede quedarse con la página de una versión y
// el código de otra. Con piezas mezcladas la app no anda, así que en ese caso se recarga
// (una sola vez por versión, para no quedar recargando sin fin si algo sale mal).
function hayMezclaDeVersiones() {
  const versionDeLaPagina = document.querySelector('meta[name="life-version"]')?.content;
  if (versionDeLaPagina === VERSION) return false;
  if (sessionStorage.getItem('life.recarga') === VERSION) return false;
  sessionStorage.setItem('life.recarga', VERSION);
  return true;
}

// Cada pestaña anota, al abrir, qué versión de la app es (ver respaldarAlAbrir). Si otra
// pestaña abre una versión distinta, esta quedó vieja: sigue andando con reglas que ya no
// valen y, como las dos comparten lo guardado en el navegador, al escribir le saca a los
// datos lo que no conoce. Entonces se recarga sola: enseguida, o apenas se cierre el
// formulario que esté abierto, para no perder lo que se estaba escribiendo. (Una sola vez
// por versión, para no quedar recargando sin fin si algo sale mal.)
function recargarSiQuedoVieja() {
  window.addEventListener('storage', (evento) => {
    if (evento.key !== CLAVE_DE_VERSION || !evento.newValue || evento.newValue === VERSION) return;
    if (sessionStorage.getItem('life.recarga-por-otra') === evento.newValue) return;
    sessionStorage.setItem('life.recarga-por-otra', evento.newValue);
    const hayAlgoAbierto = () => document.querySelector('dialog[open]') !== null;
    if (!hayAlgoAbierto()) {
      location.reload();
      return;
    }
    const espera = setInterval(() => {
      if (hayAlgoAbierto()) return;
      clearInterval(espera);
      location.reload();
    }, 1000);
  });
}

// Si se llegó escaneando el QR de otro dispositivo, la dirección trae el código después
// del #. Se saca de la barra enseguida, para que no quede en el historial ni se comparta.
function codigoDeEnlace() {
  const hallado = /[#&]enlazar=([A-Za-z0-9-]+)/.exec(location.hash);
  if (!hallado) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return hallado[1];
}

// La sección que pide la dirección (#tareas, #cashflow), o la primera.
function seccionDeLaDireccion() {
  const nombre = location.hash.slice(1);
  return nombre in SECCIONES ? nombre : Object.keys(SECCIONES)[0];
}

function arrancar() {
  const codigo = codigoDeEnlace();

  // Lo primero, antes de que esta versión lea o escriba nada: guardar una copia de lo
  // cargado tal como lo dejó la sesión anterior.
  const ahora = reloj();
  respaldarAlAbrir(localStorage, { hoy: soloFecha(ahora.local), version: VERSION, instante: ahora.instante });
  recargarSiQuedoVieja();

  // Las hojas se cierran con su botón de cerrar o tocando afuera. El contenido ocupa toda
  // la hoja, así que un clic cuyo destino es el propio <dialog> cayó en el fondo oscuro.
  for (const hoja of document.querySelectorAll('dialog.hoja')) {
    hoja.addEventListener('click', (evento) => {
      if (evento.target === hoja || evento.target.closest('[data-cerrar]')) hoja.close();
    });
  }

  const servicio = crearServicio();
  const aviso = crearAviso();

  let tareas = null;
  let cashflow = null;
  let copias = null;
  const ajustes = iniciarAjustes({
    servicio,
    // Al conectar o desconectar el dispositivo, cada sección sincroniza lo suyo.
    alCambiar: async () => {
      await tareas.alCambiarLaConexion();
      cashflow.alCambiarLaConexion();
    },
    alAbrir: () => copias.pintar(),
  });
  tareas = iniciarTareas({ servicio, abrirAjustes: ajustes.abrir, aviso });
  cashflow = iniciarCashflow({ servicio, aviso });
  copias = iniciarCopias({
    tareas: tareas.tareas,
    recuperar: tareas.recuperar,
    movimientos: cashflow.todos,
    recuperarMovimientos: cashflow.recuperar,
    avisar: ajustes.avisar,
  });

  // ---------- Solapas ----------

  let seccionAbierta = null;

  function mostrarSeccion(nombre) {
    seccionAbierta = nombre;
    for (const clave of Object.keys(SECCIONES)) {
      document.getElementById(`seccion-${clave}`).hidden = clave !== nombre;
    }
    for (const $solapa of document.querySelectorAll('.solapa')) {
      if ($solapa.dataset.seccion === nombre) $solapa.setAttribute('aria-current', 'page');
      else $solapa.removeAttribute('aria-current');
    }
    document.getElementById('titulo-seccion').textContent = SECCIONES[nombre].titulo;
    document.getElementById('boton-nueva-texto').textContent = SECCIONES[nombre].nuevo;
    document.title = `${SECCIONES[nombre].titulo} · Life`;
    aviso.ocultar();
  }

  window.addEventListener('hashchange', () => mostrarSeccion(seccionDeLaDireccion()));
  mostrarSeccion(seccionDeLaDireccion());

  // El botón de abajo carga lo que corresponda a la sección abierta.
  document.getElementById('boton-nueva').addEventListener('click', () => {
    if (seccionAbierta === 'cashflow') cashflow.nuevo();
    else tareas.nueva();
  });

  if (codigo) ajustes.conectarConCodigo(codigo);

  // Si este dispositivo ya recibía avisos, se le recuerda al servicio su dirección por si
  // la perdió. No pasa nada si falla: se vuelve a intentar la próxima vez que se abra la app.
  registrarServiceWorker()
    .then(async () => {
      if (!servicio.conectado()) return;
      const suscripcion = await suscripcionGuardada();
      if (suscripcion) await servicio.suscribir(suscripcion);
    })
    .catch(() => {});
}

if (hayMezclaDeVersiones()) location.reload();
else arrancar();
