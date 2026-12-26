// Interacción con el ratón sobre la escena: qué hay bajo el puntero, qué
// se pulsa y cómo se resalta lo pulsable. No sabe nada de reglas: recibe la
// selección (src/ui/seleccion.js, o la sintética del intercambio) y devuelve
// objetivos tal cual los llevan las mallas en `userData.objetivo`.
//
// - Raycasting sobre `objetos()` (canicas, huecos del tablero y la cámara,
//   de la que cuelga tu abanico). De todo lo que cruza el rayo se queda con
//   lo primero que sea pulsable ahora; así un clic en una canica rival que
//   ocupa un hueco de destino cuenta como el hueco. Si el rayo no da en nada
//   pulsable, vale la canica o el hueco pulsable más cercano en pantalla a
//   menos de `holguraPx`.
// - Un clic en vacío (o en algo no pulsable), el botón derecho o Escape
//   envían `{tipo:'atras'}`.
// - Resaltado: anillo blanco sobre el tablero en cada hueco pulsable y borde
//   blanco con resplandor (plano de cara a la cámara) tras cada canica pulsable;
//   bajo el ratón, más claro. La canica elegida lleva un resplandor blanco.
//   Las cartas no jugables se atenúan y la pulsable bajo el ratón se levanta.
// - Dos geometrías, tres texturas y siete materiales para todas las aureolas
//   (grupos de mallas que se reutilizan); en cada fotograma solo se copian
//   posiciones. El movimiento del ratón se procesa una vez por fotograma.
import * as THREE from 'three';
import { destinoUnico } from '../ui/guia.js';

