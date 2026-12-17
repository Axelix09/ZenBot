import { ZenCommand } from '../../lib/core/factory.js';
const RETOS = [
  'Mandá un audio cantando el estribillo de tu canción favorita.',
  'Cambiá tu estado de WhatsApp por una frase que elija el grupo por una hora.',
  'Contá un chiste y que el grupo lo puntúe del 1 al 10.',
  'Mandá tu mejor sticker en los próximos 30 segundos.',
  'Describí tu día usando solo tres emojis.',
  'Hablá como pirata durante los próximos tres mensajes.'
];
export default new ZenCommand('reto')
  .addAlias('challenge')
  .setCooldown(5)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const r = RETOS[Math.floor(Math.random()*RETOS.length)];
    await ctx.react('🎯');
    return ctx.reply(`🎯 *Reto:* ${r}`);
  });
