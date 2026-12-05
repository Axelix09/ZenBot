import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'mcstalk',
  aliases: ['minecraftstalk', 'mcperfil'],
  emoji: '\u26cf\ufe0f',
  titulo: 'MINECRAFT',
  endpoint: 'minecraft',
  param: 'query',
  dato: 'nick de Minecraft',
  ejemplo: 'Notch',
  imagen: (d) => d.avatar || d.skin || null,
  filas: (d) => [
    campo('Nick', d.username),
    campo('UUID', d.uuid),
    campo('Modelo', d.model === 'slim' ? 'slim (Alex)' : 'classic (Steve)'),
    campo('Capa', siNo(d.cape)),
    campo('Perfil', `https://namemc.com/profile/${d.username}`)
  ]
});
