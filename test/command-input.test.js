import test from 'node:test';
import assert from 'node:assert/strict';
import { getMessageCommandText, isPrefixedCommand } from '../lib/messaging/command-input.js';

test('usa el ID de una fila de lista en vez del título visible', () => {
  const parsed = { text: 'Anime', buttonId: '!menu anime' };
  assert.equal(getMessageCommandText(parsed), '!menu anime');
  assert.equal(isPrefixedCommand(parsed, '!'), true);
});

test('usa el ID de respuesta rápida de Play', () => {
  const parsed = { text: 'Audio', buttonId: '!playdl audio abc123' };
  assert.equal(getMessageCommandText(parsed), '!playdl audio abc123');
  assert.equal(isPrefixedCommand(parsed, '!'), true);
});

test('conserva comandos escritos normalmente', () => {
  const parsed = { text: '!perfil' };
  assert.equal(getMessageCommandText(parsed), '!perfil');
  assert.equal(isPrefixedCommand(parsed, '!'), true);
});

test('no trata una etiqueta visible como comando si no hay ID prefijado', () => {
  const parsed = { text: '🎵 Audio', buttonId: 'audio' };
  assert.equal(getMessageCommandText(parsed), 'audio');
  assert.equal(isPrefixedCommand(parsed, '!'), false);
});

test('tolera mensajes parseados ausentes o sin prefijo válido', () => {
  assert.equal(getMessageCommandText(null), '');
  assert.equal(isPrefixedCommand(null, '!'), false);
  assert.equal(isPrefixedCommand({ text: '!menu' }, ''), false);
});
