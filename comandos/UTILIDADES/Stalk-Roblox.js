import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'rbxstalk',
  aliases: ['robloxstalk'],
  emoji: '\ud83c\udfae',
  titulo: 'ROBLOX',
  endpoint: 'roblox',
  param: 'query',
  dato: 'usuario o id de Roblox',
  ejemplo: 'Roblox',
  imagen: (d) => d.headshot || d.avatar || null,
  filas: (d) => [
    campo('Nombre', d.displayName),
    campo('Usuario', `@${d.username}`),
    campo('Descripci\u00f3n', d.description),
    campo('Seguidores', d.followers),
    campo('Siguiendo', d.following),
    campo('Amigos', d.friends),
    campo('Desde', String(d.created || '').slice(0, 10)),
    campo('Baneado', siNo(d.banned)),
    campo('Enlace', d.url)
  ]
});
