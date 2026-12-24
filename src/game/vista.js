// Vista de la partida para un asiento: lo que ese jugador puede ver. Las
// manos ajenas, el mazo y las tiradas se reducen a su número de cartas, y el
// intercambio solo dice quién ha elegido (salvo la carta propia). Sin `azar`,
// para no poder predecir el mazo. Función pura: no modifica el estado.

export function vistaPara(estado, asiento) {
  const { azar: _azar, ...resto } = estado;
  const propio = String(asiento);

  const manos = Object.fromEntries(
    Object.entries(estado.manos).map(([a, mano]) => [a, a === propio ? mano : mano.length]),
  );
  const intercambio = Object.fromEntries(
    Object.entries(estado.ronda.intercambio).map(([a, carta]) => [a, a === propio ? carta : true]),
  );

  return {
    ...resto,
    manos,
    mazo: estado.mazo.length,
    tiradas: estado.tiradas.length,
    ronda: { ...estado.ronda, intercambio },
  };
}

// Lo que se puede contar de cada evento a cualquier jugador. Un campo nuevo no
// sale hasta que se añade aquí, y un evento desconocido es un error.
const CAMPOS = {
  carta: ['asiento', 'carta', 'como'], // una carta jugada se ve
  tira: ['asiento'],                   // la mano tirada va boca abajo
  intercambio: [],
  ronda: ['numero', 'reparto', 'repartidor'],
  mueve: ['canica', 'camino'],
  sale: ['canica'],
  come: ['canica', 'por'],
  cambia: ['canica', 'con'],
  entraMeta: ['canica'],
  fin: ['equipo'],
};

export function eventosPara(eventos) {
  return eventos.map((ev) => {
    const campos = CAMPOS[ev.tipo];
    if (!campos) throw new Error('Evento desconocido: ' + ev.tipo);
    return Object.fromEntries(['tipo', ...campos].filter((k) => k in ev).map((k) => [k, ev[k]]));
  });
}
