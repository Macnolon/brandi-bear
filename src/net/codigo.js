// Código corto de la partida, sin caracteres que se confundan (0 O 1 I L).
const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LARGO = 4;

export function crearCodigo() {
  let codigo = '';
  while (codigo.length < LARGO) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < 256 - (256 % LETRAS.length)) codigo += LETRAS[n % LETRAS.length]; // sin sesgo
  }
  return codigo;
}

// Lo que escribe el jugador → código, o null si no puede serlo.
export function normalizarCodigo(texto) {
  const codigo = String(texto).toUpperCase().replace(/[\s-]/g, '');
  return codigo.length === LARGO && [...codigo].every((c) => LETRAS.includes(c)) ? codigo : null;
}
