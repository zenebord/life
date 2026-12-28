// El análisis de los gastos de un año: en qué se va la plata, qué son compromisos de todos
// los meses, qué creció, qué se compra seguido, qué no compra nada, y por dónde conviene
// empezar a mirar si se quiere gastar menos.
//
// Todo sale de los propios movimientos: no hay nada escrito de antemano, así que se
// actualiza solo cuando se carga o se corrige algo. Sin nada de pantalla, para poder
// probarlo; el dibujo está en analisis-pantalla.js.
//
// Cada foco trae además algo para probar: ideas generales para gastar menos en eso (pedir
// precio, juntar compras, revisar un plan). No dicen qué hacer con la plata ni recomiendan
// ningún producto: no es asesoramiento financiero.

import {
  categoriaDe, categoriaPadre, esSubcategoria, nombreDeCategoria, nombreCortoDeCategoria, nombreBase, nombreSinSufijos,
  fuenteDe, aRevisar, sinAcentos, CATEGORIA_POR_DEFECTO, CATEGORIAS_PENDIENTES,
} from './categorias.js?v=9ee4e510';
import { formatearMonto } from './dinero.js?v=9ee4e510';

const NOMBRE_DEL_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const mesEnPalabras = (mes) => NOMBRE_DEL_MES[mes - 1];

// Con menos meses completos que estos no se comparan las dos mitades del año.
export const MESES_PARA_COMPARAR = 4;
// Las veces que hay que comprar en un lugar para que cuente como «seguido».
export const VECES_PARA_SER_SEGUIDO = 8;
// Cuántos renglones lleva cada lista.
const LARGO = 6;
// El tipo de gasto de las suscripciones (el que trae la app).
const TIPO_DE_SUSCRIPCIONES = 'digital';
// Dentro de ese tipo, lo que no es una suscripción sino el impuesto que se le cobra encima.
const ES_UN_IMPUESTO = /percep|\biva\b|iibb|\brg \d{4}\b|impuesto/;
// Una fuente que empieza después del primer mes y pesa esto o más pone en duda las
// comparaciones: antes puede faltar lo que se pagaba con ella.
const PARTE_PARA_AVISAR_DE_UNA_FUENTE = 5;
// Lo que falta categorizar se avisa cuando pesa esto o más.
const PARTE_PARA_AVISAR_DE_LO_PENDIENTE = 3;

// Plata que no compra nada: se reconoce por el nombre del gasto o de su tipo (sin acentos).
const QUE_NO_COMPRA_NADA = [
  ['intereses', 'Intereses', /\binteres(es)?\b|descubierto|financiaci|punitori|\bmora\b/],
  ['comisiones', 'Comisiones del banco', /\bcomision(es)?\b/],
  ['multas', 'Multas', /\bmultas?\b|infraccion|fotomulta/],
];

// Qué se puede probar para no pagar cada una de esas cosas.
const PARA_NO_PAGARLO = {
  intereses: 'Los intereses por descubierto aparecen cuando un débito entra antes que la plata: fijate qué día cae cada pago grande y si se puede mover.',
  comisiones: 'La comisión de la cuenta muchas veces se bonifica o baja con otro paquete: vale un llamado al banco.',
  multas: 'Las multas suelen tener descuento si se pagan dentro del plazo de pago voluntario.',
};

const suma = (lista) => lista.reduce((total, m) => total + m.monto, 0);
const mesDe = (m) => Number(m.fecha.slice(5, 7));
const porciento = (parte, todo) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);
// Cuánto cambió, en por ciento; null si no había nada antes.
const cambio = (antes, despues) => (antes > 0 ? Math.round((despues / antes - 1) * 100) : null);
// En pesos enteros: en un promedio, los centavos sólo distraen.
const enPesos = (centavos) => formatearMonto(Math.round(centavos / 100) * 100);
const conSigno = (numero) => `${numero > 0 ? '+' : numero < 0 ? '−' : ''}${Math.abs(numero)} %`;

function agrupar(lista, clave) {
  const grupos = new Map();
  for (const item of lista) {
    const k = clave(item);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(item);
  }
  return grupos;
}

// "enero a mayo", o "julio" si es uno solo.
export function tramoEnPalabras(meses) {
  const [primero] = meses;
  const ultimo = meses.at(-1);
  return primero === ultimo ? mesEnPalabras(primero) : `${mesEnPalabras(primero)} a ${mesEnPalabras(ultimo)}`;
}

