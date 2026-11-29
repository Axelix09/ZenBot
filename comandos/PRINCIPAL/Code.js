import { ZenCommand } from '../../lib/core/factory.js';
import { getSettings } from '../../lib/services/admin-store.js';

const portalUrl = () => getSettings().portalUrl || 'https://luxinfinity.vercel.app/zenbot';

export default new ZenCommand('code')
  .setCooldown(8)
  .setCategory('principal')
  .setUsage('')
  .onExecute(async (ctx) => {
    return ctx.reply(
      `『 ✦ 』 *TU PROPIO ZENBOT*\n\n` +
      `> Podés crear y vincular tu propio sub-bot desde el portal oficial 🚀\n\n` +
      `> 🔗 ${portalUrl()}\n\n` +
      `> Ingresá tu número con código de país, pedí tu código\n` +
      `> de vinculación y seguí los pasos que te muestra la web.\n` +
      `> Es un sub-bot por número y se administra desde WhatsApp.`
    );
  });
