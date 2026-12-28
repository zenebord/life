// Tipos de gasto (categorías) y fuentes de los movimientos de Cash flow.
//
// Cada gasto tiene una categoría. Si nadie la eligió, se sugiere una mirando el nombre del
// movimiento (las REGLAS de abajo). La que se elige a mano queda guardada en el movimiento
// (`categoria`) y le gana a la sugerida. Así, mejorar una regla acomoda sola todo lo que
// nadie corrigió, y lo corregido a mano no se toca.
//
// Además de las de siempre (la lista de abajo) se pueden usar categorías propias: una
// categoría propia es simplemente un nombre ("Cochera") guardado en el movimiento. No hay
// una lista aparte que cuidar: existe mientras algún movimiento la use.
//
// Y una categoría puede tener sub-categorías: "Verdulería" dentro de «Supermercado y
// almacén». Se guarda como las dos partes unidas ('supermercado › Verdulería'), y para todo
// lo que es sumar o decidir cuenta como parte de la de arriba.
//
// Tres cosas de las categorías no salen de los movimientos y se guardan aparte (las
// «categorías guardadas», más abajo): el nombre que se le puso a una de las de siempre, las
// de siempre que se eliminaron, y las creadas a mano que todavía no tienen ningún gasto.

import { esInstante } from '../tareas/fusion.js?v=9ee4e510';

// En el orden en que se ofrecen al elegir.
export const CATEGORIAS = [
  ['supermercado', 'Supermercado y almacén'],
  ['comidas', 'Comidas y salidas'],
  ['transporte', 'Auto y transporte'],
  ['servicios', 'Servicios del hogar'],
  ['empleada', 'Empleada doméstica'],
  ['salud', 'Salud'],
  ['compras', 'Compras'],
  ['digital', 'Suscripciones y digital'],
  ['seguros', 'Seguros'],
  ['educacion', 'Educación'],
  ['impuestos', 'Impuestos, banco y trámites'],
  ['transferencias', 'Transferencias a personas'],
  // Esta no es una categoría: es lo que todavía no tiene ninguna. Lo que cae acá está
  // pendiente de que se le ponga un tipo, y la app lo muestra así (la clave quedó 'otros'
  // de cuando se llamaba «Otros»; cambiarla obligaría a reescribir lo guardado).
  ['otros', 'Sin categoría'],
];

export const CATEGORIA_POR_DEFECTO = 'otros';
// ¿Está sin categorizar?
export const sinCategoria = (movimiento) => movimiento.tipo === 'gasto' && categoriaDe(movimiento) === CATEGORIA_POR_DEFECTO;
// Los tipos que no dicen qué fue el gasto: lo que no tiene categoría, y las transferencias a
// personas (se sabe a quién, no para qué). Lo que está en uno de estos falta categorizarlo.
// En el orden en que se muestran.
export const CATEGORIAS_PENDIENTES = [CATEGORIA_POR_DEFECTO, 'transferencias'];
// ¿Falta categorizarlo? (Una transferencia a la que ya se le puso una sub-categoría, no.)
export const faltaCategorizar = (movimiento) => movimiento.tipo === 'gasto' && CATEGORIAS_PENDIENTES.includes(categoriaDe(movimiento));

// ¿Es un gasto de esa categoría? Si la categoría es una de arriba, cuentan también los de
// sus sub-categorías.
export function esDeCategoria(movimiento, categoria) {
  if (movimiento.tipo !== 'gasto') return false;
  const suya = categoriaDe(movimiento);
  return suya === categoria || categoriaPadre(suya) === categoria;
}

const NOMBRES = new Map(CATEGORIAS);

// Lo que se cambió de las categorías, tal como lo cargó quien arma la pantalla con
// `usarCategoriasGuardadas`. Mientras nadie cargue nada (las pruebas, el servicio, el
// importador), todo es como en la lista de arriba.
let nombresPuestos = new Map(); // clave de una de siempre → el nombre que se le puso
// Las de siempre que ya no están arriba: clave → adónde va lo que era de ella. Si se la
// eliminó, a «Sin categoría» ('otros'); si se la puso dentro de otra, a esa sub-categoría
// ('transporte › Seguro').
let apartadas = new Map();
let creadas = []; // las propias creadas a mano, como se guardan: 'Mascotas', 'salud › Kinesiología'
// La clase de gasto que se le puso a cada tipo (fijo, del día a día u ocasional; ver
// frecuencia.js): el tipo, sin acentos ni mayúsculas → su clase.
let clasesPuestas = new Map();
export const CLASES_DE_GASTO = ['fijo', 'diario', 'ocasional'];
const conClase = (dato, clase) => (CLASES_DE_GASTO.includes(clase) ? { ...dato, clase } : dato);

// El nombre con que vino en la app una de las de siempre, por si se le puso otro.
export const nombreOriginalDeCategoria = (clave) => NOMBRES.get(clave) ?? '';
// Las de siempre que siguen arriba, con el nombre que tienen hoy: [[clave, nombre]].
// (Incluye «Sin categoría», que no se puede eliminar ni renombrar.)
export const categoriasDeSiempre = () => CATEGORIAS.filter(([clave]) => !apartadas.has(clave)).map(([clave, nombre]) => [clave, nombresPuestos.get(clave) ?? nombre]);

export const LARGO_MAXIMO_DE_CATEGORIA = 30;
// Lo que une una categoría con su sub-categoría, al guardar y al mostrar.
export const SEPARADOR_DE_SUBCATEGORIA = ' › ';

// ¿Es una de las de siempre?
export const esCategoria = (clave) => NOMBRES.has(clave);

// Un nombre prolijo: un solo espacio entre palabras y no más largo de lo que entra.
const nombreProlijo = (texto) => String(texto).replace(/\s+/g, ' ').trim().slice(0, LARGO_MAXIMO_DE_CATEGORIA).trim();

// Una categoría suelta como se guarda: la clave si es de las de siempre (aunque venga
// escrita por su nombre: "Salud" es 'salud'), o el nombre prolijo si es propia.
function categoriaSuelta(texto) {
  const nombre = nombreProlijo(texto);
  if (!nombre) return '';
  const comparable = sinAcentosNiMayusculas(nombre);
  const deSiempre = CATEGORIAS.find(([clave, deLista]) => clave === comparable || sinAcentosNiMayusculas(deLista) === comparable);
  return deSiempre ? deSiempre[0] : nombre;
}

// Deja una categoría como se guarda, o '' si no sirve. Con sub-categoría quedan las dos
// partes: 'supermercado › Verdulería'. «Sin categoría» no tiene sub-categorías.
export function categoriaLimpia(valor) {
  if (typeof valor !== 'string') return '';
  const [arriba, ...abajo] = valor.split('›');
  const padre = categoriaSuelta(arriba);
  if (!padre) return '';
  const hija = nombreProlijo(abajo.join(' '));
  if (!hija || padre === CATEGORIA_POR_DEFECTO) return padre;
  return `${padre}${SEPARADOR_DE_SUBCATEGORIA}${hija}`;
}

// Las dos partes de una categoría: { padre, hija }. Sin sub-categoría, `hija` es ''.
export function partesDeCategoria(valor) {
  const limpia = categoriaLimpia(valor);
  const corte = limpia.indexOf(SEPARADOR_DE_SUBCATEGORIA);
  if (corte === -1) return { padre: limpia, hija: '' };
  return { padre: limpia.slice(0, corte), hija: limpia.slice(corte + SEPARADOR_DE_SUBCATEGORIA.length) };
}
// La categoría de arriba: la misma, si no es una sub-categoría.
export const categoriaPadre = (valor) => partesDeCategoria(valor).padre;
export const esSubcategoria = (valor) => partesDeCategoria(valor).hija !== '';

// ¿Es una categoría propia (creada a mano: un nombre que no es de las de siempre, o una
// sub-categoría)?
export const esCategoriaPropia = (valor) => {
  const limpia = categoriaLimpia(valor);
  return limpia !== '' && !NOMBRES.has(limpia);
};

// El nombre que se muestra: el de la lista, o el propio tal como se escribió. Una
// sub-categoría, con la de arriba adelante: «Supermercado y almacén › Verdulería».
export function nombreDeCategoria(clave) {
  const { padre, hija } = partesDeCategoria(clave);
  const arriba = nombresPuestos.get(padre) ?? NOMBRES.get(padre) ?? (padre || NOMBRES.get(CATEGORIA_POR_DEFECTO));
  return hija ? `${arriba}${SEPARADOR_DE_SUBCATEGORIA}${hija}` : arriba;
}
// El nombre corto, para donde hay poco lugar: de una sub-categoría, sólo su parte.
export function nombreCortoDeCategoria(clave) {
  const { hija } = partesDeCategoria(clave);
  return hija || nombreDeCategoria(clave);
}

