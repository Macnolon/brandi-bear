// Desde qué sitio se mira la mesa: el de quien crea la partida o el de quien se
// une (girada). Cada uno es otra foto; la segunda se descarga la primera vez que
// hace falta. Módulo sin Three.js.
export function crearVistas({ cargarFondo, aplicar, fondo }) {
  const guardadas = new Map([[false, Promise.resolve(fondo)]]);
  // Tener lista la foto del otro sitio antes de sentarse en él.
  const preparar = (girada) => {
    if (!guardadas.has(girada)) {
      guardadas.set(girada, cargarFondo({ girada }).catch((error) => {
        guardadas.delete(girada); // la próxima vez se vuelve a intentar
        throw error;
      }));
    }
    return guardadas.get(girada);
  };
  let pedida = 0;
  return {
    preparar,
    async girar(girada) {
      const esta = ++pedida;
      const foto = await preparar(girada);
      if (esta === pedida) aplicar(foto); // si no, ya se ha pedido otra
    },
  };
}
