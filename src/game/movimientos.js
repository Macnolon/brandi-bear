// Resolución de un tramo: mueve una canica paso a paso aplicando bloqueos,
// comidas y entrada en meta. Funciones puras.

import { HUECOS_META, avanzarCasilla, retrocederCasilla, salida, distancia } from './tablero.js';

const indiceDe = (canicas, id) => canicas.findIndex((k) => k.id === id);

// Otra canica (distinta de `id`) en una casilla del recorrido, o -1.
function indiceEn(canicas, pos, id) {
  for (let i = 0; i < canicas.length; i++) {
    const k = canicas[i];
    if (k.zona === 'recorrido' && k.pos === pos && k.id !== id) return i;
  }
  return -1;
}

// Hay otra canica en ese hueco de meta del color dado.
function huecoOcupado(canicas, color, hueco, id) {
  return canicas.some((k) => k.zona === 'meta' && k.color === color && k.pos === hueco && k.id !== id);
}

// Casillas del camino de un evento 'mueve': objetos congelados y compartidos,
// para no crear uno por paso (el 7 genera decenas de miles de jugadas).
const PASOS = {
  recorrido: Array.from({ length: 64 }, (_, pos) => Object.freeze({ zona: 'recorrido', pos })),
  meta: Array.from({ length: HUECOS_META }, (_, pos) => Object.freeze({ zona: 'meta', pos })),
};

const aCesta = (k) => ({ ...k, zona: 'cesta', pos: null, recienSalida: false });

// Devuelve { estado, eventos } o null si el tramo es ilegal.
export function resolverTramo(estado, tramo, { siete = false } = {}) {
  switch (tramo.tipo) {
    case 'avanzar': return caminar(estado, tramo, 1, siete);
    case 'retroceder': return caminar(estado, tramo, -1, siete);
    case 'sacar': return sacar(estado, tramo);
    case 'cambiar': return cambiar(estado, tramo);
    default: return null;
  }
}

// Avanzar (dir 1) o retroceder (dir -1) paso a paso.
function caminar(estado, tramo, dir, siete) {
  const canicas = estado.canicas;
  const im = indiceDe(canicas, tramo.canica);
  if (im < 0) return null;
  const m = canicas[im];
  const { pasos } = tramo;
  const quiereMeta = dir === 1 && tramo.meta === true;
  if (m.zona === 'cesta' || !(pasos >= 1)) return null;
  if (m.zona === 'meta' && (dir === -1 || quiereMeta)) return null;
  // Atajo: para girar a meta hay que llegar a la salida propia y dar un paso más.
  if (quiereMeta && distancia(m.pos, salida(m.color)) + 1 > pasos) return null;

  let zona = m.zona;
  let pos = m.pos;
  let entro = false; // giró hacia la meta durante este tramo
  const camino = [];
  const comidas = []; // índices de canicas adelantadas en un 7

  for (let paso = 1; paso <= pasos; paso++) {
    if (zona === 'meta') {
      pos += 1;
      if (pos >= HUECOS_META || huecoOcupado(canicas, m.color, pos, m.id)) return null;
    } else if (dir === 1 && quiereMeta && pos === salida(m.color) && !(paso === 1 && m.recienSalida)) {
      // Paso desde la salida propia hacia M0
      zona = 'meta';
      pos = 0;
      entro = true;
      if (huecoOcupado(canicas, m.color, 0, m.id)) return null;
    } else {
      pos = dir === 1 ? avanzarCasilla(pos) : retrocederCasilla(pos);
      const io = indiceEn(canicas, pos, m.id);
      if (io >= 0) {
        if (canicas[io].recienSalida) return null;
        if (paso < pasos && siete) comidas.push(io);
      }
    }
    camino.push(PASOS[zona][pos]);
  }
  if (quiereMeta && !entro) return null;

  const eventos = [{ tipo: 'mueve', canica: m.id, camino }];
  const nuevas = canicas.slice();
  for (const io of comidas) {
    nuevas[io] = aCesta(canicas[io]);
    eventos.push({ tipo: 'come', canica: canicas[io].id, por: m.id });
  }
  if (zona === 'recorrido') {
    const io = indiceEn(canicas, pos, m.id);
    if (io >= 0) {
      nuevas[io] = aCesta(canicas[io]);
      eventos.push({ tipo: 'come', canica: canicas[io].id, por: m.id });
    }
  }
  nuevas[im] = { ...m, zona, pos, recienSalida: false };
  if (entro) eventos.push({ tipo: 'entraMeta', canica: m.id });
  return { estado: { ...estado, canicas: nuevas }, eventos };
}

