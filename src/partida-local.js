// Controlador de la partida en el navegador que la lleva: en solitario (el
// asiento 0 contra las IA del 1 y del 3, con la del 2 de compañera) o como
// anfitrión online (el 2 es otro humano, `remoto`).
// Decide quién juega y cuándo, aplica las acciones en el motor y avisa a la
// escena y a la interfaz. Módulo puro: no importa Three.js, ni el DOM, ni la
// red. El animador, el reloj y la interfaz llegan inyectados, así se prueba
// en Node.
//
// La escena y la interfaz solo reciben `vistaPara(estado, 0)`; la IA recibe
// el estado completo.

import { crearPartida, accionesLegales, aplicarAccion, vistaPara, elegirAccion } from './game/index.js';
import { crearHumano } from './humano.js';
import { tuning } from './tuning.js';

const HUMANO = 0;

export function crearPartidaLocal({
  nivel,
  semilla,
  animador,
  reloj,
  interfaz,
  ajustes = tuning,
  estadoInicial = null,
  ia = elegirAccion, // inyectable para probar los fallos de la IA
  remoto = null, // el otro humano, si juega online (`remoto` de net/anfitrion.js)
  alAplicar = () => {}, // recibe el estado tras cada acción (para guardarlo)
}) {
  let estado = estadoInicial ?? crearPartida({ modo: 'cuatro', semilla });
  const velocidadNormal = animador.velocidad ?? 1;
  let acelerado = false;
  // Animaciones en curso (jugadas y vistas previas del 7): bloquean los clics.
  let animando = 0;
  // Cola única: cada acción espera a que termine la anterior (motor y animación).
  let cola = Promise.resolve();
  let enMarcha = null;
  // Fallos seguidos de la IA por asiento, y parada si la partida no puede seguir.
  const fallosIA = {};
  let detenida = false;

  const vista = () => vistaPara(estado, HUMANO);
  const pausaIA = () => (acelerado ? 0 : ajustes.ritmo.pensarIA);
  const asientosIA = () => estado.asientos.filter((a) => a !== HUMANO && a !== remoto?.asiento);

  // Recolocar la escena o mostrar la vista sin que un fallo de la escena
  // pare la partida: se apunta en la consola y se sigue.
  function seguro(nombre, llamada, vistaRecibida) {
    try {
      llamada(vistaRecibida);
    } catch (error) {
      console.error(`Brandi Bear: falló ${nombre}`, error);
    }
  }
  const colocar = (v) => seguro('animador.colocar', (x) => animador.colocar(x), v);
  const mostrar = (v) => seguro('interfaz.mostrar', (x) => interfaz.mostrar(x), v);

  async function animar(eventos, antes, despues, opciones) {
    animando++;
    try {
      await animador.reproducir(eventos, antes, despues, opciones);
    } catch (error) {
      console.error('Brandi Bear: falló la animación', eventos, error);
      colocar(despues);
    } finally {
      animando--;
    }
  }

  // Elige (con `elegir()`, en el momento de su turno en la cola) y aplica una
  // acción, y anima sus eventos. Devuelve true si el motor la aceptó.
  function aplicar(elegir, { previa = false, tuya = false } = {}) {
    const tarea = cola.then(async () => {
      const antes = vista();
      let accion = null;
      let resultado;
      try {
        accion = elegir();
        resultado = aplicarAccion(estado, accion);
      } catch (error) {
        console.error('Brandi Bear: acción rechazada', accion, estado, error);
        colocar(antes);
        mostrar(antes);
        return false;
      }
      estado = resultado.estado;
      try {
        remoto?.paso(resultado.eventos, estado, { de: accion.asiento, tuya });
        alAplicar(estado);
      } catch (error) {
        console.error('Brandi Bear: no se pudo enviar o guardar la jugada', error);
      }
      const despues = vista();
      // Sin eventos (una elección del intercambio), solo se recoloca.
      if (resultado.eventos.length === 0) colocar(despues);
      else await animar(resultado.eventos, antes, despues, { previa });
      return true;
    });
    // La cola sigue aunque una tarea falle por algo imprevisto.
    cola = tarea.catch((error) => console.error('Brandi Bear: falló la cola', error));
    return tarea;
  }

  // Una elección de la IA con tope de reintentos: tras `reintentosIA` fallos
  // seguidos del mismo asiento se avisa en consola, se intenta tirar la mano
  // y, si tampoco es legal, se para la partida con un aviso.
  async function jugadaIA(asiento) {
    const ok = await aplicar(() => ia(estado, asiento, nivel, ajustes.ia[nivel]));
    if (ok) {
      fallosIA[asiento] = 0;
      return true;
    }
    fallosIA[asiento] = (fallosIA[asiento] ?? 0) + 1;
    if (fallosIA[asiento] < ajustes.ritmo.reintentosIA) return false;
    console.error(`Brandi Bear: la IA del asiento ${asiento} falla ${fallosIA[asiento]} veces seguidas`);
    const tirar = { tipo: 'descartar', asiento };
    const legal = estado.ronda.fase !== 'intercambio'
      && accionesLegales(estado, asiento).some((a) => a.tipo === 'descartar');
    if (legal && await aplicar(() => tirar)) {
      fallosIA[asiento] = 0;
      return true;
    }
    detenida = true;
    interfaz.aviso('errorIA');
    return false;
  }

  async function turnoIA(asiento) {
    await reloj.esperar(pausaIA());
    await jugadaIA(asiento);
  }

  // --- El otro humano, online ---

  async function turnoRemoto() {
    for (;;) {
      const accion = await remoto.elegir();
      if (accion === null && remoto.conIA()) {
        await turnoIA(remoto.asiento);
        return;
      }
      if (accion?.asiento === remoto.asiento && await aplicar(() => accion, { tuya: true })) return;
      remoto.rechazar();
    }
  }

  // --- El humano ---

  const humano = crearHumano({
    vista,
    acciones: () => accionesLegales(estado, HUMANO),
    animar,
    animando: () => animando > 0,
    colocar,
    interfaz,
    enviar(accion, opciones) {
      const previo = estado;
      // Si la tarea fallara por algo imprevisto, cuenta si el motor llegó a aplicarla.
      return aplicar(() => accion, opciones).catch(() => estado !== previo);
    },
  });

  async function turnoHumano() {
    const acciones = accionesLegales(estado, HUMANO);
    if (acciones.length === 1 && acciones[0].tipo === 'descartar') {
      await interfaz.confirmarTirar();
      await aplicar(() => acciones[0]);
      return;
    }
    await humano.esperar('juego');
  }

  // --- El ciclo ---

  // Intercambio: las IA y el humano eligen a la vez; cada elección se aplica
  // en cuanto existe (la cola las pone en fila).
  async function intercambio() {
    const eligen = asientosIA()
      .filter((a) => !(a in estado.ronda.intercambio))
      .map(async (a) => {
        // Reintenta solo si la elección falló (si salió bien, no se repite).
        let hecho = false;
        while (!hecho && !detenida) {
          await reloj.esperar(pausaIA());
          hecho = await jugadaIA(a);
        }
      });
    if (remoto && !(remoto.asiento in estado.ronda.intercambio)) eligen.push(turnoRemoto());
    if (!(HUMANO in estado.ronda.intercambio)) {
      eligen.push(humano.esperar('intercambio').then(() => {
        const { fase, intercambio: elegidas } = estado.ronda;
        if (remoto && fase === 'intercambio' && !(remoto.asiento in elegidas)) interfaz.aviso('esperaCompanero');
      }));
    }
    await Promise.all(eligen);
    await cola;
  }

  async function ciclo() {
    mostrar(vista());
    while (estado.ronda.fase !== 'fin' && !detenida) {
      await remoto?.presente();
      if (estado.ronda.fase === 'intercambio') {
        await intercambio();
        continue;
      }
      const asiento = estado.ronda.turno;
      interfaz.aviso('turno', { asiento });
      if (asiento === HUMANO) await turnoHumano();
      else if (asiento === remoto?.asiento) await turnoRemoto();
      else await turnoIA(asiento);
    }
    interfaz.seleccion(null);
    if (detenida) return null; // el aviso de error se queda en pantalla
    interfaz.aviso(null);
    interfaz.fin(estado.ganador);
    return estado.ganador;
  }

  return {
    empezar() {
      if (!enMarcha) enMarcha = ciclo();
      return enMarcha;
    },
    pulsar: humano.pulsar,
    acelerar(activo) {
      acelerado = Boolean(activo);
      animador.velocidad = acelerado ? ajustes.ritmo.acelerado : velocidadNormal;
    },
    estado: () => estado,
    vista,
  };
}
