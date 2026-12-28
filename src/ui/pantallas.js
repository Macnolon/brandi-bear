// Pantallas HTML por encima de la escena: inicio, avisos, contador del 7, selector
// del comodín y de opción, aviso de tirar la mano, fin y «sin WebGL». Solo
// DOM: no sabe de reglas ni de Three.js. El estilo vive en estilos.css.
//
// La capa (#ui) no recibe el ratón (pointer-events: none); solo lo reciben
// sus controles y los velos a pantalla completa del inicio y del fin.
//
// API:
// - inicio({nivel, guardada, nombre, alNombre(texto)}): portada y opciones →
//   Promise<{accion: 'solo'|'crear'|'unirse'|'continuar', nivel, nombre}>
// - mesa({giro, online}): desde qué asiento se mira (nombres y colores) y si el compañero es humano.
// - sala(), unirse(), avisoConexion(): partida online.
// - aviso(clave, datos): 'turno' {asiento}, 'intercambio', 'esperaCompanero', 'errorIA', o null (lo quita).
// - contadorSiete(sel | null, alDeshacer): «Quedan N» con «Deshacer».
// - elegirValor(valores | null, alElegir(como)) y elegirOpcion(opciones |
//   null, alElegir(indice)): selectores que se pintan y se quitan según la
//   selección (null los quita). No devuelven promesa: el clic llama a
//   `alElegir`, que pasa el objetivo al controlador; si el humano vuelve
//   atrás, la selección nueva los quita.
// - confirmarTirar() → Promise (al pulsar «Vale»).
// - fin(equipo) → Promise<'otra'>. quitarFin() y quitarTirar() los cierran sin responder.
// - sinWebGL().

import { crearVelos } from './velos.js';
import { LARGO_NOMBRE } from '../nombre.js';
import { crearCartas, crearReglas } from './reglas.js';
import { alternarPantalla, modoPantalla } from './pantalla-completa.js';

const NOMBRES = ['Rojo', 'Amarillo', 'Azul', 'Verde'];
const NIVELES = [
  { valor: 'facil', nombre: 'Fácil' },
  { valor: 'normal', nombre: 'Normal' },
  { valor: 'dificil', nombre: 'Difícil' },
];
const RANGOS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const NOMBRE_RANGO = { 1: 'As', 11: 'Jota', 12: 'Reina', 13: 'Rey' };

// Edelweiss: el adorno de las tarjetas, pequeño.
const FLOR = `<svg class="flor" viewBox="0 0 32 32" aria-hidden="true">${Array.from({ length: 8 }, (_, i) =>
    `<path d="M16 16C19 12 18.500 5 16 1C13.500 5 13 12 16 16" transform="rotate(${i * 45} 16 16)"/>`).join('')}</svg>`;

function el(etiqueta, clase, html) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

function boton(clase, texto, alPulsar) {
  const b = el('button', `control ${clase}`);
  b.type = 'button';
  b.textContent = texto;
  b.addEventListener('click', (e) => {
    e.currentTarget.blur(); // que la barra espaciadora no lo vuelva a pulsar
    alPulsar(e);
  });
  return b;
}

// Muestra/oculta con transición (la clase `visible` la anima el CSS).
function mostrar(nodo, si) {
  nodo.classList.toggle('visible', si);
  nodo.setAttribute('aria-hidden', String(!si));
}

