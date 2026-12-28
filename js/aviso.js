// El mensaje breve que aparece abajo después de un cambio, con "Deshacer". Hay uno solo en
// la página y lo comparten todas las secciones.

const SEGUNDOS_A_LA_VISTA = 7;

export function crearAviso() {
  const $aviso = document.getElementById('aviso-flotante');
  const $texto = document.getElementById('aviso-flotante-texto');
  const $deshacer = document.getElementById('aviso-flotante-deshacer');

  let temporizador = null;
  let deshacerPendiente = null;

  function ocultar() {
    clearTimeout(temporizador);
    deshacerPendiente = null;
    $aviso.hidden = true;
  }

  // Con `deshacer` (una función), el mensaje ofrece volver atrás el cambio.
  function mostrar(texto, deshacer = null) {
    clearTimeout(temporizador);
    deshacerPendiente = deshacer || null;
    $texto.textContent = texto;
    $deshacer.hidden = !deshacerPendiente;
    $aviso.hidden = false;
    temporizador = setTimeout(ocultar, SEGUNDOS_A_LA_VISTA * 1000);
  }

  $deshacer.addEventListener('click', () => {
    const deshacer = deshacerPendiente;
    ocultar();
    deshacer?.();
  });

  return { mostrar, ocultar };
}
