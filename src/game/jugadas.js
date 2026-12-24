// Jugadas de la mano: cada carta con cada valor que puede tomar (el comodín
// imita cualquiera), y validación de una jugada recibida (el anfitrión la usa
// para comprobar las intenciones del invitado).

import { jugadasSimples } from './movimientos.js';
import { jugadasSiete, validarSiete } from './siete.js';

const CLAVES = ['asiento', 'carta', 'como', 'tipo', 'tramos'];

// Valores con los que se puede jugar una carta. El comodín, todos del 1 al 13.
export function valoresDeCarta(carta) {
  if (carta.palo === 'comodin') return Array.from({ length: 13 }, (_, i) => i + 1);
  return [carta.valor];
}

// Todas las jugadas legales de la mano, en el orden de las cartas.
export function jugadasDeMano(estado, asiento, { unicas = false } = {}) {
  const jugadas = [];
  for (const carta of estado.manos[asiento]) {
    for (const como of valoresDeCarta(carta)) {
      if (como === 7) jugadas.push(...jugadasSiete(estado, asiento, carta, como, { unicas }));
      else jugadas.push(...jugadasSimples(estado, asiento, carta, como));
    }
  }
  return jugadas;
}

// ¿Tiene el asiento alguna jugada legal? Corta en la primera que encuentra.
export function hayJugada(estado, asiento) {
  for (const carta of estado.manos[asiento]) {
    for (const como of valoresDeCarta(carta)) {
      const js = como === 7
        ? jugadasSiete(estado, asiento, carta, como, { unicas: true, primera: true })
        : jugadasSimples(estado, asiento, carta, como);
      if (js.length > 0) return true;
    }
  }
  return false;
}

// Igualdad profunda de valores JSON. El orden de las claves no importa; el de
// los arrays, sí.
export function igualesProfundo(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    return a.length === b.length && a.every((x, i) => igualesProfundo(x, b[i]));
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && igualesProfundo(a[k], b[k]));
}

// Resuelve una jugada recibida. { estado, eventos } o null si no es legal.
// No quita la carta ni pasa el turno: solo resuelve las canicas.
export function resolverJugada(estado, accion) {
  if (estado === null || typeof estado !== 'object') return null;
  if (accion === null || typeof accion !== 'object' || Array.isArray(accion)) return null;
  const claves = Object.keys(accion).sort();
  if (claves.length !== CLAVES.length || claves.some((c, i) => c !== CLAVES[i])) return null;
  if (accion.tipo !== 'jugar' || !Array.isArray(accion.tramos)) return null;
  const mano = estado.manos?.[accion.asiento];
  if (!Array.isArray(mano)) return null;
  const carta = mano.find((c) => c.id === accion.carta);
  if (!carta) return null;
  if (!valoresDeCarta(carta).includes(accion.como)) return null;
  if (accion.como === 7) return validarSiete(estado, accion.asiento, accion.tramos);
  const jugada = jugadasSimples(estado, accion.asiento, carta, accion.como)
    .find((j) => igualesProfundo(j.accion, accion));
  return jugada ? { estado: jugada.estado, eventos: jugada.eventos } : null;
}
