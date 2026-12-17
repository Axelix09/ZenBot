import { ZenCommand } from '../../lib/core/factory.js';
const ANIMALES = ['Zorro', 'Halcón', 'Tigre', 'Oso', 'Lobo', 'Búho', 'Pulpo', 'Cóndor', 'Yaguareté', 'Carpincho', 'Pingüino', 'Delfín'];
const ADJ = ['Veloz', 'Misterioso', 'Furioso', 'Tranquilo', 'Legendario', 'Nocturno', 'Intrépido', 'Sabio', 'Dormilón', 'Imposible', 'Elegante', 'Curioso'];
export default new ZenCommand('apodo')
  .addAlias('alias')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[@user]')
  .onExecute(async (ctx) => {
    const target = ctx.mentioned?.[0] || ctx.sender;
    const apodo = `el ${ANIMALES[Math.floor(Math.random()*ANIMALES.length)]} ${ADJ[Math.floor(Math.random()*ADJ.length)]}`;
    await ctx.react('🏷️');
    return ctx.reply(`🏷️ @${target.split('@')[0]} ahora es *${apodo}*`, { mentions: [target] });
  });
