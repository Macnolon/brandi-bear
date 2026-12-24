// El 7: reparte 7 pasos entre las canicas propias en tramos ordenados.
// Cada canica adelantada por un tramo vuelve a su cesta (lo hace resolverTramo).

import { resolverTramo, propias, claveTablero } from './movimientos.js';

// Une las listas de eventos de cada tramo (más barato que Array.flat).
function unir(listas) {
  const todos = [];
  for (const l of listas) for (const ev of l) todos.push(ev);
  return todos;
}

const CLAVES = ['canica', 'meta', 'pasos', 'tipo'];

// Todas las jugadas legales del 7. Con `unicas`, una por tablero final distinto;
// con `primera`, se detiene en la primera que encuentra.
export function jugadasSiete(estado, asiento, carta, como, { unicas = false, primera = false } = {}) {
  const jugadas = [];
  const camino = []; // tramos del camino actual
  const rastro = []; // eventos de cada tramo del camino actual
  const vistos = new Set();
  const finales = new Set();

  const dfs = (actual, restantes, ultima) => {
    if (primera && jugadas.length > 0) return;
    if (restantes === 0) {
      if (unicas) {
        const clave = claveTablero(actual);
        if (finales.has(clave)) return;
        finales.add(clave);
      }
      jugadas.push({
        accion: { tipo: 'jugar', asiento, carta: carta.id, como, tramos: camino.slice() },
        estado: actual,
        eventos: unir(rastro),
      });
      return;
    }
    if (unicas) {
      const terna = `${claveTablero(actual)}|${restantes}|${ultima}`;
      if (vistos.has(terna)) return;
      vistos.add(terna);
    }
    for (const id of propias(actual, asiento)) {
      if (id === ultima) continue;
      const k = actual.canicas.find((c) => c.id === id);
      if (k.zona === 'cesta') continue;
      for (let pasos = 1; pasos <= restantes; pasos++) {
        for (const meta of [false, true]) {
          const tramo = Object.freeze({ tipo: 'avanzar', canica: id, pasos, meta }); // compartido entre jugadas
          const r = resolverTramo(actual, tramo, { siete: true });
          if (!r) continue;
          camino.push(tramo);
          rastro.push(r.eventos);
          dfs(r.estado, restantes - pasos, id);
          camino.pop();
          rastro.pop();
        }
      }
    }
  };

  dfs(estado, 7, null);
  return jugadas;
}

// Valida una lista de tramos como jugada de 7. { estado, eventos } o null.
export function validarSiete(estado, asiento, tramos) {
  if (!Array.isArray(tramos) || tramos.length === 0) return null;
  let actual = estado;
  let ultima = null;
  let suma = 0;
  const eventos = [];
  for (const t of tramos) {
    if (t === null || typeof t !== 'object' || Array.isArray(t)) return null;
    const claves = Object.keys(t).sort();
    if (claves.length !== CLAVES.length || claves.some((c, i) => c !== CLAVES[i])) return null;
    if (t.tipo !== 'avanzar' || !Number.isInteger(t.pasos) || t.pasos < 1 || typeof t.meta !== 'boolean') return null;
    if (!Number.isInteger(t.canica) || t.canica === ultima) return null;
    if (!propias(actual, asiento).includes(t.canica)) return null;
    const r = resolverTramo(actual, t, { siete: true });
    if (!r) return null;
    suma += t.pasos;
    if (suma > 7) return null;
    actual = r.estado;
    ultima = t.canica;
    eventos.push(...r.eventos);
  }
  return suma === 7 ? { estado: actual, eventos } : null;
}
