// El jugador de esta pantalla, siempre el asiento 0 de su vista: espera a que
// decida, lleva su selección clic a clic y anima el 7 mientras lo reparte. Lo
// usan la partida del anfitrión (o en solitario) y la del invitado. Módulo puro.
//
// - vista(), acciones(): lo que ve y lo que puede jugar ahora.
// - animar(eventos, antes, despues, opciones), animando(), colocar(vista).
// - enviar(accion, opciones) → Promise<bool>: aplica la acción; false si se rechaza.

import { resolverTramo } from './game/movimientos.js';
import { crearSeleccion, pulsar as pulsarSeleccion } from './ui/seleccion.js';

const HUMANO = 0;

const VACIO = Object.freeze([]);

// Selección del intercambio: todas las cartas de la mano son pulsables. Tiene
// la forma de las de `seleccion.js` para que la interfaz resalte igual.
function seleccionIntercambio(vista) {
  return Object.freeze({
    paso: 'intercambio',
    carta: null,
    como: null,
    canica: null,
    tramos: VACIO,
    quedan: null,
    resaltar: Object.freeze({
      cartas: Object.freeze(vista.manos[HUMANO].map((c) => c.id)),
      valores: VACIO,
      canicas: VACIO,
      huecos: VACIO,
      opciones: VACIO,
    }),
    previa: null,
    accion: null,
  });
}

export function crearHumano({ vista, acciones, animar, animando, colocar, enviar, interfaz }) {
  // Lo que se espera del humano: null, o `{tipo: 'intercambio'|'juego', sel,
  // resolver}`. Se pone a null en cuanto su jugada está decidida.
  let espera = null;

  // Espera a que el humano decida (intercambio o jugada). Se resuelve cuando
  // su acción se ha aplicado.
  function esperarHumano(tipo) {
    return new Promise((resolver) => {
      espera = { tipo, sel: null, resolver };
      reiniciarSeleccion();
    });
  }

  function reiniciarSeleccion() {
    espera.sel = espera.tipo === 'intercambio'
      ? seleccionIntercambio(vista())
      : crearSeleccion(acciones(), vista());
    if (espera.tipo === 'intercambio') interfaz.aviso('intercambio');
    interfaz.seleccion(espera.sel);
  }

  // Aplica la acción decidida por el humano. Si el motor la rechaza, vuelve a
  // su selección inicial.
  async function decidir(accion, opciones) {
    const pendiente = espera;
    espera = null;
    const aceptada = await enviar(accion, opciones);
    if (aceptada) {
      if (espera === null) interfaz.seleccion(null); // si no, ya se le pide otra cosa
      pendiente.resolver();
    } else {
      espera = pendiente;
      reiniciarSeleccion();
    }
  }

  function pulsarIntercambio(objetivo) {
    if (objetivo?.tipo !== 'carta' || !espera.sel.resaltar.cartas.includes(objetivo.id)) return;
    interfaz.aviso(null);
    decidir({ tipo: 'intercambiar', asiento: HUMANO, carta: objetivo.id });
  }

  async function pulsarJuego(objetivo) {
    const anterior = espera.sel;
    const mia = espera;
    const nueva = pulsarSeleccion(anterior, objetivo);
    if (nueva === anterior) return;
    espera.sel = nueva;

    // El 7: cada tramo nuevo se anima como vista previa; al quitar tramos, la
    // escena se recoloca con los que quedan.
    const real = vista();
    const conPrevia = (canicas) => ({ ...real, canicas });
    if (nueva.tramos.length > anterior.tramos.length) {
      const previaAnterior = anterior.previa?.canicas ?? real.canicas;
      const tramo = nueva.tramos.at(-1);
      const r = resolverTramo({ canicas: previaAnterior }, tramo, { siete: true });
      await animar(r ? r.eventos : [], conPrevia(previaAnterior), conPrevia(nueva.previa.canicas), {});
    } else if (nueva.tramos.length < anterior.tramos.length) {
      colocar(nueva.tramos.length > 0 ? conPrevia(nueva.previa.canicas) : real);
    }

    if (espera !== mia) return; // se canceló durante la animación
    interfaz.seleccion(nueva);
    if (nueva.paso === 'completa') decidir(nueva.accion, { previa: nueva.tramos.length > 0 });
  }

  function pulsar(objetivo) {
    if (espera === null || animando()) return;
    if (espera.tipo === 'intercambio') pulsarIntercambio(objetivo);
    else pulsarJuego(objetivo);
  }

  return {
    esperar: esperarHumano,
    pulsar,
    // Deja de esperar sin jugada (la partida ha cambiado por debajo).
    cancelar() {
      if (espera === null) return;
      const { resolver } = espera;
      espera = null;
      interfaz.seleccion(null);
      resolver();
    },
  };
}
