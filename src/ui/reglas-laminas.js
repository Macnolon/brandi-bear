// Las láminas del tutorial «Reglas»: textos y jugadas de los gráficos. Módulo puro.
// La fuente de verdad es docs/reglas.md; tests/reglas.test.js comprueba con el
// motor que cada jugada con carta es legal y que cada una prohibida no lo es.
//
// Canicas: id = 4 · color + n (0 rojo, 1 amarillo, 2 azul, 3 verde). Casillas de 0
// a 63; la salida de cada color es 16 · color. El formato de los pasos está en
// src/ui/reglas-guion.js. `vista`: parte del tablero que se ve.

const en = (pos, recienSalida = false) => ({ zona: 'recorrido', pos, recienSalida });
const meta = (pos) => ({ zona: 'meta', pos, recienSalida: false });
const cesta = { zona: 'cesta', pos: null };
const avanzar = (canica, pasos, aMeta = false) => ({ tipo: 'avanzar', canica, pasos, meta: aMeta });
const casillas = (zona, color, posiciones) => posiciones.map((pos) => ({ zona, color, pos }));
const CUATRO = [0, 1, 2, 3];
const todasEnCesta = Object.fromEntries(Array.from({ length: 16 }, (_, id) => [id, cesta]));

export const LAMINAS = [
  {
    id: 'objetivo', titulo: 'El objetivo',
    texto: ['Saca tus canicas de la cesta, dales la vuelta entera al tablero y mételas en tu meta.',
      'No hay dados: se mueve jugando <b>cartas</b>. Juegas en pareja con quien tienes enfrente, y ganáis cuando vuestras <b>8 canicas</b> están en la meta.'],
    grafico: { tipo: 'tablero', vista: 'todo', pasos: [
      { canicas: todasEnCesta, tramos: [{ tipo: 'sacar', canica: 0 }], pie: 'Sale de la cesta…' },
      { tramos: [avanzar(0, 64)], rapido: true, pie: '…da la vuelta entera…' },
      { tramos: [avanzar(0, 4, true)], pie: '…y entra en la meta.' },
    ] },
  },
  {
    id: 'tablero', titulo: 'El tablero',
    texto: ['El recorrido tiene 64 casillas y se avanza <b>en sentido contrario a las agujas del reloj</b>.',
      'Cada color tiene su cesta, su salida y su meta. Tú juegas siempre con las de abajo.'],
    grafico: { tipo: 'tablero', vista: 'todo', pasos: [
      { canicas: todasEnCesta, marcas: casillas('cesta', 0, CUATRO), etiqueta: { texto: 'Cesta', x: 2.85, z: 4.6 }, pie: 'La cesta: aquí esperan tus cuatro canicas.' },
      { marcas: casillas('recorrido', 0, [0]), etiqueta: { texto: 'Salida', x: 2.45, z: 4.6 }, pie: 'La salida: por aquí entran al recorrido.' },
      { marcas: casillas('recorrido', 0, Array.from({ length: 64 }, (_, i) => i)), estela: true, pie: 'El recorrido: las canicas avanzan en este sentido.' },
      { marcas: casillas('meta', 0, CUATRO), etiqueta: { texto: 'Meta', x: 0, z: 2.05, clara: true }, pie: 'La meta: cuatro huecos que salen de tu salida.' },
    ] },
  },
  {
    id: 'ronda', titulo: 'La ronda',
    texto: ['Se reparten 6 cartas, en la ronda siguiente 5, luego 4, 3 y 2, y vuelta a empezar con 6.',
      'Antes de jugar, cada uno le da <b>una carta a su compañero</b> sin ver la que va a recibir. Dale algo que le haga falta: un As o un Rey si aún no ha podido salir.'],
    grafico: { tipo: 'ronda' },
  },
  {
    id: 'turno', titulo: 'Tu turno',
    texto: ['Juega una carta y mueve. Las cartas que no puedes usar se ven apagadas.',
      'Si alguna carta se puede jugar, <b>hay que jugarla</b>, aunque te perjudique. Si no se puede ninguna, tiras toda la mano y esperas a la ronda siguiente.'],
    grafico: { tipo: 'tablero', vista: 'abajo', pasos: [
      { canicas: { 0: en(1), 1: cesta, 2: cesta, 3: cesta }, mano: ['treboles-5', 'corazones-11', 'diamantes-3'], apagadas: ['corazones-11'], pie: 'Pulsa una carta…' },
      { mano: ['treboles-5', 'corazones-11', 'diamantes-3'], apagadas: ['corazones-11'], carta: 'diamantes-3', brillo: 0, pie: '…después, la canica…' },
      { mano: ['treboles-5', 'corazones-11', 'diamantes-3'], apagadas: ['corazones-11'], carta: 'diamantes-3', marcas: casillas('recorrido', 0, [4]), tramos: [avanzar(0, 3)], pie: '…y la casilla iluminada.' },
    ] },
  },
  {
    id: 'cartas', titulo: 'Las cartas',
    texto: ['El palo da igual: solo cuenta el valor.'],
    grafico: { tipo: 'cartas', cartas: [
      { archivos: ['picas-1'], nombre: 'As', efecto: 'Saca una canica, o avanza 1 u 11' },
      { archivos: ['corazones-13'], nombre: 'Rey', efecto: 'Saca una canica, o avanza 13' },
      { archivos: ['comodin'], nombre: 'Comodín', efecto: 'Vale por la carta que quieras' },
      { archivos: ['treboles-4'], nombre: 'Cuatro', efecto: 'Avanza 4 o retrocede 4' },
      { archivos: ['diamantes-7'], nombre: 'Siete', efecto: 'Reparte 7 pasos entre tus canicas' },
      { archivos: ['picas-11'], nombre: 'Jota', efecto: 'Cambia tu canica por una de otro color' },
      { archivos: ['treboles-2', 'diamantes-3', 'picas-5', 'corazones-6', 'treboles-8', 'diamantes-9', 'picas-10', 'corazones-12'], nombre: 'Las demás', efecto: 'Avanzan su número; la Reina, 12' },
    ] },
  },
  {
    id: 'sacar', titulo: 'Sacar una canica',
    texto: ['Para salir de la cesta hace falta un <b>As</b>, un <b>Rey</b> o un <b>comodín</b>.',
      'Si hay otra canica en tu salida, vuelve a su cesta. Solo si es tuya y acaba de salir no puedes sacar otra.'],
    grafico: { tipo: 'tablero', vista: 'cuadrante', pasos: [
      { canicas: { 0: cesta, 1: cesta, 2: cesta, 3: cesta }, carta: 'picas-1', tramos: [{ tipo: 'sacar', canica: 0 }], pie: 'Con un As, una canica pasa a la salida.' },
      { canicas: { 0: cesta, 1: cesta, 2: cesta, 3: cesta, 4: en(0) }, carta: 'corazones-13', tramos: [{ tipo: 'sacar', canica: 0 }], pie: 'Si hay alguien en medio, se va a su cesta.' },
    ] },
  },
  {
    id: 'comer', titulo: 'Avanzar y comer',
    texto: ['Se cuenta casilla a casilla. Pasar por encima de otra canica no le hace nada; <b>caer justo en su casilla</b> la devuelve a su cesta.',
      'Vale para todas: rivales, de tu compañero y también las tuyas.'],
    grafico: { tipo: 'tablero', vista: 'cuadrante', pasos: [
      { canicas: { 0: en(3), 4: en(6) }, carta: 'treboles-5', tramos: [avanzar(0, 5)], pie: 'Con un 5 la salta: no pasa nada.' },
      { canicas: { 0: en(3), 4: en(6) }, carta: 'diamantes-3', tramos: [avanzar(0, 3)], pie: 'Con un 3 cae encima: se la come.' },
      { canicas: { 0: en(3), 1: en(6) }, carta: 'diamantes-3', tramos: [avanzar(0, 3)], pie: 'Cuidado: también te comes las tuyas.' },
    ] },
  },
  {
    id: 'bloqueo', titulo: 'El bloqueo',
    texto: ['Una canica <b>recién salida</b> corta el paso: nadie puede saltarla, comérsela ni cambiarla, ni siquiera su dueño.',
      'Deja de bloquear en cuanto se mueve. Si más tarde vuelve a pasar por su salida, ya no bloquea.'],
    grafico: { tipo: 'tablero', vista: 'cuadrante', pasos: [
      { canicas: { 0: en(14), 4: en(16, true) }, brillo: 4, carta: 'treboles-5', tramos: [avanzar(0, 5)], prohibido: { pasos: 1, cruz: en(16) }, pie: 'Amarillo acaba de salir: no se puede pasar.' },
      { asiento: 1, carta: 'picas-2', tramos: [avanzar(4, 2)], pie: 'Amarillo se mueve…' },
      { carta: 'treboles-5', tramos: [avanzar(0, 5)], pie: '…y el camino queda libre.' },
    ] },
  },
  {
    id: 'meta', titulo: 'Entrar en la meta',
    texto: ['Se entra por tu salida, que <b>cuenta como un paso</b>. Los pasos tienen que caber justos.',
      'Dentro de la meta no se salta a otra canica ni se retrocede. Entrar no es obligatorio: también puedes pasar de largo.'],
    grafico: { tipo: 'tablero', vista: 'abajo', pasos: [
      { canicas: { 0: en(62), 1: en(61) }, carta: 'treboles-5', tramos: [avanzar(0, 5, true)], pie: 'Dos pasos hasta la salida y tres dentro.' },
      { carta: 'corazones-6', tramos: [avanzar(1, 6, true)], prohibido: { pasos: 5, meta: true, cruz: { ...meta(2), color: 0 } }, pie: 'Con un 6 no cabe: ese hueco está ocupado.' },
      { carta: 'treboles-5', tramos: [avanzar(1, 5, true)], pie: 'Con un 5 sí, justo detrás.' },
    ] },
  },
  {
    id: 'cuatro', titulo: 'El 4 y su truco',
    texto: ['El 4 es la única carta que puede ir <b>hacia atrás</b>.',
      'Con una canica recién salida es un atajo enorme: retrocede 4 y ya está a las puertas de la meta, sin dar la vuelta.'],
    grafico: { tipo: 'tablero', vista: 'abajo', pasos: [
      { canicas: { 0: en(0, true), 1: cesta, 2: cesta, 3: cesta }, carta: 'treboles-4', tramos: [{ tipo: 'retroceder', canica: 0, pasos: 4 }], pie: 'Retrocede 4 desde la salida…' },
      { carta: 'corazones-6', tramos: [avanzar(0, 6, true)], pie: '…y con un 6 entra directa en la meta.' },
    ] },
  },
  {
    id: 'siete', titulo: 'El 7',
    texto: ['Reparte los 7 pasos como quieras entre tus canicas. Hay que <b>usar los siete</b>, y no sirve para sacar.',
      'Es la carta más peligrosa: con el 7, <b>todo lo que adelantas</b> vuelve a su cesta, no solo donde caes.'],
    grafico: { tipo: 'tablero', vista: 'cuadrante', pasos: [
      { canicas: { 0: en(2), 1: en(10), 4: en(12) }, carta: 'diamantes-7', tramos: [avanzar(1, 4), avanzar(0, 3)], pie: 'Cuatro pasos con una, comiendo al pasar, y tres con la otra.' },
      { canicas: { 0: en(2), 1: en(5) }, carta: 'diamantes-7', siete: true, tramos: [avanzar(0, 7)], pie: 'Ojo: si adelantas una tuya, también se va.' },
    ] },
  },
  {
    id: 'jota', titulo: 'La Jota',
    texto: ['Cambia de sitio una canica tuya con una de <b>otro color</b>, rival o de tu compañero.',
      'No sirve con las que están en la cesta, en la meta o recién salidas. Si es tu única jugada, tienes que hacerla.'],
    grafico: { tipo: 'tablero', vista: 'cuadrante', pasos: [
      { canicas: { 0: en(3), 4: en(14) }, carta: 'picas-11', tramos: [{ tipo: 'cambiar', canica: 0, con: 4 }], pie: 'Tú adelantas once casillas y Amarillo las pierde.' },
      { canicas: { 0: en(3), 4: en(16, true) }, brillo: 4, carta: 'picas-11', tramos: [{ tipo: 'cambiar', canica: 0, con: 4 }], prohibido: { pasos: 0, cruz: en(16) }, pie: 'Recién salida no se puede cambiar.' },
    ] },
  },
  {
    id: 'ganar', titulo: 'Ganar',
    texto: ['Cuando tienes tus cuatro canicas en la meta sigues jugando, pero <b>mueves las de tu compañero</b>.',
      'Gana la pareja que mete antes las ocho. En ese momento se acaba la partida.'],
    grafico: { tipo: 'tablero', vista: 'todo', pasos: [
      { canicas: { 0: meta(0), 1: meta(1), 2: meta(2), 3: meta(3), 8: en(30), 9: meta(1), 10: meta(2), 11: meta(3) }, marcas: casillas('meta', 0, CUATRO), pie: 'Ya tienes las tuyas dentro…' },
      { carta: 'diamantes-3', brillo: 8, tramos: [avanzar(8, 3, true)], pie: '…así que tu carta mueve la de tu compañero.' },
      { marcas: [...casillas('meta', 0, CUATRO), ...casillas('meta', 2, CUATRO)], pie: 'Las ocho en la meta: habéis ganado.' },
    ] },
  },
];
