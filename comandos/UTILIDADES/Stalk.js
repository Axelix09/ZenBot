import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { stalkProfile, igStalk, tiktokStalk } from '../../lib/services/scrapers.js';

const campo = (etiqueta, valor) =>
  valor === undefined || valor === null || valor === '' ? null : `✦ *${etiqueta}:* ${valor}`;

const siNo = (valor) =>
  valor === undefined || valor === null ? null : valor ? 'Sí' : 'No';

const crearStalk = ({ comando, aliases = [], emoji, titulo, endpoint, param = 'username', dato, ejemplo, filas, imagen = (d) => d.avatar || d.headshot || d.image || null }) =>
  new ZenCommand(comando)
    .addAlias(...aliases)
    .setCooldown(5)
    .setCategory('tools')
    .setUsage(`<${dato}>`)
    .onExecute(async (ctx) => {
      const valor = ctx.args.join(' ').trim().replace(/^@/, '');
      const prefix = ZenConfig.prefix;

      if (!valor) {
        await ctx.react('⚠️');
        return ctx.reply(
          `*DATO REQUERIDO*\n\n` +
          `> Indicá ${dato}\n` +
          `> _Ejemplo: ${prefix}${comando} ${ejemplo}_`
        );
      }

      await ctx.react('⏳');

      try {
        const d = await stalkProfile(endpoint, valor);
        const caption = `『 ${emoji} 』 *${titulo}*\n\n` + filas(d).filter(Boolean).join('\n');

        await ctx.react('✅');

        const foto = imagen(d);
        if (foto) {
          return ctx.sock.sendMessage(ctx.chat, {
            image: await prepareOutboundMedia(foto),
            caption
          }, { quoted: ctx.rawMsg }).catch(() => ctx.reply(caption));
        }
        return ctx.reply(caption);

      } catch (e) {
        await ctx.react('❌');
        return ctx.reply(
          `*PERFIL NO ENCONTRADO*\n\n` +
          `> No pude obtener la información de *${valor}*` +
          (e?.message ? `\n> ${e.message}` : '')
        );
      }
    });

export const kickstalk = crearStalk({
  comando: 'kickstalk',
  emoji: '🟩',
  titulo: 'KICK',
  endpoint: 'kick',
  dato: 'usuario de Kick',
  ejemplo: 'xqc',
  filas: (d) => [
    campo('Canal', d.username),
    campo('Bio', d.bio),
    campo('Seguidores', d.followers),
    campo('Verificado', siNo(d.verified)),
    campo('En vivo', siNo(d.live)),
    campo('Últimas categorías', (d.recentCategories || []).slice(0, 3).join(', ')),
    campo('Enlace', d.url)
  ]
});

export const mcstalk = crearStalk({
  comando: 'mcstalk',
  aliases: ['minecraftstalk', 'mcperfil'],
  emoji: '⛏️',
  titulo: 'MINECRAFT',
  endpoint: 'minecraft',
  param: 'query',
  dato: 'nick de Minecraft',
  ejemplo: 'Notch',
  imagen: (d) => d.avatar || d.skin || null,
  filas: (d) => [
    campo('Nick', d.username),
    campo('UUID', d.uuid),
    campo('Modelo', d.model === 'slim' ? 'slim (Alex)' : 'classic (Steve)'),
    campo('Capa', siNo(d.cape)),
    campo('Perfil', `https://namemc.com/profile/${d.username}`)
  ]
});

export const npmstalk = crearStalk({
  comando: 'npmstalk',
  emoji: '📦',
  titulo: 'NPM',
  endpoint: 'npm',
  param: 'query',
  dato: 'nombre de paquete de npm',
  ejemplo: 'express',
  imagen: () => null,
  filas: (d) => [
    campo('Paquete', d.name),
    campo('Versión', d.version),
    campo('Descripción', d.description),
    campo('Autor', d.author),
    campo('Licencia', d.license),
    campo('Descargas del mes', d.downloads?.lastMonth),
    campo('Versiones publicadas', d.versions),
    campo('Sitio', d.homepage),
    campo('Enlace', d.url)
  ]
});

export const pinstalk = crearStalk({
  comando: 'pinstalk',
  aliases: ['pintereststalk'],
  emoji: '📌',
  titulo: 'PINTEREST',
  endpoint: 'pinterest',
  dato: 'usuario de Pinterest',
  ejemplo: 'pinterest',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Seguidores', d.followers),
    campo('Siguiendo', d.following),
    campo('Pines', d.pins),
    campo('Tableros', d.boards),
    campo('Vistas del mes', d.monthlyViews),
    campo('Sitio', d.website),
    campo('Enlace', `https://pinterest.com/${d.username}`)
  ]
});

