import { ZenCommand } from '../../lib/core/factory.js';
const TEMAS = ['más gracioso', 'más dormilón', 'más pro', 'más caótico', 'más wholesome', 'más sospechoso'];
export default new ZenCommand('top')
  .addAlias('ranking')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<tema>')
  .onExecute(async (ctx) => {
    const tema = ctx.args.join(' ') || TEMAS[Math.floor(Math.random()*TEMAS.length)];
    const miembros = (ctx.groupMembers || []).slice().sort(()=>0.5-Math.random()).slice(0,5);
    if (!miembros.length) return ctx.reply('Usá esto en un grupo para armar un top.');
    const lines = [`🏆 *Top 5 ${tema}*`, ...miembros.map((m,i)=>`${i+1}. @${m.split('@')[0]}`)];
    await ctx.react('🏆');
    return ctx.reply(lines.join('\\n'), { mentions: miembros });
  });
