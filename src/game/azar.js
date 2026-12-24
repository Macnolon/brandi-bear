// Azar con semilla (mulberry32). Funciones puras: el estado es un uint32 y
// cada llamada devuelve el estado nuevo, así una partida se puede repetir.

// Estado inicial a partir de una semilla.
export function crearAzar(semilla) {
  return semilla >>> 0;
}

// Devuelve [numero en [0,1), azarNuevo].
export function siguiente(azar) {
  const a = (azar + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a >>> 0];
}

// Devuelve [entero en [0,n), azarNuevo].
export function entero(azar, n) {
  const [numero, nuevo] = siguiente(azar);
  return [Math.floor(numero * n), nuevo];
}

// Fisher-Yates sobre una copia. No toca `lista`.
export function barajar(lista, azar) {
  const copia = lista.slice();
  let a = azar;
  for (let i = copia.length - 1; i > 0; i--) {
    let j;
    [j, a] = entero(a, i + 1);
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return [copia, a];
}
