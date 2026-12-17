import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

export default new ZenCommand('moneda')
  .addAlias('coin', 'flip')
  .setCooldown(2)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const res = Math.random() < 0.5 ? 'Cara' : 'Cruz';
    await ctx.react(res === 'Cara' ? '🪙' : '🎯');
    return ctx.reply(`『 🪙 』 *MONEDA*\n\n> Resultado: *${res}*`);
  });
