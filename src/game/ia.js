// IA: puntúa cada jugada legal con una heurística de pesos más ruido con
// semilla. Los pesos llegan en `ajustes` (tuning.ia[nivel]); este módulo no
// importa tuning. Funciones puras: no modifican el estado.

import { accionesLegales } from './partida.js';
import { jugadasDeMano } from './jugadas.js';
import { propias, companero, claveTablero } from './movimientos.js';
import { crearAzar, siguiente } from './azar.js';
import { salida, distancia } from './tablero.js';

// Coste de gastar una carta (comodín 3, 7 2, 4 y Jota 1, resto 0).
function costeDeCarta(carta) {
  if (carta.palo === 'comodin') return 3;
  if (carta.valor === 7) return 2;
  if (carta.valor === 4 || carta.valor === 11) return 1;
  return 0;
}

const esValiosa = (carta) => costeDeCarta(carta) > 0;

function progreso(k) {
  if (k.zona === 'cesta') return 0;
  if (k.zona === 'meta') return 65 + k.pos;
  return 1 + distancia(salida(k.color), k.pos);
}

// Rivales que amenazan a la canica c: entre 1 y 13 casillas por detrás o a 4 por delante.
function amenazas(rivales, k) {
  if (k.zona !== 'recorrido' || k.recienSalida) return 0;
  let n = 0;
  for (const r of rivales) {
    if (r.zona !== 'recorrido') continue;
    const d = distancia(r.pos, k.pos);
    if ((d >= 1 && d <= 13) || distancia(k.pos, r.pos) === 4) n++;
  }
  return n;
}

function valorCanica(antes, despues, rivalesAntes, rivalesDespues, w) {
  let v = w.avance * (progreso(despues) - progreso(antes));
  if (despues.zona === 'meta' && antes.zona !== 'meta') v += w.meta;
  if (antes.zona === 'cesta' && despues.zona !== 'cesta') v += w.sacar;
  if (despues.zona === 'cesta' && antes.zona !== 'cesta') v -= w.comidaPropia;
  v -= w.expuesta * (amenazas(rivalesDespues, despues) - amenazas(rivalesAntes, antes));
  v += w.bloquear * (Number(despues.recienSalida) - Number(antes.recienSalida));
  return v;
}

function puntuar(antes, despues, asiento, carta, w) {
  const equipo = antes.equipos.find((e) => e.includes(asiento)) ?? [asiento];
  const rivalesAntes = antes.canicas.filter((k) => !equipo.includes(k.color));
  const rivalesDespues = despues.canicas.filter((k) => !equipo.includes(k.color));
  const antesDe = (id) => antes.canicas.find((k) => k.id === id);
  const despuesDe = (id) => despues.canicas.find((k) => k.id === id);
  const valor = (id) => valorCanica(antesDe(id), despuesDe(id), rivalesAntes, rivalesDespues, w);

  const ids = propias(antes, asiento);
  let total = 0;
  for (const id of ids) total += valor(id);

  const otro = companero(antes, asiento);
  if (otro !== null && antesDe(ids[0]).color === asiento) {
    for (const k of antes.canicas) if (k.color === otro) total += w.companero * valor(k.id);
  }

  for (const r of rivalesAntes) {
    if (r.zona !== 'cesta' && despues.canicas.find((k) => k.id === r.id).zona === 'cesta') total += w.comer;
  }
  if (esValiosa(carta)) total -= w.cartaValiosa;
  return total;
}

function valorParaCompanero(estado, asiento, carta) {
  if (carta.palo === 'comodin') return 10;
  const otro = companero(estado, asiento);
  const cestaDelOtro = otro !== null && estado.canicas.some((k) => k.color === otro && k.zona === 'cesta');
  if ((carta.valor === 1 || carta.valor === 13) && cestaDelOtro) return 9;
  if (carta.valor === 7) return 6;
  if (carta.valor === 4) return 5;
  if (carta.valor === 11) return 4;
  return carta.valor / 13;
}

// Elige una acción legal. `nivel` solo sirve para mensajes.
export function elegirAccion(estado, asiento, nivel, ajustes) {
  const { fase, turno } = estado.ronda;
  const sinAcciones = () => new Error(`IA (${nivel}): el asiento ${asiento} no tiene acciones legales`);
  let legales = [];
  let jugadas = [];
  if (fase === 'intercambio') {
    legales = accionesLegales(estado, asiento);
    if (legales.length === 0) throw sinAcciones();
    if (legales.length === 1) return legales[0];
  } else {
    // En juego se enumera una sola vez (accionesLegales repetiría el trabajo).
    if (fase !== 'juego' || turno !== asiento || !estado.asientos.includes(asiento)) throw sinAcciones();
    jugadas = jugadasDeMano(estado, asiento, { unicas: true });
    if (jugadas.length === 0) return { tipo: 'descartar', asiento };
  }

  let azar = crearAzar((estado.azar ^ Math.imul(asiento + 1, 0x9e3779b9)) >>> 0);
  const ruido = () => {
    const [n, nuevo] = siguiente(azar);
    azar = nuevo;
    return (n - 0.5) * ajustes.ruido;
  };

  let candidatas;
  if (fase === 'intercambio') {
    candidatas = legales.map((accion) => {
      const carta = estado.manos[asiento].find((c) => c.id === accion.carta);
      return { accion, puntos: valorParaCompanero(estado, asiento, carta) };
    });
  } else {
    // Agrupa por tablero resultante (orden de primera aparición) y se queda
    // con la jugada que gasta la carta menos valiosa.
    const mano = estado.manos[asiento];
    const cartaDe = (j) => mano.find((c) => c.id === j.accion.carta);
    const grupos = new Map();
    for (const j of jugadas) {
      const clave = claveTablero(j.estado);
      const actual = grupos.get(clave);
      if (!actual || costeDeCarta(cartaDe(j)) < costeDeCarta(cartaDe(actual))) grupos.set(clave, j);
    }
    if (grupos.size === 1) return [...grupos.values()][0].accion;
    candidatas = [...grupos.values()].map((j) => ({
      accion: j.accion,
      puntos: puntuar(estado, j.estado, asiento, cartaDe(j), ajustes),
    }));
  }

  let mejor = null;
  for (const c of candidatas) {
    const total = c.puntos + ruido();
    if (mejor === null || total > mejor.total) mejor = { accion: c.accion, total };
  }
  return mejor.accion;
}
