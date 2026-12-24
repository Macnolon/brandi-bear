// La misma vista antes de repartir su ronda: manos vacías y las cartas en el
// mazo. Desde ella se anima el primer reparto, que no tiene evento en el motor.
export function sinRepartir(vista) {
  return {
    ...vista,
    manos: Object.fromEntries(Object.keys(vista.manos).map((a) => [a, a === '0' ? [] : 0])),
    mazo: vista.mazo + vista.asientos.length * vista.ronda.reparto,
  };
}
