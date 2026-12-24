// Arranque: comprueba WebGL, carga la foto, las canicas y las cartas, monta la
// escena, la interacción con el ratón y las pantallas, y conecta el controlador
// de la partida con todo ello: en solitario, como anfitrión o como invitado.
//
// URL: ?semilla=N repite la primera partida; ?debug deja `window.brandi`
// (partida, escena, cámara y algo más para depurar).
import { tuning } from './tuning.js';
import { crearEscena } from './render/escena.js';
import { cargarRecursos, cargarFondo, cargarLuz } from './render/recursos.js';
import { vistaAlta } from './render/foto-datos-alta.js';
import { crearVistas } from './render/vistas.js';
import { crearGeometria } from './render/geometria.js';
import { crearHuecos } from './render/huecos.js';
import { crearCanicas } from './render/canicas.js';
import { crearCartas } from './render/cartas.js';
import { crearLuzTurno } from './render/luz-turno.js';
import { crearNombres } from './render/nombres.js';
import { limpiarNombre, nombresMesa } from './nombre.js';
import { crearMoneda } from './render/moneda.js';
import { crearAnimador } from './render/animador.js';
import { crearInteraccion } from './render/interaccion.js';
import { crearPantallas } from './ui/pantallas.js';
import { objetivosDe } from './ui/seleccion.js';
import { pista } from './ui/guia.js';
import { crearPartidaLocal } from './partida-local.js';
import { crearPartidaRemota } from './partida-remota.js';
import { sinRepartir } from './reparto.js';
import { crearGuardado } from './guardado.js';
import { crearAnfitrion } from './net/anfitrion.js';
import { crearInvitado } from './net/invitado.js';
import { crearCodigo, normalizarCodigo } from './net/codigo.js';
import { INVITADO } from './net/protocolo.js';
import { abrirSala, abrirCanal } from './net/peer.js';
import { crearPartida, vistaPara, leToca } from './game/index.js';

const params = new URLSearchParams(location.search);
const depurar = params.has('debug');
const pantallas = crearPantallas(document.getElementById('ui'), { colores: tuning.colores });

function hayWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const semillaAlAzar = () => Math.floor(Math.random() * 2 ** 31);
const semillaURL = () => {
  const s = params.get('semilla');
  return s !== null && /^-?\d+$/.test(s.trim()) ? Number(s) : null;
};

// Carga con reintento: no sigue hasta que está todo.
async function recursosListos() {
  for (;;) {
    try {
      pantallas.cargando(0);
      const recursos = await cargarRecursos(pantallas.cargando);
      pantallas.cargando(null);
      return recursos;
    } catch (error) {
      console.error('Brandi Bear: falló la carga', error);
      await pantallas.falloCarga();
    }
  }
}

const TEXTOS = {
  codigoMalo: 'El código son 4 letras o números',
  noExiste: 'No hay ninguna partida con ese código',
  llena: 'Esa partida ya está completa',
  version: 'Tenéis versiones distintas del juego: recargad los dos la página',
  sinConexion: 'No se ha podido conectar. Comprueba internet y prueba otra vez',
  ocupado: 'El código sigue en uso. Cierra otras pestañas del juego y prueba en un minuto',
};

// localStorage o sessionStorage, o null si el navegador no lo deja usar.
function almacen(nombre) {
  try {
    return window[nombre];
  } catch {
    return null;
  }
}

// El nombre escrito la última vez en este navegador, o ''.
const CLAVE_NOMBRE = 'brandi-cat:nombre';
const CLAVE_VISTA = 'brandi-cat:vista'; // 'normal' o 'alta': la que eligió el jugador
const recordado = (clave) => almacen('localStorage')?.getItem(clave) ?? '';
const leerNombre = () => limpiarNombre(recordado(CLAVE_NOMBRE));
function recordar(clave, valor) {
  try {
    almacen('localStorage')?.setItem(clave, valor);
  } catch { /* sin espacio o en privado: no se recuerda */ }
}

// Identifica a esta pestaña ante el anfitrión, también si se recarga.
function ficha(memoria) {
  const clave = 'brandi-cat:ficha';
  let f = memoria?.getItem(clave);
  if (!f) {
    f = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, '0')).join('');
    memoria?.setItem(clave, f);
  }
  return f;
}

