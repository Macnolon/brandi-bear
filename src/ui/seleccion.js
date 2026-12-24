// Selección de jugadas con clics: carta → (valor, con el comodín) → canica →
// destino (→ opción, si el destino no basta). Módulo puro: recibe las
// acciones legales y la vista, y cada pulsación devuelve una selección nueva
// y congelada. No importa Three.js, ni el DOM, ni la red.
//
// El 7 (y el comodín como 7) se arma por tramos: canica → destino, una y otra
// vez, hasta gastar los 7 pasos (`quedan`). `tramos` son los ya elegidos y
// `previa` es `{canicas}` tras aplicarlos a la vista (sin tramos, las canicas
// de la vista). `deshacer` quita el último tramo; `atras` retrocede un paso
// (en el paso canica, quita el último tramo; sin tramos, vuelve a la carta o
// al valor del comodín).

import { resolverTramo } from '../game/movimientos.js';
import { valoresDeCarta } from '../game/jugadas.js';

const VACIO = Object.freeze([]);

// Datos internos de cada selección (objetivos pulsables, selección anterior y,
// en el 7, la selección sin el último tramo). Fuera del objeto público para
// que este quede limpio.
const internos = new WeakMap();

const congelarLista = (lista) => (lista.length === 0 ? VACIO : Object.freeze(lista));

function crearResaltar({ cartas = [], valores = [], canicas = [], huecos = [], opciones = [] } = {}) {
  return Object.freeze({
    cartas: congelarLista(cartas),
    valores: congelarLista(valores),
    canicas: congelarLista(canicas),
    huecos: congelarLista(huecos.map((h) => Object.freeze({ ...h }))),
    opciones: congelarLista(opciones.map((o) => Object.freeze({ ...o }))),
  });
}

// Crea una selección congelada. `entradas` son los objetivos pulsables, cada
// uno con la función que da la selección siguiente: `ir(selActual)`.
// `anterior` es la que da `atras` y `deshacer` la que da `{tipo:'deshacer'}`.
function crearSel(campos, { entradas = [], anterior = null, deshacer = null } = {}) {
  const sel = Object.freeze({
    paso: campos.paso,
    carta: campos.carta ?? null,
    como: campos.como ?? null,
    canica: campos.canica ?? null,
    tramos: campos.tramos ?? VACIO,
    quedan: campos.quedan ?? null,
    resaltar: campos.resaltar ?? crearResaltar(),
    previa: campos.previa ?? null,
    accion: campos.accion ?? null,
  });
  internos.set(sel, { entradas, anterior, deshacer });
  return sel;
}

// ¿El objetivo pulsado es este objetivo pulsable?
function coincide(pulsable, o) {
  if (o === null || typeof o !== 'object' || o.tipo !== pulsable.tipo) return false;
  switch (o.tipo) {
    case 'carta': return o.id === pulsable.id;
    case 'valor': return o.como === pulsable.como;
    case 'canica': return o.id === pulsable.id;
    case 'opcion': return o.indice === pulsable.indice;
    case 'hueco':
      return o.zona === pulsable.zona && o.pos === pulsable.pos
        && (pulsable.zona !== 'meta' || o.color === pulsable.color);
    default: return false;
  }
}

// Acciones distintas de una lista, en orden de primera aparición.
function distintas(acciones) {
  const vistas = new Map();
  for (const a of acciones) {
    const clave = JSON.stringify(a);
    if (!vistas.has(clave)) vistas.set(clave, a);
  }
  return [...vistas.values()];
}

const canicaDe = (canicas, id) => canicas.find((k) => k.id === id);

// Paso 1: las cartas con alguna jugada, en el orden de la mano.
function pasoCarta(ctx) {
  const mano = Array.isArray(ctx.vista.manos?.[ctx.asiento]) ? ctx.vista.manos[ctx.asiento] : [];
  const cartas = mano.filter((c) => ctx.jugables.some((a) => a.carta === c.id));
  const entradas = cartas.map((c) => ({
    objetivo: { tipo: 'carta', id: c.id },
    ir: (sel) => elegirCarta(ctx, c, sel),
  }));
  return crearSel(
    { paso: 'carta', resaltar: crearResaltar({ cartas: cartas.map((c) => c.id) }) },
    { entradas },
  );
}

