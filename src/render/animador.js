// Animador: reproduce los eventos del motor sobre las mallas reales de canicas
// y cartas, y al acabar recoloca la escena con la vista de después (si algo se
// desvió, la escena queda bien igual).
//
// La secuencia la decide el plan puro (plan-animacion.js); aquí solo se
// interpola cada fotograma: saltos casilla a casilla en arcos cortos, arcos
// para sale, come y cambia, y vuelos en arco para las cartas.
//
// Cartas: las que se mueven son cartas sueltas (`cartas.suelta`), mallas
// propias que se quitan al acabar. La carta de origen (la de tu abanico o la
// boca abajo de una mano ajena) se oculta mientras tanto. Así `colocar` sigue
// siendo el único dueño de las mallas de la escena.
//
// `velocidad` divide las duraciones y se lee en cada fotograma. Con la
// pestaña oculta, o cuando el tiempo llega al final, salta al final.
// `reproducir` siempre se resuelve (nunca se rechaza).
import * as THREE from 'three';
import { planificar } from './plan-animacion.js';
import { posicionDe } from './geometria.js';
import { leToca } from '../game/index.js';

// Eventos que mueven canicas: con {previa: true} ya se vieron en la vista previa del 7.
const EVENTOS_CANICA = new Set(['sale', 'mueve', 'come', 'cambia', 'entraMeta']);

const CURVAS = {
  lineal: (u) => u,
  suave: (u) => u * u * (3 - 2 * u),
  cubica: (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2),
};
const curva = (nombre) => CURVAS[nombre] ?? CURVAS.suave;

// Parábola que vale 0 en los extremos y 1 en el medio.
const campana = (u) => 4 * u * (1 - u);

