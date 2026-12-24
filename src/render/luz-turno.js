// Luz suave que asoma por debajo del tablero, en el centro del lado de quien
// tiene el turno y de su color. Es una capa sobre la foto que aclara la propia
// madera de la mesa; la máscara (tools/fondo/luz.py) ya lleva el tablero recortado.
import * as THREE from 'three';

const VERTICES = `
varying vec2 vUv;
varying vec3 vMundo;
void main() {
  vUv = uv;
  vec4 p = modelMatrix * vec4(position, 1.0);
  vMundo = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

// Cada punto de la foto se lleva a la mesa para saber a qué lado del tablero cae.
const FRAGMENTOS = `
uniform sampler2D foto, mascara;
uniform vec3 ojo, colores[4];
uniform float mesa, intensidad, resplandor;
uniform vec4 niveles, fuerza;
uniform vec2 ancho[4];
varying vec2 vUv;
varying vec3 vMundo;
float lado(vec2 p, vec2 a) { return p.y > 0.0 ? 1.0 - smoothstep(a.x, a.y, abs(p.x)) : 0.0; }
void main() {
  vec3 d = vMundo - ojo;
  vec2 p = ojo.xz + d.xz * (mesa - ojo.y) / d.y;
  vec3 luz = colores[0] * niveles.x * fuerza.x * lado(p, ancho[0])
           + colores[1] * niveles.y * fuerza.y * lado(vec2(-p.y, p.x), ancho[1])
           + colores[2] * niveles.z * fuerza.z * lado(-p, ancho[2])
           + colores[3] * niveles.w * fuerza.w * lado(vec2(p.y, -p.x), ancho[3]);
  float madera = sqrt(dot(texture2D(foto, vUv).rgb, vec3(0.3, 0.55, 0.15)));
  gl_FragColor = vec4(luz * texture2D(mascara, vUv).r * intensidad * (resplandor + madera), 1.0);
}`;

export function crearLuzTurno(fondo, camera, mascara, ajustes) {
  const { luzTurno: l, colores, tablero } = ajustes;
  const niveles = new THREE.Vector4();
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTICES,
    fragmentShader: FRAGMENTOS,
    uniforms: {
      foto: { value: fondo.material.map },
      mascara: { value: mascara },
      ojo: { value: new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld) },
      mesa: { value: tablero.mesa },
      intensidad: { value: l.intensidad },
      resplandor: { value: l.resplandor },
      niveles: { value: niveles },
      fuerza: { value: new THREE.Vector4(...l.fuerza) },
      ancho: { value: l.ancho.map((a) => new THREE.Vector2(...a)) },
      colores: { value: [] },
    },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  // Los colores se suman tal como se ven, sin pasar a lineal.
  const girar = (asientos) => {
    material.uniforms.colores.value = colores.map((_, a) => {
      const n = parseInt(colores[(a + asientos) % colores.length].slice(1), 16);
      return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    });
  };
  girar(0);

  const malla = new THREE.Mesh(fondo.geometry, material);
  malla.name = 'luz-turno';
  malla.position.copy(fondo.position);
  malla.renderOrder = -0.5; // encima de la foto y debajo de todo lo demás
  malla.raycast = () => {};
  malla.visible = false;
  camera.add(malla);

  let turno = null;
  return {
    // Al cambiar de vista: otra cámara y otra máscara.
    mirar(otraMascara) {
      material.uniforms.ojo.value.setFromMatrixPosition(camera.matrixWorld);
      material.uniforms.mascara.value = otraMascara;
    },
    girar, // ver la mesa desde otro asiento
    // Asiento que se ilumina, o null para apagarla.
    poner(asiento) { turno = asiento; },
    actualizar(dt) {
      const k = 1 - Math.exp(-dt / l.fundido);
      let suma = 0;
      for (let a = 0; a < 4; a++) {
        const n = niveles.getComponent(a);
        niveles.setComponent(a, n + ((a === turno ? 1 : 0) - n) * k);
        suma += niveles.getComponent(a);
      }
      malla.visible = suma > 0.004;
      material.uniforms.foto.value = fondo.material.map; // cambia si se ve desde otro asiento
    },
  };
}
