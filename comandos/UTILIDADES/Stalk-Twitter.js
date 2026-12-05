import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'twstalk',
  aliases: ['twitterstalk', 'xstalk'],
  emoji: '\ud83d\udc26',
  titulo: 'X (TWITTER)',
  endpoint: 'twitter',
  dato: 'usuario de X',
  ejemplo: 'elonmusk',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Ubicaci\u00f3n', d.location),
    campo('Seguidores', d.followers),
    campo('Siguiendo', d.following),
    campo('Tweets', d.tweets),
    campo('Likes', d.likes),
    campo('Desde', String(d.joined || '').slice(0, 10)),
    campo('Cuenta protegida', siNo(d.protected)),
    campo('Enlace', d.url)
  ]
});