// Se prueban en orden y gana la primera que coincide con el nombre del movimiento (en
// minúsculas y sin acentos). El orden importa: el IVA que cobra el banco por una
// suscripción va con la suscripción, no con los impuestos. Una regla puede mandar a una
// sub-categoría: las multas de tránsito son un costo del auto, y dentro de «Supermercado y
// almacén» lo que el nombre dice qué es (una verdulería, una carnicería, una panadería, una
// dietética, un kiosco) va a la suya. Los supermercados y lo demás quedan en la de arriba.
const DEL_SUPERMERCADO = (hija) => `supermercado${SEPARADOR_DE_SUBCATEGORIA}${hija}`;
const REGLAS = [
  ['transferencias', /^transferencia a /],
  ['digital', /youtube|google|netflix|spotify|anthropic|claude|openai|donweb|nic argentina|microsoft|icloud|disney|\bhbo\b|prime video/],
  ['servicios', /edesur|edenor|metrogas|\baysa\b|personal flow|\bclaro\b|movistar|telecom|fibertel|telecentro|expensas|alquiler|internet|\bluz\b|\bgas\b|\bagua\b|\bcable\b/],
  ['salud', /\bosde\b|farmac|farmaplus|swiss medical|galeno|medicus|sanatorio|clinica|dentista|odontolog|optica|gimnasio|\bgym\b|nutrition|nutricion/],
  ['seguros', /barbuss|seguro|sancor|zurich|mapfre|allianz/],
  ['transporte', /emova|subte|\bsube\b|uber|\bubr\b|cabify|\bypf\b|shell|axion|autopista|peaje|metropol|estacionamiento|parking|cochera|garage|est(acion)? de servicio|nafta|combustible|gomeria|lubricentro|taxi/],
  ['comidas', /heladeria|grido|lucciano|rapanui|\bvolta\b|parrilla|grill|cantina|\bpasta\b|pedidosya|rappi|cafeter|\bcafe\b|restaur|\bresto\b|\bfudo\b|kalo greek|tucson|pizz|burger|sushi|cerveceria|\bbar\b|sacoa|\bcine\b|teatro|almuerzo|\bcena\b|desayuno|merienda/],
  [DEL_SUPERMERCADO('Verdulería'), /verduleria|fruteria/],
  // («Res» es una carnicería: así, a secas, o con la calle atrás.)
  [DEL_SUPERMERCADO('Carnicería'), /carniceria|^res\b/],
  [DEL_SUPERMERCADO('Panadería'), /panaderia|panificadora|catalana/],
  [DEL_SUPERMERCADO('Dietética'), /dietetica/],
  [DEL_SUPERMERCADO('Kiosko'), /kiosco|kiosko|open ?25/],
  // («Dia» es el supermercado, no «Día de la madre».)
  ['supermercado', /\bdia\b(?! de )|\bcoto\b|carrefour|diarco|\bjumbo\b|\bdisco\b|\bvea\b|super|market|autoservicio|almacen|granja|fiambreria|polleria|\bpollo\b|pastas|\bexpress\b/],
  ['compras', /nike|\bpuma\b|dexter|\bdx\b|adidas|stock panamer|stock center|equus|jugueteria|bazar|homegoods|\bzara\b|mercadolibre|unicenter|isadora|celuexpress/],
  [`transporte${SEPARADOR_DE_SUBCATEGORIA}Multas`, /multa|infraccion/],
  ['impuestos', /\barca\b|afip|impuesto|\biva\b|iibb|percep|\brg \d{4}\b|sellos|comision|\binteres(es)?\b|\bagip\b|\bgcba\b|rentas|buenosaires\.gob/],
  ['educacion', /instituto|colegio|universidad|escuela|\bcurso\b/],
];

// En minúsculas y sin acentos, para comparar nombres.
export const sinAcentos = (texto) => String(texto ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// (La misma cuenta, declarada como función para poder usarla más arriba en el archivo.)
function sinAcentosNiMayusculas(texto) {
  return sinAcentos(texto);
}

// La categoría que le toca a un nombre de movimiento si nadie eligió otra.
export function categoriaSugerida(concepto) {
  const nombre = sinAcentos(concepto);
  const regla = REGLAS.find(([, patron]) => patron.test(nombre));
  return siSigueEstando(regla ? regla[0] : CATEGORIA_POR_DEFECTO);
}

// Una de las de siempre que se eliminó o se puso dentro de otra ya no está arriba: lo que
// era de ella (o de una sub-categoría suya) va adonde se la mandó. El movimiento no se
// toca: si se la restaura, vuelve a ser de ella.
function siSigueEstando(categoria) {
  if (apartadas.size === 0) return categoria;
  let actual = categoria;
  // (Más de una vuelta por si adonde fue también se apartó después.)
  for (let vuelta = 0; vuelta < 4; vuelta += 1) {
    const corte = actual.indexOf(SEPARADOR_DE_SUBCATEGORIA);
    const destino = apartadas.get(corte === -1 ? actual : actual.slice(0, corte));
    if (destino === undefined) return actual;
    actual = destino;
  }
  return CATEGORIA_POR_DEFECTO;
}

// La categoría de un movimiento: la elegida a mano (de las de siempre o propia), o la
// que la app supone por una pista (ver «Sugerencias a revisar», más abajo), o la sugerida
// por su nombre.
export const categoriaDe = (movimiento) => {
  const elegida = categoriaLimpia(movimiento.categoria);
  if (elegida) return siSigueEstando(elegida);
  return pistaDe(movimiento)?.categoria ?? categoriaSugerida(movimiento.concepto);
};

// De varias formas de escribir lo mismo ("cochera", "Cochera"), la que más se usa. `veces`
// es un Map de forma escrita → cuántas veces aparece.
const laMasUsada = (veces) => [...veces.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0][0];

// Suma una forma de escribir un nombre a `formas` (un Map de nombre comparable → Map de
// forma escrita → cuántas veces).
function anotarForma(formas, escrita) {
  const comparable = sinAcentos(escrita);
  if (!formas.has(comparable)) formas.set(comparable, new Map());
  const veces = formas.get(comparable);
  veces.set(escrita, (veces.get(escrita) ?? 0) + 1);
}

// Las categorías propias de arriba (no las sub-categorías), en orden alfabético: las que
// están en uso y las creadas a mano que todavía no tienen gastos. Si una está escrita de
// dos formas, queda la que más se usa.
export function categoriasPropias(movimientos) {
  const formas = new Map();
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto') continue;
    const padre = categoriaPadre(categoriaDe(m));
    if (padre && !esCategoria(padre)) anotarForma(formas, padre);
  }
  const propias = [...formas.values()].map(laMasUsada);
  for (const creada of creadas) {
    const padre = categoriaPadre(creada);
    if (!esCategoria(padre) && !propias.some((propia) => sinAcentos(propia) === sinAcentos(padre))) propias.push(padre);
  }
  return propias.sort((a, b) => a.localeCompare(b, 'es'));
}

// Las sub-categorías en uso: un Map de categoría de arriba → sus sub-categorías, en orden
// alfabético.
export function subcategoriasEnUso(movimientos) {
  const porPadre = new Map(); // padre → formas
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto') continue;
    // La que tiene el gasto, elegida a mano o sugerida por una regla (las multas).
    const { padre, hija } = partesDeCategoria(categoriaDe(m));
    if (!hija) continue;
    if (!porPadre.has(padre)) porPadre.set(padre, new Map());
    anotarForma(porPadre.get(padre), hija);
  }
  const subs = new Map([...porPadre.entries()].map(([padre, formas]) => [padre, [...formas.values()].map(laMasUsada)]));
  // Y las creadas a mano que todavía no tienen gastos.
  for (const creada of creadas) {
    const { padre, hija } = partesDeCategoria(creada);
    if (!hija || apartadas.has(padre)) continue;
    const hermanas = subs.get(padre) ?? [];
    if (!hermanas.some((hermana) => sinAcentos(hermana) === sinAcentos(hija))) subs.set(padre, [...hermanas, hija]);
  }
  return new Map([...subs.entries()].map(([padre, hijas]) => [padre, hijas.sort((a, b) => a.localeCompare(b, 'es'))]));
}

const conMayusculaInicial = (texto) => texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1);

