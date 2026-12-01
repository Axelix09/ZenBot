const SUMMARY_BASE = 'https://es.wikipedia.org/api/rest_v1/page/summary/';
const SEARCH_API = 'https://es.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1';

const cache = new Map();

const slugify = (text) => {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim().replace(/\s+/g, '_');
  return trimmed ? encodeURIComponent(trimmed) : null;
};

const slugFromUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  const marker = '/page/summary/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length) || null;
};

const requestSummary = async (slug) => {
  const res = await fetch(SUMMARY_BASE + slug, { signal: AbortSignal.timeout(8000) });
  if (res.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const retry = await fetch(SUMMARY_BASE + slug, { signal: AbortSignal.timeout(8000) });
    if (!retry.ok) return null;
    return retry.json();
  }
  if (!res.ok) return null;
  return res.json();
};

const pickResult = (json) => {
  if (!json) return null;
  const disambiguation = json.type === 'disambiguation';
  const img = json.thumbnail?.source || null;
  const desc = disambiguation ? '' : (json.extract || '');
  if (!img && !desc) return null;
  return { img, desc };
};

const loadSummary = async (slug) => {
  try {
    return pickResult(await requestSummary(slug));
  } catch (_) {
    return null;
  }
};

const cachedSummary = async (slug) => {
  if (cache.has(slug)) return cache.get(slug);
  const result = await loadSummary(slug);
  cache.set(slug, result);
  return result;
};

const searchSlug = async (term) => {
  if (!term) return null;
  try {
    const res = await fetch(`${SEARCH_API}&srsearch=${encodeURIComponent(term)}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const json = await res.json();
    const title = json?.query?.search?.[0]?.title;
    return title ? slugify(title) : null;
  } catch (_) {
    return null;
  }
};

export const wikiSummary = async (item) => {
  if (!item) return { img: null, desc: '' };
  const candidates = [slugFromUrl(item.photoUrl), slugify(item.name), slugify(item.scientificName)].filter(Boolean);
  for (const slug of candidates) {
    const found = await cachedSummary(slug);
    if (found) return found;
  }
  const fallbackSlug = await searchSlug(item.name || item.scientificName);
  if (fallbackSlug && !candidates.includes(fallbackSlug)) {
    const found = await cachedSummary(fallbackSlug);
    if (found) return found;
  }
  return { img: null, desc: '' };
};

export default wikiSummary;
