// Guion de los gráficos del tutorial «Reglas»: convierte cada paso de una lámina
// (src/ui/reglas-laminas.js) en una animación con tiempos. Módulo puro.
//
// Las jugadas las resuelve el motor, así un gráfico no puede enseñar un final que
// el juego no daría.
//
// Paso de un gráfico: { canicas: {id: lugar} (coloca de nuevo; si falta, sigue el
// tablero anterior), asiento, carta, mano, tramos, pie, marcas, brillo, rapido,
// prohibido: {pasos, cruz} }. Con `prohibido`, el tramo es ilegal: la canica anda
// `pasos` casillas, sale la cruz y vuelve a su sitio.

import { resolverTramo } from '../game/movimientos.js';
import { MODOS, colorDe } from '../game/tablero.js';
import { planificar } from '../render/plan-animacion.js';
import { posicionDe } from '../render/geometria.js';

const { asientos, equipos } = MODOS.cuatro;
const suave = (u) => u * u * (3 - 2 * u);
const entre = (u) => Math.min(1, Math.max(0, u));

const crearCanicas = (lugares) => Object.entries(lugares).map(([id, l]) => (
  { id: Number(id), color: colorDe(Number(id)), zona: l.zona, pos: l.pos ?? null, recienSalida: l.recienSalida === true }));

const resolver = (canicas, tramo, siete) => resolverTramo({ canicas, equipos }, tramo, { siete });

// Lo que se mueve en un paso: { plan, cuentas, despues, fin, cruz }.
function movimiento(paso, antes, ritmo) {
  const vista = (canicas) => ({ canicas, asientos, equipos, manos: {}, descarte: [] });
  const tramos = paso.tramos ?? [];
  const plan = [];
  const cuentas = []; // número de cada casilla pisada, y cuándo
  let canicas = antes;
  let fin = 0;

  if (paso.prohibido) {
    const [tramo] = tramos;
    const { pasos, cruz } = paso.prohibido;
    if (pasos > 0) {
      const r = resolver(canicas, { ...tramo, pasos, meta: paso.prohibido.meta ?? false }, false);
      const [ida] = planificar(r.eventos.slice(0, 1), vista(canicas), ritmo);
      plan.push(ida);
      ida.datos.camino.forEach((lugar, i) => cuentas.push({ lugar, n: i + 1, t: (i + 1) * ritmo.saltoCasilla }));
      fin = ida.duracion;
      plan.push({ inicio: fin + ritmo.cruz, duracion: ritmo.vuelo, objeto: ida.objeto, tipo: 'arco', datos: { desde: ida.datos.hasta, hasta: ida.datos.desde } });
      return { plan, cuentas, despues: antes, cruz: { lugar: cruz, t: fin }, fin: fin + ritmo.cruz + ritmo.vuelo };
    }
    return { plan, cuentas, despues: antes, cruz: { lugar: cruz, t: 0 }, fin: ritmo.cruz };
  }

  const siete = tramos.length > 1 || paso.siete === true;
  for (const tramo of tramos) {
    const r = resolver(canicas, tramo, siete);
    if (!r) throw new Error(`Tutorial: tramo ilegal en «${paso.pie}»`);
    for (const p of planificar(r.eventos, vista(canicas), ritmo)) {
      plan.push({ ...p, inicio: p.inicio + fin });
      if (p.tipo === 'saltos' && !paso.rapido) {
        p.datos.camino.forEach((lugar, i) => cuentas.push({ lugar, n: cuentas.length + 1, t: fin + p.inicio + (i + 1) * ritmo.saltoCasilla }));
      }
    }
    const ultimo = plan.at(-1);
    fin = ultimo.inicio + ultimo.duracion;
    canicas = r.estado.canicas;
  }
  return { plan, cuentas, despues: canicas, cruz: null, fin };
}

// Pasos listos para dibujar. `duracion` incluye la entrada y el tiempo de leer el pie.
export function construirGuion(grafico, ritmo) {
  let canicas = [];
  return grafico.pasos.map((paso) => {
    const antes = paso.canicas ? crearCanicas(paso.canicas) : canicas;
    const suyo = paso.rapido ? { ...ritmo, saltoCasilla: ritmo.saltoRapido } : ritmo;
    const m = movimiento(paso, antes, suyo);
    canicas = m.despues;
    const leer = ritmo.leerBase + ritmo.leerLetra * paso.pie.length;
    const marcas = (paso.marcas?.length ?? 0) * ritmo.marca;
    const mueve = ritmo.entrada + m.fin;
    return { ...paso, ...m, antes, saltoCasilla: suyo.saltoCasilla, entrada: ritmo.entrada, quieto: mueve,
             duracion: Math.max(mueve + ritmo.reposo, marcas + ritmo.reposo, leer) };
  });
}

const enSalto = (a, b, u, alto) => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, alto: alto * 4 * u * (1 - u) });

// Dónde está una canica que hace el movimiento `p`, `t` ms después de empezarlo.
function enMovimiento(p, t, salto, sitio) {
  const { desde, hasta, camino, lado } = p.datos;
  if (p.tipo === 'saltos') {
    const i = Math.min(camino.length - 1, Math.floor(t / salto));
    return enSalto(sitio(i === 0 ? desde : camino[i - 1]), sitio(camino[i]), suave(entre(t / salto - i)), 0.25);
  }
  const a = sitio(desde), b = sitio(hasta);
  const u = suave(entre(t / p.duracion));
  const q = enSalto(a, b, u, 1);
  if (p.tipo === 'cruce') { // las dos se apartan para no atravesarse
    const largo = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const aparte = 0.5 * Math.sin(Math.PI * u);
    // Cada una va en sentido contrario: su derecha ya es el otro lado.
    q.x += (-(b.z - a.z) / largo) * aparte * Math.abs(lado);
    q.z += ((b.x - a.x) / largo) * aparte * Math.abs(lado);
  }
  return q;
}

// Lo que se ve `t` ms después de empezar el paso: canicas [{id, color, x, z,
// alto}], cuentas [{x, z, n}] y cruz {x, z} o null.
export function fotograma(paso, t, geo) {
  const ahora = t - paso.entrada;
  const sitioDe = (lugar, id) => posicionDe(geo, { ...lugar, id });
  const canicas = paso.antes.map((k) => {
    let q = { ...posicionDe(geo, k), alto: 0 };
    for (const p of paso.plan) {
      if (p.objeto.id !== k.id || ahora < p.inicio) continue;
      q = ahora >= p.inicio + p.duracion
        ? { ...sitioDe(p.datos.hasta, k.id), alto: 0 }
        : enMovimiento(p, ahora - p.inicio, paso.saltoCasilla, (l) => sitioDe(l, k.id));
    }
    return { id: k.id, color: k.color, x: q.x, z: q.z, alto: q.alto };
  });
  const cuentas = paso.cuentas.filter((c) => ahora >= c.t).map((c) => ({ ...sitioDe(c.lugar, 0), n: c.n }));
  const cruz = paso.cruz && ahora >= paso.cruz.t ? { ...sitioDe(paso.cruz.lugar, 0) } : null;
  return { canicas, cuentas, cruz };
}