// Texturas de las aureolas: degradados radiales en blanco (el color lo pone
// el material).
function texturaRadial(paradas) {
  const n = 256;
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = n;
  const ctx = lienzo.getContext('2d');
  const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [u, a, gris = 255] of paradas) g.addColorStop(u, `rgba(${gris},${gris},${gris},${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(lienzo);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Huecos: borde nítido alrededor de la boca, un velo claro dentro y un filo
// oscuro por fuera (tercer valor = gris) para que destaque sobre la madera clara.
const PARADAS_ANILLO = [[0, 0.28], [0.46, 0.2], [0.5, 1], [0.66, 1], [0.69, 0.6, 0], [0.8, 0.25, 0], [1, 0, 0]];
// Canicas: un resplandor ancho del color de su estado y, encima, un borde
// blanco nítido con filo oscuro. Van en dos capas para que el resplandor de una
// no tape el borde de la vecina. La canica tapa el centro (hasta ~0,43).
const PARADAS_BRILLO = [[0, 1], [0.54, 1], [0.68, 0.6], [0.82, 0.22], [1, 0]];
const PARADAS_BORDE = [[0, 1], [0.51, 1], [0.535, 0.7, 40], [0.58, 0, 40], [1, 0, 40]];

// Clave de un objetivo, para comparar lo que hay bajo el ratón con lo pulsable.
export function claveObjetivo(o) {
  if (!o) return null;
  switch (o.tipo) {
    case 'carta': return `carta|${o.id}`;
    case 'canica': return `canica|${o.id}`;
    case 'hueco': return `hueco|${o.zona}|${o.pos}|${o.zona === 'meta' ? o.color : ''}`;
    default: return null;
  }
}

export function crearInteraccion({
  camera,
  canvas,
  objetos,
  scene,
  alFotograma,
  canicas,
  cartas,
  huecos,
  ajustes,
}) {
  const aj = ajustes.resaltado;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const raycaster = new THREE.Raycaster();
  const puntero = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const cortes = [];

  // --- Aureolas ---
  // Dos estilos: 'anillo' (plano sobre el tablero, para huecos) y 'brillo'
  // (plano de cara a la cámara detrás de la canica). Cada uno con su textura, sus tres
  // materiales (normal, bajo el ratón, elegida) y su grupo de mallas libres.
  const grupo = new THREE.Group();
  grupo.name = 'resaltados';
  scene.add(grupo);
  const comun = { transparent: true, depthWrite: false, toneMapped: false };
  const tresMateriales = (Clase, map, color = aj.color) => ({
    normal: new Clase({ ...comun, map, color, opacity: aj.opacidad }),
    encima: new Clase({ ...comun, map, color: aj.colorEncima, opacity: aj.opacidadEncima }),
    elegida: new Clase({ ...comun, map, color: aj.colorElegida, opacity: aj.opacidadElegida }),
  });
  const geoAnillo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const geoBrillo = new THREE.PlaneGeometry(1, 1);
  const matBorde = new THREE.MeshBasicMaterial({ ...comun, map: texturaRadial(PARADAS_BORDE) });
  const estilos = {
    anillo: {
      mats: tresMateriales(THREE.MeshBasicMaterial, texturaRadial(PARADAS_ANILLO), aj.colorHueco),
      crear: (mat) => new THREE.Mesh(geoAnillo, mat),
      libres: [],
    },
    brillo: {
      mats: tresMateriales(THREE.MeshBasicMaterial, texturaRadial(PARADAS_BRILLO)),
      crear: (mat) => {
        const m = new THREE.Mesh(geoBrillo, mat);
        m.userData.miraCamara = true;
        const borde = new THREE.Mesh(geoBrillo, matBorde);
        borde.renderOrder = 2.5;
        borde.raycast = () => {};
        m.add(borde);
        return m;
      },
      libres: [],
    },
  };
  const nuevaAureola = (estilo) => {
    const m = estilo.crear(estilo.mats.normal);
    m.name = 'aureola';
    m.renderOrder = 2;
    m.visible = false;
    m.raycast = () => {};
    m.userData.estilo = estilo;
    grupo.add(m);
    return m;
  };
  for (const estilo of Object.values(estilos)) {
    for (let i = 0; i < aj.aureolas / 2; i++) estilo.libres.push(nuevaAureola(estilo));
  }
  const tomarAureola = (estilo, tipoMaterial, tamaño) => {
    const m = estilo.libres.pop() ?? nuevaAureola(estilo);
    m.material = estilo.mats[tipoMaterial];
    m.scale.setScalar(tamaño);
    return m;
  };
  const devolverAureola = (m) => {
    m.visible = false;
    m.userData.estilo.libres.push(m);
  };
  const ponerMaterial = (m, tipoMaterial) => {
    m.material = m.userData.estilo.mats[tipoMaterial];
  };

  // Huecos del tablero por clave.
  const porClave = new Map(huecos.map((h) => [claveObjetivo(h.userData.objetivo), h]));

  // --- Estado ---
  let sel = null;
  // Pulsables ahora: clave → {objetivo, objeto, aureola}.
  const pulsables = new Map();
  let elegida = null; // {objeto, aureola}
  let encima = null;  // clave bajo el ratón (solo si es pulsable)
  let movido = false;
  let dentro = false;
  let activa = true;
  let alPulsarFn = () => {};

  function soltarTodo() {
    for (const p of pulsables.values()) {
      if (p.aureola) devolverAureola(p.aureola);
    }
    pulsables.clear();
    if (elegida) {
      devolverAureola(elegida.aureola);
      elegida = null;
    }
    encima = null;
    canvas.style.cursor = '';
  }

  function anotarCanica(id, objetivo) {
    const objeto = canicas.malla(id);
    if (!objeto) return;
    const aureola = tomarAureola(estilos.brillo, 'normal', aj.tamañoCanica);
    pulsables.set(claveObjetivo(objetivo), { objetivo, objeto, aureola });
  }

  function anotarHueco(h) {
    const objetivo = { tipo: 'hueco', zona: h.zona, pos: h.pos, ...(h.zona === 'meta' ? { color: h.color } : {}) };
    const clave = claveObjetivo(objetivo);
    const objeto = porClave.get(clave);
    if (!objeto || pulsables.has(clave)) return;
    const aureola = tomarAureola(estilos.anillo, 'normal', aj.tamaño);
    pulsables.set(clave, { objetivo: objeto.userData.objetivo, objeto, aureola });
  }

  function resaltar(nueva) {
    soltarTodo();
    sel = nueva && nueva.paso !== 'completa' ? nueva : null;
    if (!sel) {
      cartas.atenuar(null);
      cartas.levantar(null);
      return;
    }
    const r = sel.resaltar;
    // Cartas: al elegir carta (o en el intercambio), las jugables suben y las
    // demás se atenúan; con la carta ya elegida, solo queda ella arriba.
    const eligiendoCarta = sel.paso === 'carta' || sel.paso === 'intercambio';
    cartas.atenuar(eligiendoCarta ? r.cartas : [sel.carta]);
    cartas.levantar(null);
    for (const id of r.cartas) pulsables.set(claveObjetivo({ tipo: 'carta', id }), { objetivo: { tipo: 'carta', id }, objeto: null });
    for (const id of r.canicas) anotarCanica(id, { tipo: 'canica', id });
    for (const h of r.huecos) anotarHueco(h);
    // La canica elegida queda marcada (si no es a la vez pulsable).
    if (sel.canica !== null && sel.canica !== undefined && !pulsables.has(claveObjetivo({ tipo: 'canica', id: sel.canica }))) {
      const objeto = canicas.malla(sel.canica);
      if (objeto) {
        const aureola = tomarAureola(estilos.brillo, 'elegida', aj.tamañoElegida);
        elegida = { objeto, aureola };
      }
    }
    colocarAureolas(0);
    movido = true; // recalcula lo que hay bajo el ratón con lo nuevo
  }

  // --- Qué hay bajo el puntero ---

  function ponerPuntero(e) {
    const r = canvas.getBoundingClientRect();
    puntero.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  }

  const objetivoDe = (objeto) => {
    for (let o = objeto; o; o = o.parent) if (o.userData.objetivo) return o.userData.objetivo;
    return null;
  };

  // Clave pulsable bajo el puntero, o null.
  function buscar() {
    if (pulsables.size === 0) return null;
    const directo = claveObjetivo(destinoUnico(sel));
    raycaster.setFromCamera(puntero, camera);
    cortes.length = 0;
    raycaster.intersectObjects(objetos(), true, cortes);
    // El abanico tapa lo que tiene detrás: una carta (pulsable o atenuada)
    // corta la búsqueda, y sin holgura para lo que quede oculto.
    for (const c of cortes) {
      const objetivo = objetivoDe(c.object);
      const clave = claveObjetivo(objetivo);
      if (clave && pulsables.has(clave)) return clave;
      if (directo && objetivo?.tipo === 'canica' && objetivo.id === sel.canica) return directo;
      if (objetivo?.tipo === 'carta') return null;
    }
    // Holgura en pantalla para canicas y huecos (las cartas son grandes).
    const r = canvas.getBoundingClientRect();
    const limite = aj.holguraPx * aj.holguraPx;
    let mejor = null;
    let mejorD = limite;
    for (const [clave, p] of pulsables) {
      if (!p.objeto) continue;
      p.objeto.getWorldPosition(tmp).project(camera);
      const dx = ((tmp.x - puntero.x) / 2) * r.width;
      const dy = ((tmp.y - puntero.y) / 2) * r.height;
      const d = dx * dx + dy * dy;
      if (d < mejorD) {
        mejorD = d;
        mejor = clave;
      }
    }
    return mejor;
  }

  function ponerEncima(clave) {
    if (clave === encima) return;
    const anterior = encima ? pulsables.get(encima) : null;
    if (anterior?.aureola) ponerMaterial(anterior.aureola, 'normal');
    encima = clave;
    const p = clave ? pulsables.get(clave) : null;
    if (p?.aureola) ponerMaterial(p.aureola, 'encima');
    cartas.levantar(p?.objetivo.tipo === 'carta' ? p.objetivo.id : null);
    canvas.style.cursor = p ? 'pointer' : '';
  }

  // Anillos sobre la superficie del tablero; brillos detrás de la canica
  // (alejados de la cámara una canica de radio, para que ella tape el centro).
  const radioCanica = ajustes.canica.radio;
  function colocarAureola(aureola, objeto, y) {
    objeto.getWorldPosition(tmp);
    if (aureola.userData.miraCamara) {
      tmp2.copy(tmp).sub(camera.position).normalize().multiplyScalar(radioCanica);
      aureola.position.copy(tmp).add(tmp2);
      aureola.quaternion.copy(camera.quaternion);
    } else {
      aureola.position.set(tmp.x, y, tmp.z);
    }
    aureola.visible = true;
  }

  function colocarAureolas(t) {
    if (aj.pulso > 0) {
      const w = (Math.PI * 2) / aj.periodoPulso;
      const k = quieto.matches ? 1 : 1 - aj.pulso * 0.5 + Math.sin(t * w) * aj.pulso * 0.5;
      estilos.anillo.mats.normal.opacity = aj.opacidad * k;
    }
    // Las canicas laten de tamaño: el borde crece y encoge, sin apagarse.
    const late = quieto.matches ? 1 : 1 + aj.latidoCanica * (0.5 + 0.5 * Math.sin((t * Math.PI * 2) / aj.periodoPulso));
    for (const [clave, p] of pulsables) if (p.aureola?.userData.miraCamara) p.aureola.scale.setScalar(aj.tamañoCanica * (clave === encima ? 1 + aj.latidoCanica : late));
    const y = aj.elevacion;
    for (const p of pulsables.values()) if (p.aureola) colocarAureola(p.aureola, p.objeto, y);
    if (elegida) colocarAureola(elegida.aureola, elegida.objeto, y);
  }

  alFotograma((_dt, t) => {
    try {
      if (pulsables.size > 0 || elegida) colocarAureolas(t);
      if (movido) {
        movido = false;
        ponerEncima(activa && dentro ? buscar() : null);
      }
    } catch (error) {
      console.error('Brandi Bear: falló el resaltado', error);
    }
  });

  // --- Eventos ---

  function enviar(objetivo) {
    try {
      alPulsarFn(objetivo);
    } catch (error) {
      console.error('Brandi Bear: falló al pulsar', objetivo, error);
    }
  }

  canvas.addEventListener('pointermove', (e) => {
    ponerPuntero(e);
    dentro = true;
    movido = true;
  });
  canvas.addEventListener('pointerleave', () => {
    dentro = false;
    movido = true;
  });
  canvas.addEventListener('click', (e) => {
    if (!activa || e.button !== 0) return;
    ponerPuntero(e);
    const clave = buscar();
    // Copia: el objetivo de la malla no sale de aquí.
    enviar(clave ? { ...pulsables.get(clave).objetivo } : { tipo: 'atras' });
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (activa) enviar({ tipo: 'atras' });
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat && activa) enviar({ tipo: 'atras' });
  });

  return {
    alPulsar(fn) {
      alPulsarFn = typeof fn === 'function' ? fn : () => {};
    },
    resaltar,
    get activa() {
      return activa;
    },
    set activa(valor) {
      activa = Boolean(valor);
      movido = true;
    },
    // Lo resaltado ahora (para depurar): claves pulsables y la de encima.
    estado: () => ({ pulsables: [...pulsables.keys()], encima, elegida: Boolean(elegida) }),
  };
}
