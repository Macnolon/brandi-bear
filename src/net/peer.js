// PeerJS: pone en contacto a los dos navegadores (servidor público de PeerJS) y
// envuelve la conexión directa como canal {enviar, cerrar, alMensaje, alCerrar}.
// Es lo único que toca la red; se descarga al crear o unirse a una partida.
const SCRIPT = './vendor/peerjs/peerjs.min.js';
const PREFIJO = 'brandi-cat-';

let carga = null;
function cargar() {
  carga ??= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.onload = () => ok(globalThis.Peer);
    s.onerror = () => { s.remove(); carga = null; mal(fallo('sinConexion')); };
    document.head.append(s);
  });
  return carga;
}

const opciones = (ajustes) => ({ config: { iceServers: ajustes.red.iceServers } });

const fallo = (motivo, causa) => Object.assign(new Error(`Conexión: ${motivo}`, { cause: causa }), { motivo });

function envolver(conexion, alCerrar = () => {}) {
  let cerrado = false;
  const canal = {
    alMensaje: null,
    alCerrar: null,
    enviar(m) {
      if (cerrado || !conexion.open) return;
      try {
        conexion.send(m);
      } catch (error) {
        console.error('Brandi Bear: no se pudo enviar', error);
      }
    },
    cerrar() {
      if (cerrado) return;
      cerrado = true;
      conexion.close();
      alCerrar();
    },
  };
  const perdido = () => {
    if (cerrado) return;
    canal.cerrar();
    canal.alCerrar?.();
  };
  conexion.on('data', (m) => { if (!cerrado) canal.alMensaje?.(m); });
  conexion.on('close', perdido);
  conexion.on('error', perdido);
  return canal;
}

// Al cerrar la página se suelta el código, para poder volver a usarlo enseguida.
const soltarAlSalir = (peer) => addEventListener('pagehide', () => peer.destroy());

// Abre la partida con ese código. Falla con motivo 'ocupado' o 'sinConexion'.
export async function abrirSala(codigo, { alCanal, ajustes }) {
  const Peer = await cargar();
  const peer = new Peer(PREFIJO + codigo, opciones(ajustes));
  await new Promise((ok, mal) => {
    const tope = setTimeout(() => mal(fallo('sinConexion')), ajustes.red.abrir);
    peer.on('open', () => { clearTimeout(tope); ok(); });
    peer.on('error', (e) => { clearTimeout(tope); mal(fallo(e.type === 'unavailable-id' ? 'ocupado' : 'sinConexion', e)); });
  }).catch((error) => { peer.destroy(); throw error; });
  soltarAlSalir(peer);
  peer.on('error', (e) => console.warn('Brandi Bear: PeerJS', e.type));
  peer.on('connection', (c) => c.on('open', () => alCanal(envolver(c))));
  // Sin el servidor la partida sigue, pero nadie podría volver a entrar.
  peer.on('disconnected', () => setTimeout(() => {
    if (!peer.destroyed && peer.disconnected) peer.reconnect();
  }, ajustes.red.reintentoMax));
  return { cerrar: () => peer.destroy() };
}

// Conecta con la partida de ese código. Falla con 'noExiste' o 'sinConexion'.
export async function abrirCanal(codigo, { ajustes }) {
  const Peer = await cargar();
  const peer = new Peer(opciones(ajustes));
  try {
    return await new Promise((ok, mal) => {
      const tope = setTimeout(() => mal(fallo('sinConexion')), ajustes.red.abrir);
      peer.on('error', (e) => { clearTimeout(tope); mal(fallo(e.type === 'peer-unavailable' ? 'noExiste' : 'sinConexion', e)); });
      peer.on('open', () => {
        const c = peer.connect(PREFIJO + codigo, { reliable: true, serialization: 'json' });
        c.on('open', () => {
          clearTimeout(tope);
          soltarAlSalir(peer);
          ok(envolver(c, () => peer.destroy()));
        });
      });
    });
  } catch (error) {
    peer.destroy();
    throw error;
  }
}
