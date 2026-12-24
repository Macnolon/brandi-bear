// Qué velos (pantallas que tapan la partida) están abiertos. Módulo puro: quien
// lo crea dice cómo se muestran y cómo esperar un fotograma.
export function crearVelos({ mostrar, alSiguienteFotograma, alCambiar }) {
  const abiertos = new Set();
  return {
    abrir(v) {
      if (abiertos.has(v)) return;
      abiertos.add(v);
      alCambiar(true);
      // Un fotograma para que se vea la transición de entrada. Con la pestaña
      // oculta tarda en llegar: puede que para entonces ya se haya cerrado.
      alSiguienteFotograma(() => {
        if (abiertos.has(v)) mostrar(v, true);
      });
    },
    cerrar(v) {
      abiertos.delete(v);
      alCambiar(abiertos.size > 0);
      mostrar(v, false);
    },
  };
}
