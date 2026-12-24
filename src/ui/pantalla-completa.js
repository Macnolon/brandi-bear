// Pantalla completa en el móvil. Módulo sin estado propio: recibe la ventana.
// Android tiene un modo que quita la barra del navegador; Safari en iPhone no
// deja, y ahí la salida es añadir el juego a la pantalla de inicio (abre sin barra
// gracias a manifest.webmanifest y a las etiquetas `apple-` de index.html).

// 'no': ordenador, o ya abierto desde el icono. 'boton': se puede pedir.
// 'icono': hay que añadirlo a la pantalla de inicio.
export function modoPantalla(ventana) {
  const { document: doc, navigator: nav } = ventana;
  if (!ventana.matchMedia('(hover: none) and (pointer: coarse)').matches) return 'no';
  const desdeIcono = nav.standalone === true || ventana.matchMedia('(display-mode: standalone)').matches;
  if (desdeIcono) return 'no';
  return doc.fullscreenEnabled && doc.documentElement.requestFullscreen ? 'boton' : 'icono';
}

// Entra o sale. Al entrar intenta dejar la pantalla en horizontal. false = no ha podido.
export async function alternarPantalla(ventana) {
  const { document: doc, screen: pantalla } = ventana;
  try {
    if (doc.fullscreenElement) await doc.exitFullscreen();
    else {
      await doc.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await pantalla.orientation?.lock?.('landscape').catch(() => {}); // no todos dejan
    }
    return true;
  } catch {
    return false;
  }
}
