// Service worker de Life. El navegador lo despierta cuando llega un aviso push, aunque la
// app esté cerrada. No guarda copias de la app: sólo muestra notificaciones.
//
// El aviso de una tarea insiste: el servicio lo repite cada cinco minutos hasta que se lo
// atiende. Atenderlo es tocar la notificación, cerrarla, o usar uno de sus botones
// («Hecha», «Posponer 1 hora»); cualquiera de esas cosas se le contesta al servicio con la
// ficha que vino en el aviso.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));

// La app pregunta si esta versión ya contesta los avisos (los botones y el «ya lo vi»). El
// servicio sólo les insiste a los dispositivos donde la respuesta es sí.
self.addEventListener('message', (evento) => {
  if (evento.data?.pregunta === 'contesta') evento.ports[0]?.postMessage({ contesta: true });
});

self.addEventListener('push', (evento) => {
  let datos = {};
  try {
    datos = evento.data?.json() ?? {};
  } catch {
    // Un aviso que no se puede leer igual se muestra, con un texto genérico.
  }

  // Sólo un aviso que trae a quién contestar y con qué ficha lleva botones.
  const contesta = Boolean(datos.responder && datos.ficha && datos.etiqueta);

  evento.waitUntil(
    self.registration.showNotification(datos.titulo || 'Life', {
      body: datos.cuerpo || 'Hay una tarea pendiente.',
      // Con la misma etiqueta, un aviso de la misma tarea reemplaza al anterior en vez de
      // apilarse; `renotify` hace que igual vuelva a sonar (una tarea puede avisar varias veces).
      tag: datos.etiqueta || 'life',
      renotify: true,
      // En la compu, el aviso se queda en pantalla hasta que se lo toca o se lo cierra: si
      // no, aparece unos segundos y pasa de largo. (En el teléfono queda siempre en la barra.)
      requireInteraction: true,
      icon: 'icons/icono-192.png',
      badge: 'icons/insignia-96.png',
      actions: contesta
        ? [{ action: 'hecha', title: 'Hecha' }, { action: 'posponer', title: 'Posponer 1 hora' }]
        : [],
      data: {
        // Al tocarla se abre la app de este dispositivo: la dirección donde está instalado
        // este service worker, no la que diga el aviso (la app puede estar publicada en más
        // de un lugar).
        url: self.registration.scope || datos.url || './',
        responder: contesta ? datos.responder : '',
        ficha: contesta ? datos.ficha : '',
        tarea: contesta ? datos.etiqueta : '',
      },
    }),
  );
});

// Le contesta al servicio qué se hizo con el aviso: 'visto', 'hecha' o 'posponer'. Si no
// hay conexión no pasa nada: el aviso vuelve a insistir y se contesta la próxima.
function contestar(notificacion, accion) {
  const { responder, ficha, tarea } = notificacion.data ?? {};
  if (!responder || !ficha || !tarea) return Promise.resolve();
  return fetch(responder, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: tarea, ficha, accion }),
  }).catch(() => {});
}

// Tocar la notificación trae la app al frente, o la abre si estaba cerrada. Tocar uno de
// sus botones no abre nada: sólo se le contesta al servicio.
self.addEventListener('notificationclick', (evento) => {
  const accion = evento.action === 'hecha' || evento.action === 'posponer' ? evento.action : 'visto';
  evento.notification.close();
  evento.waitUntil(
    Promise.all([
      contestar(evento.notification, accion),
      accion !== 'visto'
        ? null
        : (async () => {
            const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
            for (const ventana of ventanas) {
              if ('focus' in ventana) return ventana.focus();
            }
            return self.clients.openWindow(evento.notification.data?.url || './');
          })(),
    ]),
  );
});

// Cerrarla (deslizándola, o con la cruz) también es haberla visto: deja de insistir.
self.addEventListener('notificationclose', (evento) => {
  evento.waitUntil(contestar(evento.notification, 'visto'));
});
