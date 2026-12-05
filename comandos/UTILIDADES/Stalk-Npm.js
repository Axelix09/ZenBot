import { crearStalk, campo } from './_stalk.js';

export default crearStalk({
  comando: 'npmstalk',

  emoji: '\ud83d\udce6',
  titulo: 'NPM',
  endpoint: 'npm',
  param: 'query',
  dato: 'nombre de paquete de npm',
  ejemplo: 'express',
  imagen: () => null,
  filas: (d) => [
    campo('Paquete', d.name),
    campo('Versi\u00f3n', d.version),
    campo('Descripci\u00f3n', d.description),
    campo('Autor', d.author),
    campo('Licencia', d.license),
    campo('Descargas del mes', d.downloads?.lastMonth),
    campo('Versiones publicadas', d.versions),
    campo('Sitio', d.homepage),
    campo('Enlace', d.url)
  ]
});
