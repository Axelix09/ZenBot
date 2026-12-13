import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HTML = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
};

const limpio = (valor) => (valor === undefined || valor === null ? '' : String(valor).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());

const numero = (valor) => {
  const n = Number(String(valor ?? '').replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const abrev = (valor) => {
  const n = numero(valor);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace('.0', '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace('.0', '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace('.0', '')}K`;
  return n ? String(n) : null;
};

const meta = async (url) => {
  const { data } = await axios.get(url, { headers: HTML, timeout: 15000, validateStatus: () => true });
  const html = String(data || '');
  const pick = (prop) => html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i'))?.[1]
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'))?.[1]
    || '';
  return {
    title: limpio(pick('og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1]),
    description: limpio(pick('og:description') || pick('description')),
    image: limpio(pick('og:image'))
  };
};

const usuarioDe = (input) => String(input || '')
  .replace(/^https?:\/\/(www\.)?/i, '')
  .split('/')
  .filter(Boolean)
  .pop()
  .replace(/^@/, '')
  .split('?')[0]
  .trim();

export async function tiktokStalk(input) {
  const username = usuarioDe(input);
  if (!username) throw new Error('Usuario inválido.');
  const { data } = await axios.get('https://www.tikwm.com/api/user/info', {
    params: { unique_id: username },
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 15000,
    validateStatus: () => true
  });
  const user = data?.data?.user;
  if (!user) throw new Error(data?.msg || 'Usuario no encontrado.');
  const stats = data?.data?.stats || {};
  return {
    username: user.uniqueId || username,
    name: user.nickname || username,
    avatar: user.avatarLarger || user.avatarThumb || null,
    bio: user.signature || '',
    verified: Boolean(user.verified),
    private: Boolean(user.privateAccount),
    followers: abrev(stats.followerCount),
    following: abrev(stats.followingCount),
    likes: abrev(stats.heartCount || stats.heart),
    videos: abrev(stats.videoCount),
    url: `https://www.tiktok.com/@${user.uniqueId || username}`
  };
}

export async function twitterStalk(input) {
  const username = usuarioDe(input);
  if (!username) throw new Error('Usuario inválido.');
  const { data, status } = await axios.get(`https://api.fxtwitter.com/${encodeURIComponent(username)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 15000,
    validateStatus: () => true
  });
  const user = data?.user;
  if (status !== 200 || !user) throw new Error(data?.message || 'Perfil no encontrado.');
  return {
    username: user.screen_name || username,
    name: user.name || username,
    bio: user.description || '',
    location: user.location || null,
    website: user.website || null,
    avatar: user.avatar_url || null,
    banner: user.banner_url || null,
    verified: Boolean(user.verification?.verified),
    protected: Boolean(user.protected),
    followers: user.followers,
    following: user.following,
    tweets: user.tweets,
    likes: user.likes,
    joined: user.joined,
    url: `https://x.com/${user.screen_name || username}`
  };
}

export async function instagramStalk(input) {
  const username = usuarioDe(input);
  if (!username) throw new Error('Usuario inválido.');
  const m = await meta(`https://www.instagram.com/${encodeURIComponent(username)}/`);
  if (!m.title && !m.description) throw new Error('No se pudo leer el perfil.');
  const nombre = m.title.split('(')[0].replace(/•.*/, '').trim();
  return {
    username,
    name: nombre || username,
    fullName: nombre || username,
    bio: m.description.replace(/^.*?on Instagram.*?:\s*/i, '').replace(/[\d.,]+[KMB]?\s*Followers.*$/i, '').trim(),
    followers: m.description.match(/([\d.,]+[KMB]?)\s*Followers/i)?.[1] || null,
    following: m.description.match(/([\d.,]+[KMB]?)\s*Following/i)?.[1] || null,
    posts: m.description.match(/([\d.,]+[KMB]?)\s*Posts/i)?.[1] || null,
    verified: /Verified/i.test(m.title),
    private: /Private/i.test(m.description),
    avatar: m.image || null,
    url: `https://www.instagram.com/${username}/`
  };
}

export const igStalk = instagramStalk;

export async function threadsStalk(input) {
  const username = usuarioDe(input);
  if (!username) throw new Error('Usuario inválido.');
  const m = await meta(`https://www.threads.net/@${encodeURIComponent(username)}`);
  if (!m.title) throw new Error('Perfil no encontrado.');
  return {
    username,
    name: m.title.split('(')[0].trim() || username,
    bio: m.description,
    followers: m.description.match(/([\d.,]+[KMB]?)\s*followers/i)?.[1] || null,
    avatar: m.image || null,
    url: `https://www.threads.net/@${username}`
  };
}

export async function youtubeStalk(input) {
  const valor = String(input || '').trim();
  if (!valor) throw new Error('Canal inválido.');
  const handle = valor.startsWith('@') ? valor : valor.startsWith('http') ? usuarioDe(valor) : `@${valor}`;
  const m = await meta(`https://www.youtube.com/${encodeURIComponent(handle).replace('%40', '@')}`);
  if (!m.title) throw new Error('Canal no encontrado.');
  return {
    name: m.title.replace(/\s*-\s*YouTube$/, ''),
    handle,
    subscribers: m.description.match(/([\d.,]+[KMB]?)\s*subscribers/i)?.[1] || null,
    avatar: m.image || null,
    url: `https://www.youtube.com/${handle}`
  };
}

export async function kickStalk(input) {
  const slug = usuarioDe(input).toLowerCase();
  if (!slug) throw new Error('Canal inválido.');
  const { data, status } = await axios.get(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 15000,
    validateStatus: () => true
  });
  if (status !== 200 || !data) throw new Error('Canal no encontrado.');
  const user = data.user || {};
  return {
    username: slug,
    name: user.username || slug,
    bio: user.bio || data.channel_description || '',
    avatar: user.profile_pic || null,
    banner: data.banner_image?.url || null,
    followers: abrev(data.followers_count),
    verified: Boolean(user.verified),
    url: `https://kick.com/${slug}`
  };
}

