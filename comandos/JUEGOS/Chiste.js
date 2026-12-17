import { ZenCommand } from '../../lib/core/factory.js';
const CHISTES = [
  '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
  '¿Por qué los pájaros vuelan al sur? Porque caminando tardarían mucho.',
  '¿Cuál es el colmo de un jardinero? Que su novia se llame Rosa y lo deje plantado.',
  '¿Qué le dice un pez a otro? Nada.',
  '¿Por qué el libro de matemáticas está triste? Porque tiene muchos problemas.'
];
export default new ZenCommand('chiste')
  .addAlias('joke')
  .setCooldown(2)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const c = CHISTES[Math.floor(Math.random()*CHISTES.length)];
    await ctx.react('😂');
    return ctx.reply(`😂 ${c}`);
  });
