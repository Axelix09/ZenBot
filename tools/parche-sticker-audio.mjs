import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const proto = path.join(raiz, 'node_modules', 'baileys', 'WAProto', 'index.js');

const MARCA = 'StickerMessage.prototype.audioMessage = null;';

const insertar = (texto, { inicio, desde, antes, agregado }) => {
  const desdeIndice = texto.indexOf(desde, inicio);
  if (desdeIndice === -1) throw new Error(`no encontré "${desde.slice(0, 60)}"`);

  const indice = texto.indexOf(antes, desdeIndice);
  if (indice === -1) throw new Error(`no encontré el punto de inserción en "${desde.slice(0, 40)}"`);

  return { texto: `${texto.slice(0, indice)}${agregado}${texto.slice(indice)}`, fin: indice + agregado.length };
};

const main = async () => {
  let texto;
  try {
    texto = await readFile(proto, 'utf8');
  } catch {
    console.log('[sticker-audio] Baileys no está instalado, nada que parchear.');
    return;
  }

  if (texto.includes(MARCA)) {
    console.log('[sticker-audio] El protobuf ya tiene audioMessage.');
    return;
  }

  const inicio = texto.indexOf('Message.StickerMessage = (function() {');
  if (inicio === -1) throw new Error('no encontré el bloque de StickerMessage');

  texto = insertar(texto, {
    inicio,
    desde: 'StickerMessage.prototype.mediaKeyDomain = null;',
    antes: 'StickerMessage.prototype.mediaKeyDomain = null;',
    agregado: `${MARCA}\n            `
  }).texto;

  texto = insertar(texto, {
    inicio,
    desde: 'StickerMessage.encode = function encode(m, w) {',
    antes: '                return w;',
    agregado:
      '                if (m.audioMessage != null && Object.hasOwnProperty.call(m, "audioMessage"))\n' +
      '                    $root.proto.Message.AudioMessage.encode(m.audioMessage, w.uint32(210).fork()).ldelim();\n'
  }).texto;

  texto = insertar(texto, {
    inicio,
    desde: 'StickerMessage.decode = function decode(r, l, e) {',
    antes: '                    default:',
    agregado:
      '                    case 26: {\n' +
      '                            m.audioMessage = $root.proto.Message.AudioMessage.decode(r, r.uint32());\n' +
      '                            break;\n' +
      '                        }\n'
  }).texto;

  texto = insertar(texto, {
    inicio,
    desde: 'StickerMessage.fromObject = function fromObject(d) {',
    antes: '                return m;',
    agregado:
      '                if (d.audioMessage != null) {\n' +
      '                    m.audioMessage = $root.proto.Message.AudioMessage.fromObject(d.audioMessage);\n' +
      '                }\n'
  }).texto;

  texto = insertar(texto, {
    inicio,
    desde: 'StickerMessage.toObject = function toObject(m, o) {',
    antes: '                return d;',
    agregado:
      '                if (m.audioMessage != null && m.hasOwnProperty("audioMessage")) {\n' +
      '                    d.audioMessage = $root.proto.Message.AudioMessage.toObject(m.audioMessage, o);\n' +
      '                }\n'
  }).texto;

  await writeFile(proto, texto);
  console.log('[sticker-audio] Protobuf de Baileys parcheado: StickerMessage.audioMessage (campo 26).');
};

await main();
