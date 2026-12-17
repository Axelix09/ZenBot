import { ZenCommand } from '../../lib/core/factory.js';
export default new ZenCommand('elegir')
  .addAlias('choose', 'pick')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<op1>, <op2>, ...')
  .onExecute(async (ctx) => {
    const opciones = ctx.args.join(' ').split(/,|\||\bo\b/i).map(s=>s.trim()).filter(Boolean);
    if (opciones.length < 2) return ctx.reply('Dame al menos 2 opciones separadas por coma: elegir pizza, sushi');
    const elegida = opciones[Math.floor(Math.random()*opciones.length)];
    await ctx.react('🤔');
    return ctx.reply(`🤔 Elijo: *${elegida}*`);
  });
