import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage } from '../lib/baileys.js';
import { getMessageCommandText, isPrefixedCommand } from '../lib/messaging/command-input.js';

const parse = (message) => parseMessage({
  key: { id: 'test-message', remoteJid: '5491100000000@s.whatsapp.net', fromMe: false },
  message
});

test('la selección de una fila single_select llega al filtro como comando', () => {
  const parsed = parse({
    interactiveResponseMessage: {
      nativeFlowResponseMessage: {
        name: 'single_select',
        paramsJson: JSON.stringify({ id: '!menu anime', display_text: 'Anime' })
      }
    }
  });
  assert.equal(parsed.buttonId, '!menu anime');
  assert.equal(getMessageCommandText(parsed), '!menu anime');
  assert.equal(isPrefixedCommand(parsed, '!'), true);
});

test('el quick reply de Play llega al filtro como comando', () => {
  const parsed = parse({
    buttonsResponseMessage: {
      selectedButtonId: '!playdl audio abc123',
      selectedDisplayText: 'Audio'
    }
  });
  assert.equal(parsed.buttonId, '!playdl audio abc123');
  assert.equal(isPrefixedCommand(parsed, '!'), true);
});

test('se reconoce una selección nativa cuando WhatsApp envuelve el mensaje', () => {
  const parsed = parse({
    viewOnceMessage: {
      message: {
        interactiveResponseMessage: {
          nativeFlowResponseMessage: {
            name: 'single_select',
            paramsJson: JSON.stringify({ id: '!menu eco', display_text: 'Economía' })
          }
        }
      }
    }
  });
  assert.equal(parsed.buttonId, '!menu eco');
  assert.equal(isPrefixedCommand(parsed, '!'), true);
});
