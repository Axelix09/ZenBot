import { crearStalk, campo } from './_stalk.js';

export default crearStalk({
  comando: 'ghstalk',
  aliases: ['githubstalk'],
  emoji: '\ud83d\udcc2',
  titulo: 'GITHUB',
  endpoint: 'github',
  param: 'query',
  dato: 'usuario/repo de GitHub',
  ejemplo: 'torvalds/linux',
  imagen: () => null,
  filas: (d) => [
    campo('Repositorio', d.fullName),
    campo('Descripci\u00f3n', d.description),
    campo('Lenguaje', d.language),
    campo('Licencia', d.license),
    campo('\u2b50 Estrellas', d.stars),
    campo('Forks', d.forks),
    campo('Issues abiertos', d.issues),
    campo('Enlace', d.url)
  ]
});
