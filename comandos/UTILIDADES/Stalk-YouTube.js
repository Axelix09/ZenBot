import { crearStalk, campo } from './_stalk.js';

export default crearStalk({
  comando: 'ytstalk',
  aliases: ['youtubestalk'],
  emoji: '\u25b6\ufe0f',
  titulo: 'YOUTUBE',
  endpoint: 'youtube',
  param: 'channel',
  dato: 'canal de YouTube',
  ejemplo: '@midudev',
  filas: (d) => [
    campo('Canal', d.name),
    campo('Handle', d.handle),
    campo('Suscriptores', d.subscribersText || d.subscribers),
    campo('Visitas', d.views),
    campo('Videos', d.videos),
    campo('Desde', d.joined),
    campo('Pa\u00eds', d.country),
    campo('Enlace', d.url)
  ]
});
