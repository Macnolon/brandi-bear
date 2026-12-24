// Ver la partida desde otro asiento: gira `n` asientos todo lo que lleva
// asiento, color, canica o casilla. Quien se une online recibe la vista girada
// media vuelta (n = 2), así su pantalla lo trata como el asiento 0; sus
// acciones se giran de vuelta antes de enviarlas. Funciones puras.

import { CASILLAS } from './tablero.js';

const deAsiento = (a, n) => (a === null ? null : (a + n) % 4);
const deCanica = (id, n) => (id + 4 * n) % 16;
const deLugar = (l, n) => (l.zona === 'recorrido' ? { ...l, pos: (l.pos + 16 * n) % CASILLAS } : l);
const deClaves = (obj, n) => Object.fromEntries(Object.entries(obj).map(([a, v]) => [deAsiento(Number(a), n), v]));

export function girarVista(vista, n) {
  const { ronda } = vista;
  return {
    ...vista,
    canicas: vista.canicas
      .map((k) => ({ ...deLugar(k, n), id: deCanica(k.id, n), color: deAsiento(k.color, n) }))
      .sort((a, b) => a.id - b.id),
    equipos: vista.equipos.map((e) => e.map((a) => deAsiento(a, n)).sort((a, b) => a - b)),
    manos: deClaves(vista.manos, n),
    ronda: {
      ...ronda,
      repartidor: deAsiento(ronda.repartidor, n),
      turno: deAsiento(ronda.turno, n),
      fuera: ronda.fuera.map((a) => deAsiento(a, n)),
      intercambio: deClaves(ronda.intercambio, n),
    },
  };
}

// Campos con asiento o canica, tanto en eventos como en tramos.
function girarCampos(obj, n) {
  const r = { ...obj };
  for (const k of ['asiento', 'repartidor']) if (k in r) r[k] = deAsiento(r[k], n);
  for (const k of ['canica', 'por', 'con']) if (k in r) r[k] = deCanica(r[k], n);
  if (r.camino) r.camino = r.camino.map((l) => deLugar(l, n));
  return r;
}

export const girarEventos = (eventos, n) => eventos.map((ev) => girarCampos(ev, n));

export function girarAccion(accion, n) {
  const r = girarCampos(accion, n);
  if (r.tramos) r.tramos = r.tramos.map((t) => girarCampos(t, n));
  return r;
}
