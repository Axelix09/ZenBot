import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { rm } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { pinvid } from '../../lib/scraping/pinterest.js';

const ERROR_PIN_INDIVIDUAL = 'Pinterest ya no muestra pins individuales sin sesi\u00f3n iniciada. Prob\u00e1 con una b\u00fasqueda, ej: pinvid gatos';

export default new ZenCommand('pinvid')
  .addAlias('pin2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<b\u00fasqueda>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('\ud83d\udccc');
      return ctx.reply(
        `\ud83d\udccc *PINTEREST VIDEO*\n\n` +
        `\u2023 *Uso:* ${prefix}pinvid <b\u00fasqueda>\n` +
        `> _Ejemplo: ${prefix}pinvid gatos_`
      );
    }

    await ctx.react('\u23f3');

    const tmpDir = path.resolve('./tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const localFilePath = path.join(tmpDir, `pin_${Date.now()}_${Math.random().toString(36).substring(7)}.mp4`);

    try {
      let videos;
      try {
        videos = await pinvid(query, 5);
      } catch (e) {
        if (e.message === ERROR_PIN_INDIVIDUAL || query.includes('pinterest.com/pin/') || query.includes('pin.it')) {
          await ctx.react('\u274c');
          return ctx.reply(`\u300e \u274c \u300f *SIN SOPORTE*\n\n> Pinterest ya no muestra pins individuales sin sesi\u00f3n iniciada. Prob\u00e1 con una b\u00fasqueda: *${prefix}pinvid gatos* \ud83e\udd28`);
        }
        throw e;
      }

      const videoUrl = videos.find((item) => item?.video)?.video;
      if (!videoUrl) {
        await ctx.react('\u274c');
        return ctx.reply(`\u300e \u274c \u300f *SIN VIDEOS*\n\n> No encontr\u00e9 videos de *${query}* en Pinterest \ud83e\udd72 Prob\u00e1 con otras palabras.`);
      }

      const mediaRes = await axios.get(videoUrl, { responseType: 'stream', timeout: 120000 });
      await pipeline(mediaRes.data, fs.createWriteStream(localFilePath));
      if (!fs.existsSync(localFilePath) || fs.statSync(localFilePath).size < 1000) {
        throw new Error('Video descargado vac\u00edo o corrupto.');
      }

      await ctx.sock.sendMessage(ctx.chat, {
        video: await prepareOutboundMedia(localFilePath),
        mimetype: 'video/mp4',
        caption: `\ud83d\udccc *PINTEREST VIDEO*\n\ud83d\udd0e *${query}*`
      }, { quoted: ctx.rawMsg });

      await ctx.react('\u2705');

    } catch {
      await ctx.react('\u274c');
      return ctx.reply(`\u300e \u274c \u300f *ERROR DE DESCARGA*\n\n> No pude descargar de Pinterest \ud83d\ude1e Prob\u00e1 de nuevo.`);
    } finally {
      if (fs.existsSync(localFilePath)) {
        await rm(localFilePath, { force: true }).catch(() => {});
      }
    }
  });
