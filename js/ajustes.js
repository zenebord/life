// La hoja "Datos y avisos": conectar este dispositivo con la base de datos, activar las
// notificaciones push y elegir a qué email mandar los avisos. Las copias de seguridad, que
// están en la misma hoja, las maneja copias.js.

import { estadoDePush, activarPush, desactivarPush } from './push.js?v=9ee4e510';
import { svgDeQr } from './qr.js?v=9ee4e510';

const TEXTO_DE_PUSH = {
  'no-soportado': 'Este navegador no admite notificaciones push.',
  bloqueado:
    'Las notificaciones están bloqueadas para este sitio. Se habilitan desde el candado de la barra de direcciones, en «Notificaciones».',
  inactivo: 'Este dispositivo todavía no recibe avisos.',
  activo: 'Este dispositivo recibe los avisos aunque la app esté cerrada.',
};

// `alCambiar` se llama cuando cambia la conexión o el push, para que la pantalla de tareas
// se ponga al día.
export function iniciarAjustes({ servicio, alCambiar, alAbrir }) {
  const $ = (id) => document.getElementById(id);
  const $dialogo = $('dialogo-ajustes');
  const $resultado = $('ajustes-resultado');

  // Lo último que contó el servicio: clave pública de push, email, si hay envío de email.
  let datos = null;

  function avisar(texto, esError = false) {
    $resultado.textContent = texto;
    $resultado.hidden = !texto;
    $resultado.classList.toggle('resultado-error', esError);
  }

  // Ejecuta una acción de un botón: lo apaga mientras dura y muestra el error si falla.
  async function hacer($boton, accion) {
    avisar('');
    $boton.disabled = true;
    try {
      await accion();
    } catch (error) {
      avisar(error.message || 'Algo falló. Se puede intentar de nuevo.', true);
    } finally {
      $boton.disabled = false;
      await pintar();
    }
  }

  async function pintar() {
    const disponible = servicio.disponible();
    const conectado = servicio.conectado();

    $('ajustes-sin-servicio').hidden = disponible;
    $('bloque-conexion').hidden = !disponible;
    $('formulario-clave').hidden = conectado;
    $('formulario-codigo').hidden = conectado;
    $('enlace-crear').hidden = !conectado;
    if (!conectado) $('enlace-panel').hidden = true;
    $('desconectar').hidden = !conectado;
    $('conexion-detalle').textContent = conectado
      ? 'Este dispositivo está conectado. Lo cargado se guarda en la base de datos y se ve igual en todos los dispositivos conectados.'
      : 'Con la clave de acceso, lo cargado en este dispositivo pasa a guardarse en la base de datos y se comparte con los demás dispositivos conectados.';
    $('bloque-push').hidden = !conectado;
    $('bloque-email').hidden = !conectado;
    if (!conectado) return;

    const push = await estadoDePush().catch(() => 'no-soportado');
    const faltaClave = datos && !datos.clavePublicaDePush;
    $('push-detalle').textContent = faltaClave ? 'Al servicio le falta la clave de push.' : TEXTO_DE_PUSH[push];
    const $alternar = $('push-alternar');
    $alternar.textContent = push === 'activo' ? 'Desactivar en este dispositivo' : 'Activar en este dispositivo';
    $alternar.className = push === 'activo' ? 'boton boton-secundario' : 'boton boton-principal';
    $alternar.hidden = faltaClave || push === 'no-soportado' || push === 'bloqueado';
    $('push-probar').hidden = push !== 'activo';

    $('email-detalle').textContent = datos?.emailDisponible
      ? 'Los avisos por email llegan a esta dirección.'
      : 'El envío de email todavía no está configurado en el servicio. La dirección se puede dejar cargada.';
    $('email-probar').hidden = !(datos?.emailDisponible && datos?.email);
  }

  async function cargar() {
    datos = null;
    if (!servicio.conectado()) return;
    try {
      datos = await servicio.estado();
      $('campo-email').value = datos.email ?? '';
    } catch (error) {
      avisar(error.message, true);
    }
  }

  // Lo que sigue a conectarse, sea con la clave o con un código de otro dispositivo.
  async function recienConectado() {
    datos = await servicio.estado();
    $('campo-email').value = datos.email ?? '';
    avisar('Conectado. Lo cargado en este dispositivo ya se guarda en la base de datos.');
    await alCambiar();
  }

  // Muestra el código para sumar otro dispositivo: como QR y como letras.
  function mostrarEnlace(codigo) {
    const direccion = `${location.origin}${location.pathname}#enlazar=${codigo}`;
    $('enlace-qr').replaceChildren(svgDeQr(direccion));
    $('enlace-codigo').textContent = `${codigo.slice(0, 5)}-${codigo.slice(5)}`;
    $('enlace-panel').hidden = false;
  }

  // Llegar a la app con un código (escaneando el QR): se conecta solo y abre la hoja para
  // seguir con los avisos.
  async function conectarConCodigo(codigo) {
    await abrir();
    if (servicio.conectado()) {
      avisar('Este dispositivo ya estaba conectado.');
      return;
    }
    try {
      await servicio.usarEnlace(codigo);
      await recienConectado();
    } catch (error) {
      avisar(error.message, true);
    }
    await pintar();
  }

  async function abrir() {
    avisar('');
    $('enlace-panel').hidden = true;
    $('error-codigo').hidden = true;
    $('error-clave').hidden = true;
    alAbrir?.();
    $dialogo.showModal();
    await pintar();
    await cargar();
    await pintar();
  }

  $('formulario-clave').addEventListener('submit', (evento) => {
    evento.preventDefault();
    const $campo = $('campo-clave');
    const $error = $('error-clave');
    $error.hidden = true;
    hacer(evento.submitter ?? $campo, async () => {
      try {
        datos = await servicio.conectar($campo.value);
      } catch (error) {
        $error.textContent = error.message;
        $error.hidden = false;
        $campo.focus();
        return;
      }
      $campo.value = '';
      $('campo-email').value = datos.email ?? '';
      avisar('Conectado. Lo cargado en este dispositivo ya se guarda en la base de datos.');
      await alCambiar();
    });
  });

  $('formulario-codigo').addEventListener('submit', (evento) => {
    evento.preventDefault();
    const $campo = $('campo-codigo');
    const $error = $('error-codigo');
    $error.hidden = true;
    hacer(evento.submitter ?? $campo, async () => {
      try {
        await servicio.usarEnlace($campo.value);
      } catch (error) {
        $error.textContent = error.message;
        $error.hidden = false;
        $campo.focus();
        return;
      }
      $campo.value = '';
      await recienConectado();
    });
  });

  $('enlace-crear').addEventListener('click', (evento) =>
    hacer(evento.currentTarget, async () => {
      const { codigo } = await servicio.crearEnlace();
      mostrarEnlace(codigo);
    }),
  );

  $('desconectar').addEventListener('click', (evento) =>
    hacer(evento.currentTarget, async () => {
      // Un dispositivo desconectado no debería seguir recibiendo avisos.
      const endpoint = await desactivarPush().catch(() => null);
      if (endpoint) await servicio.desuscribir(endpoint).catch(() => {});
      servicio.desconectar();
      datos = null;
      avisar('Dispositivo desconectado. Lo cargado queda guardado en la base de datos y también aquí.');
      await alCambiar();
    }),
  );

  $('push-alternar').addEventListener('click', (evento) =>
    hacer(evento.currentTarget, async () => {
      if ((await estadoDePush()) === 'activo') {
        const endpoint = await desactivarPush();
        if (endpoint) await servicio.desuscribir(endpoint);
        avisar('Este dispositivo ya no recibe avisos.');
      } else {
        if (!datos?.clavePublicaDePush) throw new Error('Al servicio le falta la clave de push.');
        await servicio.suscribir(await activarPush(datos.clavePublicaDePush));
        avisar('Listo. Este dispositivo va a recibir los avisos.');
      }
      await alCambiar();
    }),
  );

  $('push-probar').addEventListener('click', (evento) =>
    hacer(evento.currentTarget, async () => {
      await servicio.probar('push');
      avisar('Enviada. Debería aparecer en unos segundos.');
    }),
  );

  $('formulario-email').addEventListener('submit', (evento) => {
    evento.preventDefault();
    hacer(evento.submitter ?? $('campo-email'), async () => {
      const { email } = await servicio.guardarEmail($('campo-email').value);
      datos = { ...datos, email };
      avisar(email ? 'Email guardado.' : 'Email borrado: no se van a mandar avisos por email.');
    });
  });

  $('email-probar').addEventListener('click', (evento) =>
    hacer(evento.currentTarget, async () => {
      await servicio.probar('email');
      avisar('Enviado. Debería llegar en unos minutos.');
    }),
  );

  return { abrir, avisar, conectarConCodigo };
}
