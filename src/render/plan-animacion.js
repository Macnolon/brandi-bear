// Plan de animación: convierte los eventos del motor en pasos con tiempo, para
// que el animador (render/animador.js) solo tenga que interpolar. Módulo puro:
// no importa Three.js, ni el DOM, ni la red.
//
// Trabaja solo con la vista (nada oculto). Sigue las canicas de `vistaAntes`
// evento a evento, así el `desde` de cada paso es donde lo dejó el anterior.
//
// Paso: { inicio, duracion, objeto, tipo, datos }, con inicio y duracion en ms
// desde el comienzo.
// - objeto: {tipo:'canica', id}, {tipo:'carta', id | null, asiento} o null (pausa).
// - tipo: 'saltos' | 'arco' | 'cruce' | 'vuelo' | 'reparto' | 'pausa'.
// - Lugares de canica: {zona, pos, color, hueco} (hueco = hueco de su cesta).
// - Lugares de carta: {zona:'mano', asiento, indice, n}, {zona:'descarte',
//   indice}, {zona:'tiradas'} o {zona:'mazo'}.
//
// Los pasos van uno detrás de otro. Excepciones, a propósito: los dos lados de
// un cambio van a la vez; las cartas de un intercambio cruzan a la vez; y las
// del reparto salen escalonadas cada `ritmo.reparto` y se cruzan en el aire
// (cada una tarda `ritmo.vueloReparto`). Un evento nunca empieza antes de que
// acabe el anterior.

import { salida } from '../game/tablero.js';

const cuantasDe = (v) => (Array.isArray(v) ? v.length : (v ?? 0));

