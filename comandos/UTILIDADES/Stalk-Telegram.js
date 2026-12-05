import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'tgstalk',
  aliases: ['telegramstalk'],
  emoji: '\u2708\ufe0f',
  titulo: 'TELEGRAM',
  endpoint: 'telegram',
  dato: 'usuario de Telegram',
  ejemplo: 'durov',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', d.username ? `@${d.username}` : null),
    campo('Tipo', d.type),
    campo('Descripci\u00f3n', d.description),
    campo('Suscriptores', d.subscribers || d.members),
    campo('Verificado', siNo(d.verified)),
    campo('Enlace', d.username ? `https://t.me/${d.username}` : null)
  ]
});
