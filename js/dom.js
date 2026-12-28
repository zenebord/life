// Crea un elemento con su clase y su texto. Lo que escribe quien usa la app (los títulos
// de las tareas) siempre entra por acá como texto, nunca como HTML.
export function el(etiqueta, clase = '', texto = null) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== null) nodo.textContent = texto;
  return nodo;
}