// Lo que se escribe al crear una categoría, como se va a guardar. Con `dentroDe`, se crea
// como sub-categoría de esa. Si ya hay una con ese nombre (sin mirar acentos ni mayúsculas)
// se usa esa, para no tener dos casi iguales. Una nueva empieza con mayúscula, como las de
// siempre.
export function categoriaParaCrear(texto, movimientos, dentroDe = '') {
  const padre = categoriaPadre(dentroDe);
  const nombre = nombreProlijo(String(texto ?? '').replace(/›/g, ' '));
  if (!nombre) return '';

  if (padre && padre !== CATEGORIA_POR_DEFECTO) {
    const hermanas = subcategoriasEnUso(movimientos).get(padre) ?? [];
    const yaEsta = hermanas.find((hermana) => sinAcentos(hermana) === sinAcentos(nombre));
    return `${padre}${SEPARADOR_DE_SUBCATEGORIA}${yaEsta ?? conMayusculaInicial(nombre)}`;
  }

  const suelta = deSiemprePorSuNombre(nombre) ?? categoriaSuelta(nombre);
  if (esCategoria(suelta)) return suelta;
  const yaEsta = categoriasPropias(movimientos).find((propia) => sinAcentos(propia) === sinAcentos(suelta));
  return yaEsta ?? conMayusculaInicial(suelta);
}

// La de siempre que hoy se llama así (por el nombre que se le puso), o undefined.
function deSiemprePorSuNombre(nombre) {
  const comparable = sinAcentos(nombreProlijo(nombre));
  return [...nombresPuestos.entries()].find(([, puesto]) => sinAcentos(puesto) === comparable)?.[0];
}

// Cómo se guarda en un movimiento el tipo de gasto elegido: si es el que ya sugiere su
// nombre no hace falta guardarlo (queda '' y sigue a las reglas).
export const categoriaParaGuardar = (concepto, categoria) => (categoria === categoriaSugerida(concepto) ? '' : categoria);

// ---------- Movimientos con el mismo nombre ----------

// El nombre sin lo que cambia de una vez a otra: la cuota ("(cuota 5 de 9)"), el período
// ("(del 01/08/26 al 31/08/26)") y el monto en otra moneda ("· USD 26,11").
const SUFIJOS = [/\s*\(cuota \d+ de \d+\)/gi, /\s*\(del [\d/]+ al [\d/]+\)/gi, /\s*· [a-z]{3,4} [\d.,]+$/i];

export function nombreSinSufijos(concepto) {
  return SUFIJOS.reduce((texto, patron) => texto.replace(patron, ''), String(concepto ?? '')).replace(/\s+/g, ' ').trim();
}

// Para cambiarle el nombre a un movimiento conservando lo suyo: de «Tienda (cuota 2 de 6)»
// y el nombre nuevo «Zapatería» sale «Zapatería (cuota 2 de 6)».
export function conLosSufijosDe(concepto, nombreNuevo) {
  const texto = String(concepto ?? '');
  const suyos = SUFIJOS.flatMap((patron) => texto.match(patron) ?? []).map((sufijo) => sufijo.trim());
  return [nombreSinSufijos(nombreNuevo), ...suyos].join(' ').trim();
}

// Para comparar: dos movimientos con el mismo nombre base son del mismo comercio, aunque
// uno sea la cuota 5 y el otro la 6, o difieran en mayúsculas o acentos.
export const nombreBase = (concepto) => sinAcentos(nombreSinSufijos(concepto));

// Los otros movimientos con el mismo nombre (gastos, salvo que se pida otra cosa): a los
// que se les puede aplicar lo que se cambia en uno. `id` es el del movimiento que se está
// editando (null si es nuevo).
export function otrosConElMismoNombre(movimientos, { id = null, concepto, tipo = 'gasto' }) {
  const nombre = nombreBase(concepto);
  if (!nombre) return [];
  return movimientos.filter((m) => !m.borrada && m.tipo === tipo && m.id !== id && nombreBase(m.concepto) === nombre);
}

// Para ponerle otro tipo de gasto a todos los gastos de un nombre, los de todos los meses:
// devuelve cómo quedan los que cambian (los que ya son de ese tipo no se tocan). `nombre`
// es el nombre base.
export function conOtroTipo(movimientos, nombre, categoria) {
  const elegida = categoriaLimpia(categoria);
  if (!elegida || !nombre) return [];
  return movimientos
    .filter((m) => !m.borrada && m.tipo === 'gasto' && nombreBase(m.concepto) === nombre && categoriaDe(m) !== elegida)
    .map((m) => ({ ...m, categoria: categoriaParaGuardar(m.concepto, elegida) }));
}

// Los nombres que se cambiaron para todo un comercio: Map de nombre original (base) →
// nombre nuevo. Sirve para que lo que llegue después de la cuenta con ese nombre entre ya
// con el nuevo. Sólo cuenta si son dos o más movimientos y todos los de ese nombre original
// se llaman igual: un cambio suelto ("Compra" → "Pago de multas") es de ese movimiento, no
// una regla para todas las compras que vengan.
export function nombresAprendidos(movimientos) {
  const porOriginal = new Map(); // nombre original base → { cuantos, nuevos: Map de nombre nuevo → cuántos }
  for (const m of movimientos) {
    if (m.borrada) continue;
    const original = nombreBase(m.original || m.concepto);
    if (!original) continue;
    if (!porOriginal.has(original)) porOriginal.set(original, { cuantos: 0, nuevos: new Map() });
    const grupo = porOriginal.get(original);
    grupo.cuantos += 1;
    if (!m.original) continue;
    const nuevo = nombreSinSufijos(m.concepto);
    grupo.nuevos.set(nuevo, (grupo.nuevos.get(nuevo) ?? 0) + 1);
  }
  const aprendidos = new Map();
  for (const [original, { cuantos, nuevos }] of porOriginal) {
    if (cuantos < 2 || nuevos.size !== 1) continue;
    const [[nuevo, veces]] = nuevos;
    if (veces === cuantos) aprendidos.set(original, nuevo);
  }
  return aprendidos;
}

// Lo que ya se eligió a mano, por nombre: Map de nombre base → tipo de gasto. Si para un
// nombre se eligieron varios, vale el del cambio más reciente. Sirve para que lo que llega
// después con ese nombre (otra importación) no vuelva a caer en el tipo sugerido.
export function categoriasAprendidas(movimientos) {
  const elegidos = movimientos
    .filter((m) => !m.borrada && m.tipo === 'gasto' && categoriaLimpia(m.categoria) && nombreBase(m.concepto))
    .sort((a, b) => String(a.modificada).localeCompare(String(b.modificada)));
  return new Map(elegidos.map((m) => [nombreBase(m.concepto), categoriaLimpia(m.categoria)]));
}

// Los gastos repartidos por categoría, de la que más pesa a la que menos:
// [{ clave, nombre, total, cuantos, hijas }]. Lo de una sub-categoría suma en la de arriba,
// y además aparece en `hijas`: [{ clave (la entera), nombre (su parte), total, cuantos }].
// Los ingresos no cuentan.
export function gastosPorCategoria(movimientos) {
  const porMonto = (a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es');
  const porClave = new Map();
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto') continue;
    const entera = categoriaDe(m);
    const { padre, hija } = partesDeCategoria(entera);
    if (!porClave.has(padre)) porClave.set(padre, { clave: padre, nombre: nombreDeCategoria(padre), total: 0, cuantos: 0, hijas: new Map() });
    const grupo = porClave.get(padre);
    grupo.total += m.monto;
    grupo.cuantos += 1;
    if (!hija) continue;
    if (!grupo.hijas.has(entera)) grupo.hijas.set(entera, { clave: entera, nombre: hija, total: 0, cuantos: 0 });
    const sub = grupo.hijas.get(entera);
    sub.total += m.monto;
    sub.cuantos += 1;
  }
  return [...porClave.values()].map((grupo) => ({ ...grupo, hijas: [...grupo.hijas.values()].sort(porMonto) })).sort(porMonto);
}

