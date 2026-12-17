import { ZenCommand } from '../../lib/core/factory.js';
const DATOS = [
  'Las abejas pueden reconocer rostros humanos.',
  'Los pulpos tienen tres corazones.',
  'La Torre Eiffel crece unos 15 cm en verano por dilatación.',
  'Los koalas tienen huellas dactilares casi idénticas a las humanas.',
  'Los flamencos nacen grises; el rosa viene de su alimentación.'
];
export default new ZenCommand('dato')
  .addAlias('fact')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const d = DATOS[Math.floor(Math.random()*DATOS.length)];
    await ctx.react('🧠');
    return ctx.reply(`🧠 *Dato:* ${d}`);
  });
