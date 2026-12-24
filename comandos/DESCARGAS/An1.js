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

const VIGENCIA_MS = 10 * 60 * 1000;
const MAX_RESULTADOS = 8;

const ultimas = new Map();

const clave = (ctx) => ctx.sender ? `${ctx.chat}:${ctx.sender}` : ctx.chat;

const esUrlAn1 = (texto) => /^https?:\/\/(?:www\.)?an1\.com\//i.test(texto);

const guardar = (ctx, resultados) => {
  ultimas.set(clave(ctx), { resultados, hasta: Date.now() + VIGENCIA_MS });
  if (ultimas.size > 500) ultimas.clear();
};

const elegida = (ctx, numero) => {
  const guardado = ultimas.get(clave(ctx));
  if (!guardado || guardado.hasta < Date.now()) return null;
  return guardado.resultados[numero - 1] || null;
};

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
  .addAlias('android1')
  .setUsage('<nombre|url|número>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();

    if (!query) {
      await ctx.react('📱');
      return ctx.reply(
        `📱 *AN1 DOWNLOAD*\n\n` +
        `‣ *Uso:* ${ZenConfig.prefix}${ctx.commandName} <nombre>\n` +
        `> _Ejemplo: ${ZenConfig.prefix}${ctx.commandName} whatsapp_\n` +
        `> _O elegí un número de una búsqueda reciente: ${ZenConfig.prefix}${ctx.commandName} 1_`
      );
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');
    const tmpPath = join(TMP_DIR, `${randomUUID()}.apk`);

    try {
      let info = null;
      let developer = '';
      let pageUrl = null;

      if (/^\d{1,2}$/.test(query)) {
        const item = elegida(ctx, Number(query));
        if (!item) {
          await ctx.react('❌');
          return ctx.reply(`『 ⚠️ 』 *SIN BÚSQUEDA RECIENTE*\n\n> No tengo una búsqueda reciente tuya. Buscá primero por nombre.`);
        }
        developer = item.developer && item.developer !== 'Unknown' ? item.developer : '';
        pageUrl = item.url;
        info = await an1Download(pageUrl);
      } else if (esUrlAn1(query)) {
        pageUrl = query;
        info = await an1Download(pageUrl);
      } else {
        const results = await an1Search(query, MAX_RESULTADOS).catch(() => []);

        if (!results.length) {
          await ctx.react('❌');
          return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada para: *${query}* 😕 Probá con otro nombre.`);
        }

        guardar(ctx, results);

        const rows = results.map((item, i) => ({
          title: (item.title || 'App').length > 24 ? (item.title || 'App').slice(0, 24) + '...' : (item.title || 'App'),
          description: item.developer && item.developer !== 'Unknown' ? item.developer : 'AN1.com',
          id: `${ZenConfig.prefix}an1 ${i + 1}`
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
      }

      if (!info?.download && !info?.downloadUrl) {
        await ctx.react('❌');
        return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada para: *${query}* 😕 Probá con otro nombre.`);
      }

      const titleStr = info.title || query;
      const versionStr = info.version || '-';
      const downloadUrl = info.download || info.downloadUrl;
      const sizeStr = info.size || '-';

      await ctx.sock.sendMessage(chatId, {
        image: await prepareOutboundMedia(info.thumb || 'https://an1.com/templates/an1/images/logo.png'),
        caption: `📱 *${titleStr}*\n` +
          `‣ *Versión:* ${versionStr}\n` +
          (developer ? `‣ *Desarrollador:* ${developer}\n` : '') +
          `‣ *Tamaño:* ${sizeStr}\n` +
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

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar esa app de An1 😵 Probá de nuevo.`);
    } finally {
      await rm(tmpPath, { force: true }).catch(() => {});
    }
  });