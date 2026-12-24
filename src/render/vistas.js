// Desde dónde se mira la mesa: a la altura de siempre o más alta, y desde el
// sitio de quien crea la partida o el de quien se une. Cada combinación es otra
// foto; se descarga la primera vez que hace falta. Módulo sin Three.js.
export function crearVistas({ cargarFondo, cargarLuz, aplicar, fondo, luz }) {
  const guardadas = new Map([['fondo-false-false', Promise.resolve(fondo)], ['luz-false', Promise.resolve(luz)]]);
  const una = (clave, cargar) => {
    if (!guardadas.has(clave)) {
      guardadas.set(clave, cargar().catch((error) => {
        guardadas.delete(clave); // la próxima vez se vuelve a intentar
        throw error;
      }));
    }
    return guardadas.get(clave);
  };
  const cargar = ({ alta, girada }) => Promise.all([
    una(`fondo-${alta}-${girada}`, () => cargarFondo({ alta, girada })),
    una(`luz-${alta}`, () => cargarLuz({ alta })),
  ]);

  let pedida = { alta: false, girada: false };
  async function pedir(cambio) {
    const antes = pedida;
    const esta = { ...pedida, ...cambio };
    pedida = esta;
    try {
      const [f, l] = await cargar(esta);
      if (pedida === esta) aplicar({ ...esta, fondo: f, luz: l }); // si no, ya se ha pedido otra
    } catch (error) {
      if (pedida === esta) pedida = antes; // se queda la que había
      throw error;
    }
  }

  return {
    get alta() { return pedida.alta; },
    subir: (alta) => pedir({ alta }),
    // Tener lista la foto del otro sitio antes de sentarse en él.
    preparar: (girada) => cargar({ ...pedida, girada }),
    girar: (girada) => pedir({ girada }),
  };
}
