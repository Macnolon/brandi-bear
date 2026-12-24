// Dónde va cada nombre en el tablero y a qué tamaño (render/nombres.js). Puro.
// `medir(texto)` = ancho con letra de tamaño 1. Unidades del tablero; `x`, `z` es
// el centro del adorno, y la línea base queda a `aj.base` de ahí.
export function lugaresNombres(nombres, medir, aj) {
  return nombres.map((texto, asiento) => {
    const ancho1 = medir(texto);
    const letra = Math.min(aj.letra, aj.anchoMax / ancho1);
    const ancho = letra * ancho1;
    let { x, z } = aj.sitios[asiento];
    // El de abajo a la izquierda se arrima menos si es largo: ahí están las canicas.
    if (asiento === 3) x = Math.max(x, aj.bordeIzquierdo + ancho / 2);
    return { texto, x, z, letra, ancho };
  });
}
