import { partes, aTexto, diasDelMes, numeroDeDia, sumarDias } from '../fechas.js?v=9ee4e510';

export const FRECUENCIAS = ['diaria', 'semanal', 'mensual', 'anual'];

// Una tarea repetitiva es mensual salvo que se elija otra cosa.
export const FRECUENCIA_POR_DEFECTO = 'mensual';

// k-ésima fecha de la serie que empieza en `ancla` (k = 0 es el ancla misma).
// Siempre se calcula desde el ancla y no desde la fecha anterior: así una tarea del
// día 31 cae el 28 en febrero y vuelve al 31 en marzo, en vez de quedarse en el 28.
export function ocurrencia(ancla, frecuencia, k) {
  const p = partes(ancla);
  if (!p) throw new Error(`Fecha inválida: ${ancla}`);

  if (frecuencia === 'diaria') return sumarDias(ancla, k);
  if (frecuencia === 'semanal') return sumarDias(ancla, k * 7);

  if (frecuencia === 'mensual') {
    const indice = p.anio * 12 + (p.mes - 1) + k;
    const anio = Math.floor(indice / 12);
    const mes = (indice % 12) + 1;
    return aTexto({ ...p, anio, mes, dia: Math.min(p.dia, diasDelMes(anio, mes)) });
  }

  if (frecuencia === 'anual') {
    const anio = p.anio + k;
    // Sólo afecta al 29 de febrero, que en los años no bisiestos pasa al 28.
    return aTexto({ ...p, anio, dia: Math.min(p.dia, diasDelMes(anio, p.mes)) });
  }

  throw new Error(`Frecuencia desconocida: ${frecuencia}`);
}

// Posición en la serie de la primera fecha que cumple `sirve`, buscando cerca de
// `referencia`. `sirve` tiene que ser del tipo "es posterior a tal fecha": una vez que una
// fecha de la serie la cumple, todas las siguientes también.
function primerIndice(ancla, frecuencia, referencia, sirve) {
  const a = partes(ancla);
  const d = partes(referencia);
  if (!a) throw new Error(`Fecha inválida: ${ancla}`);
  if (!d) throw new Error(`Fecha inválida: ${referencia}`);

  // Se arranca de un k que seguro queda antes de la respuesta y se avanza desde ahí:
  // nunca hacen falta más de dos o tres vueltas, aunque la serie tenga años.
  const dias = numeroDeDia(referencia) - numeroDeDia(ancla);
  let k;
  if (frecuencia === 'diaria') k = dias - 1;
  else if (frecuencia === 'semanal') k = Math.floor(dias / 7) - 1;
  else if (frecuencia === 'mensual') k = (d.anio - a.anio) * 12 + (d.mes - a.mes) - 1;
  else if (frecuencia === 'anual') k = d.anio - a.anio - 1;
  else throw new Error(`Frecuencia desconocida: ${frecuencia}`);

  k = Math.max(0, k);
  while (!sirve(ocurrencia(ancla, frecuencia, k))) k += 1;
  return k;
}

// Primera fecha de la serie estrictamente posterior a `despuesDe`.
export function siguienteOcurrencia(ancla, frecuencia, despuesDe) {
  return ocurrencia(ancla, frecuencia, primerIndice(ancla, frecuencia, despuesDe, (fecha) => fecha > despuesDe));
}

// Todas las fechas de la serie entre `desde` y `hasta`, las dos incluidas. Sirve para
// dibujar en el calendario las próximas vueltas de una tarea repetitiva.
const MAXIMO_DE_OCURRENCIAS = 400;

export function ocurrenciasEntre(ancla, frecuencia, desde, hasta) {
  if (!partes(hasta)) throw new Error(`Fecha inválida: ${hasta}`);
  const fechas = [];
  let k = primerIndice(ancla, frecuencia, desde, (fecha) => fecha >= desde);
  while (fechas.length < MAXIMO_DE_OCURRENCIAS) {
    const fecha = ocurrencia(ancla, frecuencia, k);
    if (fecha > hasta) break;
    fechas.push(fecha);
    k += 1;
  }
  return fechas;
}
