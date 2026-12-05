import { crearStalk, campo, siNo } from './_stalk.js';

export default crearStalk({
  comando: 'snapstalk',
  aliases: ['snapchatstalk'],
  emoji: '\ud83d\udc7b',
  titulo: 'SNAPCHAT',
  endpoint: 'snapchat',
  dato: 'usuario de Snapchat',
  ejemplo: 'djkhaled300',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Suscriptores', d.subscribers),
    campo('Verificado', siNo(d.verified)),
    campo('Sitio', d.website),
    campo('Enlace', d.url)
  ]
});