export async function twitchStalk(input) {
  const login = usuarioDe(input).toLowerCase();
  if (!login) throw new Error('Usuario inválido.');
  const [followers, avatar] = await Promise.all([
    axios.get(`https://decapi.me/twitch/followcount/${encodeURIComponent(login)}`, { timeout: 12000, validateStatus: () => true }).then((r) => String(r.data || '').trim()).catch(() => ''),
    axios.get(`https://decapi.me/twitch/avatar/${encodeURIComponent(login)}`, { timeout: 12000, validateStatus: () => true }).then((r) => String(r.data || '').trim()).catch(() => '')
  ]);
  if (/error|not found/i.test(followers) || !followers) throw new Error('Canal no encontrado.');
  return { username: login, name: login, followers, avatar: /^https?:/i.test(avatar) ? avatar : null, url: `https://www.twitch.tv/${login}` };
}

export async function telegramStalk(input) {
  const username = usuarioDe(input).replace(/^s\//, '');
  if (!username) throw new Error('Usuario inválido.');
  const m = await meta(`https://t.me/${encodeURIComponent(username)}`);
  if (!m.title) throw new Error('Canal no encontrado.');
  return {
    username,
    name: m.title,
    description: m.description,
    subscribers: m.description.match(/([\d\s.,]+[KMB]?)\s*(subscribers|members|suscriptores|miembros)/i)?.[1]?.trim() || null,
    avatar: m.image || null,
    url: `https://t.me/${username}`
  };
}

export async function whatsappChannelStalk(input) {
  const code = usuarioDe(input).replace(/^channel\//, '');
  if (!code) throw new Error('Canal inválido.');
  const m = await meta(`https://whatsapp.com/channel/${encodeURIComponent(code)}`);
  if (!m.title) throw new Error('Canal no encontrado.');
  return {
    code,
    name: m.title,
    description: m.description,
    followers: m.description.match(/([\d.,]+[KMB]?)\s*(followers|seguidores)/i)?.[1] || null,
    avatar: m.image || null,
    url: `https://whatsapp.com/channel/${code}`
  };
}

export async function pinterestStalk(input) {
  const username = usuarioDe(input);
  if (!username) throw new Error('Usuario inválido.');
  const m = await meta(`https://www.pinterest.com/${encodeURIComponent(username)}/`);
  if (!m.title) throw new Error('Perfil no encontrado.');
  return {
    username,
    name: m.title.replace(/\s*\(@.*$/, '').replace(/\s*-\s*Profile.*$/i, '').trim(),
    bio: m.description,
    followers: m.description.match(/([\d.,]+[KMB]?)\s*followers/i)?.[1] || null,
    avatar: m.image || null,
    url: `https://www.pinterest.com/${username}/`
  };
}

export async function snapchatStalk(input) {
  const username = usuarioDe(input);
  if (!username) throw new Error('Usuario inválido.');
  const m = await meta(`https://www.snapchat.com/add/${encodeURIComponent(username)}`);
  if (!m.title) throw new Error('Perfil no encontrado.');
  return {
    username,
    name: m.title.replace(/\s*•\s*Snapchat.*$/i, '').trim() || username,
    bio: m.description,
    subscribers: m.description.match(/([\d.,]+[KMB]?)\s*(subscribers|followers)/i)?.[1] || null,
    avatar: m.image || null,
    url: `https://www.snapchat.com/add/${username}`
  };
}

export async function robloxStalk(input) {
  const valor = String(input || '').trim();
  if (!valor) throw new Error('Usuario inválido.');
  let id = /^\d+$/.test(valor) ? valor : null;
  if (!id) {
    const { data } = await axios.post('https://users.roblox.com/v1/usernames/users', { usernames: [valor], excludeBannedUsers: false }, {
      headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json' },
      timeout: 15000
    });
    id = data?.data?.[0]?.id;
  }
  if (!id) throw new Error('Usuario no encontrado.');
  const { data: user } = await axios.get(`https://users.roblox.com/v1/users/${id}`, { timeout: 15000 });
  return {
    id,
    username: user.name,
    name: user.displayName || user.name,
    bio: user.description || '',
    created: user.created ? String(user.created).slice(0, 10) : null,
    banned: Boolean(user.isBanned),
    avatar: `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${id}&size=420x420&format=Png&isCircular=false`,
    url: `https://www.roblox.com/users/${id}/profile`
  };
}

export async function minecraftStalk(input) {
  const nick = String(input || '').trim();
  if (!nick) throw new Error('Usuario inválido.');
  const { data, status } = await axios.get(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(nick)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 15000,
    validateStatus: () => true
  });
  if (status !== 200 || !data?.id) throw new Error('Jugador no encontrado.');
  return {
    username: data.name,
    name: data.name,
    uuid: data.id,
    avatar: `https://crafatar.com/avatars/${data.id}?size=256&overlay`,
    url: `https://namemc.com/profile/${data.id}`
  };
}

export async function npmStalk(input) {
  const nombre = String(input || '').trim();
  if (!nombre) throw new Error('Paquete inválido.');
  const { data, status } = await axios.get(`https://registry.npmjs.org/${encodeURIComponent(nombre)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 15000,
    validateStatus: () => true
  });
  if (status !== 200 || !data?.name) throw new Error('Paquete no encontrado.');
  return {
    name: data.name,
    description: data.description || '',
    version: data['dist-tags']?.latest || null,
    license: data.license || null,
    author: typeof data.author === 'string' ? data.author : data.author?.name || null,
    url: `https://www.npmjs.com/package/${data.name}`
  };
}

export async function githubRepo(input) {
  const repo = String(input || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/$/, '');
  if (!repo.includes('/')) throw new Error('Usá el formato usuario/repositorio.');
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(20000)
  });
  const d = await res.json().catch(() => null);
  if (!res.ok || !d?.full_name) throw new Error(d?.message || 'Repositorio no encontrado.');
  return {
    fullName: d.full_name,
    description: d.description || '',
    language: d.language || '',
    license: d.license?.name || '',
    stars: d.stargazers_count ?? 0,
    forks: d.forks_count ?? 0,
    issues: d.open_issues_count ?? 0,
    url: d.html_url
  };
}

export const STALKS = {
  ig: instagramStalk,
  instagram: instagramStalk,
  tiktok: tiktokStalk,
  twitter: twitterStalk,
  x: twitterStalk,
  threads: threadsStalk,
  youtube: youtubeStalk,
  kick: kickStalk,
  twitch: twitchStalk,
  telegram: telegramStalk,
  whatsapp: whatsappChannelStalk,
  pinterest: pinterestStalk,
  snapchat: snapchatStalk,
  roblox: robloxStalk,
  minecraft: minecraftStalk,
  npm: npmStalk,
  github: githubRepo
};

export async function stalkProfile(endpoint, valor) {
  const run = STALKS[String(endpoint || '').toLowerCase()];
  if (!run) throw new Error('el servicio no está disponible');
  return run(valor);
}
