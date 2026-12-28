// Ventana del tutorial «Reglas»: láminas con índice, Atrás y Siguiente, teclado
// (flechas y Esc) y deslizar en el móvil. Solo DOM; el contenido está en
// reglas-laminas.js y el tablero en reglas-tablero.js. También, la ventana «Cartas» de
// la partida, con lo que hace cada una.
import { tuning } from '../tuning.js';
import { LAMINAS } from './reglas-laminas.js';
import { construirGuion } from './reglas-guion.js';
import { crearTablero } from './reglas-tablero.js';

const carta = (archivo, clase = '') => `<img class="rg-carta ${clase}" src="./assets/cartas/${archivo}.webp" alt="" draggable="false">`;

const dibujarCartas = ({ cartas }) => `<ul class="rg-cartas">${cartas.map(({ archivos, nombre, efecto }) =>
  `<li class="${archivos.length > 1 ? 'varias' : ''}"><span class="rg-abanico">${archivos.map((a) => carta(a)).join('')}</span><span><b>${nombre}</b>${efecto}</span></li>`).join('')}</ul>`;

const dibujarRonda = () => `<div class="rg-ronda">
  <div class="rg-repartos">${[6, 5, 4, 3, 2].map((n, i) =>
    `<div class="rg-reparto" style="--i:${i}"><div class="rg-mano">${Array.from({ length: n }, (_, k) =>
      `<span style="--k:${k - (n - 1) / 2}">${carta('dorso')}</span>`).join('')}</div><b>${n}</b></div>`).join('')}</div>
  <div class="rg-cambio"><span>Tú</span><div>${carta('dorso', 'va')}${carta('dorso', 'viene')}</div><span>Tu compañero</span></div>
</div>`;