// ---------- Sugerencias a revisar ----------
//
// Cuando el nombre de un gasto no le dice nada a las reglas, la app todavía puede suponer de
// qué es, con dos pistas que pueden fallar:
//
//   - que su nombre sea el de otros gastos a los que ya se les eligió el tipo a mano, todos
//     el mismo, o que se parezca al de uno («Tienda Sol Centro» se parece a «Tienda Sol»);
//   - lo que la cuenta dice de la operación: el rubro del comercio en Nexo, o cómo la
//     clasifica Mercado Pago;
//   - lo que se pagó cerca: una transferencia a una persona hecha a pocos minutos de una
//     compra suele ser de la misma salida (el puesto de al lado, la propina del restaurante).
//
// El gasto queda con ese tipo —suma ahí, como cualquiera— pero «a revisar» hasta que alguien
// lo confirme o lo cambie. Confirmarlo es elegirlo a mano: queda escrito en el movimiento.
// No se guarda nada de la suposición: se hace cada vez, así que mejora sola cuando se
// categoriza algo más o se afina una pista.
//
// Hay además suposiciones que la app no puede hacer sola y se hacen al cargar los gastos
// (ver herramientas/suponer.mjs): de quién es en realidad un comercio, sabiendo su
// dirección. Esas sí se escriben en el movimiento —el nombre, el tipo— y en `revisar` queda
// dicho qué se supuso y por qué. Mientras `revisar` tenga algo, también está «a revisar».

// Los nombres a los que ya se les eligió el tipo a mano, para comparar con ellos. Los carga
// la pantalla con `usarLoElegido` cada vez que cambian los movimientos; sin eso (el
// servicio, el importador) no hay pista por nombre.
let elegidosPorNombre = new Map(); // nombre base → { base, nombre, categoria (la última elegida), veces, todosIgual }
let pistasPorParecido = new Map(); // nombre base → la pista que le toca (o null): para no rehacer la cuenta
// Las compras de cada día que tienen hora y un tipo seguro (elegido a mano o por regla), para
// mirar qué se pagó cerca de otro gasto: fecha → [{ id, minutos, nombre, categoria }]
let comprasPorDia = new Map();
// Hasta cuántos minutos antes o después cuenta como «cerca».
const MINUTOS_PARA_ESTAR_CERCA = 30;
const enMinutos = (hora) => (/^\d\d:\d\d$/.test(hora ?? '') ? Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) : null);

const PALABRAS_PARA_PARECERSE = 2;
// Con cuántos gastos del mismo nombre, todos del mismo tipo, se supone que otro de ese
// nombre también lo es. Uno solo no alcanza: puede ser que se haya elegido «sólo a este».
const VECES_PARA_SER_COSTUMBRE = 2;
// En las transferencias el nombre es el de una persona: «Juan Pérez» y «Juan Pérez Gómez»
// pueden ser dos. Ahí no vale el parecido, sólo el nombre idéntico.
const esDeUnaPersona = (base) => /^transferencia (a|de) /.test(base);

export function usarLoElegido(movimientos) {
  const porNombre = new Map();
  // (Lo que se supuso al cargar y nadie revisó todavía no cuenta como elegido.)
  const elegidos = movimientos
    .filter((m) => !m.borrada && m.tipo === 'gasto' && categoriaLimpia(m.categoria) && !m.revisar)
    .sort((a, b) => String(a.modificada).localeCompare(String(b.modificada)));
  for (const m of elegidos) {
    const categoria = categoriaLimpia(m.categoria);
    if (CATEGORIAS_PENDIENTES.includes(categoria)) continue;
    // Cuenta el nombre de ahora y el que traía de la cuenta: lo nuevo llega con ese.
    for (const escrito of new Set([m.concepto, m.original].map((n) => nombreSinSufijos(n)).filter(Boolean))) {
      const base = sinAcentos(escrito);
      const previo = porNombre.get(base);
      porNombre.set(base, {
        base,
        nombre: escrito,
        categoria,
        veces: (previo?.veces ?? 0) + 1,
        todosIgual: !previo || (previo.todosIgual && previo.categoria === categoria),
      });
    }
  }
  elegidosPorNombre = porNombre;
  pistasPorParecido = new Map();

  // Y las compras con hora de las que se sabe el tipo. No cuentan las transferencias a
  // personas (que una tenga tipo no dice nada de la de al lado) ni lo que está pendiente o
  // sin revisar. Una transferencia a la que ya se le puso el nombre del comercio («Carnicería
  // de la esquina») sí cuenta: quedó identificada como una compra.
  comprasPorDia = new Map();
  for (const m of movimientos) {
    const minutos = enMinutos(m.hora);
    if (m.borrada || m.tipo !== 'gasto' || minutos === null || m.revisar || esDeUnaPersona(nombreBase(m.concepto))) continue;
    const categoria = categoriaLimpia(m.categoria) || categoriaSugerida(m.concepto);
    if (CATEGORIAS_PENDIENTES.includes(categoria)) continue;
    if (!comprasPorDia.has(m.fecha)) comprasPorDia.set(m.fecha, []);
    comprasPorDia.get(m.fecha).push({ id: m.id, minutos, nombre: nombreSinSufijos(m.concepto), categoria });
  }
}

// Lo que se pagó más cerca de este gasto, el mismo día: se le supone el tipo de arriba de
// esa compra (si fue en la verdulería, «Supermercado y almacén»: el puesto de al lado no
// tiene por qué ser otra verdulería).
function pistaPorCercania(movimiento) {
  const minutos = enMinutos(movimiento.hora);
  if (minutos === null) return null;
  let cercana = null;
  for (const compra of comprasPorDia.get(movimiento.fecha) ?? []) {
    if (compra.id === movimiento.id) continue;
    const distancia = Math.abs(compra.minutos - minutos);
    if (distancia <= MINUTOS_PARA_ESTAR_CERCA && (!cercana || distancia < cercana.distancia)) cercana = { ...compra, distancia };
  }
  if (!cercana) return null;
  const cuando = cercana.distancia === 0
    ? 'en el mismo minuto que se pagó'
    : `${cercana.distancia} min ${cercana.minutos < minutos ? 'después' : 'antes'} de pagar`;
  return { categoria: categoriaPadre(cercana.categoria), motivo: `${cuando} en «${cercana.nombre}»` };
}

// Cuánto se parecen dos nombres base: uno es el comienzo del otro (palabras enteras) y el
// más corto tiene al menos dos palabras. Devuelve el largo de lo que comparten, o 0.
function parecido(uno, otro) {
  if (uno === otro) return 0; // el nombre idéntico se mira aparte
  const [corto, largo] = uno.length <= otro.length ? [uno, otro] : [otro, uno];
  if (corto.split(' ').length < PALABRAS_PARA_PARECERSE || !largo.startsWith(`${corto} `)) return 0;
  return corto.length;
}

// Lo que se eligió para el nombre más parecido. Si dos igual de parecidos dicen cosas
// distintas, nada.
function pistaPorParecido(base) {
  if (esDeUnaPersona(base)) return null;
  if (pistasPorParecido.has(base)) return pistasPorParecido.get(base);
  let mejor = null;
  let hayEmpate = false;
  for (const elegido of elegidosPorNombre.values()) {
    if (esDeUnaPersona(elegido.base)) continue;
    const cuanto = parecido(base, elegido.base);
    if (cuanto === 0) continue;
    if (!mejor || cuanto > mejor.cuanto) {
      mejor = { ...elegido, cuanto };
      hayEmpate = false;
    } else if (cuanto === mejor.cuanto && elegido.categoria !== mejor.categoria) hayEmpate = true;
  }
  const pista = mejor && !hayEmpate ? { categoria: mejor.categoria, motivo: `se parece a «${mejor.nombre}»` } : null;
  pistasPorParecido.set(base, pista);
  return pista;
}

// Qué tipo de gasto le corresponde a lo que dice la cuenta. Sólo lo que no deja dudas: una
// ferretería o un «otros comercios» no dicen a qué tipo va, y se quedan sin pista.
const POR_EL_RUBRO = [
  ['supermercado', /supermarket|grocery|^almacen$|^supermercados?$/],
  ['comidas', /restaurant|coffee|baker|fast food|^restaurantes$|^comidas y bebidas$/],
  ['salud', /pharmac|healthcare|hospital|medical|dental|^farmacias?$|^salud$/],
  ['digital', /software|streaming|^suscripciones$/],
  ['transporte', /mobility|service station|fuel|taxi|parking|toll|^transporte$/],
  ['compras', /clothing|shoes|furniture|electronics|department store/],
];
const tipoDelRubro = (texto) => POR_EL_RUBRO.find(([, patron]) => patron.test(sinAcentos(texto).trim()))?.[0];

