// El tablero dibujado del tutorial «Reglas»: SVG visto desde arriba, con las
// canicas del juego encima. Las casillas salen de src/render/geometria.js. El
// fondo y lo que se mueve van en dos SVG, para no repintar la madera cada vez.
import { tuning } from '../tuning.js';
import { crearGeometria, posicionDe } from '../render/geometria.js';
import { salida } from '../game/tablero.js';
import { fotograma } from './reglas-guion.js';

const geo = crearGeometria();
const COLORES = ['rojo', 'amarillo', 'azul', 'verde'];
const HUECO = tuning.tablero.radioHueco;
const RADIO = tuning.canica.radio;
// Silueta del tablero de la foto (tools/fondo/contorno.py), en unidades del tablero.
const SILUETA = 'M-2.67 -5.57C-2.72 -5.61 -2.88 -5.73 -2.98 -5.82C-3.08 -5.91 -3.18 -6.02 -3.28 -6.09C-3.38 -6.16 -3.47 -6.21 -3.57 -6.24C-3.67 -6.28 -3.79 -6.30 -3.90 -6.30C-4.01 -6.30 -4.13 -6.28 -4.25 -6.26C-4.37 -6.24 -4.48 -6.21 -4.60 -6.17C-4.72 -6.13 -4.85 -6.09 -4.98 -6.02C-5.11 -5.95 -5.25 -5.86 -5.37 -5.77C-5.49 -5.67 -5.60 -5.58 -5.70 -5.45C-5.80 -5.32 -5.89 -5.16 -5.97 -5.00C-6.05 -4.84 -6.12 -4.67 -6.17 -4.50C-6.22 -4.33 -6.26 -4.15 -6.27 -4.00C-6.28 -3.85 -6.27 -3.74 -6.24 -3.62C-6.21 -3.50 -6.16 -3.39 -6.11 -3.30C-6.06 -3.21 -6.00 -3.15 -5.93 -3.06C-5.86 -2.98 -5.75 -2.83 -5.71 -2.79C-5.73 -2.72 -5.78 -2.56 -5.81 -2.38C-5.85 -2.20 -5.88 -1.96 -5.92 -1.70C-5.96 -1.45 -6.02 -1.13 -6.05 -0.85C-6.08 -0.57 -6.10 -0.27 -6.10 0.00C-6.10 0.27 -6.09 0.54 -6.06 0.80C-6.03 1.06 -5.96 1.33 -5.92 1.55C-5.88 1.78 -5.83 1.95 -5.79 2.15C-5.75 2.35 -5.67 2.65 -5.65 2.75C-5.69 2.80 -5.83 2.97 -5.90 3.07C-5.97 3.17 -6.01 3.25 -6.05 3.35C-6.08 3.45 -6.10 3.55 -6.11 3.65C-6.12 3.75 -6.11 3.83 -6.10 3.95C-6.09 4.07 -6.07 4.20 -6.03 4.35C-6.00 4.50 -5.96 4.67 -5.89 4.83C-5.82 4.99 -5.74 5.15 -5.63 5.28C-5.52 5.41 -5.39 5.52 -5.25 5.62C-5.11 5.72 -4.96 5.81 -4.80 5.87C-4.64 5.93 -4.47 5.96 -4.30 5.98C-4.13 6.00 -3.95 6.01 -3.80 6.00C-3.65 5.99 -3.51 5.97 -3.38 5.92C-3.25 5.87 -3.11 5.79 -3.00 5.71C-2.89 5.64 -2.75 5.51 -2.70 5.47C-2.58 5.49 -2.23 5.56 -2.00 5.61C-1.77 5.66 -1.53 5.73 -1.30 5.77C-1.07 5.81 -0.82 5.85 -0.60 5.87C-0.38 5.89 -0.20 5.90 0.02 5.90C0.24 5.90 0.46 5.89 0.70 5.87C0.94 5.85 1.22 5.80 1.45 5.76C1.68 5.72 1.89 5.65 2.10 5.61C2.31 5.56 2.62 5.51 2.72 5.49C2.75 5.52 2.84 5.58 2.92 5.64C3.00 5.70 3.09 5.79 3.18 5.84C3.27 5.89 3.37 5.94 3.48 5.97C3.59 6.00 3.71 6.02 3.85 6.03C3.99 6.03 4.16 6.02 4.32 6.00C4.48 5.98 4.65 5.94 4.80 5.88C4.96 5.82 5.12 5.75 5.25 5.65C5.38 5.55 5.49 5.44 5.59 5.30C5.69 5.16 5.77 4.98 5.83 4.82C5.89 4.66 5.93 4.48 5.96 4.32C5.99 4.16 6.01 3.98 6.01 3.85C6.01 3.72 6.00 3.64 5.96 3.53C5.93 3.42 5.88 3.33 5.80 3.20C5.72 3.07 5.55 2.82 5.50 2.75C5.52 2.62 5.59 2.24 5.63 2.00C5.67 1.76 5.72 1.53 5.76 1.30C5.80 1.08 5.83 0.87 5.85 0.65C5.87 0.43 5.89 0.23 5.89 0.00C5.89 -0.23 5.87 -0.46 5.85 -0.70C5.83 -0.94 5.79 -1.20 5.76 -1.45C5.72 -1.70 5.68 -1.96 5.64 -2.20C5.60 -2.44 5.52 -2.77 5.50 -2.88C5.54 -2.92 5.69 -3.02 5.77 -3.12C5.84 -3.22 5.91 -3.37 5.95 -3.50C5.99 -3.63 6.01 -3.77 6.01 -3.90C6.01 -4.03 6.00 -4.16 5.97 -4.30C5.94 -4.44 5.90 -4.60 5.85 -4.75C5.80 -4.90 5.73 -5.06 5.65 -5.20C5.57 -5.34 5.46 -5.47 5.35 -5.58C5.24 -5.69 5.13 -5.79 5.00 -5.88C4.87 -5.97 4.72 -6.05 4.58 -6.12C4.44 -6.19 4.28 -6.24 4.15 -6.27C4.02 -6.30 3.91 -6.29 3.80 -6.28C3.69 -6.27 3.59 -6.24 3.50 -6.19C3.41 -6.14 3.33 -6.06 3.24 -5.99C3.15 -5.92 3.07 -5.83 2.98 -5.76C2.89 -5.69 2.73 -5.61 2.68 -5.58C2.60 -5.60 2.40 -5.66 2.20 -5.71C2.00 -5.76 1.74 -5.84 1.50 -5.90C1.26 -5.96 1.00 -6.01 0.75 -6.05C0.50 -6.09 0.26 -6.11 0.02 -6.12C-0.22 -6.13 -0.46 -6.12 -0.70 -6.09C-0.95 -6.06 -1.22 -6.02 -1.45 -5.97C-1.68 -5.92 -1.90 -5.85 -2.10 -5.78C-2.30 -5.71 -2.57 -5.61 -2.67 -5.57Z';
// Parte del tablero que se ve: x, z, ancho, alto.
const VISTAS = { todo: [-6.4, -6.4, 12.8, 12.8], abajo: [-2.1, 1.5, 6.9, 4.8], cuadrante: [-1.8, -4.2, 7.7, 10.4] };