export function planificar(eventos, vistaAntes, ritmo) {
  // Copias propias: la vista no se toca.
  const canicas = new Map(vistaAntes.canicas.map((k) => [k.id, { id: k.id, color: k.color, zona: k.zona, pos: k.pos }]));
  const asientos = vistaAntes.asientos;
  const cuantas = {};
  for (const a of asientos) cuantas[a] = cuantasDe(vistaAntes.manos[a]);
  // Ids de tu mano en orden (null cuando ya no se sabe: tras un reparto o un intercambio).
  let mano0 = Array.isArray(vistaAntes.manos[0]) ? vistaAntes.manos[0].map((c) => c.id) : null;
  let nDescarte = cuantasDe(vistaAntes.descarte);

  const pasos = [];
  let t = 0; // fin del último evento

  const lugar = (k) => ({ zona: k.zona, pos: k.pos, color: k.color, hueco: k.id % 4 });
  const canica = (id) => {
    const k = canicas.get(id);
    if (!k) throw new Error(`Plan de animación: canica desconocida ${id}`);
    return k;
  };
  const companero = (a) => vistaAntes.equipos.find((e) => e.includes(a))?.find((b) => b !== a) ?? null;
  const poner = (paso) => {
    pasos.push(paso);
    return paso.inicio + paso.duracion;
  };

  for (const ev of eventos) {
    switch (ev.tipo) {
      case 'carta': {
        const { asiento } = ev;
        const n = cuantas[asiento];
        let indice = n - 1;
        if (asiento === 0 && mano0) {
          const i = mano0.indexOf(ev.carta.id);
          if (i >= 0) indice = i;
          mano0 = mano0.filter((id) => id !== ev.carta.id);
        }
        t = poner({
          inicio: t,
          duracion: ritmo.cartaAlDescarte,
          objeto: { tipo: 'carta', id: ev.carta.id, asiento },
          tipo: 'vuelo',
          datos: {
            evento: 'carta',
            asiento,
            carta: ev.carta,
            como: ev.como,
            desde: { zona: 'mano', asiento, indice, n },
            hasta: { zona: 'descarte', indice: nDescarte },
          },
        });
        cuantas[asiento] = Math.max(0, n - 1);
        nDescarte++;
        break;
      }

      case 'sale': {
        const k = canica(ev.canica);
        const desde = lugar(k);
        k.zona = 'recorrido';
        k.pos = salida(k.color);
        t = poner({
          inicio: t,
          duracion: ritmo.vuelo,
          objeto: { tipo: 'canica', id: k.id },
          tipo: 'arco',
          datos: { evento: 'sale', desde, hasta: lugar(k) },
        });
        break;
      }

      case 'mueve': {
        const k = canica(ev.canica);
        const desde = lugar(k);
        const camino = ev.camino.map((c) => ({ zona: c.zona, pos: c.pos, color: k.color, hueco: k.id % 4 }));
        const ultima = ev.camino.at(-1);
        if (ultima) {
          k.zona = ultima.zona;
          k.pos = ultima.pos;
        }
        t = poner({
          inicio: t,
          duracion: ritmo.saltoCasilla * camino.length,
          objeto: { tipo: 'canica', id: k.id },
          tipo: 'saltos',
          datos: { evento: 'mueve', camino, desde, hasta: lugar(k) },
        });
        break;
      }

      case 'come': {
        const k = canica(ev.canica);
        const desde = lugar(k);
        k.zona = 'cesta';
        k.pos = null;
        t = poner({
          inicio: t,
          duracion: ritmo.vuelo,
          objeto: { tipo: 'canica', id: k.id },
          tipo: 'arco',
          datos: { evento: 'come', por: ev.por, desde, hasta: lugar(k) },
        });
        break;
      }

      case 'cambia': {
        const a = canica(ev.canica);
        const b = canica(ev.con);
        const la = lugar(a);
        const lb = lugar(b);
        const lado = (k, desde, hasta, signo) => ({
          inicio: t,
          duracion: ritmo.vuelo,
          objeto: { tipo: 'canica', id: k.id },
          tipo: 'cruce',
          datos: { evento: 'cambia', desde, hasta: { ...hasta, color: k.color, hueco: k.id % 4 }, lado: signo },
        });
        pasos.push(lado(a, la, lb, 1), lado(b, lb, la, -1));
        [a.zona, a.pos, b.zona, b.pos] = [b.zona, b.pos, a.zona, a.pos];
        t += ritmo.vuelo;
        break;
      }

      case 'tira': {
        const { asiento } = ev;
        const n = cuantas[asiento];
        if (n > 0) {
          t = poner({
            inicio: t,
            duracion: ritmo.vuelo,
            objeto: { tipo: 'carta', id: null, asiento },
            tipo: 'vuelo',
            datos: {
              evento: 'tira',
              asiento,
              cartas: asiento === 0 && mano0 ? [...mano0] : null,
              desde: { zona: 'mano', asiento, n },
              hasta: { zona: 'tiradas' },
            },
          });
        }
        cuantas[asiento] = 0;
        if (asiento === 0) mano0 = [];
        break;
      }

      case 'intercambio': {
        // Cada asiento da una carta a su compañero, todas a la vez. La de quien
        // ya había elegido ya no está en su mano: sale de un hueco más allá de
        // la última. Tu carta y la que recibes las resuelve el animador con la
        // vista de después.
        const { intercambio = {}, reparto } = vistaAntes.ronda;
        let alguna = false;
        for (const a of asientos) {
          const hacia = companero(a);
          if (hacia === null) continue;
          const elegida = a in intercambio;
          const n = cuantas[a];
          const suya = a === 0 && typeof intercambio[0] === 'object' ? intercambio[0] : null;
          pasos.push({
            inicio: t,
            duracion: ritmo.vuelo,
            objeto: { tipo: 'carta', id: suya?.id ?? null, asiento: a },
            tipo: 'vuelo',
            datos: {
              evento: 'intercambio',
              asiento: a,
              hacia,
              elegida,
              carta: suya,
              desde: elegida ? { zona: 'mano', asiento: a, indice: n, n: n + 1 } : { zona: 'mano', asiento: a, indice: n - 1, n },
              hasta: { zona: 'mano', asiento: hacia, indice: reparto - 1, n: reparto },
            },
          });
          alguna = true;
        }
        if (alguna) t += ritmo.vuelo;
        for (const a of asientos) cuantas[a] = reparto;
        mano0 = null;
        break;
      }

      case 'ronda': {
        // Una carta a cada asiento por vuelta, empezando por el de después del
        // repartidor.
        const { reparto, repartidor } = ev;
        const desde = asientos.indexOf(repartidor) + 1;
        const orden = asientos.map((_, i) => asientos[(desde + i) % asientos.length]);
        let k = 0;
        let ultimo = t;
        for (let indice = 0; indice < reparto; indice++) {
          for (const asiento of orden) {
            ultimo = poner({
              inicio: t + k * ritmo.reparto,
              duracion: ritmo.vueloReparto,
              objeto: { tipo: 'carta', id: null, asiento },
              tipo: 'reparto',
              datos: {
                evento: 'ronda',
                asiento,
                desde: { zona: 'mazo' },
                hasta: { zona: 'mano', asiento, indice, n: reparto },
              },
            });
            k++;
          }
        }
        t = ultimo;
        for (const a of asientos) cuantas[a] = reparto;
        mano0 = null;
        if (reparto === 6) nDescarte = 0; // el descarte vuelve al mazo
        break;
      }

      case 'fin':
        t = poner({ inicio: t, duracion: ritmo.fin, objeto: null, tipo: 'pausa', datos: { evento: 'fin', equipo: ev.equipo } });
        break;

      default:
        // entraMeta y otros: el movimiento ya se animó.
        break;
    }
  }
  return pasos;
}
