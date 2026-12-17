import { ZenCommand } from '../../lib/core/factory.js';
const VERDADES = [
  '¿Cuál fue tu peor cita?',
  '¿Qué secreto nunca le contaste a nadie?',
  '¿A quién del grupo le mandarías un mensaje ahora mismo?',
  '¿Cuál es tu hábito más raro?',
  '¿Qué harías si fueras invisible por un día?'
];
export default new ZenCommand('verdad')
  .addAlias('truth')
  .setCooldown(5)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const v = VERDADES[Math.floor(Math.random()*VERDADES.length)];
    await ctx.react('🤫');
    return ctx.reply(`🤫 *Verdad:* ${v}`);
  });
