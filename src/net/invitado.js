// Lado del invitado: conecta con la partida y, si se corta, vuelve a intentarlo
// hasta que se cierre. Módulo puro.
//
// abrir() → Promise<canal>; si falla, el error lleva `motivo`: 'noExiste' o
// 'sinConexion'. alEstado: 'conectando', 'conectado', 'reconectando', y los
// finales 'noExiste', 'sinConexion', 'llena' y 'version'.
import { VERSION } from './protocolo.js';
import { crearLatido } from './latido.js';

const FINALES = ['llena', 'version'];

export function crearInvitado({ abrir, ficha, nombre = '', ajustes, alMensaje, alEstado, esperar, ahora, programar }) {
  let canal = null;
  let cerrado = false;
  let pausas = 0;     // reintentos desde la última vez que entró
  let dentro = false; // llegó a entrar: a partir de ahí, un corte se reintenta

  // Una conexión de principio a fin. Devuelve por qué acabó.
  function atender(c) {
    return new Promise((resolver) => {
      const latido = crearLatido({ enviar: (m) => c.enviar(m), alPerder: () => acabar('corte'), ajustes, ahora, programar });
      function acabar(motivo) {
        if (canal !== c) return;
        canal = null;
        latido.parar();
        c.cerrar();
        resolver(motivo);
      }
      canal = c;
      c.alCerrar = () => acabar('corte');
      c.alMensaje = (m) => {
        if (canal !== c || m === null || typeof m !== 'object') return;
        latido.visto();
        if (FINALES.includes(m.t)) return acabar(m.t);
        if (m.t !== 'partida' && m.t !== 'paso') return;
        if (m.t === 'partida') {
          dentro = true;
          pausas = 0;
          alEstado('conectado');
        }
        alMensaje(m);
      };
      c.enviar({ t: 'hola', v: VERSION, ficha, nombre });
    });
  }

  return {
    async conectar() {
      alEstado('conectando');
      let fallos = 0; // seguidos sin haber entrado
      while (!cerrado) {
        let motivo;
        try {
          const c = await abrir();
          if (cerrado) {
            c.cerrar();
            return;
          }
          motivo = await atender(c);
          if (motivo === 'corte' && !dentro) motivo = 'sinConexion';
        } catch (error) {
          motivo = error.motivo ?? 'sinConexion';
          if (dentro) motivo = 'corte';
        }
        if (cerrado) return;
        if (motivo === 'sinConexion' && ++fallos < ajustes.red.intentos) {
          await esperar(ajustes.red.reintento);
          continue;
        }
        if (motivo !== 'corte') {
          alEstado(motivo);
          return;
        }
        alEstado('reconectando');
        // Cada vez más espaciados: el servidor de PeerJS bloquea a quien insiste.
        const { reintento, reintentoMax } = ajustes.red;
        await esperar(Math.min(reintento * 1.5 ** pausas++, reintentoMax));
      }
    },
    enviar: (m) => canal?.enviar(m),
    cerrar() {
      cerrado = true;
      const c = canal;
      canal = null;
      c?.cerrar();
    },
  };
}
