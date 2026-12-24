// Descarga todo lo que se ve: la foto de fondo, la máscara de la luz
// del turno, la moneda de quien reparte, las cuatro canicas y las 54 cartas. Si falla algo, libera lo que ya llegó y rechaza.
import * as THREE from 'three';
import { crearMazo } from '../game/mazo.js';
import { archivoDe, DORSO } from './caras.js';

const FONDO = './assets/fondos/anochecer.webp';
const LUZ = './assets/texturas/luz-tablero.webp'; // máscara de la luz del turno (render/luz-turno.js)
const sufijo = (alta) => (alta ? '-alta' : '');
const MONEDA = './assets/texturas/moneda.webp'; // la de quien reparte
const CANICAS = ['rojo', 'amarillo', 'azul', 'verde'].map((c) => `./assets/canicas/${c}.webp`); // por asiento
const ANISOTROPIA = 8;
const PAUSAS_REINTENTO = [200, 700]; // ms

// Un corte momentáneo en una imagen no debe parar la carga: se prueba otra vez
// tras una pausa corta antes de darla por perdida.
async function conReintentos(cargar, url) {
  for (const pausa of PAUSAS_REINTENTO) {
    try {
      return await cargar();
    } catch {
      await new Promise((r) => setTimeout(r, pausa));
    }
  }
  return cargar().catch(() => { throw new Error(`No se pudo cargar ${url}`); });
}

const cargarTextura = (loader, url) => conReintentos(() => loader.loadAsync(url), url).then((t) => {
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISOTROPIA;
  return t;
});

// La letra de los nombres del tablero. Si no llega, salen con otra parecida.
const LETRA = './assets/letra/besley.ttf';
async function cargarLetra() {
  try {
    const letra = new FontFace('Besley', `url(${LETRA})`, { weight: '400 900' });
    document.fonts.add(await conReintentos(() => letra.load(), LETRA));
  } catch (error) {
    console.warn('Brandi Bear: no se pudo cargar la letra de los nombres', error);
  }
}

// La foto de una vista (render/vistas.js). `girada` = desde el sitio de Azul
// (quien se une online).
export const cargarFondo = ({ alta, girada }) => (
  cargarTextura(new THREE.TextureLoader(), `./assets/fondos/anochecer${girada ? '-azul' : ''}${sufijo(alta)}.webp`));

// La máscara es una medida, no un color.
export const cargarLuz = ({ alta }) => cargarTextura(new THREE.TextureLoader(), LUZ.replace('.webp', `${sufijo(alta)}.webp`)).then((t) => {
  t.colorSpace = THREE.NoColorSpace;
  return t;
});

// `alProgresar(fraccion)` de 0 a 1.
export async function cargarRecursos(alProgresar = () => {}) {
  const cartas = [...new Set([...crearMazo().map(archivoDe), DORSO])];
  const urls = [FONDO, LUZ, MONEDA, ...CANICAS, ...cartas.map((c) => `./assets/cartas/${c}`)];
  const loader = new THREE.TextureLoader();
  let hechas = 0;
  const letra = cargarLetra();
  const resultados = await Promise.allSettled(urls.map(async (url) => {
    const t = await cargarTextura(loader, url);
    alProgresar(++hechas / urls.length);
    return t;
  }));
  await letra;
  const fallo = resultados.find((r) => r.status === 'rejected');
  if (fallo) {
    for (const r of resultados) r.value?.dispose();
    throw fallo.reason;
  }
  const texturas = resultados.map((r) => r.value);
  texturas[1].colorSpace = THREE.NoColorSpace; // la máscara es una medida, no un color
  return {
    fondo: texturas[0],
    luz: texturas[1],
    moneda: texturas[2],
    canicas: texturas.slice(3, 3 + CANICAS.length),
    cartas: new Map(cartas.map((c, i) => [c, texturas[3 + CANICAS.length + i]])),
  };
}
