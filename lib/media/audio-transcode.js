import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { rm } from 'node:fs/promises';

const MIN_AUDIO_BYTES = 1000;

export async function compressAudio(inputPath, outputPath) {
  let processHandle;
  try {
    processHandle = spawn('ffmpeg', [
      '-y', '-i', inputPath,
      '-vn', '-map', '0:a:0',
      '-c:a', 'libmp3lame', '-b:a', '128k',
      outputPath
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (error) {
    console.warn(`[audio] No pude iniciar ffmpeg: ${error.message}`);
    return false;
  }

  let stderr = '';
  const success = await new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      processHandle.kill('SIGKILL');
      finish(false);
    }, 300000);
    timer.unref?.();
    processHandle.stderr.on('data', (chunk) => {
      if (stderr.length < 8000) stderr += chunk.toString();
    });
    processHandle.once('error', (error) => {
      console.warn(`[audio] ffmpeg no está disponible: ${error.message}`);
      finish(false);
    });
    processHandle.once('close', (code) => {
      if (code !== 0) console.warn(`[audio] Conversión MP3 fallida (${code}): ${stderr.slice(-1200)}`);
      finish(code === 0);
    });
  });

  if (!success) {
    await rm(outputPath, { force: true }).catch(() => {});
    return false;
  }
  try {
    return (await fs.stat(outputPath)).size >= MIN_AUDIO_BYTES;
  } catch {
    return false;
  }
}
