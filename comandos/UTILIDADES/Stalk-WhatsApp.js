import { crearStalk, campo } from './_stalk.js';

export default crearStalk({
  comando: 'wachstalk',
  aliases: ['canalstalk', 'wastalk'],
  emoji: '\ud83d\udcac',
  titulo: 'CANAL DE WHATSAPP',
  endpoint: 'whatsapp',
  param: 'query',
  dato: 'enlace de canal de WhatsApp',
  ejemplo: 'https://whatsapp.com/channel/0029Va...',
  imagen: (d) => d.avatar || null,
  filas: (d) => [
    campo('Canal', d.name),
    campo('Tipo', d.type),
    campo('Descripci\u00f3n', d.description),
    campo('Seguidores', d.followersText || d.followers),
    campo('Enlace', d.id ? `https://whatsapp.com/channel/${d.id}` : null)
  ]
});
