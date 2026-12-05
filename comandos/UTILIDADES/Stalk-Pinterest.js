import { crearStalk, campo } from './_stalk.js';

export default crearStalk({
  comando: 'pinstalk',
  aliases: ['pintereststalk'],
  emoji: '\ud83d\udccc',
  titulo: 'PINTEREST',
  endpoint: 'pinterest',
  dato: 'usuario de Pinterest',
  ejemplo: 'pinterest',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Seguidores', d.followers),
    campo('Siguiendo', d.following),
    campo('Pines', d.pins),
    campo('Tableros', d.boards),
    campo('Vistas del mes', d.monthlyViews),
    campo('Sitio', d.website),
    campo('Enlace', `https://pinterest.com/${d.username}`)
  ]
});
