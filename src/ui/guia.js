// Ayudas de la selección (src/ui/seleccion.js): qué decirle al jugador en cada
// paso y a dónde lleva volver a pulsar la canica elegida. Módulo puro.

export function pista(sel) {
  if (!sel) return null;
  const { huecos, canicas } = sel.resaltar;
  switch (sel.paso) {
    case 'carta': return 'Elige una carta';
    case 'canica': return 'Elige una canica';
    case 'destino':
      if (huecos.length === 0 && canicas.length > 0) return 'Elige con qué canica la cambias';
      return huecos.length === 1 ? 'Pulsa la casilla iluminada' : 'Pulsa una casilla iluminada';
    default: return null;
  }
}

// Con un solo hueco posible, pulsar otra vez la canica elegida la lleva allí.
export function destinoUnico(sel) {
  if (sel?.paso !== 'destino' || sel.resaltar.canicas.length > 0 || sel.resaltar.huecos.length !== 1) return null;
  return { tipo: 'hueco', ...sel.resaltar.huecos[0] };
}
