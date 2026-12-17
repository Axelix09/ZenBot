import { ZenCommand } from '../../lib/core/factory.js';
export default new ZenCommand('calificar')
  .addAlias('rate')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<algo>')
  .onExecute(async (ctx) => {
    const texto = ctx.args.join(' ').slice(0, 80);
    if (!texto) return ctx.reply('Uso: calificar mi nuevo peinado');
    const nota = (Math.random()*10).toFixed(1);
    await ctx.react('⭐');
    return ctx.reply(`⭐ "${texto}"\nLe pongo un *${nota}/10*`);
  });
