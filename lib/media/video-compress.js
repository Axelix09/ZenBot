import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { rm } from 'node:fs/promises';

const MIN_VIDEO_BYTES = 1000;

export async function compressVideo(inputPath, outputPath, { maxHeight = 480, videoKbps } = {}) {
  const modoVideo = videoKbps
    ? ['-b:v', `${Math.round(videoKbps)}k`, '-maxrate', `${Math.round(videoKbps * 1.45)}k`, '-bufsize', `${Math.round(videoKbps * 3)}k`]
    : ['-crf', '28'];
  let processHandle;
  try {
    processHandle = spawn('ffmpeg', [
      '-y', '-i', inputPath,
      '-map', '0:v:0', '-map', '0:a:0?',
      '-vf', `scale=-2:'min(${maxHeight},ih)'`,
      '-c:v', 'libx264', '-preset', 'veryfast', ...modoVideo,
      '-c:a', 'aac', '-b:a', '96k',
      '-movflags', '+faststart',
      outputPath
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (error) {
    console.warn(`[video] No pude iniciar ffmpeg: ${error.message}`);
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
      console.warn(`[video] ffmpeg no está disponible: ${error.message}`);
      finish(false);
    });
    processHandle.once('close', (code) => {
      if (code !== 0) console.warn(`[video] Compresión fallida (${code}): ${stderr.slice(-1200)}`);
      finish(code === 0);
    });
  });

  if (!success) {
    await rm(outputPath, { force: true }).catch(() => {});
    return false;
  }
  try {
    return (await fs.stat(outputPath)).size >= MIN_VIDEO_BYTES;
  } catch {
    return false;
  }
}