// El análisis de un año. `movimientos` son los que se quieren mirar (todos, o los de un
// tipo o una fuente); `claseDe(gasto)` dice 'fijo', 'diario' u 'ocasional'; `hoy` es
// { anio, mes }: el mes que todavía no terminó no entra en los promedios ni en las
// comparaciones. Devuelve null si ese año no hay gastos.
export function analizarAnio(movimientos, anio, { claseDe, hoy = null }) {
  const prefijo = `${String(anio).padStart(4, '0')}-`;
  const gastos = movimientos.filter((m) => !m.borrada && m.tipo === 'gasto' && m.fecha.startsWith(prefijo));
  if (gastos.length === 0) return null;
  const total = suma(gastos);
  const clases = new Map(gastos.map((m) => [m.id, claseDe(m)]));
  const esDeClase = (clase) => (m) => clases.get(m.id) === clase;

  // ----- Los meses: cuáles tienen datos y cuáles ya terminaron
  const delMes = (mes) => gastos.filter((m) => mesDe(m) === mes);
  const conDatos = NOMBRE_DEL_MES.map((_, i) => i + 1).filter((mes) => delMes(mes).length > 0);
  const [primero] = conDatos;
  const ultimo = conDatos.at(-1);
  const enCurso = hoy && hoy.anio === anio && hoy.mes >= primero && hoy.mes <= ultimo ? hoy.mes : null;
  // Un mes vacío en el medio cuenta como cero: no es que falten datos, es que no se gastó.
  let completos = [];
  for (let mes = primero; mes <= ultimo; mes += 1) if (mes !== enCurso) completos.push(mes);
  if (completos.length === 0) completos = [ultimo];
  const enMeses = (meses) => (m) => meses.includes(mesDe(m));
  const porMesEn = (lista, meses) => Math.round(suma(lista.filter(enMeses(meses))) / meses.length);
  const porMes = (lista) => porMesEn(lista, completos);

  const totalesPorMes = completos.map((mes) => ({ mes, total: suma(delMes(mes)) }));
  const deMayorAMenor = [...totalesPorMes].sort((a, b) => b.total - a.total);

  // ----- Las dos mitades: los primeros meses completos contra los últimos
  let mitades = null;
  if (completos.length >= MESES_PARA_COMPARAR) {
    const largo = Math.floor(completos.length / 2);
    const antes = completos.slice(0, largo);
    const despues = completos.slice(-largo);
    mitades = { antes, despues, porMesAntes: porMesEn(gastos, antes), porMesDespues: porMesEn(gastos, despues) };
    mitades.cambio = cambio(mitades.porMesAntes, mitades.porMesDespues);
  }

  // ----- Por tipo de gasto. Si todo es de un mismo tipo (se está mirando uno solo), se
  // abre en sus sub-categorías.
  const unSoloTipo = new Set(gastos.map((m) => categoriaPadre(categoriaDe(m)))).size === 1;
  const grupoDe = (m) => (unSoloTipo ? categoriaDe(m) : categoriaPadre(categoriaDe(m)));
  const nombreDelGrupo = (clave) => {
    if (!unSoloTipo) return nombreDeCategoria(clave);
    return esSubcategoria(clave) ? nombreCortoDeCategoria(clave) : `${nombreDeCategoria(clave)} (lo demás)`;
  };
  const tipos = [...agrupar(gastos, grupoDe)]
    .map(([clave, suyos]) => {
      const tipo = {
        clave,
        nombre: nombreDelGrupo(clave),
        total: suma(suyos),
        parte: porciento(suma(suyos), total),
        cuantos: suyos.length,
        porMes: porMes(suyos),
        delDiaADia: suma(suyos.filter(esDeClase('diario'))),
        pendiente: CATEGORIAS_PENDIENTES.includes(categoriaPadre(clave)),
      };
      if (mitades) {
        tipo.antes = porMesEn(suyos, mitades.antes);
        tipo.despues = porMesEn(suyos, mitades.despues);
        tipo.diferencia = tipo.despues - tipo.antes;
        tipo.cambio = cambio(tipo.antes, tipo.despues);
      }
      return tipo;
    })
    .sort((a, b) => b.total - a.total);
  const conTipo = tipos.filter((tipo) => !tipo.pendiente);

  // Lo que subió y lo que bajó entre las dos mitades, de mayor a menor diferencia en plata.
  // Lo muy chico (menos del 2 % de lo que se gasta por mes) no cuenta.
  const piso = porMes(gastos) * 0.02;
  const suben = mitades ? conTipo.filter((t) => t.diferencia > 0 && t.despues >= piso).sort((a, b) => b.diferencia - a.diferencia).slice(0, 4) : [];
  const bajan = mitades ? conTipo.filter((t) => t.diferencia < 0 && t.antes >= piso).sort((a, b) => a.diferencia - b.diferencia).slice(0, 3) : [];

  // ----- Por nombre (el comercio, el servicio, la persona)
  const porNombre = (lista) =>
    [...agrupar(lista, (m) => nombreBase(m.concepto)).values()].map((suyos) => {
      const enOrden = [...suyos].sort((a, b) => a.fecha.localeCompare(b.fecha));
      const meses = [...new Set(enOrden.map(mesDe))];
      const delUltimo = enOrden.at(-1);
      return {
        nombre: nombreSinSufijos(delUltimo.concepto),
        clave: categoriaDe(delUltimo),
        tipo: nombreDeCategoria(categoriaDe(delUltimo)),
        veces: suyos.length,
        total: suma(suyos),
        meses: meses.length,
        primerMes: meses[0],
        ultimoMes: meses.at(-1),
        enElUltimo: suma(enOrden.filter(enMeses([meses.at(-1)]))),
        // Lo de cada mes que ya terminó, en orden: de ahí sale cuánto cuesta y cuánto cambió.
        porMesCompleto: meses.filter((mes) => completos.includes(mes)).map((mes) => suma(enOrden.filter(enMeses([mes])))),
      };
    });

  // Los fijos: lo que cuesta cada uno por mes hoy y cuánto cambió en el año. Se comparan
  // meses enteros (los dos primeros contra los dos últimos), no pagos sueltos: así no
  // engaña uno que se paga por semana, ni un mes con un pago de más.
  const promedio = (numeros) => Math.round(numeros.reduce((total, n) => total + n, 0) / numeros.length);
  const ultimoCompleto = completos.at(-1);
  const conSuCosto = (n) => {
    const meses = n.porMesCompleto;
    const base = { ...n, vigente: n.ultimoMes >= ultimoCompleto - 1 };
    if (meses.length === 0) return { ...base, alPrincipio: n.enElUltimo, ahora: n.enElUltimo, cambio: null };
    const cuantos = meses.length >= MESES_PARA_COMPARAR ? 2 : 1;
    const alPrincipio = promedio(meses.slice(0, cuantos));
    const ahora = promedio(meses.slice(-cuantos));
    return { ...base, alPrincipio, ahora, cambio: meses.length >= MESES_PARA_COMPARAR ? cambio(alPrincipio, ahora) : null };
  };
  const gastosFijos = gastos.filter(esDeClase('fijo'));
  const todosLosFijos = porNombre(gastosFijos).map(conSuCosto);
  // Los que se siguen pagando, del más caro al más barato. Uno que figura en un solo mes
  // todavía no se sabe si es de todos los meses: no entra en la lista.
  const fijos = todosLosFijos.filter((n) => n.vigente && n.meses >= 2).sort((a, b) => b.ahora - a.ahora);
  const pisoDeUnFijo = porMes(gastos) * 0.02;
  const elQueMasSubio = fijos.filter((n) => n.cambio !== null && n.cambio > 0 && n.ahora >= pisoDeUnFijo).sort((a, b) => b.cambio - a.cambio)[0] ?? null;

  // Lo que se compra seguido, sin contar los fijos: de donde más plata se va a donde menos.
  const seguidos = porNombre(gastos.filter((m) => !esDeClase('fijo')(m)))
    .filter((n) => n.veces >= VECES_PARA_SER_SEGUIDO)
    .map((n) => ({ ...n, cadaUna: Math.round(n.total / n.veces) }))
    .sort((a, b) => b.total - a.total);

  // Los gastos sueltos más grandes: los que explican los meses caros.
  const grandes = gastos
    .filter((m) => !esDeClase('fijo')(m))
    .sort((a, b) => b.monto - a.monto)
    .slice(0, LARGO)
    .map((m) => ({ id: m.id, nombre: m.concepto, fecha: m.fecha, monto: m.monto, tipo: nombreDeCategoria(categoriaDe(m)) }));

  // ----- Plata que no compra nada
  const yaContados = new Set();
  const noCompraNada = QUE_NO_COMPRA_NADA.map(([clave, nombre, patron]) => {
    const suyos = gastos.filter((m) => !yaContados.has(m.id) && patron.test(sinAcentos(`${m.concepto} ${m.original ?? ''} ${nombreDeCategoria(categoriaDe(m))}`)));
    for (const m of suyos) yaContados.add(m.id);
    return { clave, nombre, total: suma(suyos), cuantos: suyos.length, meses: new Set(suyos.map(mesDe)).size };
  }).filter((grupo) => grupo.cuantos > 0);

  // ----- Suscripciones: los fijos de ese tipo que se siguen pagando. Una que se cobró un
  // solo mes no se sabe cada cuánto vuelve (puede ser anual): figura, pero no suma al mes.
  // Los impuestos que se cobran encima van aparte.
  const deSuscripciones = todosLosFijos.filter((n) => categoriaPadre(n.clave) === TIPO_DE_SUSCRIPCIONES);
  const esImpuesto = (n) => ES_UN_IMPUESTO.test(sinAcentos(n.nombre));
  const suscripciones = deSuscripciones
    .filter((n) => !esImpuesto(n))
    .map((n) => ({ ...n, mensual: n.meses >= 2, alAnio: n.ahora * 12 }))
    .sort((a, b) => Number(b.vigente) - Number(a.vigente) || b.ahora - a.ahora);
  const queSeRepiten = suscripciones.filter((n) => n.vigente && n.mensual);
  const impuestosDeSuscripciones = suma(deSuscripciones.filter((n) => esImpuesto(n) && n.vigente).map((n) => ({ monto: n.ahora })));

  // ----- Lo que el análisis no puede ver: lo que todavía no tiene un tipo
  const cuenta = (lista) => ({ total: suma(lista), cuantos: lista.length });
  const sinCategoria = cuenta(gastos.filter((m) => categoriaDe(m) === CATEGORIA_POR_DEFECTO));
  const transferencias = cuenta(gastos.filter((m) => categoriaDe(m) === 'transferencias'));
  const pendientes = {
    sinCategoria,
    transferencias,
    aRevisar: cuenta(gastos.filter((m) => aRevisar(m))),
    parte: porciento(sinCategoria.total + transferencias.total, total),
  };

  // ----- Las fuentes que empiezan más tarde: antes de eso, puede faltar lo que se pagaba así
  const fuentesTardias = [...agrupar(gastos, fuenteDe)]
    .map(([fuente, suyos]) => ({ fuente, desde: Math.min(...suyos.map(mesDe)), parte: porciento(suma(suyos), total) }))
    .filter((f) => f.desde > primero && f.parte >= PARTE_PARA_AVISAR_DE_UNA_FUENTE)
    .sort((a, b) => a.desde - b.desde);

  return {
    anio,
    total,
    cuantos: gastos.length,
    meses: { conDatos, completos, enCurso },
    porMes: porMes(gastos),
    masCaro: completos.length >= 2 ? deMayorAMenor[0] : null,
    masBarato: completos.length >= 2 ? deMayorAMenor.at(-1) : null,
    mitades,
    clases: ['fijo', 'diario', 'ocasional'].map((clave) => {
      const suyos = gastos.filter(esDeClase(clave));
      return { clave, total: suma(suyos), parte: porciento(suma(suyos), total), porMes: porMes(suyos) };
    }),
    unSoloTipo,
    tipos: conTipo,
    deLosTresPrimeros: porciento(suma(conTipo.slice(0, 3).map((t) => ({ monto: t.total }))), total),
    suben,
    bajan,
    fijos: { porMes: porMes(gastosFijos), parte: porciento(suma(gastosFijos), total), cuantos: fijos.length, lista: fijos.slice(0, LARGO), elQueMasSubio },
    seguidos: seguidos.slice(0, LARGO),
    grandes,
    noCompraNada: { total: suma(noCompraNada.map((g) => ({ monto: g.total }))), grupos: noCompraNada },
    suscripciones: {
      porMes: suma(queSeRepiten.map((n) => ({ monto: n.ahora }))),
      queSeRepiten: queSeRepiten.length,
      impuestos: impuestosDeSuscripciones,
      lista: suscripciones.slice(0, LARGO),
    },
    pendientes,
    fuentesTardias,
  };
}