function elegirCarta(ctx, carta, anterior) {
  const candidatas = ctx.jugables.filter((a) => a.carta === carta.id);
  if (valoresDeCarta(carta).length > 1) return pasoValor(ctx, carta.id, candidatas, anterior);
  return elegirValor(ctx, carta.id, candidatas[0].como, candidatas, anterior);
}

// Con la carta y el valor elegidos: el 7 va por tramos, el resto por canica.
function elegirValor(ctx, carta, como, candidatas, anterior) {
  if (como === 7) return iniciarSiete(ctx, carta, candidatas, anterior);
  return pasoCanica(ctx, carta, como, candidatas, anterior);
}

// Paso 2, solo con el comodín: los valores que tienen alguna jugada.
function pasoValor(ctx, carta, candidatas, anterior) {
  const valores = [...new Set(candidatas.map((a) => a.como))].sort((x, y) => x - y);
  const entradas = valores.map((como) => ({
    objetivo: { tipo: 'valor', como },
    ir: (sel) => elegirValor(ctx, carta, como, candidatas.filter((a) => a.como === como), sel),
  }));
  return crearSel(
    { paso: 'valor', carta, resaltar: crearResaltar({ valores }) },
    { entradas, anterior },
  );
}

// Paso 3: las canicas que mueve alguna acción. Para sacar, cualquier canica
// de la cesta del color de la que nombra la acción.
function pasoCanica(ctx, carta, como, candidatas, anterior) {
  const canicas = ctx.vista.canicas;
  const porCanica = new Map();
  const anotar = (id, a) => {
    if (!porCanica.has(id)) porCanica.set(id, []);
    porCanica.get(id).push(a);
  };
  for (const a of candidatas) {
    const tramo = a.tramos[0];
    if (tramo.tipo === 'sacar') {
      const color = canicaDe(canicas, tramo.canica).color;
      for (const k of canicas) if (k.zona === 'cesta' && k.color === color) anotar(k.id, a);
    } else {
      anotar(tramo.canica, a);
    }
  }
  const ids = [...porCanica.keys()].sort((x, y) => x - y);
  const entradas = ids.map((id) => ({
    objetivo: { tipo: 'canica', id },
    ir: (sel) => pasoDestino(ctx, carta, como, id, porCanica.get(id), sel),
  }));
  return crearSel(
    { paso: 'canica', carta, como, resaltar: crearResaltar({ canicas: ids }) },
    { entradas, anterior },
  );
}

// Objetivo de hueco donde está una canica (en la meta, con su color).
const huecoDe = (k) => (k.zona === 'meta'
  ? { tipo: 'hueco', zona: 'meta', pos: k.pos, color: k.color }
  : { tipo: 'hueco', zona: k.zona, pos: k.pos });

// Objetivo de destino de una acción: el hueco donde acaba la canica movida o,
// con la Jota, la canica con la que se intercambia.
function destinoDe(ctx, accion) {
  const tramo = accion.tramos[0];
  if (tramo.tipo === 'cambiar') return { tipo: 'canica', id: tramo.con };
  const r = resolverTramo(ctx.vista, tramo);
  if (!r) throw new Error('Acción legal que no se resuelve en la vista: ' + JSON.stringify(accion));
  return huecoDe(canicaDe(r.estado.canicas, tramo.canica));
}

// Lista de huecos para `resaltar` a partir de objetivos de hueco.
const sinTipo = ({ tipo: _tipo, ...hueco }) => hueco;

// Paso 4: los destinos de la canica elegida, agrupando las acciones que
// llevan al mismo sitio.
function pasoDestino(ctx, carta, como, canica, candidatas, anterior) {
  const grupos = [];
  for (const a of candidatas) {
    const objetivo = destinoDe(ctx, a);
    const grupo = grupos.find((g) => coincide(g.objetivo, objetivo));
    if (grupo) grupo.acciones.push(a);
    else grupos.push({ objetivo, acciones: [a] });
  }
  const huecos = [];
  const canicas = [];
  for (const { objetivo } of grupos) {
    if (objetivo.tipo === 'canica') canicas.push(objetivo.id);
    else huecos.push(sinTipo(objetivo));
  }
  const campos = { carta, como, canica };
  const entradas = grupos.map((g) => ({
    objetivo: g.objetivo,
    ir: (sel) => {
      const acciones = distintas(g.acciones);
      if (acciones.length === 1) return completa(campos, acciones[0], sel);
      return pasoOpcion(ctx, campos, acciones, sel);
    },
  }));
  return crearSel(
    { paso: 'destino', ...campos, resaltar: crearResaltar({ huecos, canicas }) },
    { entradas, anterior },
  );
}

