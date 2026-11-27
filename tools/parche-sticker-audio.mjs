import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const proto = process.env.ZEN_BAILEYS_PROTO || path.join(raiz, 'node_modules', 'baileys', 'WAProto', 'index.js');

const MARCA = 'StickerMessage.prototype.audioMessage = null;';
const AVISO = '[sticker-audio]';

const insertar = (texto, { desde, antes, agregado }) => {
  const desdeIndice = texto.indexOf(desde);
  if (desdeIndice === -1) throw new Error(`no encontré "${desde.slice(0, 60)}"`);

  const indice = texto.indexOf(antes, desdeIndice);
  if (indice === -1) throw new Error(`no encontré el punto de inserción de "${desde.slice(0, 40)}"`);

  return `${texto.slice(0, indice)}${agregado}${texto.slice(indice)}`;
};

const pasos = [
  {
    desde: 'StickerMessage.prototype.mediaKeyDomain = null;',
    antes: 'StickerMessage.prototype.mediaKeyDomain = null;',
    agregado: `${MARCA}\n            `
  },
  {
    desde: 'StickerMessage.encode = function encode(m, w) {',
    antes: '                return w;',
    agregado:
      '                if (m.audioMessage != null && Object.hasOwnProperty.call(m, "audioMessage"))\n' +
      '                    $root.proto.Message.AudioMessage.encode(m.audioMessage, w.uint32(210).fork()).ldelim();\n'
  },
  {
    desde: 'StickerMessage.decode = function decode(r, l, e) {',
    antes: '                    default:',
    agregado:
      '                    case 26: {\n' +
      '                            m.audioMessage = $root.proto.Message.AudioMessage.decode(r, r.uint32());\n' +
      '                            break;\n' +
      '                        }\n'
  },
  {
    desde: 'StickerMessage.fromObject = function fromObject(d) {',
    antes: '                return m;',
    agregado:
      '                if (d.audioMessage != null) {\n' +
      '                    m.audioMessage = $root.proto.Message.AudioMessage.fromObject(d.audioMessage);\n' +
      '                }\n'
  },
  {
    desde: 'StickerMessage.toObject = function toObject(m, o) {',
    antes: '                return d;',
    agregado:
      '                if (m.audioMessage != null && m.hasOwnProperty("audioMessage")) {\n' +
      '                    d.audioMessage = $root.proto.Message.AudioMessage.toObject(m.audioMessage, o);\n' +
      '                }\n'
  }
];

const main = async () => {
  let texto;
  try {
    texto = await readFile(proto, 'utf8');
  } catch {
    console.log(`${AVISO} Baileys no está instalado, no hay nada que parchear.`);
    return;
  }

  if (texto.includes(MARCA)) {
    console.log(`${AVISO} El protobuf ya tiene audioMessage.`);
    return;
  }

  if (!texto.includes('Message.StickerMessage = (function() {')) {
    console.warn(`${AVISO} Baileys cambió su protobuf y no encuentro StickerMessage.`);
    console.warn(`${AVISO} Los stickers con sonido quedan desactivados hasta revisar tools/parche-sticker-audio.mjs.`);
    console.warn(`${AVISO} El resto del bot funciona igual.`);
    return;
  }

  let parcheado = texto;
  try {
    for (const paso of pasos) parcheado = insertar(parcheado, paso);
  } catch (error) {
    console.warn(`${AVISO} No pude parchear el protobuf: ${error.message}.`);
    console.warn(`${AVISO} Puede que esta versión de Baileys ya traiga el audio o haya cambiado el código generado.`);
    console.warn(`${AVISO} Los stickers con sonido quedan desactivados; el resto del bot funciona igual.`);
    return;
  }

  await writeFile(proto, parcheado);
  console.log(`${AVISO} Protobuf de Baileys parcheado: StickerMessage.audioMessage (campo 26).`);
};

main().catch((error) => {
  console.warn(`${AVISO} Aviso inesperado, sigo sin parchear: ${error?.message || error}`);
});
