// Encuadre: qué parte de la foto se ve en una ventana. Módulo puro.
//
// La foto cubre la ventana recortando lo que sobra, salvo la zona segura
// (tablero, manos y tu abanico), que siempre se ve entera: si no cabe, la foto
// se reduce y quedan bandas oscuras. Devuelve la escala (px de pantalla por px
// de la foto) y dónde cae la esquina superior izquierda de la foto.
function colocar(ventana, tamaño, inicio, fin) {
  const centrada = (ventana - tamaño) / 2;
  if (tamaño <= ventana) return centrada;
  return Math.min(Math.max(centrada, -inicio), Math.max(ventana - fin, -inicio));
}

export function encuadrar(ancho, alto, foto, segura) {
  const cubrir = Math.max(ancho / foto.ancho, alto / foto.alto);
  const escala = Math.min(cubrir, ancho / segura.ancho, alto / segura.alto);
  return {
    escala,
    x: colocar(ancho, foto.ancho * escala, segura.x * escala, (segura.x + segura.ancho) * escala),
    y: colocar(alto, foto.alto * escala, segura.y * escala, (segura.y + segura.alto) * escala),
  };
}
