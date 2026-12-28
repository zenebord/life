// Notificaciones push en este dispositivo: pedir permiso al navegador y obtener la
// "suscripción", que es la dirección a la que el servicio manda los avisos.

function deBase64Url(texto) {
  const normal = texto.replaceAll('-', '+').replaceAll('_', '/');
  const conRelleno = normal + '='.repeat((4 - (normal.length % 4)) % 4);
  return Uint8Array.from(atob(conRelleno), (c) => c.charCodeAt(0));
}

function aBase64Url(bytes) {
  let binario = '';
  for (const b of new Uint8Array(bytes)) binario += String.fromCharCode(b);
  return btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export const pushSoportado = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// El "service worker" es la parte de la app que el navegador despierta cuando llega un
// aviso, aunque la app esté cerrada.
export async function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('sw.js');
  } catch {
    return null;
  }
}

async function suscripcionActual() {
  const registro = await navigator.serviceWorker.getRegistration();
  return (await registro?.pushManager.getSubscription()) ?? null;
}

// 'no-soportado' | 'bloqueado' | 'inactivo' | 'activo'
export async function estadoDePush() {
  if (!pushSoportado()) return 'no-soportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  return (await suscripcionActual()) ? 'activo' : 'inactivo';
}

// Cuánto se espera a que el service worker nuevo quede en uso, y a que conteste.
const ESPERA_DEL_AVISADOR_MS = 4000;

// ¿El service worker que está en uso ya contesta los avisos (trae los botones «Hecha» y
// «Posponer», y le avisa al servicio cuando se atiende uno)? Se le pregunta: el de una
// versión anterior no responde. Antes se le da un momento al nuevo para quedar en uso.
async function elAvisadorContesta() {
  try {
    const registro = await navigator.serviceWorker.getRegistration();
    if (!registro) return false;
    await registro.update().catch(() => {});
    const nuevo = registro.installing ?? registro.waiting;
    if (nuevo) {
      await new Promise((listo) => {
        const corte = setTimeout(listo, ESPERA_DEL_AVISADOR_MS);
        nuevo.addEventListener('statechange', () => {
          if (nuevo.state === 'activated' || nuevo.state === 'redundant') {
            clearTimeout(corte);
            listo();
          }
        });
      });
    }
    const activo = registro.active;
    if (!activo) return false;
    return await new Promise((responder) => {
      const canal = new MessageChannel();
      const corte = setTimeout(() => responder(false), ESPERA_DEL_AVISADOR_MS);
      canal.port1.onmessage = (evento) => {
        clearTimeout(corte);
        responder(evento.data?.contesta === true);
      };
      activo.postMessage({ pregunta: 'contesta' }, [canal.port2]);
    });
  } catch {
    return false;
  }
}

// Lo que se le informa al servicio de este dispositivo: su dirección para los avisos, qué
// es, y si ya contesta (sólo a esos se les insiste).
async function comoDatos(suscripcion) {
  const plataforma = navigator.userAgentData?.platform || navigator.platform || '';
  return { ...suscripcion.toJSON(), etiqueta: plataforma, contesta: await elAvisadorContesta() };
}

// Devuelve la suscripción de este dispositivo si ya existe (para volver a informarla al
// servicio), o null.
export async function suscripcionGuardada() {
  if (!pushSoportado()) return null;
  const suscripcion = await suscripcionActual();
  return suscripcion ? comoDatos(suscripcion) : null;
}

// Pide permiso y suscribe este dispositivo. `clavePublica` la entrega el servicio.
// Lanza un error con un mensaje para mostrar si no se puede.
export async function activarPush(clavePublica) {
  if (!pushSoportado()) throw new Error('Este navegador no admite notificaciones push.');

  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    throw new Error('El navegador no dio permiso para mostrar notificaciones. Se cambia desde los ajustes del sitio.');
  }

  await registrarServiceWorker();
  const registro = await navigator.serviceWorker.ready;

  // Una suscripción hecha con otra clave ya no sirve: se descarta y se hace de nuevo.
  const previa = await registro.pushManager.getSubscription();
  if (previa) {
    const clavePrevia = previa.options?.applicationServerKey;
    if (clavePrevia && aBase64Url(clavePrevia) === clavePublica) return comoDatos(previa);
    await previa.unsubscribe();
  }

  const suscripcion = await registro.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: deBase64Url(clavePublica),
  });
  return comoDatos(suscripcion);
}

// Da de baja la suscripción de este dispositivo. Devuelve su dirección, para avisarle
// al servicio que la olvide.
export async function desactivarPush() {
  const suscripcion = pushSoportado() ? await suscripcionActual() : null;
  if (!suscripcion) return null;
  const { endpoint } = suscripcion;
  await suscripcion.unsubscribe();
  return endpoint;
}
