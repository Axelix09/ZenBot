// Helpers compartidos por los modulos de lux.
export const texto = (valor) => (valor === undefined || valor === null ? '' : String(valor));

export const entero = (valor, porDefecto) => {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
};

export const asArray = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
export const isUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value);
export const firstUrl = (...values) => values.flat().find(isUrl) || null;

export const extractVideoId = (input) => {
  if (!input) return null;
  const match = String(input).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([a-zA-Z0-9_-]{11})/i);
  if (match) return match[1];
  return /^[a-zA-Z0-9_-]{11}$/.test(String(input).trim()) ? String(input).trim() : null;
};

export const textoDuracion = (valor) => {
  if (typeof valor === 'string' && valor.trim()) return valor.trim();
  if (valor && typeof valor === 'object') {
    const t = String(valor.text || valor.timestamp || '').trim();
    if (t) return t;
    const segundos = Number(valor.seconds ?? valor.raw ?? 0);
    if (segundos > 0) {
      const h = Math.floor(segundos / 3600);
      const m = Math.floor((segundos % 3600) / 60);
      const s = Math.floor(segundos % 60);
      return h
        ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        : `${m}:${String(s).padStart(2, '0')}`;
    }
  }
  return '-';
};

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export const abbr = (value) => {
  const number = parseInt(String(value ?? '').replace(/\D/g, ''), 10) || 0;
  return number >= 1e9 ? `${(number / 1e9).toFixed(1).replace('.0', '')}B`
    : number >= 1e6 ? `${(number / 1e6).toFixed(1).replace('.0', '')}M`
      : number >= 1e3 ? `${(number / 1e3).toFixed(1).replace('.0', '')}K`
        : String(number);
};

export const withBackup = (primary, backup) => async (...args) => {
  try {
    return await primary(...args);
  } catch (error) {
    if (!backup) throw error;
    try {
      return await backup(...args);
    } catch {
      throw error;
    }
  }
};