function pistaPorLaCuenta({ datos, origen }) {
  const texto = String(datos ?? '');
  // Nexo: «Rubro: Salud y belleza (Pharmacies)». Lo de adentro del paréntesis es más preciso.
  const rubro = /Rubro: ([^·(]+?)(?: \(([^)]+)\))?(?: ·|$)/.exec(texto);
  // Mercado Pago: «Mercado Pago lo clasifica como «Comidas y bebidas»».
  const clasificado = /lo clasifica como «([^»]+)»/.exec(texto);
  for (const dicho of [rubro?.[2], rubro?.[1], clasificado?.[1]]) {
    const categoria = dicho && tipoDelRubro(dicho);
    if (categoria) return { categoria, motivo: `${origen || 'la cuenta'} dice «${dicho.trim()}»` };
  }
  return null;
}

// La suposición de la app para un gasto al que nadie le eligió el tipo: { categoria, motivo },
// o null si no hay ninguna o no hace falta (las reglas ya dicen de qué es).
export function pistaDe(movimiento) {
  if (!movimiento || movimiento.borrada || movimiento.tipo !== 'gasto' || categoriaLimpia(movimiento.categoria)) return null;
  const deLaRegla = categoriaSugerida(movimiento.concepto);
  const base = nombreBase(movimiento.concepto);
  const mismo = base ? elegidosPorNombre.get(base) : undefined;

  let pista = null;
  if (mismo && mismo.todosIgual && mismo.veces >= VECES_PARA_SER_COSTUMBRE && siSigueEstando(mismo.categoria) !== deLaRegla) {
    // Otros gastos con este mismo nombre, todos del mismo tipo: pesa más que la regla.
    pista = { categoria: mismo.categoria, motivo: `otros ${mismo.veces} de «${mismo.nombre}» son de ese tipo` };
  } else if (deLaRegla === CATEGORIA_POR_DEFECTO) {
    // El nombre no dice nada. Si hay otros con este nombre ya se decidió sobre él (uno
    // solo pudo ser «sólo a este»): no se mira a los parecidos. Queda lo que diga la cuenta.
    pista = (mismo || !base ? null : pistaPorParecido(base)) ?? pistaPorLaCuenta(movimiento);
  }
  // Lo último, para lo que sigue pendiente (también una transferencia a una persona, de la
  // que sólo se sabe a quién fue): qué se pagó cerca.
  if (!pista && CATEGORIAS_PENDIENTES.includes(deLaRegla)) pista = pistaPorCercania(movimiento);
  if (!pista) return null;
  const categoria = siSigueEstando(pista.categoria);
  return categoria === CATEGORIA_POR_DEFECTO || categoria === deLaRegla ? null : { categoria, motivo: pista.motivo };
}

// ¿Tiene algo supuesto que nadie revisó todavía? El tipo que la app supone al mostrarlo, o
// lo que se supuso al cargarlo (el nombre, el tipo).
export const aRevisar = (movimiento) => Boolean(movimiento && !movimiento.borrada && (movimiento.revisar || pistaDe(movimiento)));

// Cuántos gastos hay a revisar y cuánto suman: { cuantos, total }.
export function gastosARevisar(movimientos) {
  const suyos = movimientos.filter((m) => m.tipo === 'gasto' && aRevisar(m));
  return { cuantos: suyos.length, total: suyos.reduce((suma, m) => suma + m.monto, 0) };
}

// Un movimiento dado por bueno: lo que se suponía queda como elegido a mano, y ya no hay
// nada que revisar en él.
export function revisado(movimiento) {
  const pista = pistaDe(movimiento);
  return { ...movimiento, ...(pista ? { categoria: pista.categoria } : {}), revisar: '' };
}

// Para dar por bueno lo supuesto de un comercio: devuelve cómo quedan sus movimientos a
// revisar (los de todos los meses). `nombre` es el nombre base.
export function confirmarSugeridos(movimientos, nombre) {
  if (!nombre) return [];
  return movimientos.filter((m) => nombreBase(m.concepto) === nombre && aRevisar(m)).map(revisado);
}

// ---------- La clase de gasto de cada tipo ----------

// La clase de gasto que se le puso a ese tipo, a él mismo ('' si no se le puso ninguna).
export const clasePuestaA = (categoria) => clasesPuestas.get(sinAcentos(categoriaLimpia(categoria))) ?? '';

// La que le toca a un gasto de ese tipo: la del tipo o, si es una sub-categoría que no
// tiene una propia, la de la categoría donde está. '' si ninguna de las dos tiene: ahí la
// clase se deduce de cada gasto.
export function claseDeCategoria(categoria) {
  const { padre, hija } = partesDeCategoria(categoria);
  return clasePuestaA(categoria) || (hija ? clasePuestaA(padre) : '');
}

// ---------- Categorías guardadas ----------

// Lo que se cambió de las categorías y no sale de los movimientos. Se guarda en el
// dispositivo y en el servicio como un objeto, con una entrada por categoría:
//
//   { transporte: { nombre: 'Auto', destino: '', modificada },        ← se le puso otro nombre
//     seguros: { nombre: '', destino: 'transporte › Seguro', modificada },  ← va dentro de otra
//     educacion: { nombre: '', destino: 'otros', modificada },         ← se eliminó
//     (con `destino: 'salud'`, lo suyo queda en esa otra: pasa al eliminar una que estaba
//     dentro de otra)
//     'salud › Kinesiología': { creada: true, modificada },            ← creada, sin gastos
//     'transporte › Cochera': { creada: false, clase: 'fijo', modificada } }  ← su clase de gasto
//
// Las de siempre llevan `nombre` (vacío: el de la lista) y `destino` (vacío: sigue arriba).
// Las propias sólo figuran si se crearon a mano o se les puso una clase; `creada: false` es
// que no hace falta mostrarla si no tiene gastos (o que ya no, para que el cambio llegue a
// los otros dispositivos). Cualquiera puede llevar `clase`: la clase de gasto de ese tipo
// (sin ese dato, no se le puso ninguna). De cada entrada vale el cambio más nuevo.
export const MAXIMO_DE_CATEGORIAS_GUARDADAS = 300;

export function limpiarCategoriasGuardadas(crudo) {
  const limpias = {};
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return limpias;
  for (const [clave, dato] of Object.entries(crudo).slice(0, MAXIMO_DE_CATEGORIAS_GUARDADAS)) {
    if (!dato || typeof dato !== 'object' || !esInstante(dato.modificada)) continue;
    if (categoriaLimpia(clave) !== clave || clave === CATEGORIA_POR_DEFECTO) continue;
    if (esCategoria(clave)) {
      const nombre = typeof dato.nombre === 'string' ? nombreProlijo(dato.nombre.replace(/›/g, ' ')) : '';
      let destino = typeof dato.destino === 'string' ? categoriaLimpia(dato.destino) : '';
      // Puede ir a «Sin categoría», adentro de otra o junto con otra; nunca a sí misma.
      if (categoriaPadre(destino) === clave) destino = '';
      limpias[clave] = conClase({ nombre, destino }, dato.clase);
      limpias[clave].modificada = dato.modificada;
    } else if (typeof dato.creada === 'boolean' || CLASES_DE_GASTO.includes(dato.clase)) {
      limpias[clave] = conClase({ creada: dato.creada === true }, dato.clase);
      limpias[clave].modificada = dato.modificada;
    }
  }
  return limpias;
}

// Une dos copias (la de este dispositivo y la del servicio): de cada categoría queda el
// cambio más nuevo y, a igualdad, el de la segunda. Salvo que a igualdad la primera tenga
// la clase de gasto y la segunda no: una pestaña que quedó abierta con una versión anterior
// de la app devuelve lo mismo que recibió pero sin ese dato, y no tiene que borrarlo.
export function unirCategoriasGuardadas(unas, otras) {
  const unidas = limpiarCategoriasGuardadas(unas);
  for (const [clave, dato] of Object.entries(limpiarCategoriasGuardadas(otras))) {
    const antes = unidas[clave];
    const perderiaLaClase = antes && dato.modificada === antes.modificada && antes.clase && !dato.clase;
    if (!antes || (dato.modificada >= antes.modificada && !perderiaLaClase)) unidas[clave] = dato;
  }
  return unidas;
}

// Pone en uso lo guardado: a partir de acá los nombres, lo sugerido y las listas lo tienen
// en cuenta. Lo llama la pantalla al abrir y cada vez que algo cambia.
export function usarCategoriasGuardadas(guardadas) {
  const limpias = Object.entries(limpiarCategoriasGuardadas(guardadas));
  apartadas = new Map(limpias.filter(([, dato]) => dato.destino).map(([clave, dato]) => [clave, dato.destino]));
  nombresPuestos = new Map(limpias.filter(([, dato]) => dato.nombre && !dato.destino).map(([clave, dato]) => [clave, dato.nombre]));
  creadas = limpias.filter(([, dato]) => dato.creada === true).map(([clave]) => clave);
  // La clase de una de siempre que ya no está arriba no cuenta (queda por si se la restaura).
  clasesPuestas = new Map(limpias.filter(([, dato]) => dato.clase && !dato.destino).map(([clave, dato]) => [sinAcentos(clave), dato.clase]));
}

