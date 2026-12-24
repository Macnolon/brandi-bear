// Los cuatro nombres, marcados a fuego en la madera. Se dibujan vistos desde
// arriba en un lienzo y se ponen en perspectiva sobre la foto, oscureciéndola:
// así se sigue viendo la veta. Debajo de canicas, cartas y luces.
import * as THREE from 'three';
import { lugaresNombres } from './lugar-nombres.js';

const LADO = 5.6;          // media anchura del dibujo, en unidades del tablero
const TRAZO = 2048;        // px del trazo
const DIFUSO = 512;        // px del tostado, que va desenfocado
const FUENTE = (px) => `800 ${px}px Besley, Superclarendon, Rockwell, Georgia, serif`;

const VERTICES = `
varying vec3 vMundo;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vMundo = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

// Cada punto de la foto se lleva a la cara del tablero (y = 0) y se lee ahí el
// dibujo. El resultado multiplica la foto. El trazo sale algo desigual.
const FRAGMENTOS = `
uniform sampler2D trazo, difuso;
uniform vec3 ojo, quemado, tostado, halo;
varying vec3 vMundo;
float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 d = vMundo - ojo;
  vec2 p = ojo.xz - d.xz * ojo.y / d.y;
  vec2 uv = vec2(0.5 + p.x / ${(2 * LADO).toFixed(1)}, 0.5 - p.y / ${(2 * LADO).toFixed(1)});
  vec4 marca = texture2D(trazo, uv);
  vec4 cerca = texture2D(difuso, uv);
  if (d.y >= 0.0 || abs(p.x) > ${(LADO - 0.1).toFixed(1)} || abs(p.y) > ${(LADO - 0.1).toFixed(1)}) { marca = vec4(0); cerca = vec4(0); }
  float desigual = clamp(0.90 + 0.22 * (ruido(p * 5.0) - 0.5), 0.7, 1.0) * (1.0 + 0.14 * (ruido(p * 45.0) - 0.5));
  vec3 color = mix(vec3(1), tostado, cerca.r) * mix(vec3(1), halo, cerca.g) * mix(vec3(1), quemado, clamp(marca.r * desigual, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
}`;

const lienzo = (lado) => {
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  return [c, c.getContext('2d', { willReadFrequently: lado === DIFUSO })];
};

// Desenfoque de tres pasadas de media móvil (Safari no tiene filtros de lienzo).
function desenfocar(origen, n, r) {
  let a = Float32Array.from(origen), b = new Float32Array(n * n);
  for (let pasada = 0; pasada < 3; pasada++) {
    for (const [paso, salto] of [[1, n], [n, 1]]) {
      for (let k = 0; k < n; k++) {
        const base = k * salto;
        const v = (i) => (i < 0 || i >= n ? 0 : a[base + i * paso]);
        let suma = 0;
        for (let i = -r; i <= r; i++) suma += v(i);
        for (let i = 0; i < n; i++) {
          b[base + i * paso] = suma / (2 * r + 1);
          suma += v(i + r + 1) - v(i - r);
        }
      }
      [a, b] = [b, a];
    }
  }
  return a;
}

// Raya con el edelweiss en medio, centrada en (0, 0).
function adorno(ctx) {
  ctx.lineWidth = 0.04;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of [-1, 1]) { ctx.moveTo(1.15 * s, 0); ctx.lineTo(0.3 * s, 0); }
  ctx.stroke();
  const petalo = new Path2D('M0 -.17C.26 -.361 .234 -.684 0 -.95C-.234 -.684 -.26 -.361 0 -.17Z');
  ctx.scale(0.26, 0.26);
  for (let i = 0; i < 8; i++) {
    ctx.fill(petalo);
    ctx.rotate(Math.PI / 4);
  }
}

export function crearNombres(fondo, camera, ajustes) {
  const aj = ajustes.nombres;
  const [grande, ctx] = lienzo(TRAZO);
  const [chico, ctxChico] = lienzo(DIFUSO);
  const textura = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace; // es una medida, no un color
    t.anisotropy = 8;
    return t;
  };
  const trazo = textura(grande), difuso = textura(chico);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTICES,
    fragmentShader: FRAGMENTOS,
    uniforms: {
      trazo: { value: trazo },
      difuso: { value: difuso },
      ojo: { value: new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld) },
      quemado: { value: new THREE.Vector3(...aj.quemado) },
      tostado: { value: new THREE.Vector3(...aj.tostado) },
      halo: { value: new THREE.Vector3(...aj.halo) },
    },
    // Resultado = foto × color.
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const malla = new THREE.Mesh(fondo.geometry, material);
  malla.name = 'nombres';
  malla.position.copy(fondo.position);
  malla.renderOrder = -0.7; // encima de la foto y debajo de la luz del turno
  malla.raycast = () => {};
  camera.add(malla);

  let puestos = '';
  return {
    mirar() { material.uniforms.ojo.value.setFromMatrixPosition(camera.matrixWorld); }, // al cambiar de vista
    // Los cuatro nombres por asiento, vistos desde quien mira.
    poner(nombres) {
      const clave = nombres.join('\n');
      if (clave === puestos) return;
      puestos = clave;
      const px = TRAZO / (2 * LADO);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, TRAZO, TRAZO);
      ctx.fillStyle = ctx.strokeStyle = '#fff';
      ctx.textAlign = 'center';
      const medir = (texto) => {
        ctx.font = FUENTE(200);
        return ctx.measureText(texto).width / 200;
      };
      for (const l of lugaresNombres(nombres, medir, aj)) {
        ctx.setTransform(1, 0, 0, 1, (l.x + LADO) * px, (l.z + LADO) * px);
        ctx.font = FUENTE(l.letra * px);
        ctx.fillText(l.texto, 0, aj.base * px);
        ctx.setTransform(px, 0, 0, px, (l.x + LADO) * px, (l.z + aj.raya + LADO) * px);
        adorno(ctx);
      }
      ctxChico.drawImage(grande, 0, 0, DIFUSO, DIFUSO);
      const datos = ctxChico.getImageData(0, 0, DIFUSO, DIFUSO);
      const m = new Float32Array(DIFUSO * DIFUSO);
      for (let i = 0; i < m.length; i++) m[i] = datos.data[4 * i];
      const cerca = desenfocar(m, DIFUSO, 2), lejos = desenfocar(m, DIFUSO, 5);
      for (let i = 0; i < m.length; i++) {
        datos.data[4 * i] = cerca[i];
        datos.data[4 * i + 1] = lejos[i];
        datos.data[4 * i + 2] = 0;
      }
      ctxChico.putImageData(datos, 0, 0);
      trazo.needsUpdate = difuso.needsUpdate = true;
    },
  };
}
