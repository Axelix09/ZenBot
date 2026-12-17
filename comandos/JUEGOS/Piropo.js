import { ZenCommand } from '../../lib/core/factory.js';
const PIROPOS = [
  'Si fueras una fruta serías una fina-manzana.',
  '¿Tienes mapa? Porque me pierdo en tus ojos.',
  'No soy Wi-Fi, pero siento conexión.',
  'Eres como una canción pegadiza: no puedo sacarte de la cabeza.',
  'Tu mirada tiene mejor señal que cualquier Wi-Fi.'
];
export default new ZenCommand('piropo')
  .addAlias('flirt')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[@user]')
  .onExecute(async (ctx) => {
    const target = ctx.mentioned?.[0] || ctx.sender;
    const p = PIROPOS[Math.floor(Math.random()*PIROPOS.length)];
    await ctx.react('😘');
    return ctx.reply(`😘 @${target.split('@')[0]}: ${p}`, { mentions: [target] });
  });
