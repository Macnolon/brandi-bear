// Mazo de 110 cartas: dos barajas francesas (52 cada una) y 6 comodines.
// El mazo sale sin barajar; el barajado se hace con `barajar` de azar.js.

const PALOS = ['picas', 'corazones', 'diamantes', 'treboles'];

// Devuelve el mazo en orden: baraja 1, baraja 2 y los 6 comodines.
export function crearMazo() {
  const cartas = [];
  const nueva = (palo, valor) => cartas.push({ id: 'k' + cartas.length, palo, valor });
  for (let baraja = 0; baraja < 2; baraja++) {
    for (const palo of PALOS) {
      for (let valor = 1; valor <= 13; valor++) nueva(palo, valor);
    }
  }
  for (let i = 0; i < 6; i++) nueva('comodin', null);
  return cartas;
}

// Reparte n cartas a cada asiento, de una en una, empezando por asientos[0],
// desde el principio del mazo. No modifica el mazo recibido.
export function repartir(mazo, asientos, n) {
  const manos = {};
  for (const a of asientos) manos[a] = [];
  let k = 0;
  for (let r = 0; r < n; r++) {
    for (const a of asientos) {
      manos[a].push(mazo[k++]);
    }
  }
  return { mazo: mazo.slice(k), manos };
}

// Cartas por mano según la ronda: 6, 5, 4, 3, 2 y vuelta a empezar.
const REPARTOS = [6, 5, 4, 3, 2];
export function repartoDeRonda(numero) {
  return REPARTOS[(numero - 1) % REPARTOS.length];
}
