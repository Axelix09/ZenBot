/*
 * © Created by AxelDev09 🔥
 * Port ESM del scraper de Akinator de DK para ZenBot.
 */

const RESPUESTAS = {
  yes: 0, no: 1, dontknow: 2, probably: 3, probablynot: 4
};

let _akinatorCache = null;
async function getAkinatorClient() {
  if (!_akinatorCache) {
    const mod = await import('akinator-client');
    _akinatorCache = mod.AkinatorClient;
  }
  return _akinatorCache;
}

function normalizarRespuesta(ans) {
  if (typeof ans === 'number') return ans;
  const k = String(ans).trim().toLowerCase();
  if (k in RESPUESTAS) return RESPUESTAS[k];
  return undefined;
}

function extraerMetadatos(aki, akitude) {
  const win = aki.winResult || {};
  return {
    propositionId: win.propositionId ?? null,
    basePropositionId: win.basePropositionId ?? null,
    submittedBy: win.submittedBy ?? null,
    name: win.name || 'Desconocido',
    description: win.description || '',
    pictureUrl: win.pictureUrl || null,
    photo: win.pictureUrl || null,
    step: aki.step ?? null,
    progression: aki.progression ?? 0,
    ko: aki.ko ?? false,
    theme: aki.theme ?? null,
    language: aki.language ?? null,
    childMode: aki.childMode ?? false,
    ...(akitude ? { akitude } : {})
  };
}

async function jugar(region, answers, rechazos) {
  const AkinatorClient = await getAkinatorClient();
  const aki = new AkinatorClient({ language: region, theme: 1 });
  await aki.start();
  let i = 0;
  let resultado = null;
  let akitude = null;
  let rechazosAplicados = 0;
  const maxRechazos = rechazos.length;
  while (i < answers.length) {
    const valor = normalizarRespuesta(answers[i]);
    if (valor === undefined) {
      throw new Error(`Respuesta inválida: "${answers[i]}". Usá yes/no/dontknow/probably/probablynot`);
    }
    i++;
    resultado = await aki.answer(valor);
    if (resultado.akitude) akitude = resultado.akitude;
    if (resultado.won) {
      const nombre = (aki.winResult?.name || '').toLowerCase();
      const rechazado = rechazos.some((r) => String(r).toLowerCase().trim() === nombre);
      if (rechazado && rechazosAplicados < maxRechazos) {
        rechazosAplicados++;
        try { await aki.continue(); }
        catch (e) { throw new Error(`No se pudo rechazar la adivinanza de "${aki.winResult?.name}": ${e.message}`); }
        continue;
      }
      break;
    }
  }
  if (!resultado?.won) throw new Error('Akinator no pudo adivinar el personaje con esas respuestas');
  try { await aki.submitWin(); } catch {}
  const meta = extraerMetadatos(aki, akitude);
  meta.adivinanzasRechazadas = rechazosAplicados;
  return meta;
}

export async function akinatorPlay(region = 'es', answers = []) {
  if (!Array.isArray(answers) || !answers.length) throw new Error('Tenés que enviar al menos una respuesta');
  return await jugar(region, answers, []);
}

export async function akinatorPlayConRechazos(region = 'es', answers = [], rechazos = []) {
  if (!Array.isArray(answers) || !answers.length) throw new Error('Tenés que enviar al menos una respuesta');
  if (!Array.isArray(rechazos)) throw new Error('"rechazos" debe ser un array de nombres a rechazar');
  return await jugar(region, answers, rechazos);
}

export { getAkinatorClient };
