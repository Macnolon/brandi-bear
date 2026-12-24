// Controlador de la partida en el navegador del invitado. No tiene el estado de
// verdad: anima los pasos que manda el anfitrión, en orden, y le envía lo que
// su jugador quiere hacer. Todo lo que recibe se gira media vuelta, así la
// escena y la interfaz lo tratan como el asiento 0. Mismo uso que
// partida-local.js. Módulo puro.

import { accionesLegales, girarVista, girarEventos, girarAccion } from './game/index.js';
import { crearHumano } from './humano.js';
import { sinRepartir } from './reparto.js';
import { INVITADO } from './net/protocolo.js';

export function crearPartidaRemota({ animador, interfaz, ajustes, enviar }) {
  let vista = null;
  let cola = [];
  let procesando = false;
  let animando = 0;
  let esperando = false; // se espera que el jugador decida
  let envio = null;      // acción enviada sin respuesta: {previa, resolver}
  let terminada = false;
  const velocidadNormal = animador.velocidad ?? 1;

  function colocar(v) {
    try {
      animador.colocar(v);
    } catch (error) {
      console.error('Brandi Bear: falló animador.colocar', error);
    }
  }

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

  function responder() {
    const e = envio;
    envio = null;
    e?.resolver(true);
    return e;
  }

  const humano = crearHumano({
    vista: () => vista,
    acciones: () => accionesLegales(vista, 0),
    animar,
    animando: () => animando > 0,
    colocar,
    interfaz,
    enviar: mandar,
  });

  function mandar(accion, { previa = false } = {}) {
    return new Promise((resolver) => {
      envio = { previa, resolver };
      enviar({ t: 'accion', accion: girarAccion(accion, INVITADO) });
    });
  }

  // Deja lo que el jugador tuviera a medias: la mesa ha cambiado sin él.
  function interrumpir() {
    responder();
    humano.cancelar();
    esperando = false;
  }

  async function ponerPartida(m) {
    interrumpir();
    terminada = false;
    vista = girarVista(m.vista, INVITADO);
    interfaz.mostrar(vista);
    if (!m.nueva) {
      colocar(vista);
      return;
    }
    const vacia = sinRepartir(vista);
    const { numero, reparto, repartidor } = vista.ronda;
    colocar(vacia);
    await animar([{ tipo: 'ronda', numero, reparto, repartidor }], vacia, vista, {});
  }

  async function ponerPaso(m) {
    const antes = vista;
    const despues = girarVista(m.vista, INVITADO);
    const eventos = girarEventos(m.eventos, INVITADO);
    let previa = false;
    if (m.tuya) previa = envio?.previa ?? false;
    else if (m.de === INVITADO) {
      // La IA jugó por él mientras no estaba: se quita lo que tuviera a medias.
      interrumpir();
      colocar(antes);
    }
    vista = despues;
    if (eventos.length === 0) colocar(despues);
    else await animar(eventos, antes, despues, { previa });
    if (m.tuya) {
      responder();
      esperando = false;
    }
  }

  async function procesar() {
    if (procesando) return;
    procesando = true;
    while (cola.length > 0) {
      const m = cola.shift();
      if (m.t === 'partida') await ponerPartida(m);
      else if (vista) await ponerPaso(m);
    }
    procesando = false;
    actuar();
  }

  // Con todo animado: de quién es el turno y, si es suyo, a elegir.
  function actuar() {
    const { fase, turno, intercambio } = vista.ronda;
    if (fase === 'fin') {
      if (terminada) return;
      terminada = true;
      interfaz.seleccion(null);
      interfaz.aviso(null);
      interfaz.fin(vista.ganador);
      return;
    }
    if (esperando) return;
    if (fase === 'intercambio') {
      if (0 in intercambio) {
        interfaz.aviso(2 in intercambio ? null : 'esperaCompanero');
        return;
      }
      esperando = true;
      humano.esperar('intercambio');
      return;
    }
    interfaz.aviso('turno', { asiento: turno });
    if (turno !== 0) return;
    esperando = true;
    const acciones = accionesLegales(vista, 0);
    if (acciones.length === 1 && acciones[0].tipo === 'descartar') {
      const { ronda } = vista;
      Promise.resolve(interfaz.confirmarTirar()).then(() => {
        if (vista.ronda === ronda) mandar(acciones[0]);
      });
    } else humano.esperar('juego');
  }

  return {
    // Mensajes 'partida' y 'paso' del anfitrión.
    recibir(m) {
      if (m.t === 'partida') cola = []; // lo anterior ya no hace falta
      cola.push(m);
      // Con mucho retraso (pestaña dormida), se salta a lo último.
      if (cola.length > ajustes.red.atrasoMaximo) cola = [{ t: 'partida', vista: cola.at(-1).vista, nueva: false }];
      procesar().catch((error) => console.error('Brandi Bear: falló la partida', error));
    },
    pulsar: humano.pulsar,
    acelerar(activo) {
      animador.velocidad = activo ? ajustes.ritmo.acelerado : velocidadNormal;
    },
    vista: () => vista,
  };
}
