// Vigila un canal: manda un latido cada cierto tiempo y avisa si hace mucho que
// no llega nada (WebRTC puede tardar muchísimo en notar un corte). Módulo puro.
const cadaTanto = (fn, ms) => {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
};

export function crearLatido({ enviar, alPerder, ajustes, ahora = Date.now, programar = cadaTanto }) {
  let visto = ahora();
  const parar = programar(() => {
    if (ahora() - visto > ajustes.red.limite) {
      parar();
      alPerder();
    } else enviar({ t: 'latido' });
  }, ajustes.red.latido);
  return { visto: () => { visto = ahora(); }, parar };
}
