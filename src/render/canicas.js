// Canicas: recortes de las de la foto, siempre de cara a la cámara, y su
// sombra sobre el tablero.
import * as THREE from 'three';
import { posicionDe } from './geometria.js';

function texturaSombra() {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(20,8,0,${(1 - i / 10) ** 1.3})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  return new THREE.CanvasTexture(c);
}

export function crearCanicas(geo, camera, texturas, ajustes) {
  const c = ajustes.canica;
  const so = c.sombra;
  const disco = new THREE.CircleGeometry(c.radio, c.segmentos);
  const discoSombra = new THREE.CircleGeometry(so.radio, c.segmentos).rotateX(-Math.PI / 2);
  const mapaSombra = texturaSombra();
  const materiales = texturas.map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  // Las mismas, más claras, para la que está bajo el ratón.
  const claras = new Map(materiales.map((mat) => {
    const clara = mat.clone();
    clara.color.setScalar(ajustes.resaltado.aclararCanica);
    return [mat, clara];
  }));
  let aclarada = null; // {malla, material de siempre}

  const grupo = new THREE.Group();
  grupo.name = 'canicas';
  const sombras = new THREE.Group();
  sombras.name = 'sombras-canicas';
  const mallas = new Map();

  // Las 16 canicas posibles (4 colores × 4); colocar decide cuáles están.
  for (let id = 0; id < 4 * texturas.length; id++) {
    const m = new THREE.Mesh(disco, materiales[Math.floor(id / 4)]);
    m.name = `canica-${id}`;
    m.quaternion.copy(camera.quaternion);
    m.renderOrder = 3;
    m.userData.objetivo = { tipo: 'canica', id };
    const s = new THREE.Mesh(discoSombra, new THREE.MeshBasicMaterial({ map: mapaSombra, transparent: true, depthWrite: false, toneMapped: false }));
    s.name = `sombra-${id}`;
    s.renderOrder = 1;
    m.userData.sombra = s;
    mallas.set(id, m);
  }

  const reposo = (canica) => {
    const p = posicionDe(geo, canica);
    return new THREE.Vector3(p.x, c.altura, p.z);
  };

  // La sombra sigue a su canica: con la altura se separa, crece y se aclara, y
  // sobre el hueco central cae hasta la mesa.
  function actualizar() {
    for (const m of mallas.values()) {
      const s = m.userData.sombra;
      s.visible = Boolean(m.parent) && m.visible;
      if (!s.visible) continue;
      const { x, y, z } = m.position;
      const suelo = Math.hypot(x, z) < geo.radioCentro ? ajustes.tablero.mesa : 0;
      const alto = Math.max(0, y - c.altura - suelo);
      s.position.set(x + so.x + alto * so.alejar, suelo + so.y, z + so.z + alto * so.alejar * 0.5);
      s.scale.setScalar(1 + alto * so.difuminar * 0.5);
      s.material.opacity = so.opacidad / (1 + alto * so.difuminar);
    }
  }

  return {
    grupo,
    sombras,
    actualizar,
    malla: (id) => mallas.get(id),
    // Ver la mesa desde otro asiento: tus canicas (0-3) llevan ese color.
    girar(asientos) {
      aclarada = null;
      for (const [id, m] of mallas) m.material = materiales[(Math.floor(id / 4) + asientos) % materiales.length];
    },
    // Aclara una canica (la de debajo del ratón) y devuelve a la anterior su
    // aspecto; null = ninguna.
    aclarar(id) {
      if (aclarada) aclarada.malla.material = aclarada.material;
      const malla = id === null ? null : mallas.get(id);
      aclarada = malla ? { malla, material: malla.material } : null;
      if (malla) malla.material = claras.get(malla.material);
    },
    reposo,
    // Pone cada canica de la vista en su hueco, sin animar. Las que no están
    // en la vista (colores que no juegan) salen del grupo.
    colocar(vista) {
      const presentes = new Set();
      for (const canica of vista.canicas) {
        const m = mallas.get(canica.id);
        if (!m) continue;
        presentes.add(canica.id);
        m.position.copy(reposo(canica));
        if (m.parent !== grupo) {
          grupo.add(m);
          sombras.add(m.userData.sombra);
        }
      }
      for (const [id, m] of mallas) {
        if (presentes.has(id) || !m.parent) continue;
        m.removeFromParent();
        m.userData.sombra.removeFromParent();
      }
      actualizar();
    },
  };
}