const COLOR_CASILLA = new Map([0, 1, 2, 3].map((c) => [salida(c), tuning.colores[c]]));
const hueco = (p, color) => `<circle cx="${p.x}" cy="${p.z}" r="${HUECO}" fill="${color ?? '#a87850'}"/>`
  + `<circle cx="${p.x}" cy="${p.z}" r="${HUECO}" fill="url(#rg-hueco)"/>`;

const FONDO = `<defs>
    <linearGradient id="rg-madera" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#edc890"/><stop offset="0.55" stop-color="#ddb074"/><stop offset="1" stop-color="#c8955a"/></linearGradient>
    <radialGradient id="rg-hueco" cx="0.5" cy="0.72" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="0.55" stop-color="#2a1408" stop-opacity="0.22"/><stop offset="1" stop-color="#2a1408" stop-opacity="0.62"/></radialGradient>
    <filter id="rg-veta" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.12 3.2" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.18  0 0 0 0 0.06  0.9 0 0 0 -0.3"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  </defs>
  <path d="${SILUETA}" transform="translate(0.05 0.2)" fill="#7a4a24"/>
  <path d="${SILUETA}" fill="url(#rg-madera)"/><path d="${SILUETA}" fill="#000" filter="url(#rg-veta)" opacity="0.55"/>
  <circle r="${geo.radioCentro}" fill="#2a1a10"/><circle r="${geo.radioCentro}" fill="none" stroke="#8a5a33" stroke-width="0.09"/>
  ${geo.recorrido.map((p, i) => hueco(p, COLOR_CASILLA.get(i))).join('')}
  ${[0, 1, 2, 3].flatMap((c) => [...geo.metas[c], ...geo.cestas[c]].map((p) => hueco(p, tuning.colores[c]))).join('')}`;