export function crearPantallas(raiz, { colores }) {
  raiz.classList.add('pantallas');

  // --- Abajo: aviso, contador y selectores ---
  const avisos = el('div', 'avisos');
  const aviso = el('div', 'aviso');
  aviso.setAttribute('role', 'status');
  aviso.setAttribute('aria-live', 'polite');
  const contador = el('div', 'panel contador');
  const selector = el('div', 'panel selector');
  avisos.append(aviso, contador, selector);
  const ayuda = el('div', 'ayuda', '<span><kbd>Esc</kbd> atrás</span><span><kbd>Espacio</kbd> acelera</span>');
  raiz.append(avisos, ayuda);

  // Arriba a la izquierda, solo en el móvil: quitar la barra del navegador, o
  // cómo hacerlo donde el navegador no deja (iPhone).
  const modo = modoPantalla(window);
  if (modo !== 'no') {
    const ayudaIcono = el('div', 'panel ayuda-icono');
    ayudaIcono.setAttribute('role', 'status');
    ayudaIcono.textContent = 'Para jugar sin la barra: en el menú Compartir del navegador, elige «Añadir a pantalla de inicio» y abre el juego desde su icono.';
    let quitar;
    const explicar = () => {
      clearTimeout(quitar);
      const ver = !ayudaIcono.classList.contains('visible');
      ayudaIcono.classList.toggle('visible', ver);
      if (ver) quitar = setTimeout(() => ayudaIcono.classList.remove('visible'), 12000);
    };
    const b = boton('completa', 'Pantalla completa', async () => {
      if (modo === 'icono' || !(await alternarPantalla(window))) explicar();
    });
    document.addEventListener('fullscreenchange', () => { b.textContent = document.fullscreenElement ? 'Salir' : 'Pantalla completa'; });
    raiz.append(b, ayudaIcono);
  }

  // --- Desde qué asiento se mira ---
  let giro = 0;
  let online = false;
  const colorDe = (a) => colores[(a + giro) % 4];
  const nombreDe = (a) => NOMBRES[(a + giro) % 4];
  function mesa(datos) {
    ({ giro, online } = datos);
  }

  // --- Avisos ---
  let claveAviso = null;
  let textoPista = null;
  // Qué toca pulsar ahora, junto a «Te toca» (texto de src/ui/guia.js, o null).
  function pista(texto) {
    textoPista = texto;
    const p = aviso.querySelector('.pista');
    if (!p) return;
    p.textContent = texto ?? '';
    p.hidden = !texto;
  }
  function ponerAviso(clave, datos = {}) {
    claveAviso = clave;
    if (!clave) {
      mostrar(aviso, false);
      return;
    }
    let html;
    if (clave === 'turno') {
      const a = datos.asiento;
      if (a === 0) html = '<span class="punto" style="--c:' + colorDe(0) + '"></span><b>Te toca</b><span class="nota pista"></span>';
      else {
        const amigo = a === 2 && online;
        const extra = a === 2 && !online ? '<span class="nota">tu compañero</span>' : '';
        html = `<span class="punto" style="--c:${colorDe(a)}"></span><span>Juega <b>${amigo ? 'tu compañero' : nombreDe(a)}</b></span>${extra}<span class="puntos"><i></i><i></i><i></i></span>`;
      }
    } else if (clave === 'intercambio') {
      html = '<span class="punto" style="--c:' + colorDe(2) + '"></span><span>Elige una carta para <b>tu compañero</b></span>';
    } else if (clave === 'esperaCompanero') {
      html = '<span class="punto" style="--c:' + colorDe(2) + '"></span><span>Esperando a <b>tu compañero</b></span><span class="puntos"><i></i><i></i><i></i></span>';
    } else if (clave === 'errorIA') {
      aviso.textContent = 'Error en la partida: una IA no puede jugar. Recarga la página.';
    } else {
      aviso.textContent = String(clave);
    }
    if (html !== undefined) aviso.innerHTML = html;
    pista(textoPista);
    aviso.dataset.clave = clave;
    mostrar(aviso, true);
  }

  // --- Contador del 7 ---
  function contadorSiete(sel, alDeshacer) {
    if (!sel || sel.quedan === null || sel.quedan === undefined || sel.paso === 'completa') {
      mostrar(contador, false);
      return;
    }
    const gastados = 7 - sel.quedan;
    contador.replaceChildren();
    const pips = el('span', 'pips');
    for (let i = 0; i < 7; i++) pips.append(el('i', i < gastados ? 'gastado' : ''));
    const texto = el('span', 'quedan', `Quedan <b>${sel.quedan}</b>`);
    const deshacer = boton('enlace', '↶ Deshacer', () => alDeshacer());
    deshacer.disabled = sel.tramos.length === 0;
    contador.append(texto, pips, deshacer);
    mostrar(contador, true);
  }

  // --- Selectores (valor del comodín y opción) ---
  let tipoSelector = null;
  function ocultarSelector(tipo) {
    if (tipoSelector === tipo || tipo === undefined) {
      tipoSelector = null;
      mostrar(selector, false);
    }
  }

  function elegirValor(valores, alElegir) {
    if (!valores || valores.length === 0) {
      ocultarSelector('valor');
      return;
    }
    tipoSelector = 'valor';
    selector.replaceChildren(el('div', 'titulo-selector', '¿Como qué carta?'));
    const fila = el('div', 'fila-cartas');
    for (const como of valores) {
      const b = boton('mini-carta', RANGOS[como] ?? String(como), () => alElegir(como));
      b.title = NOMBRE_RANGO[como] ?? String(como);
      b.setAttribute('aria-label', `Como ${NOMBRE_RANGO[como] ?? como}`);
      fila.append(b);
    }
    selector.append(fila, el('div', 'pie-selector', 'Esc para cambiar de carta'));
    mostrar(selector, true);
  }

  function elegirOpcion(opciones, alElegir) {
    if (!opciones || opciones.length === 0) {
      ocultarSelector('opcion');
      return;
    }
    tipoSelector = 'opcion';
    selector.replaceChildren(el('div', 'titulo-selector', '¿Qué jugada?'));
    const fila = el('div', 'fila-opciones');
    opciones.forEach((o, i) => fila.append(boton('opcion', o.etiqueta, () => alElegir(i))));
    selector.append(fila);
    mostrar(selector, true);
  }

  // --- Tirar la mano ---
  const tirar = el('div', 'panel tirar');
  avisos.append(tirar);
  function confirmarTirar() {
    return new Promise((resolver) => {
      tirar.replaceChildren(
        el('div', 'texto-tirar', 'No puedes jugar: <b>tiras la mano</b>'),
        boton('primario pequeño', 'Vale', () => {
          mostrar(tirar, false);
          resolver();
        }),
      );
      mostrar(tirar, true);
      tirar.querySelector('button').focus({ preventScroll: true });
    });
  }

  const quitarTirar = () => mostrar(tirar, false);

  // --- Velos: inicio, fin y sin WebGL ---
  function velo(clase) {
    const v = el('div', `velo ${clase}`);
    raiz.append(v);
    return v;
  }

  const { abrir: abrirVelo, cerrar: cerrarVelo } = crearVelos({
    mostrar,
    alSiguienteFotograma: (fn) => requestAnimationFrame(fn),
    alCambiar: (hay) => raiz.classList.toggle('con-velo', hay),
  });

  const vInicio = velo('inicio');

  // Ventanas de ayuda: tapan lo que hay sin cerrarlo, y al volver sigue todo igual.
  function ventana(clase, crear) {
    const v = velo(clase);
    let tapados = [];
    let origen = null; // el botón que la abrió
    const { abrir } = crear(v, {
      boton,
      alAbrir() {
        tapados = [...raiz.children].filter((n) => n !== v && !n.inert);
        for (const n of tapados) n.inert = true;
        abrirVelo(v);
      },
      alCerrar() {
        for (const n of tapados) n.inert = false;
        cerrarVelo(v);
        origen?.focus({ preventScroll: true });
      },
    });
    return (e) => {
      origen = e.currentTarget;
      abrir();
    };
  }
  const abrirReglas = ventana('reglas', crearReglas);
  const abrirCartas = ventana('ver-cartas', crearCartas);

  // Arriba a la derecha durante la partida; con un velo abierto no se ven.
  const consulta = el('div', 'consulta');
  consulta.append(boton('pastilla', 'Reglas', abrirReglas), boton('pastilla', 'Cartas', abrirCartas));
  raiz.prepend(consulta);

  // La portada (Jugar y Reglas) sale al abrir el juego; después se vuelve a las opciones.
  let portadaVista = false;
  function inicio({ nivel = 'normal', guardada = null, nombre = '', alNombre = () => {} } = {}) {
    return new Promise((resolver) => {
      let elegido = nivel;
      const tarjeta = el('div', 'tarjeta');
      tarjeta.innerHTML = `
        <p class="sobretitulo">Parchís suizo con cartas</p>
        <h1 class="titulo">Brandi <span>Bear</span></h1>
        <div class="filete">${FLOR}</div>`;
      const campo = el('input', 'control campo-nombre');
      Object.assign(campo, { type: 'text', id: 'tu-nombre', maxLength: LARGO_NOMBRE, value: nombre, autocomplete: 'off', spellcheck: false });
      campo.setAttribute('autocapitalize', 'words');
      campo.addEventListener('input', () => alNombre(campo.value));
      campo.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault(); // que ese mismo Intro no pulse el botón: aún puede querer «Crear partida»
        jugar.focus({ preventScroll: true });
      });
      const etiquetaNombre = el('label', 'etiqueta', 'Tu nombre');
      etiquetaNombre.htmlFor = campo.id;
      const grupo = el('div', 'niveles');
      grupo.setAttribute('role', 'radiogroup');
      grupo.setAttribute('aria-label', 'Nivel de la IA');
      const etiqueta = el('p', 'etiqueta', 'Nivel de la IA');
      const botones = NIVELES.map(({ valor, nombre }) => {
        const b = boton('nivel', nombre, () => marcar(valor));
        b.setAttribute('role', 'radio');
        b.dataset.nivel = valor;
        return b;
      });
      function marcar(valor) {
        elegido = valor;
        for (const b of botones) b.setAttribute('aria-checked', String(b.dataset.nivel === valor));
      }
      marcar(elegido);
      grupo.append(...botones);
      const elegir = (accion) => () => {
        cerrarVelo(vInicio);
        resolver({ accion, nivel: elegido, nombre: campo.value });
      };
      const jugar = boton('primario', 'Jugar solo', elegir('solo'));
      const online = el('div', 'fila-online');
      online.append(boton('secundario', 'Crear partida', elegir('crear')), boton('secundario', 'Unirse', elegir('unirse')));
      const pie = el('p', 'pie', 'Solo contra las IA, o con un amigo de compañero');
      tarjeta.append(etiquetaNombre, campo, etiqueta, grupo, jugar, online);
      if (guardada) tarjeta.append(boton('enlace continuar', `Continuar la partida ${guardada}`, elegir('continuar')));
      tarjeta.append(pie, boton('enlace volver', 'Volver', () => verPortada()));

      const cartel = el('div', 'cartel', '<h1 class="titulo">Brandi <span>Bear</span></h1>');
      const entrar = boton('primario', 'Jugar', () => verOpciones());
      const botonera = el('div', 'botonera');
      botonera.append(entrar, boton('secundario ver-reglas', 'Reglas', abrirReglas));
      cartel.append(botonera);

      function poner(nodo, foco) {
        vInicio.classList.toggle('en-portada', nodo === cartel);
        vInicio.replaceChildren(nodo);
        abrirVelo(vInicio);
        requestAnimationFrame(() => foco.focus({ preventScroll: true }));
      }
      const verPortada = () => poner(cartel, entrar);
      function verOpciones() {
        portadaVista = true;
        poner(tarjeta, jugar);
      }
      if (portadaVista) verOpciones();
      else verPortada();
    });
  }

  // --- Online: código, unirse y conexión ---

  // Tarjeta con el código y el estado de la espera. Devuelve
  // {codigo(texto), estado(texto, esperando), cerrar()}.
  const vSala = velo('sala');
  function sala({ alVolver }) {
    const tarjeta = el('div', 'tarjeta');
    const codigo = el('div', 'codigo', '····');
    const estado = el('p', 'subtitulo estado');
    estado.setAttribute('role', 'status');
    tarjeta.append(el('p', 'sobretitulo', 'Código de la partida'), codigo,
      el('p', 'pie-codigo', 'Díselo a tu amigo: que pulse «Unirse» y lo escriba'), estado,
      boton('secundario', 'Volver', alVolver));
    vSala.replaceChildren(tarjeta);
    abrirVelo(vSala);
    return {
      codigo(texto) {
        codigo.textContent = texto;
        codigo.setAttribute('aria-label', [...texto].join(' '));
      },
      estado: (texto, esperando) => ponerEstado(estado, texto, esperando),
      cerrar: () => cerrarVelo(vSala),
    };
  }

  function ponerEstado(nodo, texto, esperando = false) {
    nodo.textContent = texto;
    if (esperando) nodo.append(el('span', 'puntos', '<i></i><i></i><i></i>'));
  }

  // Formulario para escribir el código. `alUnirse(texto)` en cada intento.
  // Devuelve {estado(texto, esperando), cerrar()}.
  const vUnirse = velo('unirse');
  function unirse({ codigo = '', alUnirse, alVolver }) {
    const tarjeta = el('form', 'tarjeta');
    const campo = el('input', 'control campo-codigo');
    Object.assign(campo, { type: 'text', maxLength: 8, value: codigo, autocomplete: 'off', spellcheck: false, placeholder: '····' });
    campo.setAttribute('autocapitalize', 'characters');
    campo.setAttribute('aria-label', 'Código de la partida');
    const estado = el('p', 'subtitulo estado');
    estado.setAttribute('role', 'status');
    const entrar = boton('primario', 'Unirse', () => {});
    entrar.type = 'submit';
    tarjeta.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!entrar.disabled) alUnirse(campo.value);
    });
    tarjeta.append(el('p', 'sobretitulo', 'Código de tu amigo'), campo, estado, entrar, boton('enlace', 'Volver', alVolver));
    vUnirse.replaceChildren(tarjeta);
    abrirVelo(vUnirse);
    requestAnimationFrame(() => campo.focus({ preventScroll: true }));
    return {
      estado(texto, esperando = false) {
        ponerEstado(estado, texto, esperando);
        entrar.disabled = esperando;
        campo.readOnly = esperando;
      },
      cerrar: () => cerrarVelo(vUnirse),
    };
  }

  // Aviso de conexión perdida durante la partida, con un botón; null lo quita.
  const conexion = el('div', 'panel tirar conexion');
  conexion.setAttribute('role', 'alert');
  avisos.append(conexion);
  function avisoConexion(datos) {
    if (datos) {
      conexion.replaceChildren(el('div', 'texto-tirar', datos.texto), boton('primario pequeño', datos.boton, datos.alPulsar));
    }
    mostrar(conexion, Boolean(datos));
  }

  const vFin = velo('fin');
  function fin(equipo) {
    return new Promise((resolver) => {
      const ganamos = equipo === 0;
      const tarjeta = el('div', `tarjeta ${ganamos ? 'ganamos' : 'perdemos'}`);
      tarjeta.innerHTML = `
        <div class="filete">${FLOR}</div>
        <h2 class="titulo-fin">${ganamos ? '¡Ganáis!' : 'Ganan ellos'}</h2>
        <p class="subtitulo">${ganamos ? 'Rojo y Azul, todas en casa' : 'Amarillo y Verde llegaron antes'}</p>`;
      tarjeta.append(boton('primario', 'Otra', () => {
        cerrarVelo(vFin);
        resolver('otra');
      }));
      vFin.replaceChildren(tarjeta);
      abrirVelo(vFin);
    });
  }
  const quitarFin = () => cerrarVelo(vFin);

  // Carga de la foto, las canicas y las cartas: `fraccion` de 0 a 1; null la quita.
  const vCarga = velo('carga');
  function cargando(fraccion) {
    if (fraccion === null) {
      cerrarVelo(vCarga);
      return;
    }
    if (!vCarga.firstChild) {
      vCarga.innerHTML = `<div class="tarjeta">
        <h1 class="titulo">Brandi <span>Bear</span></h1>
        <p class="subtitulo">Preparando la mesa</p>
        <div class="barra" role="progressbar" aria-label="Carga" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      </div>`;
    }
    abrirVelo(vCarga);
    const barra = vCarga.querySelector('.barra');
    barra.setAttribute('aria-valuenow', String(Math.round(fraccion * 100)));
    barra.firstChild.style.transform = `scaleX(${fraccion})`;
  }

  const vFallo = velo('fallo');
  // Se resuelve al pulsar «Reintentar».
  function falloCarga() {
    return new Promise((resolver) => {
      const tarjeta = el('div', 'tarjeta');
      tarjeta.innerHTML = `<h1 class="titulo">Brandi <span>Bear</span></h1>
        <p class="subtitulo">No se ha podido cargar la mesa. Comprueba la conexión.</p>`;
      tarjeta.append(boton('primario', 'Reintentar', () => {
        cerrarVelo(vFallo);
        resolver();
      }));
      vFallo.replaceChildren(tarjeta);
      cerrarVelo(vCarga);
      abrirVelo(vFallo);
    });
  }

  function sinWebGL() {
    const v = velo('sin-webgl');
    v.innerHTML = `<div class="tarjeta">
      <h1 class="titulo">Brandi <span>Bear</span></h1>
      <p class="subtitulo">Este navegador no puede dibujar la partida (no tiene WebGL).</p>
      <p class="pie">Ábrelo con Chrome o Safari actualizados y con la aceleración por hardware activada.</p>
    </div>`;
    abrirVelo(v);
  }

  return {
    inicio,
    aviso: ponerAviso,
    contadorSiete,
    pista,
    elegirValor,
    elegirOpcion,
    confirmarTirar,
    quitarTirar,
    fin,
    quitarFin,
    mesa,
    sala,
    unirse,
    avisoConexion,
    cargando,
    falloCarga,
    sinWebGL,
    // Para depurar: qué aviso hay.
    get claveAviso() {
      return claveAviso;
    },
  };
}