// Para deshacer: las categorías guardadas como estaban `antes`, con la fecha de ahora en lo
// que cambió, para que le gane a lo que ya se haya subido.
export function volverCategoriasGuardadas(antes, ahora, { instante }) {
  const eran = limpiarCategoriasGuardadas(antes);
  const son = limpiarCategoriasGuardadas(ahora);
  const sinFecha = ({ modificada, ...resto }) => JSON.stringify(resto);
  const vueltas = {};
  for (const clave of new Set([...Object.keys(eran), ...Object.keys(son)])) {
    const como = eran[clave] ?? (esCategoria(clave) ? { nombre: '', destino: '' } : { creada: false });
    vueltas[clave] = son[clave] && sinFecha(son[clave]) === sinFecha({ ...como, modificada: '' }) ? son[clave] : { ...como, modificada: instante };
  }
  return vueltas;
}

// Las de siempre que ya no figuran en ningún lado, para poder restaurarlas: las eliminadas
// (lo suyo está sin categoría) y las que se juntaron con otra.
// [{ clave, nombre, destino }]
export function categoriasApartadas() {
  return [...apartadas.entries()]
    .filter(([, destino]) => !esSubcategoria(destino))
    .map(([clave, destino]) => ({ clave, nombre: NOMBRES.get(clave), destino }));
}

// ---------- Editar las categorías ----------

const igual = (a, b) => sinAcentos(a) === sinAcentos(b);
const gastosDe = (movimientos) => movimientos.filter((m) => !m.borrada && m.tipo === 'gasto');
const unidaA = (arriba, hija) => `${arriba}${SEPARADOR_DE_SUBCATEGORIA}${hija}`;

// Todas las categorías, armadas como se editan: primero las de siempre que siguen arriba,
// en su orden, y después las propias por orden alfabético; cada una con sus sub-categorías
// y cuántos gastos tiene (de todos los meses). Están también las que no tienen ninguno.
// «Sin categoría» no figura: no es una categoría.
// [{ clave, nombre, propia, cuantos, hijas: [{ clave, nombre, cuantos, deSiempre? }], original? }]
// `original` es el nombre de la lista, si a una de siempre se le puso otro; `deSiempre`, la
// clave de la de siempre que se puso dentro de otra y hoy es esa sub-categoría.
export function arbolDeCategorias(movimientos) {
  const nodos = new Map();
  const nodo = (clave) => {
    if (!nodos.has(clave)) {
      const original = NOMBRES.get(clave);
      const nombre = nombreDeCategoria(clave);
      nodos.set(clave, { clave, nombre, propia: !esCategoria(clave), cuantos: 0, hijas: new Map(), ...(original && original !== nombre ? { original } : {}) });
    }
    return nodos.get(clave);
  };
  const hijaDe = (entera, extra = {}) => {
    const { padre, hija } = partesDeCategoria(entera);
    if (!hija || padre === CATEGORIA_POR_DEFECTO || apartadas.has(padre)) return;
    const hijas = nodo(padre).hijas;
    const comparable = sinAcentos(entera);
    if (!hijas.has(comparable)) hijas.set(comparable, { clave: entera, nombre: hija, cuantos: 0 });
    Object.assign(hijas.get(comparable), extra);
  };

  for (const [clave] of categoriasDeSiempre()) if (clave !== CATEGORIA_POR_DEFECTO) nodo(clave);
  for (const grupo of gastosPorCategoria(movimientos)) {
    if (grupo.clave === CATEGORIA_POR_DEFECTO) continue;
    nodo(grupo.clave).cuantos = grupo.cuantos;
    for (const hija of grupo.hijas) hijaDe(hija.clave, { cuantos: hija.cuantos });
  }
  // Las creadas a mano que todavía no tienen gastos, y las de siempre puestas dentro de otra.
  for (const creada of creadas) {
    if (esSubcategoria(creada)) hijaDe(creada);
    else if (!apartadas.has(creada)) nodo(creada);
  }
  for (const [deSiempre, destino] of apartadas) hijaDe(destino, { deSiempre });

  const lugar = (clave) => CATEGORIAS.findIndex(([deLista]) => deLista === clave);
  return [...nodos.values()]
    .map((n) => ({ ...n, hijas: [...n.hijas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) }))
    .sort((a, b) => Number(a.propia) - Number(b.propia) || (a.propia ? a.nombre.localeCompare(b.nombre, 'es') : lugar(a.clave) - lugar(b.clave)));
}

// Dónde puede ir una categoría: las de arriba, las de siempre que siguen ahí (salvo «Sin
// categoría») y las propias. [[clave, nombre]]
export function categoriasDeArriba(movimientos) {
  return [
    ...categoriasDeSiempre().filter(([clave]) => clave !== CATEGORIA_POR_DEFECTO),
    ...categoriasPropias(movimientos).map((nombre) => [nombre, nombre]),
  ];
}

// ¿Tiene sub-categorías adentro (con gastos o creadas a mano)?
const tieneSubcategorias = (gastos, clave) => [...subcategoriasEnUso(gastos).entries()].some(([padre, hijas]) => igual(padre, clave) && hijas.length > 0);
const SOLO_DOS_NIVELES = (clave) => `«${nombreDeCategoria(clave)}» tiene sub-categorías adentro, y hay sólo dos niveles. Primero hay que mover o eliminar las suyas.`;

// Revisa dónde se quiere poner una categoría. Devuelve la de arriba, limpia, o { error }.
function lugarParaIr(dentroDe, { clave, esDeArriba, gastos }) {
  const arriba = categoriaLimpia(dentroDe);
  if (!arriba || esSubcategoria(arriba) || arriba === CATEGORIA_POR_DEFECTO || apartadas.has(arriba)) return { error: 'Sólo puede ir dentro de una categoría de arriba.' };
  if (esDeArriba && igual(arriba, clave)) return { error: 'No puede ir dentro de sí misma.' };
  if (esDeArriba && tieneSubcategorias(gastos, clave)) return { error: SOLO_DOS_NIVELES(clave) };
  return { arriba };
}

// Para cambiarle el nombre a una categoría propia o cambiarla de lugar: ponerla dentro de
// otra, sacarla afuera o pasarla a otra de arriba. `de` es la categoría como está guardada;
// `nombre`, cómo se va a llamar; `dentroDe`, la categoría de arriba donde queda ('' si
// queda arriba). Devuelve { destino, cambiados }: la categoría que resulta y cómo quedan
// los gastos que cambian, de todos los meses. Si no se puede, { error } con el motivo.
//
// Si el nombre nuevo es el de una categoría que ya existe, las dos se juntan. Las
// sub-categorías de una de arriba la acompañan cuando se la renombra. Hay sólo dos niveles:
// una que tiene sub-categorías no puede ir dentro de otra. (Las de siempre se editan con
// `editarCategoriaDeSiempre`: lo suyo no está escrito en los movimientos.)
export function moverCategoria(movimientos, de, { nombre, dentroDe = '' }) {
  const origen = categoriaLimpia(de);
  if (!origen || !esCategoriaPropia(origen)) return { error: 'Esa es una de las categorías que trae la app.' };
  const nombreNuevo = nombreProlijo(String(nombre ?? '').replace(/›/g, ' '));
  if (!nombreNuevo) return { error: 'Falta escribir el nombre.' };

  const gastos = gastosDe(movimientos);
  const esDeArriba = !esSubcategoria(origen);
  const suyos = gastos.filter((m) => igual(categoriaDe(m), origen));
  const deSusHijas = esDeArriba ? gastos.filter((m) => esSubcategoria(categoriaDe(m)) && igual(categoriaPadre(categoriaDe(m)), origen)) : [];

  let destino;
  if (dentroDe) {
    const { arriba, error } = lugarParaIr(dentroDe, { clave: origen, esDeArriba, gastos });
    if (error) return { error };
    // Si ahí ya hay una que se llama igual, es esa: no quedan dos casi iguales.
    const hermanas = subcategoriasEnUso(gastos).get(arriba) ?? [];
    const yaEsta = hermanas.find((hermana) => igual(hermana, nombreNuevo) && !igual(unidaA(arriba, hermana), origen));
    destino = unidaA(arriba, yaEsta ?? nombreNuevo);
  } else {
    const suelta = deSiemprePorSuNombre(nombreNuevo) ?? categoriaSuelta(nombreNuevo);
    if (suelta === CATEGORIA_POR_DEFECTO) return { error: `«${NOMBRES.get(CATEGORIA_POR_DEFECTO)}» no es una categoría: es lo que todavía no tiene ninguna.` };
    if (apartadas.has(suelta)) return { error: `«${NOMBRES.get(suelta)}» es una categoría de la app que ya no está: se la puede restaurar más abajo.` };
    const yaEsta = esCategoria(suelta) ? suelta : categoriasPropias(gastos).find((propia) => igual(propia, suelta) && !igual(propia, origen));
    destino = yaEsta ?? suelta;
  }

  const pasar = (m, categoria) => (categoriaDe(m) === categoria ? [] : [{ ...m, categoria: categoriaParaGuardar(m.concepto, categoria) }]);
  const cambiados = [
    ...suyos.flatMap((m) => pasar(m, destino)),
    // Las sub-categorías de una de arriba la siguen, con el nombre que tenían.
    ...deSusHijas.flatMap((m) => pasar(m, unidaA(destino, partesDeCategoria(categoriaDe(m)).hija))),
  ];
  return { destino, cambiados };
}

