import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AVISO = '[pairing]';

const insertar = (texto, { desde, antes, agregado }) => {
  const desdeIndice = texto.indexOf(desde);
  if (desdeIndice === -1) throw new Error(`no encontré "${desde.slice(0, 60)}"`);

  const indice = texto.indexOf(antes, antes === desde ? desdeIndice : desdeIndice + desde.length);
  if (indice === -1) throw new Error(`no encontré el punto de inserción de "${antes.slice(0, 40)}"`);

  return `${texto.slice(0, indice)}${agregado}${texto.slice(indice)}`;
};

const sustituir = (texto, { desde, nuevo }) => {
  const indice = texto.indexOf(desde);
  if (indice === -1) throw new Error(`no encontré "${desde.slice(0, 60)}"`);

  return `${texto.slice(0, indice)}${nuevo}${texto.slice(indice + desde.length)}`;
};

const BLOQUE_QR_VIEJO = `        const advB64 = creds.advSecretKey;
        let qrMs = qrTimeout || 60000; // time to let a QR live
        const genPairQR = () => {
            if (!ws.isOpen) {
                return;
            }
            const refNode = refNodes.shift();
            if (!refNode) {
                void end(new Boom('QR refs attempts ended', { statusCode: DisconnectReason.timedOut }));
                return;
            }
            const ref = refNode.content.toString('utf-8');
            const qr = buildPairingQRData(ref, noiseKeyB64, identityKeyB64, advB64, browser);
            ev.emit('connection.update', { qr });
            qrTimer = setTimeout(genPairQR, qrMs);
            qrMs = qrTimeout || 20000; // shorter subsequent qrs
        };
        genPairQR();
    });`;

const BLOQUE_QR_NUEVO = `        const renderer = makePairingQRRenderer(refNodes.map(refNode => refNode.content.toString('utf-8')), ref => ev.emit('connection.update', {
            qr: buildPairingQRData(ref, noiseKeyB64, identityKeyB64, creds.advSecretKey, browser)
        }));
        refreshPairingQR = () => void renderer.refresh();
        let qrMs = qrTimeout || 60000; // time to let a QR live
        const genPairQR = () => {
            if (!ws.isOpen) {
                return;
            }
            if (!renderer.next()) {
                void end(new Boom('QR refs attempts ended', { statusCode: DisconnectReason.timedOut }));
                return;
            }
            qrTimer = setTimeout(genPairQR, qrMs);
            qrMs = qrTimeout || 20000; // shorter subsequent qrs
        };
        genPairQR();
    });
    ws.on('CB:notification,type:companion_reg_refresh', (node) => {
        handleCompanionRegRefresh(node, {
            creds,
            emitCredsUpdate: update => ev.emit('creds.update', update),
            refreshQR: () => refreshPairingQR?.(),
            logger
        });
    });`;

const CODIGO_UTIL = `export const makePairingQRRenderer = (refs, render) => {
    let index = 0;
    let current;
    return {
        next() {
            const ref = refs[index];
            if (ref === undefined) {
                return false;
            }
            index += 1;
            current = ref;
            render(ref);
            return true;
        },
        refresh() {
            if (current === undefined) {
                return false;
            }
            render(current);
            return true;
        }
    };
};
const COMPANION_REG_REFRESH_CHILDREN = ['companion_reg_refresh', 'pair-device-rotate-qr'];
export const handleCompanionRegRefresh = (node, { creds, emitCredsUpdate, refreshQR, logger }) => {
    if (!COMPANION_REG_REFRESH_CHILDREN.some(tag => getBinaryNodeChild(node, tag))) {
        logger.warn({ node }, 'companion_reg_refresh carries neither expected child; ignoring');
        return 'ignored_malformed';
    }
    if (creds.me) {
        logger.debug({ id: node.attrs.id }, 'companion_reg_refresh on a registered session; keeping the adv secret');
        return 'ignored_registered';
    }
    creds.advSecretKey = randomBytes(32).toString('base64');
    emitCredsUpdate({ advSecretKey: creds.advSecretKey });
    logger.info({ id: node.attrs.id }, 'rotated the adv secret the server asked to retire; re-rendering the pairing QR');
    refreshQR();
    return 'rotated';
};
`;

