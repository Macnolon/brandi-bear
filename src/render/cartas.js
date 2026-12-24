// Cartas sobre la foto: tu abanico (hijo de la cámara), las manos ajenas boca
// abajo en la mesa, y el mazo, el descarte y las tiradas dentro del hueco
// central. Sin luces: imagen de la carta por el tono que da la foto en ese sitio.
//
// Cada carta es una malla fina con tres grupos: cara (+z local), dorso (−z) y
// canto. Su eje +y local es la parte de arriba de la carta. `texturas` es un
// Map de nombre de archivo (caras.js) a textura.
//
// Lugares (`lugarMano`, `lugarMazo`, `lugarDescarte`, `lugarTiradas`): `{posicion: Vector3,
// rotacion: Quaternion}` en coordenadas del mundo, también para tu abanico
// (se convierte con la cámara en el momento de la llamada).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { archivoDe, DORSO } from './caras.js';
import { lugaresAbanico } from './abanico.js';
import { foto } from './foto-datos.js';

const EJE_X = new THREE.Vector3(1, 0, 0);
const EJE_Y = new THREE.Vector3(0, 1, 0);
const EJE_Z = new THREE.Vector3(0, 0, 1);

function formaCarta(w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w / 2, h / 2 - r);
  s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2);
  s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w / 2, -h / 2 + r);
  s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}

// Cara, dorso y canto en una sola geometría con grupos 0, 1 y 2. Grosor 1 si
// `grosor` falta (las pilas escalan z). UV del canto: u a lo largo del
// contorno, v de abajo (0, dorso) a arriba (1, cara).
function geometriaCarta(aj, grosor) {
  const { ancho: w, alto: h, radio: r, segmentosEsquina: n } = aj;
  const g = grosor;
  const forma = formaCarta(w, h, r);
  const uvCara = (geom, espejo) => {
    const p = geom.attributes.position, uv = geom.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, espejo ? 0.5 - p.getX(i) / w : 0.5 + p.getX(i) / w, 0.5 + p.getY(i) / h);
    }
    return geom;
  };
  const cara = new THREE.ShapeGeometry(forma, n);
  cara.translate(0, 0, g / 2);
  uvCara(cara, false);
  const dorso = new THREE.ShapeGeometry(forma, n);
  dorso.rotateY(Math.PI);
  dorso.translate(0, 0, -g / 2);
  uvCara(dorso, true);

  let pts = forma.extractPoints(n).shape;
  if (pts[0].distanceTo(pts.at(-1)) < 1e-9) pts = pts.slice(0, -1);
  if (THREE.ShapeUtils.isClockWise(pts)) pts = pts.reverse();
  const largo = pts.reduce((s, p, i) => s + p.distanceTo(pts[(i + 1) % pts.length]), 0);
  const pos = [], nor = [], uv = [], idx = [];
  let recorrido = 0;
  // Vértices duplicados en el cierre para que el UV no salte.
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
    if (i > 0) recorrido += p.distanceTo(pts[i - 1]);
    for (const z of [g / 2, -g / 2]) {
      pos.push(p.x, p.y, z);
      nor.push(dy / l, -dx / l, 0);
      uv.push(recorrido / largo, z > 0 ? 1 : 0);
    }
    if (i < pts.length) {
      const k = 2 * i; // k = arriba, k+1 = abajo; siguiente k+2, k+3
      idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  const canto = new THREE.BufferGeometry();
  canto.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  canto.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  canto.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  canto.setIndex(idx);
  return mergeGeometries([cara, dorso, canto], true);
}

// Rayas del canto de una pila: papel con una línea fina por carta.
function lienzoRayas(aj) {
  const porCarta = 8;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = porCarta * aj.pila.cartasPorTextura;
  const ctx = c.getContext('2d');
  ctx.fillStyle = aj.pila.canto;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = aj.pila.raya;
  for (let i = 0; i < aj.pila.cartasPorTextura; i++) ctx.fillRect(0, i * porCarta, c.width, 1.5);
  return c;
}

// Giro fijo en (−1, 1) para la carta k del descarte (siempre el mismo en esa posición).
const giroFijo = (k) => ((Math.sin(k * 91.17 + 3.7) * 43758.5453) % 1);

