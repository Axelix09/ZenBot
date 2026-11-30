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

// Reversa para el estilo normal: cada letra fancy de CHICA/TITULO vuelve a su
// letra plana. Una sola fuente de verdad (las mismas tablas).
import { isPlainStyle, registerReverse, toPlainText } from '../runtime/text-style.js'

const invertir = (tabla) =>
  Object.entries(tabla)
    .filter(([plana, fancy]) => plana !== fancy)
    .map(([plana, fancy]) => [fancy, plana])

registerReverse([...invertir(CHICA), ...invertir(TITULO)])

export const chica = (t) => mapear(t, CHICA)
export const fuenteTitulo = (t) => mapear(t, TITULO)

export const negrita = (t) => `*${t}*`
export const cursiva = (t) => `_${t}_`
export const mono = (t) => '```' + t + '```'
export const arroba = (jid) => `@${String(jid).split('@')[0].split(':')[0]}`
export const recortar = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t))

const CODIGO = /```[\s\S]*?```|`[^`]*`/g
const SOLO_LETRAS = /^[\p{L}'’-]+$/u
const PREFIJOS = /^[%!/$#@&.\\]/u

const estilizarPalabra = (token, tabla) => {
  if (PREFIJOS.test(token)) return token

  const inicio = token.match(/^\P{L}*/u)[0]
  const fin = token.match(/\P{L}*$/u)[0]
  const centro = token.slice(inicio.length, token.length - fin.length)

  if (!centro || !SOLO_LETRAS.test(centro)) return token

  return `${inicio}${mapear(centro, tabla)}${fin}`
}

const aplicar = (texto, tabla) => {
  const bloques = []

  return String(texto)
    .replace(CODIGO, (bloque) => `\u0000${bloques.push(bloque) - 1}\u0000`)
    .replace(/\S+/g, (token) => estilizarPalabra(token, tabla))
    .replace(/\u0000(\d+)\u0000/g, (_, indice) => bloques[Number(indice)] ?? '')
}

export const conLetras = (texto) => {
  if (texto === undefined || texto === null) return texto
  return aplicar(texto, CHICA)
}

const sinTildes = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// Un título real va en mayúsculas (con emojis, signos o adornos alrededor).
// Así los encabezados en negrita se ven con la letra grande y no con la chica.
const esTituloMayusculas = (texto) => {
  const letras = [...String(texto).matchAll(/\p{L}/gu)].map((m) => m[0])
  return letras.length >= 2 && letras.every((letra) => letra === letra.toUpperCase())
}

export const estilizar = (texto) => {
  if (typeof texto !== 'string' || !texto) return texto
  if (isPlainStyle()) return toPlainText(texto)

  const bloques = []
  const protegido = texto.replace(CODIGO, (bloque) => `\u0002${bloques.push(bloque) - 1}\u0002`)

  return sinTildes(protegido)
    .split('\n')
    .map((linea) => {
      const titulos = []
      const guardar = (valor) => `\u0001${titulos.push(valor) - 1}\u0001`

      let trabajo = linea.replace(/『([^』]*)』/g, (_, titulo) => guardar(`『${aplicar(titulo, TITULO)}』`))
      trabajo = trabajo.replace(/\*([^*\n]+)\*/, (_, titulo) =>
        titulos.length || esTituloMayusculas(titulo)
          ? guardar(`*${aplicar(titulo, TITULO)}*`)
          : `*${titulo}*`
      )

      return conLetras(trabajo).replace(/\u0001(\d+)\u0001/g, (_, indice) => titulos[Number(indice)] ?? '')
    })
    .join('\n')
    .replace(/\u0002(\d+)\u0002/g, (_, indice) => bloques[Number(indice)] ?? '')
}

const CAMPOS = new Set(['text', 'caption', 'footer', 'title', 'description', 'displayText', 'header', 'subtitle', 'bottomText'])
const INTACTOS = new Set(['fileName', 'mimetype', 'url', 'jid', 'id', 'mentions', 'mentionedJid', 'link', 'media', 'base64', 'directPath', 'name', 'groupSubject'])
const esStream = (valor) => Boolean(valor && typeof valor === 'object' && typeof valor.pipe === 'function' && typeof valor.on === 'function')

export const estilizarContenido = (contenido) => {
  if (typeof contenido === 'string') return estilizar(contenido)
  if (!contenido || typeof contenido !== 'object') return contenido
  if (Buffer.isBuffer(contenido) || contenido instanceof Uint8Array || esStream(contenido)) return contenido
  if (Array.isArray(contenido)) {
    return contenido.map((item) => (item && typeof item === 'object' ? estilizarContenido(item) : item))
  }

  const salida = { ...contenido }

  for (const [clave, valor] of Object.entries(salida)) {
    if (INTACTOS.has(clave)) continue
    if (typeof valor === 'string') {
      if (CAMPOS.has(clave)) salida[clave] = estilizar(valor)
      continue
    }
    if (valor && typeof valor === 'object') salida[clave] = estilizarContenido(valor)
  }

  return salida
}
