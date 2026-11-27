const CHICA = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ғ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
  j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
  s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ'
}

const TITULO = {
  a: 'Ꭺ', b: 'Ᏼ', c: 'Ꮯ', d: 'Ꭰ', e: 'Ꭼ', f: 'Ғ', g: 'Ꮐ', h: 'Ꮋ', i: 'Ꮖ',
  j: 'Ꭻ', k: 'Ꮶ', l: 'Ꮮ', m: 'Ꮇ', n: 'Ν', o: 'ϴ', p: 'Ꮲ', q: 'Ϙ', r: 'Ꭱ',
  s: 'Տ', t: 'Ͳ', u: 'Ⴎ', v: 'Ꮩ', w: 'Ꮤ', x: 'Х', y: 'Ꮍ', z: 'Ꮓ'
}

const mapear = (texto, tabla) =>
  [...String(texto).normalize('NFD')].map((c) => tabla[c.toLowerCase()] ?? c).join('').normalize('NFC')

export const chica = (t) => mapear(t, CHICA)
export const fuenteTitulo = (t) => mapear(t, TITULO)

export const negrita = (t) => `*${t}*`
export const cursiva = (t) => `_${t}_`
export const mono = (t) => '```' + t + '```'
export const arroba = (jid) => `@${String(jid).split('@')[0].split(':')[0]}`
export const recortar = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t))

const PROTEGIDOS = /https?:\/\/\S+|`[^`]*`|@\d[\d:.-]*|(?:^|\s)[%!/$][\w-]+/g
export const conLetras = (texto) => {
  if (texto === undefined || texto === null) return texto
  const reservas = []
  const protegido = (coincidencia) => `\u0000${reservas.push(coincidencia) - 1}\u0000`
  const restaurar = (_, indice) => reservas[Number(indice)] ?? ''
  return String(texto)
    .replace(PROTEGIDOS, protegido)
    .replace(/[A-Za-zÀ-ÿ]+/g, (palabra) => chica(palabra))
    .replace(/\u0000(\d+)\u0000/g, restaurar)
}