// Lo mismo que `moverCategoria`, llevando con ella lo guardado: si era una creada a mano
// (o tenía sub-categorías creadas a mano), siguen existiendo con el nombre y el lugar nuevos;
// y su clase de gasto (y la de las suyas) la sigue. Si se junta con una que ya tenía su
// clase, vale la de esa. Devuelve { guardadas, destino, cambiados } o { error }.
export function editarCategoriaPropia(guardadas, movimientos, de, cambio, { instante }) {
  usarCategoriasGuardadas(guardadas);
  const resultado = moverCategoria(movimientos, de, cambio);
  if (resultado.error) return resultado;
  const origen = categoriaLimpia(de);
  const { destino } = resultado;
  const nuevas = limpiarCategoriasGuardadas(guardadas);
  for (const [vieja, dato] of Object.entries(limpiarCategoriasGuardadas(guardadas))) {
    if (esCategoria(vieja) || (dato.creada !== true && !dato.clase)) continue;
    let nueva = '';
    if (igual(vieja, origen)) nueva = destino;
    else if (!esSubcategoria(origen) && esSubcategoria(vieja) && igual(categoriaPadre(vieja), origen)) nueva = unidaA(destino, partesDeCategoria(vieja).hija);
    if (!nueva || nueva === vieja) continue;
    nuevas[vieja] = { creada: false, modificada: instante };
    const alla = nuevas[nueva];
    if (esCategoriaPropia(nueva)) {
      nuevas[nueva] = conClase({ creada: dato.creada === true || alla?.creada === true }, alla?.clase || dato.clase);
      nuevas[nueva].modificada = instante;
    } else if (dato.clase && !alla?.clase && !alla?.destino) {
      // Se juntó con una de las de siempre que no tenía clase: le queda la que traía.
      nuevas[nueva] = { nombre: alla?.nombre ?? '', destino: '', clase: dato.clase, modificada: instante };
    }
  }
  return { guardadas: nuevas, destino, cambiados: resultado.cambiados };
}

// Para una de las de siempre: ponerle otro nombre, o ponerla dentro de otra (y volver a
// sacarla). Lo suyo no está escrito en los movimientos (casi todo llega por las reglas), así
// que no se cambian los gastos: se guarda adónde va, y lo que llegue después va al mismo
// lugar. Devuelve { guardadas, destino, cambiados } o { error }.
export function editarCategoriaDeSiempre(guardadas, movimientos, clave, { nombre, dentroDe = '' }, { instante }) {
  usarCategoriasGuardadas(guardadas);
  if (!esCategoria(clave) || clave === CATEGORIA_POR_DEFECTO) return { error: 'Esa no es una de las categorías que trae la app.' };
  const nombreNuevo = nombreProlijo(String(nombre ?? '').replace(/›/g, ' '));
  if (!nombreNuevo) return { error: 'Falta escribir el nombre.' };

  const gastos = gastosDe(movimientos);
  const nuevas = limpiarCategoriasGuardadas(guardadas);
  const dondeEstaba = apartadas.get(clave) ?? '';
  const estabaArriba = dondeEstaba === '';
  let puesto = nuevas[clave]?.nombre ?? '';
  let destino = '';

  if (dentroDe) {
    const { arriba, error } = lugarParaIr(dentroDe, { clave, esDeArriba: estabaArriba, gastos });
    if (error) return { error };
    const hermanas = subcategoriasEnUso(gastos).get(arriba) ?? [];
    const yaEsta = hermanas.find((hermana) => igual(hermana, nombreNuevo) && !igual(unidaA(arriba, hermana), dondeEstaba));
    destino = unidaA(arriba, yaEsta ?? nombreNuevo);
  } else {
    // Queda arriba, con ese nombre: no puede ser el de otra.
    const deOtra = CATEGORIAS.some(([otra, deLista]) => otra !== clave && (igual(otra, nombreNuevo) || igual(deLista, nombreNuevo) || igual(nombresPuestos.get(otra) ?? '', nombreNuevo)));
    if (deOtra || categoriasPropias(gastos).some((propia) => igual(propia, nombreNuevo))) return { error: 'Ya hay una categoría que se llama así.' };
    puesto = nombreNuevo === NOMBRES.get(clave) ? '' : nombreNuevo;
  }
  // Su clase de gasto va con ella: arriba, en su propia entrada; dentro de otra, en la de
  // esa sub-categoría.
  const entradaDe = (categoria) => Object.keys(nuevas).find((otra) => igual(otra, categoria)) ?? categoria;
  const estabaAdentro = esSubcategoria(dondeEstaba);
  const claseSuya = estabaAdentro ? nuevas[entradaDe(dondeEstaba)]?.clase ?? '' : nuevas[clave]?.clase ?? '';
  nuevas[clave] = conClase({ nombre: puesto, destino }, destino ? '' : claseSuya);
  nuevas[clave].modificada = instante;
  if (claseSuya && dondeEstaba !== destino) {
    if (estabaAdentro) nuevas[entradaDe(dondeEstaba)] = { creada: nuevas[entradaDe(dondeEstaba)].creada === true, modificada: instante };
    if (destino && !nuevas[entradaDe(destino)]?.clase) nuevas[entradaDe(destino)] = { creada: nuevas[entradaDe(destino)]?.creada === true, clase: claseSuya, modificada: instante };
  }

  // Si estaba dentro de otra, los gastos que tenían escrita a mano esa sub-categoría la siguen.
  const escrita = (m) => categoriaLimpia(m.categoria);
  const cambiados = esSubcategoria(dondeEstaba) && dondeEstaba !== destino
    ? gastos.filter((m) => igual(escrita(m), dondeEstaba)).map((m) => ({ ...m, categoria: destino || clave }))
    : [];
  return { guardadas: nuevas, destino: destino || clave, cambiados };
}

// Crear una categoría que todavía no tiene gastos, suelta o dentro de otra, para poder
// elegirla después. Puede nacer con su clase de gasto. Devuelve { guardadas, destino,
// cambiados: [] } o { error }.
export function crearCategoria(guardadas, movimientos, { nombre, dentroDe = '', clase = '' }, { instante }) {
  usarCategoriasGuardadas(guardadas);
  const gastos = gastosDe(movimientos);
  if (!nombreProlijo(String(nombre ?? '').replace(/›/g, ' '))) return { error: 'Falta escribir el nombre.' };
  if (dentroDe) {
    const { error } = lugarParaIr(dentroDe, { clave: '', esDeArriba: false, gastos });
    if (error) return { error };
  }
  const clave = categoriaParaCrear(nombre, gastos, dentroDe);
  if (!clave || clave === CATEGORIA_POR_DEFECTO) return { error: `«${NOMBRES.get(CATEGORIA_POR_DEFECTO)}» no es una categoría: es lo que todavía no tiene ninguna.` };
  if (apartadas.has(clave)) return { error: `«${NOMBRES.get(clave)}» es una categoría de la app que ya no está: se la puede restaurar más abajo.` };
  const { padre, hija } = partesDeCategoria(clave);
  const yaEsta = hija
    ? (subcategoriasEnUso(gastos).get(padre) ?? []).some((hermana) => igual(hermana, hija))
    : esCategoria(clave) || categoriasPropias(gastos).some((propia) => igual(propia, clave));
  if (yaEsta) return { error: 'Ya hay una categoría que se llama así.' };
  return { guardadas: { ...limpiarCategoriasGuardadas(guardadas), [clave]: { ...conClase({ creada: true }, clase), modificada: instante } }, destino: clave, cambiados: [] };
}