function sacar(estado, tramo) {
  const canicas = estado.canicas;
  const im = indiceDe(canicas, tramo.canica);
  if (im < 0 || canicas[im].zona !== 'cesta') return null;
  const m = canicas[im];
  const pos = salida(m.color);
  const nuevas = canicas.slice();
  const eventos = [{ tipo: 'sale', canica: m.id }];
  const io = indiceEn(canicas, pos, m.id);
  if (io >= 0) {
    if (canicas[io].recienSalida) return null;
    nuevas[io] = aCesta(canicas[io]);
    eventos.push({ tipo: 'come', canica: canicas[io].id, por: m.id });
  }
  nuevas[im] = { ...m, zona: 'recorrido', pos, recienSalida: true };
  return { estado: { ...estado, canicas: nuevas }, eventos };
}

function cambiar(estado, tramo) {
  const canicas = estado.canicas;
  const ia = indiceDe(canicas, tramo.canica);
  const ib = indiceDe(canicas, tramo.con);
  if (ia < 0 || ib < 0 || ia === ib) return null;
  const a = canicas[ia];
  const b = canicas[ib];
  if (a.zona !== 'recorrido' || b.zona !== 'recorrido') return null;
  if (a.color === b.color || a.recienSalida || b.recienSalida) return null;
  const nuevas = canicas.slice();
  nuevas[ia] = { ...a, pos: b.pos };
  nuevas[ib] = { ...b, pos: a.pos };
  return { estado: { ...estado, canicas: nuevas }, eventos: [{ tipo: 'cambia', canica: a.id, con: b.id }] };
}

// Cadena que identifica zona, posición y recienSalida de todas las canicas.
export function claveTablero(estado) {
  let s = '';
  for (const k of estado.canicas) s += `${k.zona[0]}${k.pos ?? ''}${k.recienSalida ? '!' : ''},`;
  return s;
}

// Compañero de un asiento según los equipos, o null si juega sin pareja.
export function companero(estado, asiento) {
  const equipo = estado.equipos.find((e) => e.includes(asiento));
  return equipo?.find((a) => a !== asiento) ?? null;
}

// Ids de las canicas que mueve un asiento: las suyas, o las del compañero
// cuando las suyas ya están todas en meta.
export function propias(estado, asiento) {
  const deColor = (a) => estado.canicas.filter((k) => k.color === a).sort((x, y) => x.id - y.id);
  const mias = deColor(asiento);
  const otro = companero(estado, asiento);
  if (otro !== null && mias.every((k) => k.zona === 'meta')) return deColor(otro).map((k) => k.id);
  return mias.map((k) => k.id);
}

// Efectos de cada valor de carta (el 7 no pasa por aquí).
function efectos(como) {
  switch (como) {
    case 1: return [['sacar'], ['avanzar', 1], ['avanzar', 11]];
    case 13: return [['sacar'], ['avanzar', 13]];
    case 11: return [['cambiar']];
    case 4: return [['avanzar', 4], ['retroceder', 4]];
    default: return [['avanzar', como]];
  }
}

// Candidatos de tramo de un efecto, en el orden de la regla.
function candidatos(estado, ids, efecto) {
  const [tipo, pasos] = efecto;
  const de = (id) => estado.canicas.find((k) => k.id === id);
  if (tipo === 'sacar') {
    const id = ids.find((i) => de(i).zona === 'cesta');
    return id === undefined ? [] : [{ tipo: 'sacar', canica: id }];
  }
  if (tipo === 'avanzar') {
    return ids.filter((i) => de(i).zona !== 'cesta')
      .flatMap((i) => [false, true].map((meta) => ({ tipo: 'avanzar', canica: i, pasos, meta })));
  }
  if (tipo === 'retroceder') {
    return ids.filter((i) => de(i).zona === 'recorrido').map((i) => ({ tipo: 'retroceder', canica: i, pasos }));
  }
  const otras = estado.canicas.filter((k) => k.zona === 'recorrido').sort((a, b) => a.id - b.id);
  return ids.filter((i) => de(i).zona === 'recorrido')
    .flatMap((i) => otras.filter((k) => k.color !== de(i).color).map((k) => ({ tipo: 'cambiar', canica: i, con: k.id })));
}

// Jugadas legales de una carta simple (todas menos el 7) jugada como `como`.
export function jugadasSimples(estado, asiento, carta, como) {
  const ids = propias(estado, asiento);
  const jugadas = [];
  for (const efecto of efectos(como)) {
    for (const tramo of candidatos(estado, ids, efecto)) {
      const r = resolverTramo(estado, tramo);
      if (r) {
        jugadas.push({
          accion: { tipo: 'jugar', asiento, carta: carta.id, como, tramos: [tramo] },
          estado: r.estado,
          eventos: r.eventos,
        });
      }
    }
  }
  return jugadas;
}