// Rectángulo difuminado para las sombras: `borde` = parte del lado que se desvanece.
function lienzoSombra(ancho, alto, margen) {
  const c = document.createElement('canvas');
  const k = 128 / (ancho + 2 * margen);
  c.width = 128;
  c.height = Math.round(k * (alto + 2 * margen));
  const ctx = c.getContext('2d');
  const capas = 24;
  for (let i = 0; i < capas; i++) {
    const m = (2 * margen * k * i) / capas;
    ctx.fillStyle = `rgba(0,0,0,${1.6 / capas})`;
    ctx.beginPath();
    ctx.roundRect(m, m, c.width - 2 * m, c.height - 2 * m, Math.max(1, margen * k * 1.2 - m / 2));
    ctx.fill();
  }
  return c;
}

export function crearCartas(geo, camera, texturas, ajustes) {
  const aj = ajustes.cartas;
  const ab = aj.abanico;
  const altura = ajustes.tablero.mesa;

  const geoCarta = geometriaCarta(aj, aj.grosor);
  const geoPila = geometriaCarta(aj, 1);

  // Materiales.
  const tono = ([rojo, verde, azul], k = 1) => new THREE.Color().setRGB(rojo * k, verde * k, azul * k, THREE.SRGBColorSpace);
  const material = (opciones) => new THREE.MeshBasicMaterial({ toneMapped: false, ...opciones });
  const cantos = tono(aj.tonos.centro).multiply(new THREE.Color(aj.canto));
  const matCanto = material({ color: cantos });
  const matOculta = material({ color: cantos }); // cara de una carta que no se conoce
  const dorsos = Object.fromEntries([1, 2, 3, 'centro'].map((k) => [k, material({ map: texturas.get(DORSO), color: tono(aj.tonos[k]) })]));
  const matDorso = dorsos.centro;
  // El abanico va sin prueba de profundidad y en la pasada transparente: se
  // pinta encima de todo, de izquierda a derecha, con sus sombras en medio.
  const encima = { depthTest: false, transparent: true };
  const matDorsoAbanico = material({ map: texturas.get(DORSO), color: tono(aj.tonos.mano), ...encima });
  const matCantoAbanico = material({ color: tono(aj.tonos.mano).multiply(new THREE.Color(aj.canto)), ...encima });
  const texRayas = new THREE.CanvasTexture(lienzoRayas(aj));
  texRayas.colorSpace = THREE.SRGBColorSpace;
  texRayas.wrapS = texRayas.wrapT = THREE.RepeatWrapping;
  const cantoPila = () => material({ map: texRayas.clone(), color: tono(aj.tonos.centro) });

  const caras = new Map(); // id → material de la cara
  const materialCara = (carta) => {
    let m = caras.get(carta.id);
    if (!m) {
      m = material({ map: texturas.get(archivoDe(carta)) });
      m.name = `cara-${carta.id}`;
      caras.set(carta.id, m);
    }
    return m;
  };

  // Sombras: un plano difuminado debajo de cada carta, hijo de su malla.
  const so = aj.sombra;
  const geoSombra = new THREE.PlaneGeometry(aj.ancho + 2 * so.margen, aj.alto + 2 * so.margen);
  const texSombra = new THREE.CanvasTexture(lienzoSombra(aj.ancho, aj.alto, so.margen));
  const matSombra = material({ map: texSombra, transparent: true, opacity: so.opacidad, depthWrite: false, side: THREE.DoubleSide });
  const matSombraAbanico = matSombra.clone();
  matSombraAbanico.depthTest = false;
  const vector = new THREE.Vector3();
  const inversa = new THREE.Quaternion();
  const nuevaSombra = (mat) => {
    const s = new THREE.Mesh(geoSombra, mat);
    s.name = 'sombra';
    s.raycast = () => {};
    return s;
  };
  // Coloca la sombra de una malla ya puesta en la mesa: un poco por debajo de
  // ella y corrida hacia la derecha y hacia ti. `baja` = distancia hacia abajo.
  function sombrear(m, baja) {
    const s = m.userData.sombra ??= nuevaSombra(matSombra);
    if (s.parent !== m) m.add(s);
    s.material = matSombra;
    s.renderOrder = 0;
    vector.set(so.x, -baja, so.z).applyQuaternion(inversa.copy(m.quaternion).invert());
    s.position.copy(vector).divide(m.scale);
  }

  const grupo = new THREE.Group();
  grupo.name = 'cartas';

  // Mallas con nombre (tu mano y la última del descarte), reutilizadas por id.
  const mallas = new Map();
  const mallaDe = (carta) => {
    let m = mallas.get(carta.id);
    if (!m) {
      m = new THREE.Mesh(geoCarta, [materialCara(carta), matDorso, matCanto]);
      m.name = `carta-${carta.id}`;
      mallas.set(carta.id, m);
    }
    return m;
  };

  // Manos ajenas: mallas boca abajo sin identidad, por asiento.
  const ajenas = { 1: [], 2: [], 3: [] };
  const mallaAjena = (asiento, i) => {
    const lista = ajenas[asiento];
    while (lista.length <= i) {
      const m = new THREE.Mesh(geoCarta, [matOculta, dorsos[asiento], matCanto]);
      m.name = `mano-${asiento}-${lista.length}`;
      lista.push(m);
    }
    return lista[i];
  };

  // Pilas: el mazo boca abajo y lo que hay bajo la última carta del descarte.
  const pila = (nombre, cara) => {
    const m = new THREE.Mesh(geoPila, [cara, matDorso, cantoPila()]);
    m.name = nombre;
    return m;
  };
  const mazo = pila('mazo', matOculta);
  const pilaDescarte = pila('descarte-pila', matOculta);
  const pilaTiradas = pila('tiradas', matOculta);

  // Orientaciones básicas.
  const bocaAbajo = (giro) => new THREE.Quaternion().setFromAxisAngle(EJE_Y, giro)
    .multiply(new THREE.Quaternion().setFromAxisAngle(EJE_X, Math.PI / 2));
  const bocaArriba = (giro) => new THREE.Quaternion().setFromAxisAngle(EJE_Y, giro)
    .multiply(new THREE.Quaternion().setFromAxisAngle(EJE_X, -Math.PI / 2));

  // Estado de la última colocación.
  let mano = [];        // tu mano (objetos carta)
  let nMazo = 0;
  let nDescarte = 0;
  let nTiradas = 0;
  let levantada = null;
  let jugables = null;  // null = ninguna atenuada

  // Lugar en el abanico, en coordenadas de la cámara.
  function lugarAbanico(i, n) {
    const l = lugaresAbanico(n, aj, foto)[i] ?? lugaresAbanico(i + 1, aj, foto)[i];
    return {
      posicion: new THREE.Vector3(l.x, l.y, l.z),
      rotacion: new THREE.Quaternion().setFromAxisAngle(EJE_Z, l.giro),
    };
  }

  function lugarMano(asiento, i, n) {
    if (asiento === 0) {
      const l = lugarAbanico(i, n);
      camera.updateMatrixWorld();
      l.posicion.applyMatrix4(camera.matrixWorld);
      l.rotacion.premultiply(camera.getWorldQuaternion(new THREE.Quaternion()));
      return l;
    }
    const m = aj.manos[asiento];
    const d = Math.atan2(-m.x, m.z); // giro con el que la carta apunta al centro
    const t = d + (i - (n - 1) / 2) * m.paso;
    const posicion = new THREE.Vector3(
      m.x + m.radio * (Math.sin(t) - Math.sin(d)),
      altura + aj.capa * (i + 0.5),
      m.z - m.radio * (Math.cos(t) - Math.cos(d)),
    );
    return { posicion, rotacion: bocaAbajo(Math.PI - t) };
  }

  // De dónde sale volando una carta: la de tu mano, desde donde se veía (subida).
  function lugarDespegue(asiento, i, n) {
    const l = lugarMano(asiento, i, n);
    if (asiento === 0) l.posicion.add(EJE_Y.clone().applyQuaternion(l.rotacion).multiplyScalar(ab.jugable));
    return l;
  }

  const altoMazo = (n) => n * aj.pila.grosorCarta;

  function lugarMazo() {
    return {
      posicion: new THREE.Vector3(geo.mazo.x, altura + Math.max(altoMazo(nMazo), aj.grosor) - aj.grosor / 2, geo.mazo.z),
      rotacion: bocaAbajo(aj.pila.giro),
    };
  }

  // Carta k del descarte (0 = la de abajo): encima de las k anteriores, con el
  // giro fijo de su posición.
  const lugarEnDescarte = (k) => ({
    posicion: new THREE.Vector3(geo.descarte.x, altura + altoMazo(k) + aj.grosor / 2, geo.descarte.z),
    rotacion: bocaArriba(giroFijo(k) * aj.descarte.giro),
  });
  // Donde cae la próxima carta jugada.
  const lugarDescarte = () => lugarEnDescarte(nDescarte);

  // Tiradas: boca abajo en la mesa del hueco central.
  const ti = aj.tiradas;
  // Encima de la pila de tiradas (donde cae la próxima carta tirada).
  const lugarTiradas = () => ({
    posicion: new THREE.Vector3(ti.x, altura + altoMazo(nTiradas) + aj.grosor / 2, ti.z),
    rotacion: bocaAbajo(ti.giro),
  });

  // Coloca tu abanico con la carta levantada y las jugables subidas o atenuadas.
  function aplicarAbanico() {
    const arriba = new THREE.Vector3();
    mano.forEach((carta, i) => {
      const m = mallas.get(carta.id);
      const l = lugarAbanico(i, mano.length);
      const jugable = !jugables || jugables.has(carta.id);
      const señalada = carta.id === levantada;
      const subida = señalada ? ab.levantar : jugables && jugable ? ab.jugable : 0;
      arriba.copy(EJE_Y).applyQuaternion(l.rotacion).multiplyScalar(subida);
      m.position.copy(l.posicion).add(arriba);
      m.quaternion.copy(l.rotacion);
      m.material[0].color.copy(tono(señalada ? aj.tonos.señalada : aj.tonos.mano, jugable ? 1 : aj.atenuado));
    });
  }

  function colocar(vista) {
    const usadas = new Set();

    // Tu abanico, colgado de la cámara.
    mano = Array.isArray(vista.manos[0]) ? vista.manos[0] : [];
    mano.forEach((carta, i) => {
      const m = mallaDe(carta);
      if (m.parent !== camera) camera.add(m);
      m.material = [materialCara(carta), matDorsoAbanico, matCantoAbanico];
      Object.assign(m.material[0], encima);
      m.renderOrder = ab.ordenRender + i;
      const s = m.userData.sombra ??= nuevaSombra(matSombraAbanico);
      if (s.parent !== m) m.add(s);
      s.material = matSombraAbanico;
      s.renderOrder = m.renderOrder - 0.5;
      s.position.set(-so.x / 2, -so.z / 2, 0);
      m.userData.objetivo = { tipo: 'carta', id: carta.id };
      usadas.add(carta.id);
    });
    aplicarAbanico();

    // Descarte: la última carta boca arriba sobre la pila del resto.
    nDescarte = vista.descarte.length;
    const ultima = vista.descarte.at(-1);
    if (ultima) {
      const m = mallaDe(ultima);
      if (m.parent !== grupo) grupo.add(m);
      m.material = [materialCara(ultima), matDorso, matCanto];
      Object.assign(m.material[0], { depthTest: true, transparent: false });
      m.material[0].color.copy(tono(aj.tonos.centro));
      m.renderOrder = 0;
      delete m.userData.objetivo;
      const l = lugarEnDescarte(nDescarte - 1);
      m.position.copy(l.posicion);
      m.quaternion.copy(l.rotacion);
      sombrear(m, nDescarte > 1 ? aj.grosor * 0.7 : l.posicion.y - altura);
      usadas.add(ultima.id);
    }
    for (const [id, m] of mallas) if (!usadas.has(id) && m.parent) m.removeFromParent();

    const bajoUltima = Math.max(0, nDescarte - 1);
    if (bajoUltima > 0) {
      pilaDescarte.scale.set(1, 1, altoMazo(bajoUltima));
      pilaDescarte.position.set(geo.descarte.x, altura + altoMazo(bajoUltima) / 2, geo.descarte.z);
      pilaDescarte.quaternion.copy(bocaArriba(giroFijo(0) * aj.descarte.giro));
      pilaDescarte.material[2].map.repeat.set(1, bajoUltima / aj.pila.cartasPorTextura);
      sombrear(pilaDescarte, altoMazo(bajoUltima) / 2);
      if (!pilaDescarte.parent) grupo.add(pilaDescarte);
    } else pilaDescarte.removeFromParent();

    // Tiradas boca abajo (la vista solo da cuántas hay).
    nTiradas = Array.isArray(vista.tiradas) ? vista.tiradas.length : (vista.tiradas ?? 0);
    if (nTiradas > 0) {
      pilaTiradas.scale.set(1, 1, altoMazo(nTiradas));
      pilaTiradas.position.set(ti.x, altura + altoMazo(nTiradas) / 2, ti.z);
      pilaTiradas.quaternion.copy(bocaAbajo(ti.giro));
      pilaTiradas.material[2].map.repeat.set(1, nTiradas / aj.pila.cartasPorTextura);
      sombrear(pilaTiradas, altoMazo(nTiradas) / 2);
      if (!pilaTiradas.parent) grupo.add(pilaTiradas);
    } else pilaTiradas.removeFromParent();

    // Mazo boca abajo, con el grosor de las cartas que quedan.
    nMazo = vista.mazo;
    if (nMazo > 0) {
      mazo.scale.set(1, 1, altoMazo(nMazo));
      mazo.position.set(geo.mazo.x, altura + altoMazo(nMazo) / 2, geo.mazo.z);
      mazo.quaternion.copy(bocaAbajo(aj.pila.giro));
      mazo.material[2].map.repeat.set(1, nMazo / aj.pila.cartasPorTextura);
      sombrear(mazo, altoMazo(nMazo) / 2);
      if (!mazo.parent) grupo.add(mazo);
    } else mazo.removeFromParent();

    // Manos ajenas boca abajo, tantas como dice la vista.
    for (const asiento of [1, 2, 3]) {
      const v = vista.manos[asiento];
      const n = Array.isArray(v) ? v.length : (v ?? 0);
      ajenas[asiento].forEach((m, i) => { if (i >= n) m.removeFromParent(); });
      for (let i = 0; i < n; i++) {
        const m = mallaAjena(asiento, i);
        const l = lugarMano(asiento, i, n);
        m.position.copy(l.posicion);
        m.quaternion.copy(l.rotacion);
        sombrear(m, aj.capa / 2);
        if (m.parent !== grupo) grupo.add(m);
      }
    }
  }

  return {
    grupo,
    colocar,
    malla: (id) => (mallas.get(id)?.parent ? mallas.get(id) : undefined),
    // Malla boca abajo del hueco i de una mano ajena, si está puesta.
    mallaAjena: (asiento, i) => (ajenas[asiento]?.[i]?.parent ? ajenas[asiento][i] : undefined),
    lugarMano,
    lugarDespegue,
    lugarDescarte,
    lugarMazo,
    lugarTiradas,
    // Carta suelta para las animaciones (render/animador.js): una malla propia
    // en el grupo, fuera de `colocar`, con la cara de `carta` o en blanco si no
    // se conoce. Con `hueco` (su sitio en tu abanico) se pinta como las de tu
    // mano, entre sus vecinas; si no, quedaría detrás de todas. Se quita con
    // `devolver`.
    suelta(carta = null, hueco = null) {
      const enMano = hueco !== null;
      let cara = matOculta;
      if (carta) {
        cara = materialCara(carta).clone(); // la del abanico va sin prueba de profundidad
        Object.assign(cara, enMano ? encima : { depthTest: true, transparent: false });
        cara.color.copy(tono(enMano ? aj.tonos.mano : aj.tonos.centro));
      }
      const m = new THREE.Mesh(geoCarta, enMano ? [cara, matDorsoAbanico, matCantoAbanico] : [cara, matDorso, matCanto]);
      if (enMano) m.renderOrder = ab.ordenRender + hueco;
      m.name = carta ? `suelta-${carta.id}` : 'suelta';
      m.userData.caraPropia = Boolean(carta);
      grupo.add(m);
      return m;
    },
    devolver(m) {
      m.removeFromParent();
      if (m.userData.caraPropia) m.material[0].dispose();
    },
    // Levanta una carta de tu abanico (o ninguna con null).
    levantar(id) {
      levantada = id;
      aplicarAbanico();
    },
    // Sube las cartas jugables y atenúa las demás; null las deja todas normales.
    atenuar(ids) {
      jugables = ids ? new Set(ids) : null;
      aplicarAbanico();
    },
  };
}
