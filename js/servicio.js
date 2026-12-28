// Cómo habla la app con el servicio (ver servidor/). Cada pedido lleva la clave de acceso
// que se escribió una vez en este dispositivo.

import { URL_DEL_SERVICIO } from './config.js?v=9ee4e510';

const CLAVE_GUARDADA = 'life.clave';
// Sólo para desarrollo: permite apuntar la app a un servicio que corre en la compu.
const SERVICIO_LOCAL = 'life.servicio';

export function crearServicio(deposito = localStorage) {
  const base = () => (deposito.getItem(SERVICIO_LOCAL) || URL_DEL_SERVICIO).replace(/\/+$/, '');
  const claveGuardada = () => deposito.getItem(CLAVE_GUARDADA) || '';

  async function pedir(metodo, ruta, cuerpo, clave = claveGuardada()) {
    let respuesta;
    try {
      respuesta = await fetch(base() + ruta, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${clave}`,
          ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
    } catch {
      throw Object.assign(new Error('No se pudo llegar al servicio. Puede que no haya conexión.'), { estado: 0 });
    }
    const datos = await respuesta.json().catch(() => null);
    if (!respuesta.ok) {
      throw Object.assign(new Error(datos?.error || `El servicio respondió ${respuesta.status}.`), {
        estado: respuesta.status,
      });
    }
    return datos;
  }

  return {
    // ¿Hay un servicio publicado al que conectarse?
    disponible: () => Boolean(base()),
    // ¿Este dispositivo ya tiene la clave?
    conectado: () => Boolean(base() && claveGuardada()),

    // Prueba la clave contra el servicio y, si sirve, la guarda en este dispositivo.
    async conectar(clave) {
      const estado = await pedir('GET', '/api/estado', undefined, clave);
      deposito.setItem(CLAVE_GUARDADA, clave);
      return estado;
    },
    desconectar: () => deposito.removeItem(CLAVE_GUARDADA),

    // Para sumar otro dispositivo sin escribir la clave: el que ya está conectado pide un
    // código de un solo uso, y el nuevo lo entrega y queda conectado.
    crearEnlace: () => pedir('POST', '/api/enlaces'),
    async usarEnlace(codigo) {
      const { clave } = await pedir('POST', '/api/enlaces/canjear', { codigo }, '');
      deposito.setItem(CLAVE_GUARDADA, clave);
    },

    sincronizar: (tareas, zona) => pedir('POST', '/api/sincronizar', { tareas, zona }),
    // Lo mismo para Cash flow: manda los movimientos y recibe cómo quedaron en la base. Con
    // ellos viaja lo que se cambió de las categorías (nombres, eliminadas, creadas).
    sincronizarMovimientos: (movimientos, categorias) =>
      pedir('POST', '/api/sincronizar', categorias === undefined ? { movimientos } : { movimientos, categorias }),
    estado: () => pedir('GET', '/api/estado'),
    guardarEmail: (email) => pedir('PUT', '/api/ajustes', { email }),
    suscribir: (suscripcion) => pedir('POST', '/api/suscripciones', suscripcion),
    desuscribir: (endpoint) => pedir('DELETE', '/api/suscripciones', { endpoint }),
    probar: (canal) => pedir('POST', '/api/prueba', { canal }),
  };
}
