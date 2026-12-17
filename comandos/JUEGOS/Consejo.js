import { ZenCommand } from '../../lib/core/factory.js';
const CONSEJOS = [
  'Tomate un descanso de 5 minutos cada hora de estudio.',
  'Bebé agua antes de tener sed.',
  'Si algo te lleva menos de 2 minutos, hacelo ahora.',
  'Dormir bien mejora la memoria y el humor.',
  'Antes de responder un mensaje enojado, contá hasta 10.'
];
export default new ZenCommand('consejo')
  .addAlias('tip')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const c = CONSEJOS[Math.floor(Math.random()*CONSEJOS.length)];
    await ctx.react('💡');
    return ctx.reply(`💡 *Consejo:* ${c}`);
  });
