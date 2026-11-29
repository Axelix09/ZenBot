import crypto from 'node:crypto';

// Autenticación del panel administrativo, independiente del token de
// servicio que usa LuxInfinity. Sin ZENBOT_ADMIN_PASSWORD el panel queda
// cerrado (fail closed), nunca abierto por defecto.

const PASSWORD = String(process.env.ZENBOT_ADMIN_PASSWORD || '');
const SECRET = String(process.env.ZENBOT_ADMIN_SECRET || PASSWORD);
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

const sha256 = (value) => crypto.createHash('sha256').update(String(value), 'utf8').digest();
const b64url = (buffer) => Buffer.from(buffer).toString('base64url');

export const adminEnabled = () => Boolean(PASSWORD && SECRET);

const sign = (payload) => {
  const body = b64url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', SECRET).update(`v1.${body}`).digest('base64url');
  return `v1.${body}.${signature}`;
};

export const loginAdmin = (password) => {
  if (!adminEnabled()) {
    return { ok: false, code: 'admin_disabled', message: 'El panel administrativo no está configurado en este servidor.' };
  }
  const candidate = sha256(password);
  const expected = sha256(PASSWORD);
  if (!crypto.timingSafeEqual(candidate, expected)) {
    return { ok: false, code: 'bad_credentials', message: 'Contraseña incorrecta.' };
  }
  const now = Date.now();
  const exp = now + TOKEN_TTL_MS;
  return { ok: true, token: sign({ sub: 'admin', iat: now, exp }), expiresAt: exp };
};

export const verifyAdminToken = (token) => {
  if (!adminEnabled()) return false;
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;

  const [, body, signature] = parts;
  const expected = crypto.createHmac('sha256', SECRET).update(`v1.${body}`).digest('base64url');
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return false;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload?.sub === 'admin' && Number(payload.exp) > Date.now();
  } catch {
    return false;
  }
};

export const tokenTtlMs = TOKEN_TTL_MS;