// Lo que hay que saber antes de leer los números: de qué no se puede fiar el análisis.
// Devuelve frases.
export function avisosDelAnalisis(a) {
  const avisos = ['Los montos están en pesos de cada momento: una parte de lo que sube de un mes a otro es inflación.'];
  for (const { fuente, desde } of a.fuentesTardias) {
    avisos.push(`«${fuente}» tiene gastos recién desde ${mesEnPalabras(desde)}. Si antes pagabas eso de otra forma que no está cargada, los primeros meses están incompletos y las subas se ven más grandes de lo que fueron.`);
  }
  if (a.meses.enCurso) avisos.push(`${mesEnPalabras(a.meses.enCurso).replace(/^./, (l) => l.toUpperCase())} todavía no terminó: no entra en los promedios ni en las comparaciones.`);
  return avisos;
}

// Por dónde empezar a mirar si se quiere gastar menos: una lista corta, de lo que mueve más
// plata a lo que menos. Cada foco: { clave, titulo, texto, probar, ver }. `probar` son una
// o dos ideas para gastar menos en eso; `ver` dice cómo llegar a esos gastos
// ({ categoria }, { frecuencia } o { buscar }) o es null.
export function focosDelAnalisis(a) {
  const focos = [];
  // "A, B y C"
  const lista = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`);

  if (a.fijos.porMes > 0 && a.fijos.lista.length > 0) {
    const mayores = a.fijos.lista.slice(0, 3).map((f) => `${f.nombre} (${enPesos(f.ahora)})`);
    const subio = a.fijos.elQueMasSubio;
    focos.push({
      clave: 'fijos',
      titulo: `Los fijos: ${enPesos(a.fijos.porMes)} por mes`,
      texto:
        `Son el ${a.fijos.parte} % de lo que gastás y se pagan aunque no compres nada. Los más grandes: ${lista(mayores)} por mes.` +
        (subio ? ` El que más subió en el año: ${subio.nombre}, de ${enPesos(subio.alPrincipio)} a ${enPesos(subio.ahora)} por mes (${conSigno(subio.cambio)}).` : '') +
        ' Son pocos pagos y grandes: revisar uno solo mueve más que muchas compras chicas.',
      probar: [
        subio
          ? `Mirá primero ${subio.nombre}, que es el que más subió: ¿cambió el precio, o cambió cuánto lo usás?`
          : 'Preguntate de cada uno si el plan que pagás es el que usás.',
        'En seguros, internet y telefonía, pedir precio en otro lado una vez al año suele alcanzar para que te mejoren el tuyo.',
      ],
      ver: { frecuencia: 'fijo' },
    });
  }

  const delDia = [...a.tipos].sort((x, y) => y.delDiaADia - x.delDiaADia)[0];
  if (delDia && delDia.delDiaADia > 0) {
    const porMesDeCompras = Math.max(1, Math.round(delDia.cuantos / a.meses.conDatos.length));
    focos.push({
      clave: 'dia-a-dia',
      titulo: `${delDia.nombre}: ${enPesos(delDia.porMes)} por mes`,
      texto:
        `Es tu mayor gasto del día a día: ${delDia.cuantos} compras en el año (unas ${porMesDeCompras} por mes), de ${enPesos(delDia.total / delDia.cuantos)} cada una en promedio. ` +
        `Cada 10 % que baje son ${enPesos(delDia.porMes / 10)} por mes.`,
      probar: [
        porMesDeCompras >= 12
          ? `Son unas ${porMesDeCompras} compras por mes: juntarlas en menos idas, con lista, suele bajar el total, porque en cada ida se suma algo que no se iba a buscar.`
          : 'Mirá los dos o tres lugares donde más comprás: ahí está casi todo.',
        `Ponete un número por mes para este tipo (por ejemplo ${enPesos(delDia.porMes * 0.9)}) y volvé acá a fin de mes a ver cómo dio.`,
      ],
      ver: { categoria: delDia.clave },
    });
  }

  if (a.suben.length > 0 && a.mitades) {
    const [crecio] = a.suben;
    const cadaUno = a.suben.slice(0, 3).map((t) => `${t.nombre} pasó de ${enPesos(t.antes)} a ${enPesos(t.despues)} por mes${t.cambio === null ? '' : ` (${conSigno(t.cambio)})`}`);
    focos.push({
      clave: 'crecio',
      titulo: `Lo que más creció: ${crecio.nombre}`,
      texto:
        `Entre ${tramoEnPalabras(a.mitades.antes)} y ${tramoEnPalabras(a.mitades.despues)}: ${cadaUno.join('; ')}.` +
        (a.mitades.cambio !== null && !a.unSoloTipo ? ` El total cambió ${conSigno(a.mitades.cambio)}: lo que subió más que eso ganó lugar en tus gastos.` : '') +
        (a.fuentesTardias.length > 0 ? ` Ojo: parte puede ser que antes no estaba cargado lo de «${a.fuentesTardias[0].fuente}».` : ''),
      probar: [
        'Entrá a ver qué hay adentro: casi siempre son uno o dos gastos nuevos, no todo el tipo.',
        ...(a.fuentesTardias.length > 0 ? [`Antes de sacar conclusiones, cargá lo que pagabas de otra forma antes de ${mesEnPalabras(a.fuentesTardias[0].desde)}: sin eso la comparación no sirve.`] : []),
      ],
      ver: { categoria: crecio.clave },
    });
  }

  if (a.suscripciones.queSeRepiten > 0) {
    const [masCara] = a.suscripciones.lista.filter((s) => s.vigente && s.mensual);
    focos.push({
      clave: 'suscripciones',
      titulo: `Suscripciones: ${enPesos(a.suscripciones.porMes)} por mes`,
      texto:
        `${a.suscripciones.queSeRepiten === 1 ? 'Hay una que se cobra todos los meses' : `Son ${a.suscripciones.queSeRepiten} que se cobran todos los meses`}. ` +
        `${a.suscripciones.queSeRepiten === 1 ? 'Es' : 'La más cara es'} ${masCara.nombre}: ${enPesos(masCara.ahora)} por mes, ${enPesos(masCara.alAnio)} en un año a ese precio.` +
        (a.suscripciones.impuestos > 0 ? ` Encima se pagan ${enPesos(a.suscripciones.impuestos)} por mes de impuestos por cobrarse en dólares.` : ''),
      probar: [
        'Repasalas una por una: ¿la usaste este mes?, ¿hay un plan más chico que alcance?',
        'Las que se renuevan una vez por año se cobran solas: una tarea en «Tareas» unos días antes te deja decidir a tiempo.',
      ],
      ver: { categoria: TIPO_DE_SUSCRIPCIONES },
    });
  }

  if (a.seguidos.length > 0) {
    const [primero] = a.seguidos;
    const varios = a.seguidos.slice(0, 3).map((s) => `${s.nombre} (${s.veces} veces, ${enPesos(s.total)})`);
    focos.push({
      clave: 'seguidos',
      titulo: `${primero.nombre}: ${primero.veces} compras, ${enPesos(primero.total)}`,
      texto: `Lo que se compra seguido no se nota en cada compra, pero suma. Donde más: ${lista(varios)}.`,
      probar: ['Mirá cuántas veces y cuánto cada vez: bajar la cantidad de veces rinde más que buscar precio en cada compra.'],
      ver: { buscar: primero.nombre },
    });
  }

  if (a.noCompraNada.total > 0) {
    const partes = a.noCompraNada.grupos.map((g) => `${g.nombre.toLowerCase()} (${enPesos(g.total)} en ${g.cuantos === 1 ? 'un cargo' : `${g.cuantos} cargos`})`);
    const intereses = a.noCompraNada.grupos.find((g) => g.clave === 'intereses');
    focos.push({
      clave: 'no-compra-nada',
      titulo: `${enPesos(a.noCompraNada.total)} que no compraron nada`,
      texto:
        `En el año se fueron en ${lista(partes)}.` +
        (intereses && intereses.meses >= 3 ? ` Hubo intereses en ${intereses.meses} de los ${a.meses.conDatos.length} meses.` : ''),
      probar: a.noCompraNada.grupos.map((g) => PARA_NO_PAGARLO[g.clave]),
      ver: null,
    });
  }

  if (a.pendientes.parte >= PARTE_PARA_AVISAR_DE_LO_PENDIENTE) {
    const { sinCategoria, transferencias } = a.pendientes;
    focos.push({
      clave: 'pendientes',
      titulo: `${enPesos(sinCategoria.total + transferencias.total)} sin tipo`,
      texto: `El ${a.pendientes.parte} % de tus gastos está sin categoría o es una transferencia a una persona: este análisis no sabe en qué se fue. Ponerles un tipo lo mejora.`,
      probar: ['Con la lista agrupada por nombre se categorizan de a muchos: son unos minutos.'],
      ver: { categoria: transferencias.total >= sinCategoria.total ? 'transferencias' : CATEGORIA_POR_DEFECTO },
    });
  }

  return focos;
}
