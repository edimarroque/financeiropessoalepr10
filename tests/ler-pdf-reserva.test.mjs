// v1.6.12.3: se o 1º modelo travar ou estiver sem cota, o próximo lê o PDF. node tests/ler-pdf-reserva.test.mjs
import assert from 'node:assert/strict';
process.env.GEMINI_API_KEY = 'x';
process.env.GEMINI_MODELS = 'lento,cota,bom';
process.env.LER_PDF_TEMPO_MAX = '30000';
process.env.LER_PDF_PRAZO_MODELO = '5000';
const { default: handler } = await import('../api/ler-pdf.js?r');
const chamados = [];
globalThis.fetch = async (url, op = {}) => {
  if (String(url).includes('/auth/v1/user')) return new Response('{}', { status: 200 });
  const modelo = String(url).match(/models\/([^:]+):/)[1];
  const corpo = JSON.parse(op.body);
  chamados.push({ modelo, pensar: corpo.generationConfig.thinkingConfig });
  if (modelo === 'lento') return new Promise((_, rej) => op.signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' }))));
  if (modelo === 'cota') return new Response('quota', { status: 429 });
  const json = { lancamentos: [{ data: '2026-12-01', descricao: 'Y', valor: -2 }] };
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'pensando…', thought: true }, { text: JSON.stringify(json) }] } }] }), { status: 200 });
};
const chamar = async () => {
  const res = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { tipo: 'cartao', arquivos: [{ mimeType: 'application/pdf', data: 'AAAA' }] } }, res);
  return res;
};
let t0 = Date.now();
let r = await chamar();
assert.equal(r.code, 200, JSON.stringify(r.body));
assert.equal(r.body.modelo, 'bom');
assert.equal(r.body.lancamentos[0].descricao, 'Y');           // a parte "thought" é ignorada
assert.deepEqual(chamados.map((c) => c.modelo), ['lento', 'cota', 'bom']);
assert.ok(chamados.every((c) => c.pensar), 'manda o ajuste de raciocínio');
assert.ok(Date.now() - t0 < 8000, 'não gasta o tempo todo no modelo travado');
// na nova tentativa, os que falharam vão para o fim: começa pelo que respondeu
chamados.length = 0; t0 = Date.now();
r = await chamar();
assert.equal(r.code, 200); assert.equal(chamados[0].modelo, 'bom'); assert.ok(Date.now() - t0 < 2000);
console.log('ler-pdf-reserva: ok');

// v1.6.12.4: modelo que recusa o ajuste de raciocínio com 400 genérico → repete sem ele e lê
{
  process.env.GEMINI_MODELS = 'chato';
  const { default: h2 } = await import('../api/ler-pdf.js?r2');
  const vistos = [];
  globalThis.fetch = async (url, op = {}) => {
    if (String(url).includes('/auth/v1/user')) return new Response('{}', { status: 200 });
    const gc = JSON.parse(op.body).generationConfig;
    vistos.push(!!gc.thinkingConfig);
    if (gc.thinkingConfig) return new Response('{"error":{"code":400,"message":"Request contains an invalid argument."}}', { status: 400 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"lancamentos":[]}' }] } }] }), { status: 200 });
  };
  const res = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await h2({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { tipo: 'cartao', arquivos: [{ mimeType: 'application/pdf', data: 'AAAA' }] } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.modelo, 'chato'); assert.deepEqual(vistos, [true, false]);
  console.log('ler-pdf 400 sem raciocínio: ok');
}
