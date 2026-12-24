// Geometría del tablero en cruz: posiciones de casillas, metas y cestas.
// Módulo puro: no importa Three.js ni el DOM. Centro en el origen, +x a la
// derecha, +z hacia ti (el asiento 0 está en +z). Se avanza en sentido
// antihorario visto desde arriba. Vec2 = {x, z}. Las medidas son las de los
// huecos de la foto (tests/geometria.test.js lo comprueba).
import { tuning } from '../tuning.js';

// Gira 90° (asiento 0 → 1 → 2 → 3).
const rotar = ({ x, z }) => ({ x: z, z: -x });
const rotarVeces = (p, veces) => {
  for (let i = 0; i < veces; i++) p = rotar(p);
  return p;
};
const CUATRO = [0, 1, 2, 3];

export function crearGeometria(ajustes = tuning.tablero) {
  const { mitad: B, meta, cesta } = ajustes;
  const p = B / (6 + 2 * Math.SQRT2); // paso entre casillas
  const lejos = 2 * p, cerca = B - 4 * p;

  // Asiento 0: cuatro tramos rectos de 4 pasos entre estos vértices; el
  // último es la salida del asiento 1.
  const vertices = [{ x: lejos, z: B }, { x: lejos, z: cerca }, { x: cerca, z: lejos }, { x: B, z: lejos }, { x: B, z: -lejos }];
  const recorrido0 = CUATRO.flatMap((i) => CUATRO.map((k) => {
    const a = vertices[i], b = vertices[i + 1];
    return { x: a.x + ((b.x - a.x) * k) / 4, z: a.z + ((b.z - a.z) * k) / 4 };
  }));
  // La primera de la meta va encima de la última del recorrido, junto a la
  // salida; las otras tres suben rectas hacia el centro.
  const meta0 = CUATRO.map((k) => (k === 0 ? { x: p, z: B - p } : { x: 0, z: meta.inicio - k * meta.paso }));
  const cesta0 = CUATRO.map((k) => ({ x: lejos + cesta.separacion + k * cesta.paso, z: B }));

  return {
    recorrido: CUATRO.flatMap((c) => recorrido0.map((q) => rotarVeces(q, c))),
    metas: CUATRO.map((c) => meta0.map((q) => rotarVeces(q, c))),
    cestas: CUATRO.map((c) => cesta0.map((q) => rotarVeces(q, c))),
    mazo: { ...ajustes.mazo },
    descarte: { ...ajustes.descarte },
    radioCentro: ajustes.radioCentro,
  };
}

// Posición en el tablero de una canica del motor ({id, color, zona, pos}).
export function posicionDe(geo, canica) {
  if (canica.zona === 'recorrido') return geo.recorrido[canica.pos];
  if (canica.zona === 'meta') return geo.metas[canica.color][canica.pos];
  return geo.cestas[canica.color][canica.id % 4];
}