// Nombre legible de un tramo, para el selector de opciones. `eventos` son los
// de resolverlo (para saber si come).
function etiquetaTramo(tramo, eventos) {
  let base;
  switch (tramo.tipo) {
    case 'sacar': base = 'Sacar'; break;
    case 'cambiar': base = 'Intercambiar'; break;
    case 'retroceder': base = `Retroceder ${tramo.pasos}`; break;
    default: base = tramo.meta ? 'Entrar en meta' : `Avanzar ${tramo.pasos}`;
  }
  return eventos && eventos.some((ev) => ev.tipo === 'come') ? `${base} y comer` : base;
}

// Nombre legible de una acción de un tramo.
function etiqueta(ctx, accion) {
  const tramo = accion.tramos[0];
  return etiquetaTramo(tramo, resolverTramo(ctx.vista, tramo)?.eventos);
}

// Paso 5 (raro): varias acciones distintas con el mismo destino.
function pasoOpcion(ctx, campos, acciones, anterior) {
  const entradas = acciones.map((a, indice) => ({
    objetivo: { tipo: 'opcion', indice },
    ir: (sel) => completa(campos, a, sel),
  }));
  const opciones = acciones.map((a) => ({ etiqueta: etiqueta(ctx, a) }));
  return crearSel(
    { paso: 'opcion', ...campos, resaltar: crearResaltar({ opciones }) },
    { entradas, anterior },
  );
}

function completa(campos, accion, anterior) {
  return crearSel({ paso: 'completa', ...campos, accion }, { anterior });
}

// --- El 7 por tramos ---

// Clave de un tramo del 7. Más barata que JSON.stringify (hay hasta ~30.000
// acciones) y sin confundir tramos que solo difieren en un campo.
const claveTramo = (t) => `${t.tipo}|${t.canica}|${t.pasos}|${t.meta}`;

const congelarPrevia = (canicas) => Object.freeze({ canicas: Object.freeze(canicas.slice()) });

// Al elegir el 7 (o el comodín como 7): paso canica sin tramos. `candidatas`
// son las acciones de esa carta con `como === 7`, todos los órdenes.
function iniciarSiete(ctx, carta, candidatas, anterior) {
  const campos = { carta, como: 7, tramos: VACIO, quedan: 7, previa: congelarPrevia(ctx.vista.canicas) };
  return pasoSieteCanica(campos, candidatas, anterior, null);
}

// Paso canica del 7: las canicas que abren el siguiente tramo de alguna
// acción cuyo prefijo son los tramos ya elegidos (`candidatas`). `previo` es
// el paso canica sin el último tramo (null sin tramos): lo dan `deshacer` y
// `atras`; sin tramos, `atras` da `salida` (la carta o el valor).
function pasoSieteCanica(campos, candidatas, salida, previo) {
  const k = campos.tramos.length;
  // Primero por objeto (el motor comparte los tramos entre las acciones con
  // el mismo prefijo, así que hay pocos), luego por contenido.
  const porObjeto = new Map();
  for (const a of candidatas) {
    const t = a.tramos[k];
    const lista = porObjeto.get(t);
    if (lista) lista.push(a);
    else porObjeto.set(t, [a]);
  }
  const porCanica = new Map(); // canica → Map(claveTramo → {tramo, acciones})
  for (const [t, lista] of porObjeto) {
    let grupos = porCanica.get(t.canica);
    if (!grupos) porCanica.set(t.canica, (grupos = new Map()));
    const clave = claveTramo(t);
    const g = grupos.get(clave);
    if (!g) grupos.set(clave, { tramo: t, acciones: lista });
    else for (const a of lista) g.acciones.push(a);
  }
  const ids = [...porCanica.keys()].sort((x, y) => x - y);
  const entradas = ids.map((id) => ({
    objetivo: { tipo: 'canica', id },
    ir: (sel) => pasoSieteDestino(campos, id, [...porCanica.get(id).values()], sel, previo),
  }));
  return crearSel(
    { paso: 'canica', ...campos, resaltar: crearResaltar({ canicas: ids }) },
    { entradas, anterior: previo ?? salida, deshacer: previo },
  );
}

