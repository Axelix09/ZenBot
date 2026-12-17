import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

export default new ZenCommand('dado')
  .addAlias('dice', 'roll')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[cantidad de caras]')
  .onExecute(async (ctx) => {
    const caras = Math.min(Math.max(parseInt(ctx.args[0]) || 6, 2), 100);
    const resultado = Math.floor(Math.random() * caras) + 1;
    await ctx.react('🎲');
    return ctx.reply(`『 🎲 』 *DADO*\n\n> Tiraste un dado de *${caras}* caras\n> Resultado: *${resultado}*`);
  });