export function crearAnimador({ canicas, cartas, moneda, luzTurno, geo, altura, alFotograma, ajustes }) {
  const ritmo = ajustes.ritmo;
  const curvaSalto = curva(ritmo.curvaSalto);
  const curvaVuelo = curva(ritmo.curvaVuelo);
  const grosorCarta = ajustes.cartas.grosor;

  // Secuencia en marcha: { pasos: [{paso, iniciado, acabado, ...}], total, t,
  // antes, despues, resolver, sueltas, ocultas }.
  let curso = null;

  // Centro de una canica en reposo en un lugar {zona, pos, color, hueco}.
  const reposo = (l) => {
    const p = posicionDe(geo, { zona: l.zona, pos: l.pos, color: l.color, id: 4 * l.color + l.hueco });
    return new THREE.Vector3(p.x, altura, p.z);
  };

  const ocultar = (m) => {
    if (!m || !m.visible) return;
    m.visible = false;
    curso.ocultas.push(m);
  };
  // `hueco` = su sitio en tu abanico si sale de él o llega a él.
  const soltar = (carta, hueco = null) => {
    const m = cartas.suelta(carta, hueco);
    curso.sueltas.push(m);
    return m;
  };

  // --- Preparación de cada paso (cuando empieza) ---

  // Vuelo de una carta: { malla, desde, hasta } con lugares del mundo.
  const vueloDe = (malla, desde, hasta) => ({ malla, desde, hasta });

  function prepararCartas(estado) {
    const { paso } = estado;
    const d = paso.datos;
    const { antes, despues } = curso;
    const mano0Antes = Array.isArray(antes.manos[0]) ? antes.manos[0] : [];
    const mano0Despues = Array.isArray(despues.manos[0]) ? despues.manos[0] : [];
    const vuelos = [];

    if (paso.tipo === 'reparto') {
      moneda.poner(despues.ronda.repartidor); // pasa al que reparte al empezar la ronda
      luzTurno.poner(leToca(despues)); // y ya se ilumina quien va a empezar
      const { asiento, indice, n } = d.hasta;
      const carta = asiento === 0 ? (mano0Despues[indice] ?? null) : null;
      vuelos.push(vueloDe(soltar(carta, asiento === 0 ? indice : null), cartas.lugarMazo(), cartas.lugarMano(asiento, indice, n)));
    } else if (d.evento === 'carta') {
      const { asiento, indice, n } = d.desde;
      ocultar(asiento === 0 ? cartas.malla(d.carta.id) : cartas.mallaAjena(asiento, indice));
      vuelos.push(vueloDe(soltar(d.carta, asiento === 0 ? indice : null), cartas.lugarDespegue(asiento, indice, n), cartas.lugarDescarte()));
    } else if (d.evento === 'tira') {
      const { asiento, n } = d.desde;
      const base = cartas.lugarTiradas();
      for (let i = 0; i < n; i++) {
        const id = d.cartas?.[i];
        const carta = id !== undefined ? mano0Antes.find((c) => c.id === id) ?? null : null;
        ocultar(asiento === 0 ? (id !== undefined ? cartas.malla(id) : undefined) : cartas.mallaAjena(asiento, i));
        const hasta = { posicion: base.posicion.clone(), rotacion: base.rotacion.clone() };
        hasta.posicion.y += i * grosorCarta;
        vuelos.push(vueloDe(soltar(carta, asiento === 0 ? i : null), cartas.lugarMano(asiento, i, n), hasta));
      }
    } else if (d.evento === 'intercambio') {
      const idsDespues = new Set(mano0Despues.map((c) => c.id));
      const idsAntes = new Set(mano0Antes.map((c) => c.id));
      // Tu carta: la ya apartada, o la de tu mano que ya no está después.
      const dada = d.asiento === 0
        ? (d.carta ?? mano0Antes.find((c) => !idsDespues.has(c.id)) ?? null)
        : null;
      const recibida = d.hacia === 0
        ? (mano0Despues.find((c) => !idsAntes.has(c.id) && c.id !== dada?.id) ?? null)
        : null;

      let desde;
      let hueco = null;
      if (d.asiento === 0) {
        const i = dada ? mano0Antes.findIndex((c) => c.id === dada.id) : -1;
        if (i >= 0) {
          ocultar(cartas.malla(dada.id));
          hueco = i;
          desde = cartas.lugarDespegue(0, i, mano0Antes.length);
        } else {
          hueco = mano0Antes.length;
          desde = cartas.lugarMano(0, hueco, mano0Antes.length + 1);
        }
      } else {
        if (!d.elegida) ocultar(cartas.mallaAjena(d.asiento, d.desde.indice));
        desde = cartas.lugarMano(d.asiento, d.desde.indice, d.desde.n);
      }

      let hasta;
      if (d.hacia === 0 && recibida) {
        hueco = mano0Despues.findIndex((c) => c.id === recibida.id);
        hasta = cartas.lugarMano(0, hueco, mano0Despues.length);
      } else {
        hasta = cartas.lugarMano(d.hacia, d.hasta.indice, d.hasta.n);
      }
      // Tu carta y la que recibes se ven (son tuyas); las demás, en blanco.
      vuelos.push(vueloDe(soltar(dada ?? recibida, hueco), desde, hasta));
    }
    estado.vuelos = vuelos;
    for (const v of vuelos) aplicarVuelo(v, 0);
  }

  function prepararCanica(estado) {
    const { paso } = estado;
    const d = paso.datos;
    estado.malla = canicas.malla(paso.objeto.id);
    if (paso.tipo === 'saltos') {
      estado.puntos = [reposo(d.desde), ...d.camino.map(reposo)];
    } else {
      estado.desde = reposo(d.desde);
      estado.hasta = reposo(d.hasta);
    }
  }

  // --- Interpolación ---

  const tmp = new THREE.Vector3();
  const lateral = new THREE.Vector3();

  function aplicarVuelo(v, u) {
    const e = curvaVuelo(u);
    v.malla.position.lerpVectors(v.desde.posicion, v.hasta.posicion, e);
    v.malla.position.y += ritmo.alturaVuelo * campana(e);
    v.malla.quaternion.slerpQuaternions(v.desde.rotacion, v.hasta.rotacion, e);
  }

  function aplicarCanica(estado, u) {
    const { paso, malla } = estado;
    if (!malla) return;
    if (paso.tipo === 'saltos') {
      const { puntos } = estado;
      const L = puntos.length - 1;
      if (L <= 0) return;
      const x = u * L;
      const h = Math.min(Math.floor(x), L - 1);
      const f = curvaSalto(x - h);
      malla.position.lerpVectors(puntos[h], puntos[h + 1], f);
      malla.position.y += ritmo.alturaSalto * campana(f);
      return;
    }
    const e = curvaVuelo(u);
    malla.position.lerpVectors(estado.desde, estado.hasta, e);
    malla.position.y += ritmo.alturaArco * campana(e);
    if (paso.tipo === 'cruce') {
      // De lado, perpendicular a la línea entre las dos casillas.
      tmp.subVectors(estado.hasta, estado.desde);
      lateral.set(-tmp.z, 0, tmp.x);
      if (lateral.lengthSq() > 0) {
        lateral.normalize().multiplyScalar(ritmo.cruceLateral * paso.datos.lado * campana(e));
        malla.position.add(lateral);
      }
    }
  }

  function aplicar(estado, u) {
    const { paso } = estado;
    if (paso.objeto?.tipo === 'canica') aplicarCanica(estado, u);
    else if (paso.objeto?.tipo === 'carta') for (const v of estado.vuelos) aplicarVuelo(v, u);
  }

  function preparar(estado) {
    const tipo = estado.paso.objeto?.tipo;
    if (tipo === 'canica') prepararCanica(estado);
    else if (tipo === 'carta') prepararCartas(estado);
  }

  // --- Ciclo ---

  // Termina la secuencia en marcha: quita las sueltas, devuelve lo oculto,
  // coloca la escena con la vista de después y resuelve.
  function terminar() {
    if (!curso) return;
    const c = curso;
    curso = null;
    try {
      for (const m of c.sueltas) cartas.devolver(m);
      for (const m of c.ocultas) m.visible = true;
      canicas.colocar(c.despues);
      cartas.colocar(c.despues);
      moneda.poner(c.despues.ronda.repartidor);
    } catch (error) {
      console.error('Brandi Bear: falló el final de la animación', error);
    } finally {
      c.resolver();
    }
  }

  const oculta = () => typeof document !== 'undefined' && document.hidden;

  function avanzar(dt) {
    if (!curso) return;
    if (oculta()) {
      terminar();
      return;
    }
    const velocidad = api.velocidad > 0 ? api.velocidad : 1;
    curso.t += dt * 1000 * velocidad;
    if (!(curso.t < curso.total)) { // también termina si algo es NaN
      terminar();
      return;
    }
    try {
      for (const estado of curso.pasos) {
        const { paso } = estado;
        if (estado.acabado || paso.inicio > curso.t) continue;
        if (!estado.iniciado) {
          estado.iniciado = true;
          preparar(estado);
        }
        const u = paso.duracion > 0 ? Math.min(1, (curso.t - paso.inicio) / paso.duracion) : 1;
        aplicar(estado, u);
        if (u >= 1) estado.acabado = true;
      }
    } catch (error) {
      console.error('Brandi Bear: falló un paso de la animación', error);
      terminar();
    }
  }

  function reproducir(eventos, vistaAntes, vistaDespues, { previa = false } = {}) {
    terminar(); // si quedaba una en marcha, salta a su final
    return new Promise((resolver) => {
      let pasos = [];
      try {
        const lista = previa ? eventos.filter((e) => !EVENTOS_CANICA.has(e.tipo)) : eventos;
        pasos = planificar(lista, vistaAntes, ritmo);
        // Las cartas parten de la vista de antes (lugarDescarte, lugarTiradas...).
        cartas.colocar(vistaAntes);
      } catch (error) {
        console.error('Brandi Bear: no se pudo planificar la animación', eventos, error);
        pasos = [];
      }
      const total = pasos.reduce((m, p) => Math.max(m, p.inicio + p.duracion), 0);
      curso = {
        pasos: pasos.map((paso) => ({ paso, iniciado: false, acabado: false })),
        total,
        t: 0,
        antes: vistaAntes,
        despues: vistaDespues,
        resolver,
        sueltas: [],
        ocultas: [],
      };
      if (!Number.isFinite(total) || total <= 0 || oculta()) terminar();
    });
  }

  function colocar(vista) {
    terminar();
    canicas.colocar(vista);
    cartas.colocar(vista);
    moneda.poner(vista.ronda.repartidor);
  }

  const api = { velocidad: 1, reproducir, colocar };
  alFotograma((dt) => avanzar(dt));
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) terminar();
    });
  }
  return api;
}
