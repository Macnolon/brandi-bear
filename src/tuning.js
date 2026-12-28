// Todos los números ajustables del juego viven aquí.
export const tuning = {
  render: { pixelRatioMax: 2, fondo: '#0e0b09' }, // fondo: bandas cuando la foto no llena la ventana
  // Medidas de los huecos de la foto, en unidades del tablero (y = 0 es su
  // cara). Si cambian, hay que regenerar el fondo con tools/fondo/exportar.py.
  tablero: {
    mitad: 5.1,             // del centro a la fila de casillas de fuera
    radioHueco: 0.215,
    radioCentro: 2.4,       // hueco redondo del mazo y el descarte
    meta: { inicio: 4.6, paso: 0.58 },
    cesta: { separacion: 0.8, paso: 0.58 }, // desde la salida
    mesa: -0.6,             // altura de la mesa
    mazo: { x: -0.84, z: -0.66 },
    descarte: { x: 1.11, z: -0.56 },
  },
  // Parte de la foto (en sus píxeles) que nunca se recorta: tablero, manos y tu abanico.
  encuadre: { segura: { x: 70, y: 210, ancho: 1395, alto: 690 } },
  // pensarIA = lo que espera la IA antes de cada jugada, en ms.
  ritmo: { pensarIA: 700, saltoCasilla: 110, vuelo: 450, cartaAlDescarte: 400, reparto: 70, acelerado: 3, pasoMaximo: 0.05,
           // Fallos seguidos de la IA de un asiento antes de rendirse (se tira la mano o se para).
           reintentosIA: 3,
           // Animaciones (render/plan-animacion.js y render/animador.js). Duraciones en ms:
           // vueloReparto = vuelo de cada carta del reparto (salen cada `reparto` ms y se
           // cruzan en el aire); fin = pausa antes de la pantalla de fin. Alturas en
           // unidades de la escena sobre el reposo: alturaSalto = arco de cada casilla,
           // alturaArco = sale, come y cambia; alturaVuelo = cartas. cruceLateral = cuánto
           // se apartan de lado las dos canicas de un cambio para no atravesarse.
           // Curvas: 'lineal', 'suave' (smoothstep) o 'cubica' (ease-in-out cúbica).
           vueloReparto: 320, fin: 900, alturaSalto: 0.16, alturaArco: 0.9, alturaVuelo: 1.1,
           cruceLateral: 0.35, curvaSalto: 'suave', curvaVuelo: 'cubica' },
  camara: { cerca: 5, lejos: 100, fondo: 60 }, // la perspectiva es la de la foto (render/foto-datos.js y foto-datos-alta.js)
  cartas: {
    ancho: 1.3, alto: 1.82,
    grosor: 0.006,          // una carta suelta (se ve el canto)
    radio: 0.078,           // esquinas redondeadas
    segmentosEsquina: 6,
    canto: '#d8ccb4',
    // Tu mano (render/abanico.js), en píxeles de la foto: arco de `radio` alrededor
    // de `centro`, `paso` rad entre cartas. capa = paso en profundidad.
    // jugable y levantar, en unidades: lo que suben las jugables y la señalada.
    abanico: { anchoPx: 158, centro: { x: 836, y: 1772 }, radio: 900, paso: 0.112, capa: 0.03,
               jugable: 0.066, levantar: 0.181, ordenRender: 10 },
    atenuado: 0.5,          // brillo de las cartas no jugables (1 = normal)
    // Manos ajenas boca abajo en la mesa, por asiento: abanico alrededor de un
    // punto, de cara al centro del tablero.
    manos: {
      1: { x: 8.7, z: -3.1, radio: 2.4, paso: 0.19 },
      2: { x: -8.13, z: -5.66, radio: 2.2, paso: 0.15 },
      3: { x: -8.18, z: 3.73, radio: 2.5, paso: 0.19 },
    },
    capa: 0.012,            // separación en altura entre las cartas de una mano
    pila: { grosorCarta: 0.0045, giro: 0.035, cartasPorTextura: 8, canto: '#e6dbc4', raya: '#a89a7e' },
    descarte: { giro: 0.14 },  // giro máximo de cada carta del descarte (rad), fijo por posición
    // Tiradas: boca abajo y de través, asomando por detrás del mazo y el descarte.
    tiradas: { x: 0.13, z: -1.5, giro: 1.51 },
    // Luz de la foto en cada sitio (sRGB, multiplica la imagen de la carta).
    tonos: { mano: [0.95, 0.88, 0.79], señalada: [1, 0.95, 0.88], centro: [0.9, 0.8, 0.7],
             1: [0.84, 0.78, 0.76], 2: [0.78, 0.64, 0.52], 3: [0.86, 0.76, 0.66] },
    sombra: { margen: 0.16, x: 0.05, z: 0.06, opacidad: 0.6 },
  },
  canica: {
    radio: 0.245,
    altura: 0.1,            // centro en reposo sobre la cara del tablero
    segmentos: 48,
    // Sombra en el tablero: radio, desplazamiento, opacidad en reposo; con la
    // altura se separa (alejar) y se aclara y agranda (difuminar).
    sombra: { radio: 0.35, x: 0.1, z: 0.05, y: 0.002, opacidad: 0.55, alejar: 0.35, difuminar: 0.8 },
  },
  // Resaltados de lo pulsable (render/interaccion.js): anillo en las casillas y
  // resplandor detrás de las canicas. Por estado (normal, bajo el ratón, canica
  // elegida): color y opacidad. tamaño = lado del plano del anillo y del
  // resplandor; pulso = vaivén de la opacidad del anillo (0 lo quita) con su periodo en s;
  // holguraPx = distancia en píxeles a la que un clic aún cuenta; elevacion =
  // altura sobre el tablero; aureolas = anillos creados de antemano.
  // Canica bajo el ratón: colorCanicaEncima y tamañoEncima de su resplandor;
  // aclararCanica = cuánto se aclara ella misma (1 = nada).
  // colorHueco = borde de las casillas de destino.
  resaltado: { colorHueco: '#ffffff', color: '#ffd23c', opacidad: 0.95, colorEncima: '#ffd23c', opacidadEncima: 1,
               colorElegida: '#fff6df', opacidadElegida: 1,
               colorCanicaEncima: '#fff3a0', tamañoEncima: 1.25, aclararCanica: 1.7,
               tamaño: 0.86, tamañoCanica: 0.95, tamañoElegida: 0.95, pulso: 0.3, periodoPulso: 1.8,
               holguraPx: 16, elevacion: 0.004, aureolas: 40 },
  colores: ['#c8352f', '#e2b23a', '#2f6fc8', '#3a9a5b'], // por asiento: rojo, amarillo, azul, verde
  // Luz bajo el tablero en el lado de quien juega (render/luz-turno.js), de su
  // color. resplandor = parte que no depende de la madera; fundido = s que tarda
  // en pasar de uno a otro; ancho = por asiento, distancia al centro del lado
  // hasta la que va entera y donde se apaga del todo (unidades del tablero);
  // el tuyo es más ancho porque tus cartas tapan el centro. fuerza = por asiento.
  luzTurno: { intensidad: 1.5, resplandor: 0.3, fundido: 0.14, fuerza: [3, 0.9, 1.3, 1.1],
              ancho: [[3.4, 5.6], [0.8, 3.4], [0.8, 3.6], [0.8, 3.4]] },
  // Moneda de quien reparte (render/moneda.js), en unidades del tablero. sitios =
  // dónde descansa en la mesa, por asiento; tonos = luz de la foto en cada uno;
  // recorte = parte de la imagen que ocupa la moneda; duracion (ms) y altura
  // del salto al cambiar de ronda.
  moneda: { radio: 0.58, grosor: 0.1, recorte: 0.95, canto: ['#b98a3e', '#3a2410'], duracion: 900, altura: 1.6,
            sitios: { 0: { x: 5.09, z: 6.28 }, 1: { x: 7.34, z: 0 }, 2: { x: -6.05, z: -7.45 }, 3: { x: -7.3, z: 0.54 } },
            tonos: { 0: [0.95, 0.86, 0.76], 1: [0.8, 0.74, 0.7], 2: [0.72, 0.6, 0.48], 3: [0.84, 0.74, 0.64] },
            sombra: { radio: 1.3, x: 0.07, z: 0.06, opacidad: 0.7 } },
  // Nombres marcados a fuego en el tablero (render/nombres.js), en unidades del
  // tablero. sitios = centro del adorno por asiento; base y raya = de ahí a la línea de
  // la letra y a la raya con la flor; anchoMax = si no cabe, la letra se reduce; bordeIzquierdo = hasta dónde
  // puede llegar el de la izquierda sin tocar las canicas. quemado, tostado y halo =
  // cuánto queda de cada color (rojo, verde, azul) en el trazo, cerca y algo más lejos.
  nombres: { letra: 0.56, anchoMax: 3, base: 0.12, raya: 0.42, bordeIzquierdo: -4.57,
             sitios: { 0: { x: 3.4, z: 3.65 }, 1: { x: 3.1, z: -3.5 }, 2: { x: -3.1, z: -3.5 }, 3: { x: -3.4, z: 3.65 } },
             quemado: [0.30, 0.20, 0.14], tostado: [0.77, 0.62, 0.52], halo: [0.91, 0.82, 0.76] },
  // Gráficos del tutorial (src/ui/reglas*.js), en ms. entrada = antes de mover; reposo =
  // mínimo tras el movimiento; saltoRapido = por casilla en la vuelta entera; cruz = lo
  // que se ve la cruz antes de volver; marca = entre un aro y el siguiente; leerBase y
  // leerLetra = tiempo para leer el pie.
  reglas: { entrada: 800, reposo: 1500, saltoCasilla: 260, saltoRapido: 60, vuelo: 750, cruz: 900, marca: 45,
            leerBase: 1400, leerLetra: 45 },
  // Partida online (src/net/), en ms. latido = cada cuánto se avisa de que se
  // sigue ahí; limite = silencio que se da por corte; reintento = pausa antes de
  // volver a conectar, que crece hasta reintentoMax; abrir = lo que se espera a que conecte; intentos = veces
  // que se prueba antes de decir que no se puede; despedida = margen
  // para que llegue el último mensaje; ocupado = lo que se insiste en recuperar
  // el código al continuar. atrasoMaximo = jugadas sin ver antes de saltar a la última.
  red: { latido: 2000, limite: 9000, reintento: 2000, reintentoMax: 15000, abrir: 8000, intentos: 3, despedida: 500, ocupado: 90000, atrasoMaximo: 8,
         // Para que los dos navegadores averigüen su dirección. Los servidores de paso
         // (TURN) que trae PeerJS ya no existen: si las dos redes no permiten la
         // conexión directa, habría que añadir aquí uno propio.
         iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
  // Pesos de la IA por nivel (ver docs/superpowers/specs/2026-11-04-capa-1-reglas-design.md).
  ia: {
    facil:   { ruido: 40, avance: 1, meta: 20, sacar: 8,  comer: 10, bloquear: 3, comidaPropia: 15, expuesta: 1, cartaValiosa: 2, companero: 0.3 },
    normal:  { ruido: 4,  avance: 1, meta: 25, sacar: 10, comer: 14, bloquear: 4, comidaPropia: 20, expuesta: 5, cartaValiosa: 4, companero: 0.6 },
    dificil: { ruido: 0,  avance: 1, meta: 30, sacar: 12, comer: 16, bloquear: 5, comidaPropia: 25, expuesta: 8, cartaValiosa: 6, companero: 1.0 },
  },
};
