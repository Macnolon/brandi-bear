// Qué imagen de la baraja (assets/cartas/) corresponde a cada carta del motor.
// Módulo puro. Las imágenes salen de tools/fondo/cartas.html con
// tools/fondo/hacer-cartas.mjs.
export const DORSO = 'dorso.webp';

export function archivoDe(carta) {
  return carta.palo === 'comodin' ? 'comodin.webp' : `${carta.palo}-${carta.valor}.webp`;
}
