// Geometría del tablero: casillas, salidas y vuelta del recorrido. Sin reglas
// de juego. Funciones puras.

export const CASILLAS = 64;
export const HUECOS_META = 4;

// Casilla de salida del color c: 16 · c.
export function salida(color) {
  return 16 * color;
}

// Color de una canica. Id = 4 · color + n, con n de 0 a 3.
export function colorDe(idCanica) {
  return Math.floor(idCanica / 4);
}

// Casilla siguiente y anterior del recorrido (módulo 64).
export function avanzarCasilla(c) {
  return (c + 1) % CASILLAS;
}

export function retrocederCasilla(c) {
  return (c + CASILLAS - 1) % CASILLAS;
}

// Pasos de avance desde una casilla hasta otra.
export function distancia(desde, hasta) {
  return (hasta - desde + CASILLAS) % CASILLAS;
}

// Asientos activos y equipos de cada modo de partida.
export const MODOS = {
  cuatro: { asientos: [0, 1, 2, 3], equipos: [[0, 2], [1, 3]] },
  dos: { asientos: [0, 2], equipos: [[0], [2]] },
};