export const rbxstalk = crearStalk({
  comando: 'rbxstalk',
  aliases: ['robloxstalk'],
  emoji: '🎮',
  titulo: 'ROBLOX',
  endpoint: 'roblox',
  param: 'query',
  dato: 'usuario o id de Roblox',
  ejemplo: 'Roblox',
  imagen: (d) => d.headshot || d.avatar || null,
  filas: (d) => [
    campo('Nombre', d.displayName),
    campo('Usuario', `@${d.username}`),
    campo('Descripción', d.description),
    campo('Seguidores', d.followers),
    campo('Siguiendo', d.following),
    campo('Amigos', d.friends),
    campo('Desde', String(d.created || '').slice(0, 10)),
    campo('Baneado', siNo(d.banned)),
    campo('Enlace', d.url)
  ]
});

export const snapstalk = crearStalk({
  comando: 'snapstalk',
  aliases: ['snapchatstalk'],
  emoji: '👻',
  titulo: 'SNAPCHAT',
  endpoint: 'snapchat',
  dato: 'usuario de Snapchat',
  ejemplo: 'djkhaled300',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Suscriptores', d.subscribers),
    campo('Verificado', siNo(d.verified)),
    campo('Sitio', d.website),
    campo('Enlace', d.url)
  ]
});

export const tgstalk = crearStalk({
  comando: 'tgstalk',
  aliases: ['telegramstalk'],
  emoji: '✈️',
  titulo: 'TELEGRAM',
  endpoint: 'telegram',
  dato: 'usuario de Telegram',
  ejemplo: 'durov',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', d.username ? `@${d.username}` : null),
    campo('Tipo', d.type),
    campo('Descripción', d.description),
    campo('Suscriptores', d.subscribers || d.members),
    campo('Verificado', siNo(d.verified)),
    campo('Enlace', d.username ? `https://t.me/${d.username}` : null)
  ]
});

export const thstalk = crearStalk({
  comando: 'thstalk',
  aliases: ['threadstalk'],
  emoji: '🧵',
  titulo: 'THREADS',
  endpoint: 'threads',
  dato: 'usuario de Threads',
  ejemplo: 'zuck',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Seguidores', d.followers),
    campo('Publicaciones', d.threads),
    campo('Verificado', siNo(d.verified)),
    campo('Enlace', `https://www.threads.net/@${d.username}`)
  ]
});

export const twitchstalk = crearStalk({
  comando: 'twitchstalk',
  aliases: ['ttv'],
  emoji: '🟣',
  titulo: 'TWITCH',
  endpoint: 'twitch',
  dato: 'canal de Twitch',
  ejemplo: 'ninja',
  filas: (d) => [
    campo('Canal', d.name || d.login),
    campo('Usuario', d.login ? `@${d.login}` : null),
    campo('Descripción', d.description),
    campo('Seguidores', d.followers),
    campo('Partner', siNo(d.partner)),
    campo('En vivo', siNo(d.live)),
    campo('Último stream', d.lastBroadcast?.title),
    campo('Desde', String(d.created || '').slice(0, 10)),
    campo('Enlace', d.url)
  ]
});

export const twstalk = crearStalk({
  comando: 'twstalk',
  aliases: ['twitterstalk', 'xstalk'],
  emoji: '🐦',
  titulo: 'X (TWITTER)',
  endpoint: 'twitter',
  dato: 'usuario de X',
  ejemplo: 'elonmusk',
  filas: (d) => [
    campo('Nombre', d.name),
    campo('Usuario', `@${d.username}`),
    campo('Bio', d.bio),
    campo('Ubicación', d.location),
    campo('Seguidores', d.followers),
    campo('Siguiendo', d.following),
    campo('Tweets', d.tweets),
    campo('Likes', d.likes),
    campo('Desde', String(d.joined || '').slice(0, 10)),
    campo('Cuenta protegida', siNo(d.protected)),
    campo('Enlace', d.url)
  ]
});

export const wachstalk = crearStalk({
  comando: 'wachstalk',
  aliases: ['canalstalk', 'wastalk'],
  emoji: '💬',
  titulo: 'CANAL DE WHATSAPP',
  endpoint: 'whatsapp',
  param: 'query',
  dato: 'enlace de canal de WhatsApp',
  ejemplo: 'https://whatsapp.com/channel/0029Va...',
  imagen: (d) => d.avatar || null,
  filas: (d) => [
    campo('Canal', d.name),
    campo('Tipo', d.type),
    campo('Descripción', d.description),
    campo('Seguidores', d.followersText || d.followers),
    campo('Enlace', d.id ? `https://whatsapp.com/channel/${d.id}` : null)
  ]
});