// Ventana con lo que hace cada carta, para consultar durante la partida.
export function crearCartas(velo, { boton, alAbrir, alCerrar }) {
  let abierto = false;
  velo.setAttribute('role', 'dialog');
  velo.setAttribute('aria-modal', 'true');
  velo.setAttribute('aria-label', 'Las cartas');
  velo.innerHTML = `<div class="rg-hoja"><header class="rg-cabecera"><h2>Las cartas</h2></header>${dibujarCartas(LAMINAS.find((l) => l.id === 'cartas').grafico)}</div>`;
  const cerrarBoton = boton('enlace rg-cerrar', 'Cerrar', () => cerrar());
  velo.querySelector('header').append(cerrarBoton);
  velo.addEventListener('click', (e) => { if (e.target === velo) cerrar(); }); // fuera de la hoja
  addEventListener('keydown', (e) => {
    if (!abierto || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation(); // que no deshaga también la jugada a medias
    cerrar();
  });
  function abrir() {
    abierto = true;
    alAbrir();
    requestAnimationFrame(() => cerrarBoton.focus({ preventScroll: true }));
  }
  function cerrar() {
    if (!abierto) return;
    abierto = false;
    alCerrar();
  }
  return { abrir, cerrar };
}

// `boton(clase, texto, alPulsar)`: el de pantallas.js. Devuelve {abrir(), cerrar()}.
export function crearReglas(velo, { boton, alAbrir, alCerrar }) {
  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  let abierto = false;
  let actual = 0;
  let animacion = 0; // requestAnimationFrame en marcha
  let parado = false;

  velo.setAttribute('role', 'dialog');
  velo.setAttribute('aria-modal', 'true');
  velo.setAttribute('aria-label', 'Reglas');
  velo.innerHTML = `<div class="rg">
    <header class="rg-cabecera"><h2>Reglas</h2></header>
    <nav class="rg-indice" id="rg-indice" aria-label="Temas"></nav>
    <div class="rg-titulo"><h3 aria-live="polite"></h3></div>
    <main class="rg-lamina" aria-live="polite"></main>
  </div>`;
  const [cabecera, indice, barra, lamina] = velo.firstElementChild.children;

  const temas = boton('secundario rg-temas', 'Índice', () => verIndice(!indice.classList.contains('abierto')));
  temas.setAttribute('aria-controls', 'rg-indice');
  const cerrarBoton = boton('enlace rg-cerrar', 'Cerrar', () => cerrar());
  const cuenta = document.createElement('span');
  cuenta.className = 'rg-cuenta';
  cabecera.append(cuenta, temas, cerrarBoton);
  function verIndice(si) {
    indice.classList.toggle('abierto', si);
    temas.setAttribute('aria-expanded', String(si));
  }

  const entradas = LAMINAS.map((l, i) => {
    const b = boton('rg-tema', l.titulo, () => { verIndice(false); ir(i); });
    indice.append(b);
    return b;
  });
  // Junto al título. En el móvil, el CSS cambia el texto por una flecha.
  const atras = boton('secundario rg-paso atras', 'Atrás', () => ir(actual - 1));
  const siguiente = boton('primario pequeño rg-paso', 'Siguiente', () => (actual === LAMINAS.length - 1 ? cerrar() : ir(actual + 1)));
  barra.append(atras, siguiente);

  function parar() {
    cancelAnimationFrame(animacion);
    animacion = 0;
  }

  // Repite los pasos del gráfico hasta que se cambia de lámina o se cierra.
  function animar(grafico, figura, jugada) {
    const pasos = construirGuion(grafico, tuning.reglas);
    const tablero = crearTablero(grafico.vista);
    const pausa = boton('rg-pausa', '', () => ponerPausa(!parado));
    const ponerPausa = (si) => {
      parado = si;
      pausa.classList.toggle('parado', si);
      pausa.setAttribute('aria-label', si ? 'Seguir' : 'Pausa');
      pausa.title = si ? 'Seguir' : 'Pausa';
    };
    ponerPausa(false);
    figura.append(tablero.nodo, pausa);
    let n = -1, t = 0, antes = null;
    const poner = (i) => {
      n = i;
      t = 0;
      const { mano, carta: jugada1, apagadas = [], pie: texto } = pasos[n];
      const cartas = mano ?? (jugada1 ? [jugada1] : []);
      jugada.innerHTML = `<div class="rg-jugadas">${cartas.map((c) => carta(c, `${mano && c === jugada1 ? 'elegida' : ''} ${apagadas.includes(c) ? 'apagada' : ''}`)).join('')}</div><p>${texto}</p>`;
    };
    const cuadro = (ahora) => {
      // Con la pestaña oculta no llegan fotogramas: al volver, sigue donde estaba.
      if (antes !== null && !parado) t += Math.min(100, ahora - antes);
      antes = ahora;
      if (t >= pasos[n].duracion) poner((n + 1) % pasos.length);
      tablero.pintar(pasos[n], sinMovimiento.matches ? pasos[n].duracion : t);
      animacion = requestAnimationFrame(cuadro);
    };
    poner(0);
    tablero.pintar(pasos[0], 0);
    animacion = requestAnimationFrame(cuadro);
  }

  function ir(i) {
    if (i < 0 || i >= LAMINAS.length) return;
    parar();
    actual = i;
    const { titulo, texto, grafico } = LAMINAS[i];
    lamina.className = `rg-lamina de-${grafico.tipo}`;
    lamina.innerHTML = `<div class="rg-texto">${texto.map((p) => `<p>${p}</p>`).join('')}</div><div class="rg-figura"></div><div class="rg-jugada" aria-live="off"></div>`;
    barra.firstElementChild.textContent = titulo;
    lamina.scrollTop = 0;
    const [, figura, jugada] = lamina.children;
    if (grafico.tipo === 'tablero') animar(grafico, figura, jugada);
    else {
      jugada.remove();
      figura.innerHTML = grafico.tipo === 'cartas' ? dibujarCartas(grafico) : dibujarRonda();
    }
    entradas.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    cuenta.textContent = `${i + 1} de ${LAMINAS.length}`;
    atras.disabled = i === 0;
    siguiente.classList.toggle('ultima', i === LAMINAS.length - 1);
    siguiente.textContent = i === LAMINAS.length - 1 ? 'A jugar' : 'Siguiente';
  }

  addEventListener('keydown', (e) => {
    if (!abierto || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') {
      if (indice.classList.contains('abierto')) verIndice(false);
      else cerrar();
    } else if (e.key === 'ArrowRight') ir(actual + 1);
    else if (e.key === 'ArrowLeft') ir(actual - 1);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation(); // en la partida, Esc deshace la jugada a medias
  });

  // Deslizar con un dedo, solo si va claramente de lado.
  let dedo = null;
  lamina.addEventListener('touchstart', (e) => { dedo = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  lamina.addEventListener('touchend', (e) => {
    if (!dedo) return;
    const { clientX, clientY } = e.changedTouches[0];
    const dx = clientX - dedo.clientX, dy = clientY - dedo.clientY;
    dedo = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) ir(actual + (dx < 0 ? 1 : -1));
  }, { passive: true });

  function abrir() {
    abierto = true;
    verIndice(false);
    ir(actual === LAMINAS.length - 1 ? 0 : actual); // sigue donde se dejó
    alAbrir();
    requestAnimationFrame(() => siguiente.focus({ preventScroll: true }));
  }

  function cerrar() {
    if (!abierto) return;
    abierto = false;
    parar();
    alCerrar();
  }

  return { abrir, cerrar };
}
