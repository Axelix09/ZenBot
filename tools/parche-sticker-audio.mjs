import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const proto = process.env.ZEN_BAILEYS_PROTO || path.join(raiz, 'node_modules', 'baileys', 'WAProto', 'index.js');
const AVISO = '[sticker-audio]';

const insertar = (texto, { desde, antes, agregado }) => {
  const desdeIndice = texto.indexOf(desde);
  if (desdeIndice === -1) throw new Error(`no encontré "${desde.slice(0, 60)}"`);

  const indice = texto.indexOf(antes, antes === desde ? desdeIndice : desdeIndice + desde.length);
  if (indice === -1) throw new Error(`no encontré el punto de inserción de "${desde.slice(0, 40)}"`);

  return `${texto.slice(0, indice)}${agregado}${texto.slice(indice)}`;
};

// Campo 26 de StickerMessage: el audio va embebido en el sticker.
const GRUPO_STICKER = {
  nombre: 'StickerMessage.audioMessage (campo 26)',
  marca: 'StickerMessage.prototype.audioMessage = null;',
  pasos: [
    {
      desde: 'StickerMessage.prototype.mediaKeyDomain = null;',
      antes: 'StickerMessage.prototype.mediaKeyDomain = null;',
      agregado: 'StickerMessage.prototype.audioMessage = null;\n            '
    },
    {
      desde: 'StickerMessage.encode = function encode(m, w) {',
      antes: 'return w;',
      agregado:
        '                if (m.audioMessage != null && Object.hasOwnProperty.call(m, "audioMessage"))\n' +
        '                    $root.proto.Message.AudioMessage.encode(m.audioMessage, w.uint32(210).fork()).ldelim();\n'
    },
    {
      desde: 'StickerMessage.decode = function decode(r, l, e) {',
      antes: 'default:',
      agregado:
        '                    case 26: {\n' +
        '                            m.audioMessage = $root.proto.Message.AudioMessage.decode(r, r.uint32());\n' +
        '                            break;\n' +
        '                        }\n'
    },
    {
      desde: 'StickerMessage.fromObject = function fromObject(d) {',
      antes: 'return m;',
      agregado:
        '                if (d.audioMessage != null) {\n' +
        '                    m.audioMessage = $root.proto.Message.AudioMessage.fromObject(d.audioMessage);\n' +
        '                }\n'
    },
    {
      desde: 'StickerMessage.toObject = function toObject(m, o) {',
      antes: 'return d;',
      agregado:
        '                if (m.audioMessage != null && m.hasOwnProperty("audioMessage")) {\n' +
        '                    d.audioMessage = $root.proto.Message.AudioMessage.toObject(m.audioMessage, o);\n' +
        '                }\n'
    }
  ]
};

// Campo 134 de Message: WhatsApp envuelve el sticker sonoro acá. Sin esto los
// stickers con audio que llegan se decodifican como mensaje vacío.
const GRUPO_CONTENEDOR = {
  nombre: 'Message.audioStickerMessage (campo 134)',
  marca: 'Message.prototype.audioStickerMessage = null;',
  pasos: [
    {
      desde: '        Message.prototype.deviceSentMessage = null;',
      antes: '        Message.prototype.deviceSentMessage = null;',
      agregado: '        Message.prototype.audioStickerMessage = null;\n'
    },
    {
      desde: '        Message.encode = function encode(m, w) {',
      antes: 'return w;',
      agregado:
        '            if (m.audioStickerMessage != null && Object.hasOwnProperty.call(m, "audioStickerMessage"))\n' +
        '                $root.proto.Message.FutureProofMessage.encode(m.audioStickerMessage, w.uint32(1074).fork()).ldelim();\n'
    },
    {
      desde: '        Message.decode = function decode(r, l, e) {',
      antes: 'default:',
      agregado:
        '                case 134: {\n' +
        '                        m.audioStickerMessage = $root.proto.Message.FutureProofMessage.decode(r, r.uint32());\n' +
        '                        break;\n' +
        '                    }\n'
    },
    {
      desde: '        Message.fromObject = function fromObject(d) {',
      antes: 'return m;',
      agregado:
        '            if (d.audioStickerMessage != null) {\n' +
        '                m.audioStickerMessage = $root.proto.Message.FutureProofMessage.fromObject(d.audioStickerMessage);\n' +
        '            }\n'
    },
    {
      desde: '        Message.toObject = function toObject(m, o) {',
      antes: 'return d;',
      agregado:
        '            if (m.audioStickerMessage != null && m.hasOwnProperty("audioStickerMessage")) {\n' +
        '                d.audioStickerMessage = $root.proto.Message.FutureProofMessage.toObject(m.audioStickerMessage, o);\n' +
        '            }\n'
    }
  ]
};

const GRUPOS = [GRUPO_STICKER, GRUPO_CONTENEDOR];

const main = async () => {
  let texto;
  try {
    texto = await readFile(proto, 'utf8');
  } catch {
    console.log(`${AVISO} Baileys no está instalado, no hay nada que parchear.`);
    return;
  }

  if (!texto.includes('Message.StickerMessage = (function() {') || !texto.includes('Message = (function() {')) {
    console.warn(`${AVISO} Baileys cambió su protobuf y no encuentro StickerMessage/Message.`);
    console.warn(`${AVISO} Los stickers con sonido quedan desactivados hasta revisar tools/parche-sticker-audio.mjs.`);
    console.warn(`${AVISO} El resto del bot funciona igual.`);
    return;
  }

  let parcheado = texto;
  const aplicados = [];

  for (const grupo of GRUPOS) {
    if (parcheado.includes(grupo.marca)) continue;
    try {
      let bloque = parcheado;
      for (const paso of grupo.pasos) bloque = insertar(bloque, paso);
      parcheado = bloque;
      aplicados.push(grupo.nombre);
    } catch (error) {
      console.warn(`${AVISO} No pude parchear ${grupo.nombre}: ${error.message}.`);
      console.warn(`${AVISO} Puede que esta versión de Baileys ya lo traiga o haya cambiado el código generado.`);
    }
  }

  if (!aplicados.length) {
    const faltan = GRUPOS.filter((grupo) => !parcheado.includes(grupo.marca)).map((grupo) => grupo.nombre);
    if (faltan.length) console.warn(`${AVISO} Quedaron sin parchear: ${faltan.join(', ')}.`);
    else console.log(`${AVISO} El protobuf ya tiene los campos de audio (26 y 134).`);
    return;
  }

  await writeFile(proto, parcheado);
  console.log(`${AVISO} Protobuf de Baileys parcheado: ${aplicados.join(', ')}.`);
};

main().catch((error) => {
  console.warn(`${AVISO} Aviso inesperado, sigo sin parchear: ${error?.message || error}`);
});
