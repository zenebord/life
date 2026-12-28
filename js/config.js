// Dirección del servicio en Cloudflare que guarda las tareas y manda los avisos.
// Si se deja vacía, la app funciona sola y guarda todo en el dispositivo.
export const URL_DEL_SERVICIO = 'https://life.life-servidor.workers.dev';

// Cash flow, por ahora, se concentra en los gastos: los ingresos siguen guardados (y se
// siguen importando), pero no se muestran ni se cuentan en la pantalla. Para volver a
// verlos, con el saldo y la comparación contra los gastos, poner `true`.
export const MOSTRAR_INGRESOS = false;