export const ytstalk = crearStalk({
  comando: 'ytstalk',
  aliases: ['youtubestalk'],
  emoji: '▶️',
  titulo: 'YOUTUBE',
  endpoint: 'youtube',
  param: 'channel',
  dato: 'canal de YouTube',
  ejemplo: '@midudev',
  filas: (d) => [
    campo('Canal', d.name),
    campo('Handle', d.handle),
    campo('Suscriptores', d.subscribersText || d.subscribers),
    campo('Visitas', d.views),
    campo('Videos', d.videos),
    campo('Desde', d.joined),
    campo('País', d.country),
    campo('Enlace', d.url)
  ]
});

export const ghstalk = crearStalk({
  comando: 'ghstalk',
  aliases: ['githubstalk'],
  emoji: '📂',
  titulo: 'GITHUB',
  endpoint: 'github',
  param: 'query',
  dato: 'usuario/repo de GitHub',
  ejemplo: 'torvalds/linux',
  imagen: () => null,
  filas: (d) => [
    campo('Repositorio', d.fullName),
    campo('Descripción', d.description),
    campo('Lenguaje', d.language),
    campo('Licencia', d.license),
    campo('Estrellas', d.stars),
    campo('Forks', d.forks),
    campo('Issues abiertos', d.issues),
    campo('Enlace', d.url)
  ]
});

export const igstalk = new ZenCommand('igstalk')
  .addAlias('instagramstalk')
  .setCooldown(3)
  .setCategory('tools')
  .setUsage('<usuario>')
  .onExecute(async (ctx) => {
    const [username] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!username) {
      await ctx.react('⚠️');
      return ctx.reply(
        `*USUARIO REQUERIDO*\n\n` +
        `> Indicá el nombre de usuario de Instagram\n` +
        `> _Ejemplo: ${prefix}igstalk cristiano_`
      );
    }

    await ctx.react('⏳');

    try {
      const d = await igStalk(username);

      const caption = `*INSTAGRAM*\n\n` +
        `✦ *Nombre:* ${d.fullName}\n` +
        `✦ *Usuario:* @${d.username}\n` +
        `✦ *Bio:* ${d.bio || '—'}\n` +
        `✦ *Posts:* ${d.posts}\n` +
        `✦ *Seguidores:* ${d.followers}\n` +
        `✦ *Siguiendo:* ${d.following}\n` +
        `✦ *Verificado:* ${d.isVerified ? 'Sí' : 'No'}\n` +
        `✦ *Privado:* ${d.isPrivate ? 'Sí' : 'No'}\n` +
        `✦ *Enlace:* ${d.url}`;

      await ctx.react('✅');

      if (d.avatar) {
        return ctx.sock.sendMessage(ctx.chat, {
          image: await prepareOutboundMedia(d.avatar),
          caption
        }, { quoted: ctx.rawMsg });
      }
      return ctx.reply(caption);

    } catch {
      await ctx.react('❌');
      return ctx.reply(
        `*PERFIL NO ENCONTRADO*\n\n` +
        `> No pude obtener la información de *${username}*`
      );
    }
  });

export const tiktokstalk = new ZenCommand('tiktokstalk')
  .addAlias('ttstalk', 'tkstal')
  .setCooldown(3)
  .setCategory('tools')
  .setUsage('<usuario>')
  .onExecute(async (ctx) => {
    const username = (ctx.args[0] || '').replace(/^@/, '').trim();
    const prefix = ZenConfig.prefix;

    if (!username) {
      await ctx.react('⚠️');
      return ctx.reply(
        `*USUARIO REQUERIDO*\n\n` +
        `> Indicá el nombre de usuario de TikTok\n` +
        `> _Ejemplo: ${prefix}ttstalk khaby_`
      );
    }

    await ctx.react('⏳');

    try {
      const res = await tiktokStalk(username);
      if (!res?.username) throw new Error();

      const caption = `*TIKTOK*\n\n` +
        `✦ *Nombre:* ${res.name || res.username}\n` +
        `✦ *Usuario:* @${res.username}\n` +
        `✦ *Bio:* ${res.bio || '—'}\n` +
        `✦ *Seguidores:* ${res.followers ?? '—'}\n` +
        `✦ *Siguiendo:* ${res.following ?? '—'}\n` +
        `✦ *Likes:* ${res.likes ?? '—'}\n` +
        `✦ *Videos:* ${res.videos ?? '—'}\n` +
        `✦ *Amigos:* ${res.friends ?? '—'}\n` +
        `✦ *Enlace:* https://tiktok.com/@${res.username}`;

      await ctx.react('✅');

      if (res.avatar) {
        return ctx.sock.sendMessage(ctx.chat, {
          image: await prepareOutboundMedia(res.avatar),
          caption
        }, { quoted: ctx.rawMsg });
      }
      return ctx.reply(caption);

    } catch {
      await ctx.react('❌');
      return ctx.reply(
        `*PERFIL NO ENCONTRADO*\n\n` +
        `> No pude obtener la información de *${username}*`
      );
    }
  });

export default wachstalk;
