// Nombres de los jugadores: los que se escriben y los de siempre. Módulo puro.
export const LARGO_NOMBRE = 10;
export const POR_DEFECTO = { crea: 'Manolón', une: 'Jakam' };
const RIVALES = { amarillo: 'ChatGPT', verde: 'Claude' };

// Letras (de cualquier idioma), números, espacio, punto, guion y apóstrofo.
// Lo que no valga se quita; si no queda nada, ''. También limpia lo que llega
// del otro navegador.
export function limpiarNombre(texto) {
  if (typeof texto !== 'string') return '';
  const limpio = texto.slice(0, 100).normalize('NFC').replace(/[^\p{L}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim();
  return [...limpio].slice(0, LARGO_NOMBRE).join('').trim();
}

// Los cuatro nombres por asiento, vistos desde quien crea la partida o desde
// quien se une. Las IA rivales van con su color. Sin `companero` (lo lleva la IA),
// quien ha escrito su nombre tiene enfrente a Manolón, salvo que sea él mismo.
const sinTildes = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function nombresMesa({ tuyo, companero, unido = false }) {
  const [yo, otro] = unido ? ['une', 'crea'] : ['crea', 'une'];
  const { amarillo, verde } = RIVALES;
  const mio = limpiarNombre(tuyo);
  const conIA = companero === undefined && mio && sinTildes(mio) !== sinTildes(POR_DEFECTO.crea);
  return [
    mio || POR_DEFECTO[yo],
    unido ? verde : amarillo,
    limpiarNombre(companero) || POR_DEFECTO[conIA ? 'crea' : otro],
    unido ? amarillo : verde,
  ];
}
