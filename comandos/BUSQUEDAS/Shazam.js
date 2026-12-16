import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { shazamSearch, shazamCharts, shazamTrack, shazamRecognize, shazamRecognizeVideo } from '../../lib/services/lux.js';

const unwrap = (message) => {
  let current = message;
  for (let i = 0; i < 5 && current; i++) {
    const wrapper = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage']
      .find((key) => current[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current || {};
};

const getQuotedMessage = (message) => {
  const body = unwrap(message);
  for (const value of Object.values(body)) {
    if (value && typeof value === 'object' && value.contextInfo?.quotedMessage) {
      return value.contextInfo.quotedMessage;
    }
  }
  return null;
};

const mediaFromMessage = (message) => {
  const body = unwrap(message);
  if (body.videoMessage) return { media: body.videoMessage, type: 'video' };
  if (body.audioMessage) return { media: body.audioMessage, type: 'audio' };
  if (body.documentMessage?.mimetype?.startsWith('video/')) return { media: body.documentMessage, type: 'video' };
  if (body.documentMessage?.mimetype?.startsWith('audio/')) return { media: body.documentMessage, type: 'audio' };
  return null;
};

const esErrorFormato = (e) => {
  if (e?.formato === true) return true;
  const msg = String(e?.message || e || '').toLowerCase();
  return /ffmpeg|no suitable format reader|unsupported feature|format reader|buffer de (audio|video) v[aá]lido|demasiado corto|no pudo extraer|no está instalado|decode|container|codec/i.test(msg);
};

const helpText = () => (
  `『 🎵 』 *ՏᎻᎪᏃᎪᎷ ՏᎬᎪᎡᴄʜ*\n\n` +
  `✦ *ᴜsᴏ:* ${ZenConfig.prefix}shazam [cancion]\n` +
  `✦ *ᴇᴊᴇᴍᴘʟᴏ:* ${ZenConfig.prefix}shazam sɪᴀ snowman\n\n` +
  `> _ʙᴜsᴄᴀ ᴄᴀɴᴄɪᴏɴᴇs ᴇɴ sʜᴀᴢᴀᴍ 🔥_\n\n` +
  `❄️ · 🎄 · ❄️`
);

const formatoTrack = (t) => [
  `🎵 *${t.title}*`,
  `👤 ${t.artist || 'Desconocido'}`,
  t.album && `💿 ${t.album}`,
  t.released && `📅 ${t.released}`,
  t.url && `🔗 ${t.url}`
].filter(Boolean).join('\n');

export default new ZenCommand('shazam')
  .addAlias('shazamsearch', 'buscarshazam', 'shazamrecon', 'shazamreconocer', 'reconocer')
  .setCooldown(5)
  .setCategory('Busquedas')
  .setUsage('<canción> | responder a un audio o video')
  .onExecute(async (ctx) => {
    const args = ctx.args.map((arg) => String(arg).toLowerCase());
    const sub = args[0] || '';
    const text = ctx.args.join(' ').trim();

    if (sub === 'chart' || sub === 'charts') {
      await ctx.react('🎵');
      try {
        const pais = args[1] || 'world';
        const items = await shazamCharts(pais, 10);
        const texto = items.map((x) => `#${x.rank} *${x.title}* — ${x.artist}`).join('\n');
        return ctx.reply(`『 🎵 』 *Տʜᴀᴢᴀᴍ ᴄʜᴀʀᴛ (${pais.toUpperCase()})*\n\n${texto}`);
      } catch (e) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e?.message || 'No pude obtener el chart de Shazam.'}`);
      }
    }

    if (sub === 'track') {
      const key = ctx.args[1];
      if (!key) return ctx.reply(`『 🎵 』 *SHAZAM TRACK*\n\n✦ *Uso:* ${ZenConfig.prefix}shazam track <key>`);
      await ctx.react('🎵');
      try {
        const it = await shazamTrack(key);
        return ctx.reply(`『 🎵 』 *SHAZAM TRACK*\n\n${formatoTrack(it)}`);
      } catch (e) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e?.message || 'No pude obtener el track de Shazam.'}`);
      }
    }

    // Reconocimiento: responde a un audio/video o envía el comando junto al medio.
    const ownMedia = mediaFromMessage(ctx.rawMsg?.message);
    const quotedMedia = mediaFromMessage(getQuotedMessage(ctx.rawMsg?.message));
    const source = ownMedia || quotedMedia;

    if (source) {
      await ctx.react('⏳');
      await ctx.reply(`『 ⏳ 』 *Identificando...*\n\n> Analizando el ${source.type === 'video' ? 'video' : 'audio'} con Shazam 🎶`);
      try {
        let buffer;
        try {
          buffer = Buffer.from(await ctx.sock.downloadMedia(source.media, source.type));
        } catch {
          buffer = Buffer.from(await ctx.sock.downloadMedia(source.media, source.type === 'video' ? 'audio' : 'video'));
        }
        if (!buffer?.length) throw new Error('No pude descargar el archivo.');
        const intentos = source.type === 'video'
          ? [() => shazamRecognizeVideo(buffer), () => shazamRecognize(buffer)]
          : [() => shazamRecognize(buffer), () => shazamRecognizeVideo(buffer)];
        let res = null;
        for (let i = 0; i < intentos.length; i++) {
          try {
            res = await intentos[i]();
            if (res) break;
          } catch (e) {
            if (i === intentos.length - 1 || !esErrorFormato(e)) throw e;
          }
        }
        if (!res) {
          await ctx.react('❌');
          return ctx.reply(`『 ❌ 』 *SIN RESULTADO*\n\n> No pude identificar la canción 😢`);
        }
        await ctx.react('✅');
        return ctx.reply(`『 🎵 』 *Տʜᴀᴢᴀᴍ ɪᴅᴇɴᴛɪꜰʏ*\n\n${formatoTrack(res)}`);
      } catch (e) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e?.message || 'No pude identificar la canción ahora 😔'}`);
      }
    }

    if (!text) {
      await ctx.react('🎵');
      return ctx.reply(helpText());
    }

    await ctx.react('⏳');
    await ctx.reply(`『 ⏳ 』 *Buscando...*\n\n> Buscando en Shazam, aguantame 🎶`);

    try {
      const res = await shazamSearch(text, 5);
      const items = Array.isArray(res) ? res : [];
      if (!items.length) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *SIN RESULTADOS*\n\n> No encontré canciones para *${text}* 😢 Probá con otro título.`);
      }
      const lines = items.map((t, i) =>
        `${i + 1}. *${t.title}* - ${t.artist}${t.album ? ` (${t.album})` : ''}`
      ).join('\n');
      await ctx.react('✅');
      return ctx.reply(`『 🎵 』 *SHAZAM*\n\n${lines}`);
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> No pude buscar en Shazam ahora 😔 Probá de nuevo.`);
    }
  });
