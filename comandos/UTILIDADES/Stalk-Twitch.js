import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'twitchstalk',
  aliases: ['ttv'],
  emoji: '\ud83d\udfe3',
  titulo: 'TWITCH',
  endpoint: 'twitch',
  dato: 'canal de Twitch',
  ejemplo: 'ninja',
  filas: (d) => [
    campo('Canal', d.name || d.login),
    campo('Usuario', d.login ? `@${d.login}` : null),
    campo('Descripci\u00f3n', d.description),
    campo('Seguidores', d.followers),
    campo('Partner', siNo(d.partner)),
    campo('En vivo', siNo(d.live)),
    campo('\u00daltimo stream', d.lastBroadcast?.title),
    campo('Desde', String(d.created || '').slice(0, 10)),
    campo('Enlace', d.url)
  ]
});
