import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'thstalk',
  aliases: ['threadstalk'],
  emoji: '\ud83e\uddf5',
  titulo: 'THREADS',
  endpoint: 'threads',
  dato: 'usuario de Threads',
  ejemplo: 'zuck',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Seguidores', d.followers),
    campo('Publicaciones', d.threads),
    campo('Verificado', siNo(d.verified)),
    campo('Enlace', `https://www.threads.net/@${d.username}`)
  ]
});