const svg = (vista, clase, dentro) => `<svg class="${clase}" viewBox="${VISTAS[vista].join(' ')}" aria-hidden="true">${dentro}</svg>`;

// Devuelve { nodo, pintar(paso, t) }: `paso` es de construirGuion.
export function crearTablero(vista) {
  const nodo = document.createElement('div');
  nodo.className = 'rg-tablero';
  const [, , ancho, alto] = VISTAS[vista];
  nodo.style.setProperty('--razon', ancho / alto);
  nodo.innerHTML = svg(vista, 'rg-fondo', FONDO) + svg(vista, 'rg-encima', '<g></g><g></g><g></g>');
  const [bajo, canicas, sobre] = nodo.querySelectorAll('.rg-encima > g');
  let puesto = null;
  const piezas = new Map();

  // Las canicas se crean una vez por paso y luego solo se mueven.
  function preparar(paso) {
    puesto = paso;
    piezas.clear();
    canicas.innerHTML = paso.antes.map((k) => `<g data-id="${k.id}"><ellipse rx="${RADIO * 1.05}" ry="${RADIO * 0.9}" fill="#1c0d05"/>`
      + `<image href="./assets/canicas/${COLORES[k.color]}.webp" x="${-RADIO}" y="${-RADIO}" width="${2 * RADIO}" height="${2 * RADIO}"/></g>`).join('');
    for (const g of canicas.children) piezas.set(Number(g.dataset.id), g);
  }

  function pintar(paso, t) {
    if (paso !== puesto) preparar(paso);
    const f = fotograma(paso, t, geo);
    for (const q of f.canicas) {
      const g = piezas.get(q.id);
      if (q.alto > 0) canicas.append(g); // la que vuela, por encima de las demás
      const [sombra, bola] = g.children;
      sombra.setAttribute('transform', `translate(${q.x + 0.05 + q.alto * 0.15} ${q.z + 0.07 + q.alto * 0.15})`);
      sombra.setAttribute('opacity', 0.5 - 0.25 * q.alto);
      bola.setAttribute('transform', `translate(${q.x} ${q.z - q.alto * 0.25}) scale(${1 + q.alto * 0.3})`);
    }

    // Aros: aparecen uno detrás de otro. Con `estela`, una luz recorre las casillas.
    const { marca } = tuning.reglas;
    let abajo = '';
    (paso.marcas ?? []).forEach((m, i) => {
      const p = posicionDe(geo, { ...m, id: m.pos });
      const pasado = t - i * marca * (paso.estela ? 1 : 3);
      if (pasado < 0) return;
      const fuerza = paso.estela ? Math.max(0.25, 1 - pasado / 700) : 0.75 + 0.25 * Math.sin(pasado / 260);
      abajo += `<circle cx="${p.x}" cy="${p.z}" r="${HUECO + 0.1}" class="rg-aro" opacity="${fuerza}"/>`;
    });
    if (paso.brillo !== undefined) {
      const q = f.canicas.find((k) => k.id === paso.brillo);
      abajo += `<circle cx="${q.x}" cy="${q.z}" r="${RADIO + 0.12}" class="rg-brillo" opacity="${0.75 + 0.25 * Math.sin(t / 260)}"/>`;
    }
    for (const c of f.cuentas) abajo += `<circle cx="${c.x}" cy="${c.z}" r="${HUECO + 0.02}" class="rg-pisada"/>`;
    bajo.innerHTML = abajo;

    // Los números, encima de las casillas que ya no tapa la canica.
    let arriba = '';
    for (const c of f.cuentas) {
      if (f.canicas.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < RADIO)) continue;
      arriba += `<text x="${c.x}" y="${c.z + 0.105}" class="rg-numero">${c.n}</text>`;
    }
    if (paso.etiqueta) {
      const e = paso.etiqueta;
      arriba += `<text x="${e.x}" y="${e.z}" class="rg-etiqueta${e.clara ? ' clara' : ''}">${e.texto}</text>`;
    }
    if (f.cruz) {
      const { x, z } = f.cruz;
      arriba += `<g transform="translate(${x + 0.3} ${z - 0.3})"><circle r="0.24" class="rg-no"/><path d="M-.09 -.09L.09 .09M.09 -.09L-.09 .09" class="rg-aspa"/></g>`;
    }
    sobre.innerHTML = arriba;
  }

  return { nodo, pintar };
}
