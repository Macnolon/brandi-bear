// Flujo de la partida sobre el motor de jugadas: crear, intercambio con el
// compañero, turnos, obligación de jugar o tirar la mano, rondas y victoria.
// Funciones puras: nunca modifican lo que reciben.

import { crearAzar, entero, barajar } from './azar.js';
import { crearMazo, repartir, repartoDeRonda } from './mazo.js';
import { MODOS, colorDe } from './tablero.js';
import { companero } from './movimientos.js';
import { jugadasDeMano, resolverJugada, hayJugada } from './jugadas.js';

// Siguiente asiento activo después de `asiento`, en orden circular.
function despuesDe(asientos, asiento) {
  return asientos[(asientos.indexOf(asiento) + 1) % asientos.length];
}

// A quién le toca, con el estado o con una vista: durante el reparto y el
// intercambio, quien va a empezar la ronda. Con la partida acabada, null.
export function leToca({ asientos, ronda }) {
  if (ronda.fase === 'fin') return null;
  return ronda.fase === 'intercambio' ? despuesDe(asientos, ronda.repartidor) : ronda.turno;
}

// Fase y turno con que empieza una ronda recién repartida.
function inicioDeRonda(modo, asientos, repartidor) {
  return modo === 'cuatro'
    ? { fase: 'intercambio', turno: null }
    : { fase: 'juego', turno: despuesDe(asientos, repartidor) };
}

export function crearPartida({ modo, semilla }) {
  if (!Number.isInteger(semilla)) throw new Error('La semilla debe ser un número entero');
  const config = MODOS[modo];
  if (!config) throw new Error('Modo de partida desconocido: ' + modo);
  const asientos = [...config.asientos];

  let azar = crearAzar(semilla);
  let baraja;
  [baraja, azar] = barajar(crearMazo(), azar);
  let i;
  [i, azar] = entero(azar, asientos.length);
  const repartidor = asientos[i];
  const { mazo, manos } = repartir(baraja, asientos, 6);

  const canicas = asientos
    .flatMap((a) => [0, 1, 2, 3].map((n) => 4 * a + n))
    .map((id) => ({ id, color: colorDe(id), zona: 'cesta', pos: null, recienSalida: false }));

  return {
    modo,
    asientos,
    equipos: config.equipos.map((e) => [...e]),
    canicas,
    manos,
    mazo,
    descarte: [],
    tiradas: [],
    ronda: {
      numero: 1,
      reparto: 6,
      repartidor,
      ...inicioDeRonda(modo, asientos, repartidor),
      fuera: [],
      intercambio: {},
    },
    azar,
    ganador: null,
  };
}

export function accionesLegales(estado, asiento) {
  const { fase, turno, intercambio } = estado.ronda;
  if (!estado.asientos.includes(asiento)) return [];
  if (fase === 'intercambio') {
    if (asiento in intercambio) return [];
    return estado.manos[asiento].map((c) => ({ tipo: 'intercambiar', asiento, carta: c.id }));
  }
  if (fase === 'juego' && turno === asiento) {
    const jugadas = jugadasDeMano(estado, asiento).map((j) => j.accion);
    return jugadas.length > 0 ? jugadas : [{ tipo: 'descartar', asiento }];
  }
  return [];
}

// Pasa el turno al siguiente con cartas o, si nadie tiene, cierra la ronda.
function avanzarTurno(estado, eventos) {
  const { asientos, ronda } = estado;
  let a = ronda.turno;
  for (let k = 0; k < asientos.length; k++) {
    a = despuesDe(asientos, a);
    if (estado.manos[a].length > 0) {
      return { ...estado, ronda: { ...ronda, turno: a } };
    }
  }
  return terminarRonda(estado, eventos);
}

function terminarRonda(estado, eventos) {
  const { asientos, modo, ronda } = estado;
  const numero = ronda.numero + 1;
  const reparto = repartoDeRonda(numero);
  const repartidor = despuesDe(asientos, ronda.repartidor);

  let mazo = estado.mazo;
  let descarte = estado.descarte;
  let tiradas = estado.tiradas;
  let azar = estado.azar;
  if (reparto === 6) {
    [mazo, azar] = barajar([...mazo, ...descarte, ...tiradas], azar);
    descarte = [];
    tiradas = [];
  }
  const repartido = repartir(mazo, asientos, reparto);
  eventos.push({ tipo: 'ronda', numero, reparto, repartidor });
  return {
    ...estado,
    manos: repartido.manos,
    mazo: repartido.mazo,
    descarte,
    tiradas,
    azar,
    ronda: {
      numero,
      reparto,
      repartidor,
      ...inicioDeRonda(modo, asientos, repartidor),
      fuera: [],
      intercambio: {},
    },
  };
}

