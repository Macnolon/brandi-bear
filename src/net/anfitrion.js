// Lado del anfitrión: el asiento del invitado. Acepta su conexión, le manda lo
// que puede ver y recoge sus acciones para el controlador (partida-local.js).
// Un canal es {enviar(msj), cerrar(), alMensaje, alCerrar}. Módulo puro.
//
// alCambiar(estado, nombre): 'conectado' (con el nombre que ha escrito el invitado),
// 'cortado' o 'ia' (juega la IA por él). `nombre` = el del anfitrión.
// alOtra(): el invitado pide otra partida.
import { vistaPara, eventosPara } from '../game/vista.js';
import { INVITADO, VERSION } from './protocolo.js';
import { crearLatido } from './latido.js';

export function crearAnfitrion({ ajustes, nombre = '', alCambiar = () => {}, alOtra = () => {}, ahora, programar }) {
  let canal = null;   // el del invitado, si está conectado
  let ficha = null;
  let latido = null;
  let conIA = false;
  let juego = null;   // { estado() } de la partida en marcha
  let buzon = null;   // acción recibida que aún no se ha pedido
  let pideAccion = null;
  let esperanPresente = [];

  const despedir = (c, t) => {
    c.enviar({ t });
    setTimeout(() => c.cerrar(), ajustes.red.despedida); // que dé tiempo a que llegue
  };
  const mandarPartida = (nueva) => canal?.enviar({ t: 'partida', vista: vistaPara(juego.estado(), INVITADO), nueva, nombre });

  function soltar() {
    latido?.parar();
    latido = null;
    canal = null;
    buzon = null;
  }

  function cortado(c) {
    if (c !== canal) return;
    soltar();
    c.cerrar();
    alCambiar('cortado');
  }

  function seguir() {
    const lista = esperanPresente;
    esperanPresente = [];
    for (const r of lista) r();
  }

  function entra(c, hola) {
    if (hola.v !== VERSION) return despedir(c, 'version');
    if (canal && hola.ficha !== ficha) return despedir(c, 'llena');
    // El mismo navegador que vuelve antes de que se note el corte: canal nuevo.
    const viejo = canal;
    soltar();
    viejo?.cerrar();
    canal = c;
    ficha = hola.ficha;
    conIA = false;
    latido = crearLatido({ enviar: (m) => c.enviar(m), alPerder: () => cortado(c), ajustes, ahora, programar });
    if (juego) mandarPartida(false);
    alCambiar('conectado', hola.nombre);
    seguir();
  }

  function recibir(c) {
    c.alCerrar = () => cortado(c);
    c.alMensaje = (m) => {
      if (m === null || typeof m !== 'object') return;
      if (c !== canal) {
        if (m.t === 'hola') entra(c, m);
        return;
      }
      latido.visto();
      if (m.t === 'accion') {
        if (pideAccion) {
          const r = pideAccion;
          pideAccion = null;
          r(m.accion);
        } else buzon = { accion: m.accion };
      } else if (m.t === 'otra') alOtra();
    };
  }

  return {
    recibir,
    // Empieza (o continúa) una partida: {estado()}.
    empezar(j, { nueva = false } = {}) {
      juego = j;
      buzon = null;
      mandarPartida(nueva);
    },
    seguirConIA() {
      if (canal) return;
      conIA = true;
      alCambiar('ia');
      pideAccion?.(null);
      pideAccion = null;
      seguir();
    },
    remoto: {
      asiento: INVITADO,
      // Se resuelve cuando hay alguien en el asiento: él, o la IA si así se eligió.
      presente: () => (canal || conIA ? Promise.resolve() : new Promise((r) => esperanPresente.push(r))),
      conIA: () => conIA,
      // Su próxima acción (sin comprobar), o null si le toca jugar a la IA.
      elegir() {
        if (conIA) return Promise.resolve(null);
        if (buzon) {
          const { accion } = buzon;
          buzon = null;
          return Promise.resolve(accion);
        }
        return new Promise((r) => { pideAccion = r; });
      },
      paso: (eventos, estado, { de, tuya }) => canal?.enviar({
        t: 'paso', eventos: eventosPara(eventos), vista: vistaPara(estado, INVITADO), de, tuya,
      }),
      // Su acción no valía: se le manda la mesa como está y vuelve a elegir.
      rechazar: () => mandarPartida(false),
    },
  };
}
