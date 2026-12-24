// API pública del motor de reglas. Las capas 2 a 4 solo importan de aquí.
export { crearPartida, accionesLegales, aplicarAccion, leToca } from './partida.js';
export { vistaPara } from './vista.js';
export { elegirAccion } from './ia.js';
export { eventosPara } from './vista.js';
export { girarVista, girarEventos, girarAccion } from './girar.js';
