// La partida online del anfitrión, guardada en su navegador para poder
// continuarla si se cierra. `almacen` es localStorage (inyectado). Si no se
// puede guardar (modo privado, sin espacio), se juega sin guardar.
const CLAVE = 'brandi-cat:partida';
const VERSION = 1;

export function crearGuardado(almacen) {
  const intentar = (fn) => {
    try {
      return fn() ?? null;
    } catch {
      return null;
    }
  };
  return {
    leer: () => intentar(() => {
      const d = JSON.parse(almacen.getItem(CLAVE));
      if (d?.v !== VERSION || !d.codigo || !d.nivel || !d.estado?.ronda) return null;
      return { codigo: d.codigo, nivel: d.nivel, estado: d.estado };
    }),
    guardar: ({ codigo, nivel, estado }) => { intentar(() => almacen.setItem(CLAVE, JSON.stringify({ v: VERSION, codigo, nivel, estado }))); },
    borrar: () => { intentar(() => almacen.removeItem(CLAVE)); },
  };
}
