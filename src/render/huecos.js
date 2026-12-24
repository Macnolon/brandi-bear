// Zonas pulsables de las casillas: discos invisibles sobre los huecos de la
// foto, con su objetivo para interaccion.js.
import * as THREE from 'three';

export function crearHuecos(geo, ajustes) {
  const forma = new THREE.CircleGeometry(ajustes.tablero.radioHueco, 24).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial();
  const hueco = (p, zona, pos, color) => {
    const m = new THREE.Mesh(forma, material);
    m.position.set(p.x, 0, p.z);
    m.visible = false;
    m.name = `hueco-${zona}-${color ?? ''}-${pos}`;
    m.userData.objetivo = { tipo: 'hueco', zona, pos, color };
    return m;
  };
  return [
    ...geo.recorrido.map((p, pos) => hueco(p, 'recorrido', pos)),
    ...geo.metas.flatMap((lista, color) => lista.map((p, pos) => hueco(p, 'meta', pos, color))),
  ];
}