function aplicarIntercambiar(estado, accion) {
  const claves = Object.keys(accion).sort().join(',');
  if (claves !== 'asiento,carta,tipo') throw new Error('Intercambio mal formado');
  if (estado.ronda.fase !== 'intercambio') throw new Error('No es la fase de intercambio');
  const { asiento } = accion;
  if (!estado.asientos.includes(asiento)) throw new Error('Asiento no activo');
  if (asiento in estado.ronda.intercambio) throw new Error('Ese asiento ya ha elegido');
  const carta = estado.manos[asiento].find((c) => c.id === accion.carta);
  if (!carta) throw new Error('La carta no está en la mano');

  const manos = { ...estado.manos, [asiento]: estado.manos[asiento].filter((c) => c !== carta) };
  const intercambio = { ...estado.ronda.intercambio, [asiento]: carta };

  if (!estado.asientos.every((a) => a in intercambio)) {
    return { estado: { ...estado, manos, ronda: { ...estado.ronda, intercambio } }, eventos: [] };
  }
  // Están las de todos: pasan a la vez a los compañeros.
  const base = { ...estado, manos };
  for (const a of estado.asientos) {
    const dest = companero(base, a);
    manos[dest] = [...manos[dest], intercambio[a]];
  }
  const ronda = {
    ...estado.ronda,
    fase: 'juego',
    turno: despuesDe(estado.asientos, estado.ronda.repartidor),
    intercambio: {},
  };
  return { estado: { ...estado, manos, ronda }, eventos: [{ tipo: 'intercambio' }] };
}

function aplicarDescartar(estado, accion) {
  const claves = Object.keys(accion).sort().join(',');
  if (claves !== 'asiento,tipo') throw new Error('Descarte mal formado');
  const { asiento } = accion;
  if (!estado.asientos.includes(asiento)) throw new Error('Asiento no activo');
  if (estado.ronda.fase !== 'juego' || estado.ronda.turno !== asiento) throw new Error('No puedes tirar la mano');
  if (hayJugada(estado, asiento)) throw new Error('No puedes tirar la mano');
  const eventos = [{ tipo: 'tira', asiento }];
  const siguiente = {
    ...estado,
    manos: { ...estado.manos, [asiento]: [] },
    tiradas: [...estado.tiradas, ...estado.manos[asiento]],
    ronda: { ...estado.ronda, fuera: [...estado.ronda.fuera, asiento] },
  };
  return { estado: avanzarTurno(siguiente, eventos), eventos };
}

function aplicarJugar(estado, accion) {
  if (estado.ronda.fase !== 'juego') throw new Error('No es la fase de juego');
  if (estado.ronda.turno !== accion.asiento) throw new Error('No es tu turno');
  const resuelta = resolverJugada(estado, accion);
  if (!resuelta) throw new Error('Jugada ilegal');
  const { asiento } = accion;
  const carta = estado.manos[asiento].find((c) => c.id === accion.carta);
  const eventos = [{ tipo: 'carta', asiento, carta, como: accion.como }, ...resuelta.eventos];
  const siguiente = {
    ...resuelta.estado,
    manos: { ...estado.manos, [asiento]: estado.manos[asiento].filter((c) => c !== carta) },
    descarte: [...estado.descarte, carta],
  };

  const equipo = siguiente.equipos.findIndex((asientosEquipo) => siguiente.canicas
    .filter((c) => asientosEquipo.includes(c.color))
    .every((c) => c.zona === 'meta'));
  if (equipo !== -1) {
    eventos.push({ tipo: 'fin', equipo });
    return {
      estado: { ...siguiente, ganador: equipo, ronda: { ...siguiente.ronda, fase: 'fin', turno: null } },
      eventos,
    };
  }
  return { estado: avanzarTurno(siguiente, eventos), eventos };
}

export function aplicarAccion(estado, accion) {
  if (accion === null || typeof accion !== 'object' || Array.isArray(accion)) {
    throw new Error('Acción mal formada');
  }
  switch (accion.tipo) {
    case 'intercambiar': return aplicarIntercambiar(estado, accion);
    case 'descartar': return aplicarDescartar(estado, accion);
    case 'jugar': return aplicarJugar(estado, accion);
    default: throw new Error('Tipo de acción desconocido');
  }
}
