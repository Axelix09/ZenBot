import { POWERED_BY } from '../../lib/media/local-document.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { an1Search, an1Download } from '../../lib/services/lux.js';
import { mkdirSync } from 'fs';
import { rm } from 'fs/promises';
import { downloadToFile } from '../../lib/runtime/download-file.js';
import { join } from 'path';
import { randomUUID } from 'crypto';

const TMP_DIR = join(process.cwd(), 'tmp', 'apks');
const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36';

async function downloadApk(url, destPath) {
  mkdirSync(join(destPath, '..'), { recursive: true });
  const { size } = await downloadToFile(url, destPath, {
    headers: { 'Referer': 'https://an1.com' },
    timeoutMs: 300000,
    userAgent: UA
  });
  if (size < 1000) throw new Error(`Archivo inválido (${size} bytes)`);
  return size;
}

export default new ZenCommand('an1')
  .setCooldown(10)
  .setCategory('Descargas')
  .setUsage('<nombre|url>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();

    if (!query) {
      await ctx.react('📱');
      return ctx.reply(
        `📱 *AN1 DOWNLOAD*\n\n` +
        `‣ *Uso:* ${ZenConfig.prefix}${ctx.commandName} <nombre>\n` +
        `> _Ejemplo: ${ZenConfig.prefix}${ctx.commandName} whatsapp_`
      );
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');
    const tmpPath = join(TMP_DIR, `${randomUUID()}.apk`);

    try {
      const isPage = /an1\.com\/\S+/i.test(query);

      if (isPage) {
        const pageUrl = query;
        const info = await an1Download(pageUrl).catch(() => null);

        if (!info?.download && !info?.downloadUrl) {
          return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada para: *${query}* 😕 Probá con otro nombre.`);
        }

        const titleStr = info.title || query;
        const developer = '';
        const versionStr = info.version || '-';
        const downloadUrl = info.download || info.downloadUrl;

        await ctx.sock.sendMessage(chatId, {
          image: await prepareOutboundMedia(info.thumb || 'https://an1.com/templates/an1/images/logo.png'),
          caption: `📱 *${titleStr}*\n` +
            `‣ *Versión:* ${versionStr}\n` +
            (developer ? `‣ *Desarrollador:* ${developer}\n` : '') +
            `‣ *Tamaño:* ${info.size || '-'}\n` +
            `‣ *Fuente:* AN1.com`
        }, { quoted: ctx.rawMsg });

        await downloadApk(downloadUrl, tmpPath);

        const fileName = `${titleStr.replace(/[^\w\s.-]/g, '').trim()} v${versionStr}.apk`;

        await ctx.sock.sendMessage(chatId, {
          document: await prepareOutboundMedia(tmpPath),
          mimetype: 'application/vnd.android.package-archive',
          fileName,
          caption: POWERED_BY
        }, { quoted: ctx.rawMsg });

        await ctx.react('✅');
        return;
      }

      const results = await an1Search(query, 8).catch(() => []);

      if (!results.length) {
        await ctx.react('❌');
        return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada para: *${query}* 😕 Probá con otro nombre.`);
      }

      const rows = results.map((item) => ({
        title: (item.title || 'App').length > 24 ? (item.title || 'App').slice(0, 24) + '...' : (item.title || 'App'),
        description: item.developer && item.developer !== 'Unknown' ? item.developer : 'AN1.com',
        id: `${ZenConfig.prefix}an1 ${item.url}`
      }));

      const buttons = [{
        type: 'single_select',
        title: '📱 Elegir app',
        sections: [{
          title: '✧ Resultados ✧',
          rows
        }]
      }];

      await ctx.react('✅');

      return ctx.sock.sendButtons(ctx.chat, {
        text: `📱 *AN1 SEARCH*\n\n‣ *Búsqueda:* ${query}\n‣ *Resultados:* ${results.length}\n\n> Seleccioná una app de la lista para descargarla`,
        footer: `${ZenConfig.botName} • Descargas`,
        buttons
      });

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar esa app de An1 😵 Probá de nuevo.`);
    } finally {
      await rm(tmpPath, { force: true }).catch(() => {});
    }
  });