const ARCHIVOS = [
  {
    nombre: 'socket: import de utilidades de pairing',
    ruta: path.join('lib', 'Socket', 'socket.js'),
    marca: 'handleCompanionRegRefresh,',
    pasos: [
      {
        tipo: 'sustituir',
        desde: 'getNextPreKeysNode, makeEventBuffer, makeNoiseHandler, promiseTimeout,',
        nuevo: 'getNextPreKeysNode, handleCompanionRegRefresh, makeEventBuffer, makeNoiseHandler, makePairingQRRenderer, promiseTimeout,'
      }
    ]
  },
  {
    nombre: 'socket: renderer del QR de emparejamiento',
    ruta: path.join('lib', 'Socket', 'socket.js'),
    marca: 'CB:notification,type:companion_reg_refresh',
    pasos: [
      {
        tipo: 'insertar',
        desde: "ws.on('CB:xmlstreamend', () => void end(new Boom('Connection Terminated by Server', { statusCode: DisconnectReason.connectionClosed })));",
        antes: '    // QR gen',
        agregado: '\n    let refreshPairingQR;\n'
      },
      { tipo: 'sustituir', desde: BLOQUE_QR_VIEJO, nuevo: BLOQUE_QR_NUEVO }
    ]
  },
  {
    nombre: 'messages-recv: guard de link_code_companion_reg',
    ruta: path.join('lib', 'Socket', 'messages-recv.js'),
    marca: "getBinaryNodeChildBuffer(linkCodeCompanionReg, 'primary_identity_pub')) { break; }",
    pasos: [
      {
        tipo: 'insertar',
        desde: "const linkCodeCompanionReg = getBinaryNodeChild(node, 'link_code_companion_reg');",
        antes: "const ref = toRequiredBuffer(getBinaryNodeChildBuffer(linkCodeCompanionReg, 'link_code_pairing_ref'));",
        agregado: "if (!getBinaryNodeChildBuffer(linkCodeCompanionReg, 'primary_identity_pub')) { break; }\n                "
      }
    ]
  },
  {
    nombre: 'companion-reg-client-utils: rotación de adv secret',
    ruta: path.join('lib', 'Utils', 'companion-reg-client-utils.js'),
    marca: 'export const handleCompanionRegRefresh =',
    pasos: [
      {
        tipo: 'insertar',
        desde: 'export var CompanionWebClientType;',
        antes: 'export var CompanionWebClientType;',
        agregado: "import { randomBytes } from 'crypto';\nimport { getBinaryNodeChild } from '../WABinary/index.js';\n"
      },
      {
        tipo: 'insertar',
        desde: "        [ref, noiseKeyB64, identityKeyB64, advB64, getCompanionPlatformId(browser)].join(','));",
        antes: '//# sourceMappingURL=companion-reg-client-utils.js.map',
        agregado: CODIGO_UTIL
      }
    ]
  }
];

const main = async () => {
  for (const archivo of ARCHIVOS) {
    const ruta = path.join(raiz, 'node_modules', 'baileys', archivo.ruta);
    let texto;
    try {
      texto = await readFile(ruta, 'utf8');
    } catch {
      console.log(`${AVISO} Baileys no está instalado, no hay nada que parchear.`);
      return;
    }

    if (texto.includes(archivo.marca)) continue;

    let parcheado = texto;
    try {
      for (const paso of archivo.pasos) {
        parcheado = paso.tipo === 'sustituir' ? sustituir(parcheado, paso) : insertar(parcheado, paso);
      }
    } catch (error) {
      console.warn(`${AVISO} No pude parchear ${archivo.nombre}: ${error.message}.`);
      console.warn(`${AVISO} Puede que esta versión de Baileys ya lo traiga o haya cambiado el código.`);
      continue;
    }

    await writeFile(ruta, parcheado);
    console.log(`${AVISO} Parcheado: ${archivo.nombre}.`);
  }
};

main().catch((error) => {
  console.warn(`${AVISO} Aviso inesperado, sigo sin parchear: ${error?.message || error}`);
});
