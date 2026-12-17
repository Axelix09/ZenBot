import { ZenCommand } from '../../lib/core/factory.js';
export default new ZenCommand('suerte')
  .addAlias('luck')
  .setCooldown(2)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const pct = Math.floor(Math.random()*101);
    await ctx.react('🍀');
    return ctx.reply(`🍀 Tu suerte hoy: *${pct}%*`);
  });
