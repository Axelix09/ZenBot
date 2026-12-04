import { spawn } from 'node:child_process';

const BIN = process.env.ZEN_YTDLP_BIN || 'yt-dlp';
let disponible = null;

function ejecutar(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const proc = spawn(BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`yt-dlp tardo mas de ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    proc.stdout.on('data', (chunk) => { stdout += chunk; });
    proc.stderr.on('data', (chunk) => { stderr += chunk; });
    proc.on('error', (error) => { clearTimeout(timer); reject(error); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve(stdout);
      const linea = stderr.trim().split('\n').filter(Boolean).pop();
      reject(new Error(linea || `yt-dlp salio con codigo ${code}`));
    });
  });
}

export async function ytdlpDisponible() {
  if (disponible !== null) return disponible;
  try {
    await ejecutar(['--version'], 8000);
    disponible = true;
  } catch {
    disponible = false;
  }
  return disponible;
}

const limpiarTitulo = (titulo) => String(titulo || '').replace(/[\\/:*?"<>|]/g, '').trim();

async function consultarUrl(link, formatos) {
  const stdout = await ejecutar(['-f', formatos, '--dump-single-json', '--no-playlist', '--no-warnings', '--socket-timeout', '20', link], 60000);
  let info;
  try {
    info = JSON.parse(stdout);
  } catch {
    throw new Error('yt-dlp devolvio una respuesta ilegible');
  }
  const url = info.url
    || info.requestedFormats?.find((f) => f.vcodec !== 'none')?.url
    || info.requestedFormats?.find((f) => f.acodec !== 'none')?.url
    || info.requestedFormats?.[0]?.url;
  if (!url) throw new Error('yt-dlp no devolvio un enlace descargable');
  return {
    url,
    title: limpiarTitulo(info.title),
    extension: info.ext || 'mp4',
    provider: 'yt-dlp',
    downloadHeaders: {}
  };
}

const PROGRESIVOS = 'best[ext=mp4][height<=720]/best[height<=720]/best[ext=mp4]/best';
const FUSIONADOS = 'bv*[ext=mp4]+ba/bv*+ba/best';

export async function ytdlpMedia(link, { type = 'audio', outputPath } = {}) {
  if (!(await ytdlpDisponible())) throw new Error('yt-dlp no esta instalado en el host');

  if (type === 'audio') {
    return consultarUrl(link, 'bestaudio[ext=m4a]/bestaudio/best');
  }

  try {
    return await consultarUrl(link, PROGRESIVOS);
  } catch (error) {
    if (!outputPath) throw error;
    console.warn('[ytdlp] sin formato progresivo, descargo y uno con ffmpeg');
  }

  await ejecutar(['-f', FUSIONADOS, '--merge-output-format', 'mp4', '--no-playlist', '--no-warnings', '--socket-timeout', '20', '-o', outputPath, link], 180000);
  return {
    filePath: outputPath,
    extension: 'mp4',
    provider: 'yt-dlp'
  };
}
