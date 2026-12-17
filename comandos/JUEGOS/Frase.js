import { ZenCommand } from '../../lib/core/factory.js';
const FRASES = [
  'El único modo de hacer un gran trabajo es amar lo que haces. — Steve Jobs',
  'No cuentes los días, haz que los días cuenten. — Muhammad Ali',
  'La vida es lo que pasa mientras estás ocupado haciendo otros planes. — John Lennon',
  'Sé el cambio que quieres ver en el mundo. — Gandhi',
  'No importa lo lento que vayas mientras no te detengas. — Confucio'
];
export default new ZenCommand('frase')
  .addAlias('quote')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const f = FRASES[Math.floor(Math.random()*FRASES.length)];
    await ctx.react('💬');
    return ctx.reply(`💬 ${f}`);
  });
