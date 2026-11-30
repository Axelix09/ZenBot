import { spawn } from 'node:child_process';

const RETRY_MS = 5000;
let child = null;
let stopped = true;
let warnedBinary = false;

const tunnelToken = () => String(process.env.ZENBOT_TUNNEL_TOKEN || '').trim();

const logTunnel = (chunk) => {
  for (const line of String(chunk).split('\n')) {
    const text = line.trim();
    if (!text) continue;
    if (/ERR|FATAL|error|fail|Registered|Unregistered|Starting tunnel/i.test(text)) {
      console.log('[tunnel]', text);
    }
  }
};

const launch = () => {
  if (stopped) return;
  const proc = spawn('cloudflared', ['tunnel', '--no-autoupdate', 'run', '--token', tunnelToken()], {
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child = proc;
  proc.stdout?.on('data', logTunnel);
  proc.stderr?.on('data', logTunnel);
  proc.on('error', (error) => {
    if (error?.code === 'ENOENT') {
      if (!warnedBinary) {
        warnedBinary = true;
        console.warn('[tunnel] cloudflared no está instalado en el servidor; arranco sin túnel.');
      }
      stopped = true;
      return;
    }
    console.warn('[tunnel] Error al lanzar cloudflared:', error?.message || error);
  });
  proc.on('exit', () => {
    child = null;
    if (!stopped) {
      console.warn(`[tunnel] cloudflared se cortó; reintento en ${RETRY_MS / 1000}s...`);
      setTimeout(launch, RETRY_MS).unref?.();
    }
  });
};

export const tunnelConfigured = () => Boolean(tunnelToken());

export const startTunnel = () => {
  if (!tunnelToken()) return false;
  stopped = false;
  console.log('[tunnel] Levantando cloudflared: túnel nombrado, la URL no cambia al reiniciar 😎');
  launch();
  return true;
};

export const stopTunnel = () => {
  stopped = true;
  child?.kill();
  child = null;
};

process.on('exit', () => {
  stopped = true;
  child?.kill();
});
