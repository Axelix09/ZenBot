import test from 'node:test';
import assert from 'node:assert/strict';
import {
  botAnswersGroupMessage,
  groupSpeaker,
  shouldReplyToPrimaryChange
} from '../lib/runtime/subbot-policy-decision.js';

const MAIN = '1000';
const BOTS = [MAIN, '3001', '3002'];
const RUNNING = ['3001'];

// Sockets falsos: solo tienen lo que usa la política.
const fakeSockets = BOTS.map((numero) => ({
  user: { id: `${numero}@s.whatsapp.net` },
  isSubBot: numero !== MAIN,
  subbotNumber: numero === MAIN ? undefined : numero
}));

const number = (sock) => (sock.isSubBot
  ? String(sock.subbotNumber).replace(/\D/g, '')
  : String(sock.user.id).split('@')[0]);

const speak = (primaryBot, extra = {}) => groupSpeaker({
  primaryBot,
  main: MAIN,
  mainOnline: true,
  mainInGroup: true,
  primaryRunning: Boolean(primaryBot) && RUNNING.includes(primaryBot),
  ...extra
});

// Cuántos bots responden a un comando normal.
const countNormalAnswers = (primaryBot) => fakeSockets
  .filter((sock) => botAnswersGroupMessage(number(sock), speak(primaryBot)))
  .map(number);

// Cuántos bots responden al comando que cambia el primario.
const countControlAnswers = (primaryBot) => fakeSockets
  .filter((sock) => {
    const own = number(sock);
    const speaker = speak(primaryBot);
    const process = !sock.isSubBot || botAnswersGroupMessage(own, speaker);
    if (!process) return false;
    const primaryActive = Boolean(primaryBot) && speaker !== null;
    return shouldReplyToPrimaryChange({
      isSubBot: sock.isSubBot,
      ownNumber: own,
      storedPrimary: primaryBot,
      primaryActive,
      mainConnected: true
    });
  })
  .map(number);

test('primario sub-bot activo: responde solo el sub-bot', () => {
  assert.deepEqual(countNormalAnswers('3001'), ['3001']);
  assert.deepEqual(countControlAnswers('3001'), ['3001']);
});

test('primario el bot principal: responde solo el principal', () => {
  assert.deepEqual(countNormalAnswers(MAIN), [MAIN]);
  assert.deepEqual(countControlAnswers(MAIN), [MAIN]);
});

test('primario apagado: responden todos, el cambio lo dice solo el principal', () => {
  assert.deepEqual(countNormalAnswers('3999'), [MAIN, '3001', '3002']);
  assert.deepEqual(countControlAnswers('3999'), [MAIN]);
});
