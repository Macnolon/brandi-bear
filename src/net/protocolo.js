// Mensajes entre los dos navegadores (JSON, campo `t`):
//   invitado → anfitrión
//     hola {v, ficha, nombre}   al conectar; `ficha` identifica a ese navegador al volver
//     accion {accion}   lo que quiere jugar, con los asientos de verdad
//     otra              pide otra partida al terminar
//   anfitrión → invitado
//     partida {vista, nueva, nombre}               todo lo que puede ver, para colocar la mesa; `nombre` = el del anfitrión
//     paso {eventos, vista, de, tuya}              una jugada aplicada; `tuya` si la envió él
//     llena, version                               no puede entrar
//   los dos: latido
// Si cambia algo de esto, o de las reglas, se sube VERSION.
export const VERSION = 2;
export const INVITADO = 2; // asiento de quien se une
