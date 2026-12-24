// Moneda de latón junto a las cartas de quien reparte. Al empezar cada ronda
// salta al siguiente, por encima del tablero.
import * as THREE from 'three';

export function crearMoneda(textura, ajustes) {
  const { moneda: aj, tablero: { mesa } } = ajustes;
  const { radio, grosor } = aj;
  const material = (opciones) => new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, ...opciones });

  // Cara con la imagen (sin su borde de fuera) y canto con luz de arriba abajo.
  const forma = new THREE.CircleGeometry(radio, 64);
  const uv = forma.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * aj.recorte, 0.5 + (uv.getY(i) - 0.5) * aj.recorte);
  forma.rotateX(-Math.PI / 2).translate(0, grosor, 0);
  const cara = new THREE.Mesh(forma, material({ map: textura }));
  const lado = new THREE.CylinderGeometry(radio, radio, grosor, 64, 1, true).translate(0, grosor / 2, 0);
  const alto = lado.attributes.position;
  const claro = new THREE.Color(aj.canto[0]), oscuro = new THREE.Color(aj.canto[1]);
  lado.setAttribute('color', new THREE.Float32BufferAttribute(
    Array.from({ length: alto.count }, (_, i) => (alto.getY(i) > grosor / 2 ? claro : oscuro).toArray()).flat(), 3));
  const canto = new THREE.Mesh(lado, material({ vertexColors: true }));

  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 128;
  const ctx = lienzo.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.62, 'rgba(0,0,0,.95)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const so = aj.sombra;
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(radio * so.radio, 48).rotateX(-Math.PI / 2),
    material({ map: new THREE.CanvasTexture(lienzo), depthWrite: false }));

  const pieza = new THREE.Group();
  pieza.add(canto, cara);
  const grupo = new THREE.Group();
  grupo.name = 'moneda';
  grupo.add(sombra, pieza);
  // Encima de las canicas (3) cuando pasa volando; debajo de tu abanico (10).
  sombra.renderOrder = 0;
  canto.renderOrder = 4;
  cara.renderOrder = 5;
  for (const m of [sombra, canto, cara]) m.raycast = () => {};
  grupo.visible = false;

  const lugar = (a) => new THREE.Vector3(aj.sitios[a].x, mesa, aj.sitios[a].z);
  const tono = (a) => new THREE.Color().setRGB(...aj.tonos[a], THREE.SRGBColorSpace);
  let asiento = null;
  let desde = null, hasta = null, u = 1;

  function dibujar() {
    const e = u * u * (3 - 2 * u);
    const h = aj.altura * 4 * e * (1 - e);
    pieza.position.lerpVectors(desde.p, hasta.p, e);
    sombra.position.copy(pieza.position).add(new THREE.Vector3(so.x + h * 0.3, 0.003, so.z + h * 0.15));
    sombra.material.opacity = so.opacidad / (1 + 3 * h);
    pieza.position.y += h;
    cara.material.color.lerpColors(desde.c, hasta.c, e);
    canto.material.color.copy(cara.material.color);
  }

  return {
    grupo,
    // Quien reparte. La primera vez aparece en su sitio; después salta.
    poner(a) {
      if (a === asiento || !aj.sitios[a]) return;
      const destino = { p: lugar(a), c: tono(a) };
      desde = asiento === null ? destino : { p: pieza.position.clone().setY(mesa), c: cara.material.color.clone() };
      hasta = destino;
      u = asiento === null ? 1 : 0;
      asiento = a;
      grupo.visible = true;
      dibujar();
    },
    actualizar(dt) {
      if (u >= 1) return;
      u = Math.min(1, u + (dt * 1000) / aj.duracion);
      dibujar();
    },
  };
}
