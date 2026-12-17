import { ZenCommand } from '../../lib/core/factory.js';
const CUMPLIDOS = [
  'Tenés una sonrisa que ilumina el chat.',
  'Sos de las personas que hacen mejor el día.',
  'Tu energía es contagiosa (en el buen sentido).',
  'Tenés un talento natural para hacer reír.',
  'Eres más genial de lo que crees.'
];
export default new ZenCommand('cumplido')
  .addAlias('compliment')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[@user]')
  .onExecute(async (ctx) => {
    const target = ctx.mentioned?.[0] || ctx.sender;
    const c = CUMPLIDOS[Math.floor(Math.random()*CUMPLIDOS.length)];
    await ctx.react('💖');
    return ctx.reply(`💖 @${target.split('@')[0]}: ${c}`, { mentions: [target] });
  });
