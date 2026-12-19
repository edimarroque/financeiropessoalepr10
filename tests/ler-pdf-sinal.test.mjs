// v1.6.12.5: fatura de cartão lida com o sinal impresso (compras positivas) é corrigida; pagamento fica desmarcado;
// cartão escolhido pelo nome do arquivo. node tests/ler-pdf-sinal.test.mjs
import assert from 'node:assert/strict';
const { converterRespostaIA, sinaisInvertidos, cartaoNoNomeArquivo } = await import('../js/import/parsers.js');

// Valores da fatura XP de 15/12/2026 como o gemini-3.5-flash-lite devolveu (sinal da fatura)
const compras = [129.2, 221.66, 402.85, 114.99, 39.99, 26.4, 48.5, 242, 14, 444, 14, 11.9, 30.91, 22, 46.96,
  84.5, 147.37, 59.9, 95.99, 19.9, 73, 44.9, 79.99, 50, 23.9, 3.85, 110, 25.9, 45, 44.9, 19.9, 2672.2];
const lanc = compras.map((v, i) => ({ data: '2026-11-10', descricao: `COMPRA ${i + 1}`, valor: v }));
lanc.splice(23, 0, { data: '2026-11-16', descricao: 'Pagamentos Validos Normais', valor: -3128.87 });
const r = converterRespostaIA({ lancamentos: lanc, totalFatura: 3546.31 }, 'cartao');

assert.equal(r.linhas.length, 33);
const pag = r.linhas.find((l) => /Pagamentos/.test(l.descricao));
assert.equal(pag.ignorarSugerido, true, 'pagamento da fatura anterior vem desmarcado');
const resto = r.linhas.filter((l) => l !== pag);
assert.ok(resto.every((l) => l.sinal === -1), 'compras viram despesa');
const total = Math.round(resto.reduce((s, l) => s + l.valor, 0) * 100) / 100;
assert.equal(total, 5410.56);
assert.ok(r.avisos.some((a) => /sinal/.test(a)));

// leitura correta (compras negativas, 1 estorno positivo) não é mexida
const certo = converterRespostaIA({ lancamentos: [
  { data: '2026-11-10', descricao: 'LOJA', valor: -100 }, { data: '2026-11-11', descricao: 'ESTORNO LOJA', valor: 30 },
] }, 'cartao');
assert.deepEqual(certo.linhas.map((l) => l.sinal), [-1, 1]);
assert.ok(!certo.avisos.some((a) => /sinal/.test(a)));
assert.equal(sinaisInvertidos([]), false);

// extrato bancário não passa pela correção
const ext = converterRespostaIA({ lancamentos: [{ data: '2026-11-10', descricao: 'SALARIO', valor: 5000 }] }, 'extrato');
assert.equal(ext.linhas[0].sinal, 1);

// cartão pelo nome do arquivo
assert.equal(cartaoNoNomeArquivo('💳 Cartão XP', 'fatura-dezembro-xp-15-12-2026-002.pdf'), true);
assert.equal(cartaoNoNomeArquivo('💳 Cartão Itau', 'fatura-dezembro-xp-15-12-2026-002.pdf'), false);
assert.equal(cartaoNoNomeArquivo('Itaú Visa final 7460', 'Fatura_Itau_dez.pdf'), true);
// v1.6.12.9: fatura Itaú de 15/12/2026 — "Pagamento via conta" (fatura anterior) vem desmarcado
const itau = converterRespostaIA({ lancamentos: [
  { data: '2026-11-05', descricao: 'Azul we*RN5690 02/02', valor: -203.9 }, { data: '2026-11-23', descricao: 'Pagamento via conta', valor: 203.91 },
  { data: '2026-11-15', descricao: 'PAYPAL *MUNNY KUMAR', valor: -94.51 }, { data: '2026-11-24', descricao: 'WL *VUE*MICROSOFT', valor: -307.89 },
] }, 'cartao');
assert.equal(itau.linhas.find((l) => /via conta/.test(l.descricao)).ignorarSugerido, true);
assert.ok(itau.linhas.filter((l) => !/via conta/.test(l.descricao)).every((l) => !l.ignorarSugerido && l.sinal === -1));
console.log('ler-pdf-sinal ok');
