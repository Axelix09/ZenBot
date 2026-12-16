/*
 * © Created by AxelDev09 🔥
 * Port ESM del buscador de stickers de DK para ZenBot.
 */

import axios from 'axios';

const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = 'https://gifsnap.com/api/v1/stickers/search';

export async function stickerSearch(text, limit = 10) {
  const q = String(text || '').trim();
  if (!q) throw new Error('La búsqueda no puede estar vacía');
  const n = Math.max(1, Math.min(Number(limit) || 10, 50));
  let data;
  try {
    const res = await axios.get(BASE, {
      params: { q, page: 1, limit: n },
      headers: { 'User-Agent': UA, 'Accept': 'application/json' },
      timeout: 10000
    });
    data = res.data;
  } catch (e) {
    if (e.response?.status === 429) {
      throw new Error('El servicio de stickers limitó las búsquedas temporalmente. Esperá un momento y reintentá.');
    }
    throw new Error(`No se pudo buscar stickers: ${String(e.message).slice(0, 120)}`);
  }
  const items = data?.data || [];
  if (!items.length) throw new Error('No se encontraron stickers para esa búsqueda');
  return items.slice(0, n).map((it) => ({
    title: it.title || 'Sticker',
    url: it.url || null,
    thumb: it.preview_url || it.url || null,
    width: it.width || null,
    height: it.height || null,
    type: it.type || 'sticker',
    source: it.source || 'giphy'
  }));
}