// Paso destino del 7: dónde acaba la canica con cada tramo posible, aplicado
// a la previa. Los tramos que llevan al mismo hueco piden una opción.
function pasoSieteDestino(campos, canica, grupos, pasoCanicaSel, previo) {
  const estado = { canicas: campos.previa.canicas };
  const destinos = [];
  for (const g of grupos) {
    const r = resolverTramo(estado, g.tramo, { siete: true });
    if (!r) throw new Error('Tramo legal del 7 que no se resuelve en la vista: ' + JSON.stringify(g.tramo));
    const objetivo = huecoDe(canicaDe(r.estado.canicas, canica));
    let d = destinos.find((x) => coincide(x.objetivo, objetivo));
    if (!d) destinos.push((d = { objetivo, opciones: [] }));
    d.opciones.push({ ...g, canicas: r.estado.canicas, eventos: r.eventos });
  }
  const camposDestino = { ...campos, canica };
  const entradas = destinos.map((d) => ({
    objetivo: d.objetivo,
    ir: (sel) => (d.opciones.length === 1
      ? anadirTramo(campos, d.opciones[0], pasoCanicaSel, sel)
      : pasoSieteOpcion(campos, camposDestino, d.opciones, pasoCanicaSel, sel, previo)),
  }));
  return crearSel(
    { paso: 'destino', ...camposDestino, resaltar: crearResaltar({ huecos: destinos.map((d) => sinTipo(d.objetivo)) }) },
    { entradas, anterior: pasoCanicaSel, deshacer: previo },
  );
}

// Paso opción del 7 (no debería darse: tramos distintos de una canica no
// acaban en el mismo hueco).
function pasoSieteOpcion(campos, camposDestino, opciones, pasoCanicaSel, anterior, previo) {
  const entradas = opciones.map((o, indice) => ({
    objetivo: { tipo: 'opcion', indice },
    ir: (sel) => anadirTramo(campos, o, pasoCanicaSel, sel),
  }));
  return crearSel(
    {
      paso: 'opcion',
      ...camposDestino,
      resaltar: crearResaltar({ opciones: opciones.map((o) => ({ etiqueta: etiquetaTramo(o.tramo, o.eventos) })) }),
    },
    { entradas, anterior, deshacer: previo },
  );
}

// Añade un tramo: sigue con el paso canica o, si ya no quedan pasos, completa
// la jugada. `pasoCanicaSel` (sin este tramo) es lo que da `deshacer` después.
function anadirTramo(campos, opcion, pasoCanicaSel, desde) {
  const tramos = Object.freeze([...campos.tramos, opcion.tramo]);
  const quedan = campos.quedan - opcion.tramo.pasos;
  const nuevos = { carta: campos.carta, como: campos.como, tramos, quedan, previa: congelarPrevia(opcion.canicas) };
  if (quedan > 0) return pasoSieteCanica(nuevos, opcion.acciones, null, pasoCanicaSel);
  const accion = opcion.acciones.find((a) => a.tramos.length === tramos.length);
  return crearSel(
    { paso: 'completa', ...nuevos, canica: opcion.tramo.canica, accion },
    { anterior: desde, deshacer: pasoCanicaSel },
  );
}

// Selección inicial a partir de `accionesLegales(estado, asiento)` y la vista
// de ese asiento.
export function crearSeleccion(acciones, vista) {
  const jugables = acciones.filter((a) => a.tipo === 'jugar' && (a.como === 7 || a.tramos.length === 1));
  const asiento = jugables[0]?.asiento ?? null;
  return pasoCarta({ vista, asiento, jugables });
}

// Selección tras pulsar un objetivo. Devuelve la misma si no es pulsable.
export function pulsar(sel, objetivo) {
  const interno = internos.get(sel);
  if (!interno || objetivo === null || typeof objetivo !== 'object') return sel;
  if (objetivo.tipo === 'atras') return interno.anterior ?? sel;
  if (objetivo.tipo === 'deshacer') return interno.deshacer ?? sel;
  const entrada = interno.entradas.find((e) => coincide(e.objetivo, objetivo));
  return entrada ? entrada.ir(sel) : sel;
}

// Objetivos pulsables ahora, en orden estable (sin `deshacer` ni `atras`).
export function objetivosDe(sel) {
  const interno = internos.get(sel);
  return interno ? interno.entradas.map((e) => ({ ...e.objetivo })) : [];
}
