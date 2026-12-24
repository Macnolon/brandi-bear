// Sitio de cada carta de tu mano, en coordenadas de la cámara (x derecha, y
// arriba, z hacia atrás). Módulo puro. Las medidas del abanico están en
// píxeles de la foto: un arco cuyo centro queda muy por debajo de la ventana.
export function lugaresAbanico(n, ajustes, foto) {
  const ab = ajustes.abanico;
  const lejos = (ajustes.ancho * foto.focal) / ab.anchoPx; // a esta distancia la carta mide anchoPx
  return Array.from({ length: n }, (_, i) => {
    const t = (i - (n - 1) / 2) * ab.paso;
    const px = ab.centro.x + ab.radio * Math.sin(t);
    const py = ab.centro.y - ab.radio * Math.cos(t);
    const d = lejos - i * ab.capa;
    return {
      x: ((px - foto.centro.x) / foto.focal) * d,
      y: ((foto.centro.y - py) / foto.focal) * d,
      z: -d,
      giro: -t,
    };
  });
}