// Ponerle a un tipo su clase de gasto (fijo, del día a día u ocasional), o sacársela con
// ''. `categoria` es la categoría como figura en el árbol: una de arriba o una sub-categoría.
// No cambia ningún gasto: los de ese tipo pasan a ser de esa clase, salvo los que tengan
// otra elegida a mano. Devuelve { guardadas, destino, cambiados: [] } o { error }.
export function ponerClaseDeCategoria(guardadas, categoria, clase, { instante }) {
  const limpia = categoriaLimpia(categoria);
  if (!limpia || limpia === CATEGORIA_POR_DEFECTO) return { error: `«${NOMBRES.get(CATEGORIA_POR_DEFECTO)}» no es una categoría: es lo que todavía no tiene ninguna.` };
  if (clase !== '' && !CLASES_DE_GASTO.includes(clase)) return { error: 'No conozco esa clase de gasto.' };
  const nuevas = limpiarCategoriasGuardadas(guardadas);
  const suya = esCategoria(limpia) ? limpia : Object.keys(nuevas).find((otra) => !esCategoria(otra) && igual(otra, limpia)) ?? limpia;
  const antes = nuevas[suya];
  if (esCategoria(limpia) && antes?.destino) return { error: 'Esa categoría ya no está arriba.' };
  if ((antes?.clase ?? '') !== clase) {
    nuevas[suya] = conClase(esCategoria(limpia) ? { nombre: antes?.nombre ?? '', destino: '' } : { creada: antes?.creada === true }, clase);
    nuevas[suya].modificada = instante;
  }
  return { guardadas: nuevas, destino: limpia, cambiados: [] };
}

// Eliminar una categoría. Sus gastos no se borran: los de una categoría de arriba quedan
// «Sin categoría», y los de una sub-categoría quedan en la categoría de arriba. `deSiempre`
// es la clave de la de siempre, cuando lo que se elimina es la sub-categoría donde se la
// había puesto. Una que tiene sub-categorías adentro no se puede eliminar: primero las suyas.
// Devuelve { guardadas, destino, cambiados, cuantos } o { error }; `cuantos` son los gastos
// que pasan a `destino`.
export function eliminarCategoria(guardadas, movimientos, clave, { instante, deSiempre = '' }) {
  usarCategoriasGuardadas(guardadas);
  const gastos = gastosDe(movimientos);
  const nuevas = limpiarCategoriasGuardadas(guardadas);
  const laDeSiempre = deSiempre || (esCategoria(clave) ? clave : '');
  const escrita = (m) => categoriaLimpia(m.categoria);

  if (laDeSiempre) {
    if (!esCategoria(laDeSiempre) || laDeSiempre === CATEGORIA_POR_DEFECTO) return { error: `«${NOMBRES.get(CATEGORIA_POR_DEFECTO)}» no se puede eliminar: es lo que todavía no tiene categoría.` };
    const dondeEstaba = apartadas.get(laDeSiempre) ?? '';
    if (dondeEstaba && !esSubcategoria(dondeEstaba)) return { error: 'Esa categoría ya estaba eliminada.' };
    if (!dondeEstaba && tieneSubcategorias(gastos, laDeSiempre)) return { error: SOLO_DOS_NIVELES(laDeSiempre).replace(', y hay sólo dos niveles', '') };
    const aca = dondeEstaba || laDeSiempre;
    const destino = dondeEstaba ? categoriaPadre(dondeEstaba) : CATEGORIA_POR_DEFECTO;
    const cuantos = gastos.filter((m) => igual(categoriaDe(m), aca)).length;
    // Si estaba arriba, su clase de gasto queda anotada por si se la restaura; si estaba
    // dentro de otra, la clase era de esa sub-categoría y se va con ella.
    nuevas[laDeSiempre] = { ...conClase({ nombre: nuevas[laDeSiempre]?.nombre ?? '', destino }, dondeEstaba ? '' : nuevas[laDeSiempre]?.clase), modificada: instante };
    for (const otra of Object.keys(nuevas)) {
      if (dondeEstaba && !esCategoria(otra) && igual(otra, dondeEstaba) && nuevas[otra].clase) nuevas[otra] = { creada: nuevas[otra].creada, modificada: instante };
    }
    // Los que tenían escrita a mano la sub-categoría donde estaba van con los demás.
    const cambiados = dondeEstaba ? gastos.filter((m) => igual(escrita(m), dondeEstaba)).map((m) => ({ ...m, categoria: destino })) : [];
    return { guardadas: nuevas, destino, cambiados, cuantos };
  }

  const origen = categoriaLimpia(clave);
  if (!origen || !esCategoriaPropia(origen)) return { error: 'Esa categoría no existe.' };
  const esDeArriba = !esSubcategoria(origen);
  if (esDeArriba && tieneSubcategorias(gastos, origen)) return { error: SOLO_DOS_NIVELES(origen).replace(', y hay sólo dos niveles', '') };
  const destino = esDeArriba ? CATEGORIA_POR_DEFECTO : categoriaPadre(origen);
  const cambiados = gastos.filter((m) => igual(categoriaDe(m), origen)).map((m) => ({ ...m, categoria: categoriaParaGuardar(m.concepto, destino) }));
  // Lo guardado de ella (que se creó a mano, su clase de gasto) deja de valer.
  for (const [otra, dato] of Object.entries(nuevas)) {
    if (!esCategoria(otra) && igual(otra, origen) && (dato.creada || dato.clase)) nuevas[otra] = { creada: false, modificada: instante };
  }
  return { guardadas: nuevas, destino, cambiados, cuantos: cambiados.length };
}

// Volver a poner arriba una de las de siempre que se había eliminado: lo que era de ella
// vuelve a serlo.
export function restaurarCategoria(guardadas, clave, { instante }) {
  const nuevas = limpiarCategoriasGuardadas(guardadas);
  if (!esCategoria(clave) || !nuevas[clave]?.destino) return { error: 'Esa categoría no estaba eliminada.' };
  nuevas[clave] = { ...conClase({ nombre: nuevas[clave].nombre, destino: '' }, nuevas[clave].clase), modificada: instante };
  return { guardadas: nuevas, destino: clave, cambiados: [] };
}

// ---------- Fuentes ----------

// De dónde sale cada movimiento. Las fuentes conocidas tienen su lugar fijo, y con él su
// color (ver estilos.css): el color es de la fuente, no de la posición que ocupe ese mes.
export const FUENTES = [
  ['Mercado Pago', 'mercadopago'],
  ['Nexo', 'nexo'],
  ['Santander', 'santander'],
  ['Santander Visa', 'visa'],
];

export const SIN_FUENTE = 'A mano';

// El nombre que se muestra: los movimientos cargados a mano no tienen origen.
export const fuenteDe = (movimiento) => movimiento.origen || SIN_FUENTE;

// La clase de estilos de una fuente: la suya si es conocida, o una neutra.
export function claseDeFuente(fuente) {
  const conocida = FUENTES.find(([nombre]) => nombre === fuente);
  if (conocida) return `fuente-${conocida[1]}`;
  return fuente === SIN_FUENTE ? 'fuente-manual' : 'fuente-otra';
}

// Los gastos repartidos por fuente, en el orden fijo de las fuentes (las desconocidas, al
// final): [{ fuente, clase, total, cuantos }].
export function gastosPorFuente(movimientos) {
  const porFuente = new Map();
  for (const m of movimientos) {
    if (m.borrada || m.tipo !== 'gasto') continue;
    const fuente = fuenteDe(m);
    if (!porFuente.has(fuente)) porFuente.set(fuente, { fuente, clase: claseDeFuente(fuente), total: 0, cuantos: 0 });
    const grupo = porFuente.get(fuente);
    grupo.total += m.monto;
    grupo.cuantos += 1;
  }
  const lugar = (fuente) => {
    const i = FUENTES.findIndex(([nombre]) => nombre === fuente);
    return i === -1 ? (fuente === SIN_FUENTE ? FUENTES.length + 1 : FUENTES.length) : i;
  };
  return [...porFuente.values()].sort((a, b) => lugar(a.fuente) - lugar(b.fuente) || a.fuente.localeCompare(b.fuente, 'es'));
}
