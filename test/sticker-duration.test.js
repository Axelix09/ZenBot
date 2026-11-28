import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MAX_STICKER_DURATION_SECONDS } from '../lib/media/sticker.js';
import { DURACION_MAXIMA } from '../lib/media/audioSticker.js';

test('stickers normales animados y stickers con audio comparten un máximo de 15 segundos', async () => {
  assert.equal(MAX_STICKER_DURATION_SECONDS, 15);
  assert.equal(DURACION_MAXIMA, 15);

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const normalStickerSource = await readFile(path.join(root, 'lib/media/sticker.js'), 'utf8');
  const audioStickerSource = await readFile(path.join(root, 'lib/media/audioSticker.js'), 'utf8');
  const stickerCommandSource = await readFile(path.join(root, 'comandos/CONVERTIDOR/Sticker.js'), 'utf8');
  const commandSource = await readFile(path.join(root, 'comandos/CONVERTIDOR/StickerAudio.js'), 'utf8');

  assert.match(normalStickerSource, /'-t', isVideo \? String\(MAX_STICKER_DURATION_SECONDS\)/);
  assert.match(audioStickerSource, /'-t', String\(duracion\)/);
  assert.match(audioStickerSource, /DURACION_MAXIMA = MAX_STICKER_DURATION_SECONDS/);
  assert.match(stickerCommandSource, /seconds > MAX_STICKER_DURATION_SECONDS/);
  assert.match(commandSource, /videoMessage\?\.seconds[^\n]+> DURACION_MAXIMA/);
});
