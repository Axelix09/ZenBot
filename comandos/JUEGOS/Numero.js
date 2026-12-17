import { ZenCommand } from '../../lib/core/factory.js';
export default new ZenCommand('numero')
  .addAlias('randomnum')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[min] [max]')
  .onExecute(async (ctx) => {
    const min = parseInt(ctx.args[0]) || 1;
    const max = parseInt(ctx.args[1]) || 100;
    const n = Math.floor(Math.random()*(max-min+1))+min;
    await ctx.react('🔢');
    return ctx.reply(`🔢 Número: *${n}* (${min}-${max})`);
  });
