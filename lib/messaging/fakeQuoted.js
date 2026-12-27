import { chica, fuenteTitulo } from './text.js';

const marca = () => `『 🍃 ${fuenteTitulo('ZenBot')} 』`;

export const marcoVacio = (jid, participant = '') => ({
  stanzaId: `3EB0${Date.now().toString(16).toUpperCase()}`,
  remoteJid: jid,
  ...(participant ? { participant } : {}),
  quotedMessage: { conversation: ' ' }
});

export const marcoCuadro = (jid, participant = '') => ({
  key: {
    remoteJid: jid,
    fromMe: false,
    id: `3EB0${Date.now().toString(16).toUpperCase()}`,
    ...(participant ? { participant } : {})
  },
  message: { conversation: ' ' }
});

const linea = (texto) => `⋆⌒⋆ ${chica(texto)} ⋆⌒⋆`;

const clave = (sender) => ({
  fromMe: false,
  participant: sender,
  remoteJid: 'status@broadcast'
});

export function getMenuQuoted(sender = '0@s.whatsapp.net', pushName = 'Usuario') {
  const menuStamps = [
    {
      key: clave(sender),
      message: {
        productMessage: {
          product: {
            title: marca(),
            description: `${linea(`hola ${pushName}`)}\n${chica('menú oficial cargado')} ⚡\n${chica('elige una categoría')} 👇`,
            currencyCode: 'USD',
            priceAmount1000: '999999999',
            retailerId: 'ZenBot-Axelix',
            productImageCount: 1
          },
          businessOwnerJid: '0@s.whatsapp.net'
        }
      }
    },
    {
      key: clave(sender),
      message: {
        documentMessage: {
          title: `${fuenteTitulo('ZenBot')} · ${fuenteTitulo('Menú Oficial')}`,
          fileName: `🍃 ${fuenteTitulo('ZenBot')} ─ ${fuenteTitulo('Menu')}.pdf`,
          mimetype: 'application/pdf',
          pageCount: 777,
          fileLength: '999999999999'
        }
      }
    },
    {
      key: clave(sender),
      message: {
        locationMessage: {
          degreesLatitude: 35.6762,
          degreesLongitude: 139.6503,
          name: `${marca()} ⚡`,
          address: `${chica('menú oficial')} · ${chica('desarrollado por')} Axelix09`
        }
      }
    }
  ];

  return menuStamps[Math.floor(Math.random() * menuStamps.length)];
}

export function getRandomReplyQuoted(sender = '0@s.whatsapp.net', pushName = 'Usuario') {
  const numero = String(sender).split('@')[0];
  const replyStamps = [
    {
      key: clave(sender),
      message: {
        audioMessage: {
          mimetype: 'audio/mp4',
          ptt: true,
          seconds: 999999
        }
      }
    },
    {
      key: clave(sender),
      message: {
        documentMessage: {
          title: `${fuenteTitulo('ZenBot')} · ${fuenteTitulo('Core V11')}`,
          fileName: `🍃 ${fuenteTitulo('ZenBot')} ─ ${fuenteTitulo('Core V11')}.bin`,
          mimetype: 'application/octet-stream',
          fileLength: '10485760'
        }
      }
    },
    {
      key: clave(sender),
      message: {
        locationMessage: {
          degreesLatitude: -34.6037,
          degreesLongitude: -58.3816,
          name: `${marca()} ⚡`,
          address: `${chica('sistema en línea')} · ${chica('desarrollado por')} Axelix09`
        }
      }
    },
    {
      key: clave(sender),
      message: {
        productMessage: {
          product: {
            title: marca(),
            description: `${linea(`hola ${pushName}`)}\n${chica('core activo')} ⚡\n${chica('todo funcionando')} ✅`,
            currencyCode: 'USD',
            priceAmount1000: '999999999',
            retailerId: 'ZenBot-Axelix',
            productImageCount: 1
          },
          businessOwnerJid: '0@s.whatsapp.net'
        }
      }
    },
    {
      key: clave(sender),
      message: {
        contactMessage: {
          displayName: `🍃 ${fuenteTitulo('ZenBot')} | ${fuenteTitulo('Axelix09')}`,
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:;${fuenteTitulo('ZenBot')};;;\nFN:🍃 ${fuenteTitulo('ZenBot')} | ${fuenteTitulo('Axelix09')}\nORG:🍃 ZenBot Core\nTEL;type=CELL;type=VOICE;waid=${numero}:+${numero}\nEND:VCARD`
        }
      }
    },
    {
      key: clave(sender),
      message: {
        extendedTextMessage: {
          text: `┌─「 🍃 ${fuenteTitulo('ZenBot')} 」\n│ ⌬ ${chica('respuesta del sistema')}\n│ ${linea(`hola ${pushName}`)}\n└────────────⌲`
        }
      }
    }
  ];

  return replyStamps[Math.floor(Math.random() * replyStamps.length)];
}
