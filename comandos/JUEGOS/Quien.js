import { ZenCommand } from '../../lib/core/factory.js';
export default new ZenCommand('quien')
  .addAlias('who')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<pregunta>')
  .onExecute(async (ctx) => {
    const pregunta = ctx.args.join(' ') || 'la culpa';
    const miembros = ctx.isGroup ? (ctx.groupMembers || []) : [ctx.sender];
    const elegido = miembros.length ? miembros[Math.floor(Math.random()*miembros.length)] : ctx.sender;
    await ctx.react('👤');
    return ctx.reply(`👤 Para "${pregunta}": @${elegido.split('@')[0]}`, { mentions: [elegido] });
  });