async function arrancar() {
  const canvas = document.getElementById('escena');
  const recursos = await recursosListos();
  const escena = crearEscena(canvas, recursos.fondo, tuning);
  const { scene, camera } = escena;

  const geo = crearGeometria(tuning.tablero);
  const huecos = crearHuecos(geo, tuning);
  const canicas = crearCanicas(geo, camera, recursos.canicas, tuning);
  const cartas = crearCartas(geo, camera, recursos.cartas, tuning);
  scene.add(...huecos, canicas.sombras, canicas.grupo, cartas.grupo);
  const moneda = crearMoneda(recursos.moneda, tuning);
  scene.add(moneda.grupo);
  escena.alFotograma(moneda.actualizar);
  const nombres = crearNombres(escena.fondo, camera, tuning);
  const luzTurno = crearLuzTurno(escena.fondo, camera, recursos.luz, tuning);
  escena.alFotograma(luzTurno.actualizar);
  // Mirar la mesa desde más alto o como siempre, y desde el otro sitio.
  const vistas = crearVistas({
    cargarFondo,
    cargarLuz,
    fondo: recursos.fondo,
    luz: recursos.luz,
    aplicar({ alta, fondo, luz }) {
      escena.ponerFondo(fondo, ...(alta ? [vistaAlta, tuning.encuadre.seguraAlta] : []));
      canicas.mirar();
      nombres.mirar();
      luzTurno.mirar(luz);
    },
  });
  const cambiarVista = async (alta, elegida = true) => {
    try {
      await vistas.subir(alta);
      if (elegida) recordar(CLAVE_VISTA, vistas.alta ? 'alta' : 'normal');
    } catch (error) {
      console.error('Brandi Bear: no se pudo cambiar la vista', error);
      pantallas.aviso('No se ha podido cambiar la vista');
    }
  };
  if ((recordado(CLAVE_VISTA) || tuning.encuadre.vistaInicial) === 'alta') await cambiarVista(true, false);
  const animador = crearAnimador({
    canicas,
    cartas,
    moneda,
    luzTurno,
    geo,
    altura: tuning.canica.altura,
    alFotograma: escena.alFotograma,
    ajustes: tuning,
  });
  escena.alFotograma(canicas.actualizar); // después del animador: la sombra sigue a la canica

  // Lo que se puede pulsar: canicas, huecos y tu abanico (cuelga de la cámara).
  const pulsables = [canicas.grupo, ...huecos, camera];
  const interaccion = crearInteraccion({
    camera,
    canvas,
    objetos: () => pulsables,
    scene,
    alFotograma: escena.alFotograma,
    canicas,
    cartas,
    huecos,
    ajustes: tuning,
  });
  interaccion.activa = false;

  const reloj = { esperar: (ms) => new Promise((r) => setTimeout(r, ms)) };
  let partida = null;
  let nivel = 'normal';
  let nombre = leerNombre(); // el del jugador de esta pantalla
  nombres.poner(nombresMesa({ tuyo: nombre }));
  let selActual = null;
  // Carta del intercambio que se acaba de pulsar (ver `aviso` en la interfaz).
  let cartaIntercambio = null;
  const pulsar = (objetivo) => {
    cartaIntercambio = selActual?.paso === 'intercambio' && objetivo?.tipo === 'carta' ? objetivo.id : null;
    try {
      partida?.pulsar(objetivo);
    } finally {
      cartaIntercambio = null;
    }
  };
  interaccion.alPulsar(pulsar);

  // Adaptador de interfaz para el controlador. Ningún fallo del DOM o de la
  // escena sube al controlador: se apunta en la consola y se sigue.
  const seguro = (nombre, fn) => (...args) => {
    try {
      return fn(...args);
    } catch (error) {
      console.error(`Brandi Bear: falló interfaz.${nombre}`, error);
      return undefined;
    }
  };
  const interfaz = {
    // La escena la colocan el animador y el controlador; aquí no hay nada más
    // que mostrar con la vista (no hay marcador en esta capa).
    mostrar: seguro('mostrar', () => {}),
    seleccion: seguro('seleccion', (sel) => {
      selActual = sel;
      interaccion.resaltar(sel);
      pantallas.pista(pista(sel));
      pantallas.contadorSiete(sel, () => pulsar({ tipo: 'deshacer' }));
      pantallas.elegirValor(sel?.paso === 'valor' ? sel.resaltar.valores : null, (como) => pulsar({ tipo: 'valor', como }));
      pantallas.elegirOpcion(sel?.paso === 'opcion' ? sel.resaltar.opciones : null, (indice) => pulsar({ tipo: 'opcion', indice }));
    }),
    aviso: seguro('aviso', (clave, datos) => {
      pantallas.aviso(clave, datos);
      // En el intercambio, sigue encendida la de quien va a empezar; en el
      // reparto la enciende el animador.
      const v = clave === 'errorIA' ? null : partida?.vista();
      luzTurno.poner(clave === 'turno' ? datos.asiento : v ? leToca(v) : null);
      // El controlador quita el aviso del intercambio al aceptar la carta del
      // humano, pero la aplica cuando le toca en la cola (tras las pausas de
      // las IA): mientras, esa carta se queda arriba y el resto atenuado.
      if (clave === null && cartaIntercambio !== null && selActual?.paso === 'intercambio') {
        selActual = null;
        interaccion.resaltar(null);
        cartas.atenuar([cartaIntercambio]);
      }
    }),
    // Mientras se ve el aviso, toda la mano atenuada; al pulsar «Vale», normal.
    confirmarTirar: () => {
      try {
        cartas.atenuar([]);
        return pantallas.confirmarTirar().finally(() => {
          try {
            cartas.atenuar(null);
          } catch (error) {
            console.error('Brandi Bear: falló interfaz.confirmarTirar', error);
          }
        });
      } catch (error) {
        console.error('Brandi Bear: falló interfaz.confirmarTirar', error);
        return Promise.resolve();
      }
    },
    fin: seguro('fin', (equipo) => {
      interaccion.activa = false;
      alFin(equipo);
    }),
  };

  // Al terminar: la pantalla de fin y, con «Otra», partida nueva. Online lo
  // cambia para que valga el «Otra» de cualquiera de los dos.
  let alFin = (equipo) => pantallas.fin(equipo).then(() => jugar({ semilla: semillaAlAzar() })).catch(falloNueva);
  const falloNueva = (error) => console.error('Brandi Bear: falló la partida nueva', error);

  // Una partida en este navegador, con las mismas mallas: nueva (reparto animado)
  // o continuada desde `guardado`. La anterior ya terminó su ciclo.
  async function jugar({ semilla, guardado = null, anfitrion = null, alAplicar }) {
    // Toda partida empieza a velocidad normal, aunque se pulse espacio al cambiar.
    partida?.acelerar(false);
    animador.velocidad = 1;
    const estado = guardado ?? crearPartida({ modo: 'cuatro', semilla });
    const esta = crearPartidaLocal({
      nivel, semilla, animador, reloj, interfaz, ajustes: tuning, estadoInicial: estado, remoto: anfitrion?.remoto, alAplicar,
    });
    partida = esta;
    if (depurar) Object.assign(window.brandi, { semilla });
    alAplicar?.(estado);
    anfitrion?.empezar({ estado: esta.estado }, { nueva: !guardado });
    interfaz.seleccion(null);
    if (guardado) animador.colocar(esta.vista());
    else {
      const vacia = sinRepartir(esta.vista());
      animador.colocar(vacia);
      const { reparto, repartidor } = estado.ronda;
      await animador.reproducir([{ tipo: 'ronda', numero: 1, reparto, repartidor }], vacia, esta.vista());
    }
    interaccion.activa = true;
    esta.empezar().catch((error) => console.error('Brandi Bear: falló la partida', error));
  }

  // --- Online ---

  const guardado = crearGuardado(almacen('localStorage'));

  // Abre la sala: con un código nuevo, probando otro si está cogido, o con el de
  // la partida guardada, insistiendo hasta que el servidor lo suelte.
  async function abrirConCodigo(fijo, opciones, sigue) {
    const tope = Date.now() + tuning.red.ocupado;
    let fallos = 0;
    for (;;) {
      const codigo = fijo ?? crearCodigo();
      try {
        return { codigo, sala: await abrirSala(codigo, opciones) };
      } catch (error) {
        const insistir = error.motivo === 'ocupado' ? Date.now() < tope : ++fallos < tuning.red.intentos;
        if (!sigue() || !insistir) throw error;
        if (fijo || error.motivo !== 'ocupado') await reloj.esperar(tuning.red.reintento);
      }
    }
  }

  // Crear (o continuar) una partida y esperar al amigo. Se resuelve a true al
  // empezar, o a false si se vuelve al inicio.
  function serAnfitrion(continuar) {
    return new Promise((resolver) => {
      let sala = null;
      let codigo = continuar?.codigo ?? null;
      let fase = 'espera'; // 'espera' | 'jugando' | 'fuera'
      let finVisible = false;
      let quiereOtra = false;

      const alAplicar = (estado) => {
        if (estado.ronda.fase === 'fin') guardado.borrar();
        else guardado.guardar({ codigo, nivel, estado });
      };
      const otra = () => {
        finVisible = false;
        quiereOtra = false;
        pantallas.quitarFin();
        jugar({ semilla: semillaAlAzar(), anfitrion, alAplicar }).catch(falloNueva);
      };
      const anfitrion = crearAnfitrion({
        ajustes: tuning,
        nombre,
        alCambiar(estado, companero) {
          if (estado === 'conectado') nombres.poner(nombresMesa({ tuyo: nombre, companero: companero ?? '' }));
          if (fase === 'espera' && estado === 'conectado') {
            fase = 'jugando';
            tarjeta.cerrar();
            pantallas.mesa({ giro: 0, online: true });
            alFin = (equipo) => {
              if (quiereOtra) {
                otra();
                return;
              }
              finVisible = true;
              pantallas.fin(equipo).then(otra);
            };
            resolver(true);
            jugar({ semilla: semillaURL() ?? semillaAlAzar(), guardado: continuar?.estado, anfitrion, alAplicar }).catch(falloNueva);
            return;
          }
          if (fase !== 'jugando') return;
          pantallas.mesa({ giro: 0, online: estado !== 'ia' });
          pantallas.avisoConexion(estado === 'cortado' ? {
            texto: `<b>Tu compañero se ha desconectado</b> · código ${codigo}`,
            boton: 'Que siga la IA',
            alPulsar: () => anfitrion.seguirConIA(),
          } : null);
        },
        alOtra() {
          if (partida.estado().ronda.fase !== 'fin') return;
          quiereOtra = true;
          if (finVisible) otra();
        },
      });
      const tarjeta = pantallas.sala({
        alVolver() {
          fase = 'fuera';
          sala?.cerrar();
          tarjeta.cerrar();
          resolver(false);
        },
      });
      if (codigo) tarjeta.codigo(codigo);
      tarjeta.estado('Abriendo la partida', true);
      abrirConCodigo(codigo, { alCanal: (c) => anfitrion.recibir(c), ajustes: tuning }, () => fase === 'espera').then((r) => {
        if (fase === 'fuera') {
          r.sala.cerrar();
          return;
        }
        ({ sala, codigo } = r);
        tarjeta.codigo(codigo);
        tarjeta.estado('Esperando a tu compañero', true);
      }).catch((error) => {
        console.error('Brandi Bear: no se pudo abrir la partida', error);
        tarjeta.estado(TEXTOS[error.motivo] ?? TEXTOS.sinConexion);
      });
    });
  }

  // Unirse a la partida de un amigo. Igual: true al empezar, false si se vuelve.
  function serInvitado() {
    return new Promise((resolver) => {
      const memoria = almacen('sessionStorage');
      let invitado = null;
      let dentro = false;
      let fuera = false; // ha vuelto al inicio

      async function entrar(texto) {
        const codigo = normalizarCodigo(texto);
        if (!codigo) {
          formulario.estado(TEXTOS.codigoMalo);
          return;
        }
        formulario.estado('Conectando', true);
        try {
          await vistas.preparar(true);
        } catch {
          formulario.estado(TEXTOS.sinConexion);
          return;
        }
        if (fuera) return;
        memoria?.setItem('brandi-cat:codigo', codigo);
        const remota = crearPartidaRemota({ animador, interfaz, ajustes: tuning, enviar: (m) => invitado.enviar(m) });
        const este = crearInvitado({
          ajustes: tuning,
          nombre,
          ficha: ficha(memoria),
          esperar: reloj.esperar,
          abrir: () => abrirCanal(codigo, { ajustes: tuning }),
          alMensaje(m) {
            if (m.t === 'partida') {
              nombres.poner(nombresMesa({ tuyo: nombre, companero: m.nombre ?? '', unido: true }));
              pantallas.quitarFin();
              pantallas.quitarTirar();
              cartas.atenuar(null);
              interaccion.activa = true;
              // Toda partida nueva empieza a velocidad normal.
              if (m.nueva) remota.acelerar(false);
            }
            remota.recibir(m);
          },
          alEstado(estado) {
            if (este !== invitado) return;
            if (estado === 'conectado') {
              pantallas.avisoConexion(null);
              if (dentro) return;
              dentro = true;
              vistas.girar(true).catch((error) => console.error('Brandi Bear: falló la foto del otro sitio', error));
              canicas.girar(INVITADO);
              luzTurno.girar(INVITADO);
              pantallas.mesa({ giro: INVITADO, online: true });
              partida = remota;
              alFin = (equipo) => pantallas.fin(equipo).then(() => {
                pantallas.aviso('Empezando otra partida…');
                invitado.enviar({ t: 'otra' });
              });
              formulario.cerrar();
              resolver(true);
            } else if (dentro && estado !== 'conectando') {
              const seguir = estado === 'reconectando';
              pantallas.avisoConexion({
                texto: seguir ? '<b>Se ha cortado la conexión.</b> Volviendo a entrar…' : TEXTOS[estado],
                boton: 'Salir',
                alPulsar: () => location.reload(),
              });
            } else if (!dentro && TEXTOS[estado]) formulario.estado(TEXTOS[estado]);
          },
        });
        invitado = este;
        este.conectar();
      }

      const formulario = pantallas.unirse({
        codigo: memoria?.getItem('brandi-cat:codigo') ?? '',
        alUnirse: entrar,
        alVolver() {
          fuera = true;
          const i = invitado;
          invitado = null;
          i?.cerrar();
          formulario.cerrar();
          resolver(false);
        },
      });
    });
  }

  // Barra espaciadora: mantenerla acelera (sin hacer caso de la repetición).
  const esEspacio = (e) => (e.code === 'Space' || e.key === ' ') && !(e.target instanceof HTMLInputElement);
  addEventListener('keydown', (e) => {
    if (!esEspacio(e)) return;
    e.preventDefault();
    if (!e.repeat) partida?.acelerar(true);
  });
  addEventListener('keyup', (e) => {
    if (!esEspacio(e)) return;
    e.preventDefault();
    partida?.acelerar(false);
  });
  addEventListener('blur', () => partida?.acelerar(false));

  // Botón y tecla V: la otra vista de la mesa.
  pantallas.botonVista(() => cambiarVista(!vistas.alta));
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'v' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
    cambiarVista(!vistas.alta);
  });

  if (depurar) {
    window.brandi = {
      get partida() { return partida; },
      escena,
      geo,
      huecos,
      canicas,
      cartas,
      luzTurno,
      moneda,
      nombres,
      vistas,
      animador,
      interaccion,
      pantallas,
      interfaz,
      // Selección actual y sus objetivos pulsables (para pruebas con guion).
      get sel() { return selActual; },
      objetivos: () => objetivosDe(selActual),
      pulsar,
    };
  }

  // Hasta que se elige cómo jugar, el tablero de fondo ya está montado y sin repartir.
  const semilla = semillaURL() ?? semillaAlAzar();
  animador.colocar(sinRepartir(vistaPara(crearPartida({ modo: 'cuatro', semilla }), 0)));
  for (;;) {
    const anterior = guardado.leer();
    const eleccion = await pantallas.inicio({
      nivel,
      guardada: anterior?.codigo,
      nombre,
      alNombre: (texto) => nombres.poner(nombresMesa({ tuyo: texto })), // se ve mientras se escribe
    });
    nivel = eleccion.nivel;
    nombre = limpiarNombre(eleccion.nombre);
    recordar(CLAVE_NOMBRE, nombre);
    if (eleccion.accion === 'solo') {
      await jugar({ semilla });
      return;
    }
    if (eleccion.accion === 'continuar') nivel = anterior.nivel;
    const empezada = eleccion.accion === 'unirse'
      ? await serInvitado()
      : await serAnfitrion(eleccion.accion === 'continuar' ? anterior : null);
    if (empezada) return;
  }
}

if (!hayWebGL()) {
  pantallas.sinWebGL();
} else {
  arrancar().catch((error) => {
    console.error('Brandi Bear: no se pudo arrancar', error);
    pantallas.falloCarga().then(() => location.reload());
  });
}
