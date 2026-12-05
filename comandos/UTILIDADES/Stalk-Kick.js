import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'kickstalk',

  emoji: '\ud83d\udfe9',
  titulo: 'KICK',
  endpoint: 'kick',
  dato: 'usuario de Kick',
  ejemplo: 'xqc',
  filas: (d) => [
    campo('Canal', d.username),
    campo('Bio', d.bio),
    campo('Seguidores', d.followers),
    campo('Verificado', siNo(d.verified)),
    campo('En vivo', siNo(d.live)),
    campo('\u00daltimas categor\u00edas', (d.recentCategories || []).slice(0, 3).join(', ')),
    campo('Enlace', d.url)
  ]
});
