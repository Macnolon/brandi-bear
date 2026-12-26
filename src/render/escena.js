// Escena: la foto de fondo y la cámara con su perspectiva exacta. Nada de luces
// ni de reglas. El fondo y las piezas comparten encuadre (encuadre.js), así que
// no se separan con ningún tamaño de ventana.
import * as THREE from 'three';
import { encuadrar } from './encuadre.js';
import { foto } from './foto-datos.js';
import { vistaAlta } from './foto-datos-alta.js';

// La perspectiva de la foto no es la de una cámara perfecta: su matriz lleva
// una ligera deformación, que la cámara de Three.js quita en cada fotograma.
class CamaraFoto extends THREE.PerspectiveCamera {
  updateMatrixWorld(force) {
    super.updateMatrixWorld(force);
    this.matrixWorldInverse.copy(this.matrixWorld).invert();
  }

  updateWorldMatrix(padres, hijos, force) {
    super.updateWorldMatrix(padres, hijos, force);
    this.matrixWorldInverse.copy(this.matrixWorld).invert();
  }
}

function crearCamara({ cerca, lejos }) {
  const fov = 2 * THREE.MathUtils.radToDeg(Math.atan(foto.alto / 2 / foto.focal));
  const camera = new CamaraFoto(fov, foto.ancho / foto.alto, cerca, lejos);
  camera.matrixAutoUpdate = false;
  camera.matrix.set(...vistaAlta).invert();
  // Posición y giro (casi exactos) para lo que mira hacia la cámara.
  camera.matrix.decompose(camera.position, camera.quaternion, new THREE.Vector3());
  camera.updateMatrixWorld(true);
  return camera;
}

export function crearEscena(canvas, texturaFondo, ajustes) {
  const { render, ritmo, camara, encuadre } = ajustes;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(render.fondo);

  const scene = new THREE.Scene();
  const camera = crearCamara(camara);
  scene.add(camera); // tu abanico de cartas cuelga de la cámara (render/cartas.js)

  // La foto, en un plano al fondo que llena justo su encuadre.
  const k = camara.fondo / foto.focal; // unidades por píxel de la foto a esa distancia
  const desfase = foto.centro.y - foto.alto / 2; // el centro óptico no está en medio
  const fondo = new THREE.Mesh(
    new THREE.PlaneGeometry(foto.ancho * k, foto.alto * k),
    new THREE.MeshBasicMaterial({ map: texturaFondo, depthWrite: false, toneMapped: false }),
  );
  fondo.name = 'fondo';
  fondo.position.set((foto.ancho / 2 - foto.centro.x) * k, desfase * k, -camara.fondo);
  fondo.renderOrder = -1;
  fondo.raycast = () => {};
  camera.add(fondo);

  function ajustar() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, render.pixelRatioMax));
    renderer.setSize(w, h, false);
    const { escala, x, y } = encuadrar(w, h, foto, encuadre.segura);
    camera.setViewOffset(foto.ancho * escala, foto.alto * escala, -x, -y - desfase * escala, w, h);
  }
  addEventListener('resize', ajustar);
  ajustar();

  const fns = [];
  const fallados = new Set();
  let previo = performance.now() / 1000, t = 0;
  renderer.setAnimationLoop(() => {
    const ahora = performance.now() / 1000;
    const dt = Math.min(ahora - previo, ritmo.pasoMaximo);
    previo = ahora;
    t += dt;
    for (const fn of fns) {
      try {
        fn(dt, t);
      } catch (error) {
        // Un fallo en un callback no puede impedir que corran los demás
        // (el animador, p. ej.). Se apunta una sola vez por callback.
        if (!fallados.has(fn)) {
          fallados.add(fn);
          console.error('Brandi Bear: falló un callback de fotograma (no se repetirá este aviso)', error);
        }
      }
    }
    renderer.render(scene, camera);
  });

  return {
    renderer,
    scene,
    camera,
    fondo,
    alFotograma: (fn) => fns.push(fn),
    // La misma mesa desde otro sitio: otra foto, la misma cámara.
    ponerFondo(textura) { fondo.material.map = textura; },
  };
}
