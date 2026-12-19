// v1.6.12.6: regras da seção "🔍 Análise" (Onde perco dinheiro)
import assert from 'node:assert/strict';
import { analisarCasos, aplicarStatus, estabelecimento, contestacaoAntiga } from '../js/analise.js';
const cats = [{ id: 'a', nome: 'Assinaturas', grupo: 'Despesas Não Essenciais' }, { id: 'm', nome: 'Mercado', grupo: 'Despesas Essenciais' }, { id: 'j', nome: 'Juros', grupo: 'Despesas Essenciais' }];
let n = 0;
const L = (desc, valor, mov, pag, cat = 'm', extra = {}) => ({ id: `l${++n}`, tipo: 'saida', descricao_original: desc, descricao: desc, valor, data_movimento: mov, data_pagamento: pag, categoria_id: cat, cartao_id: 'xp', ...extra });
assert.equal(estabelecimento('NETFLIX.COM'), 'NETFLIX');
assert.equal(estabelecimento('NETFLIX ENTRETENIMENTO'), 'NETFLIX');
assert.equal(estabelecimento('DL*SPOTIFY P496D'), 'SPOTIFY');
assert.equal(estabelecimento('PIX QRS ELIETE LOPE'), 'ELIETE');
assert.equal(estabelecimento('PAGAMENTO DE PIX QR CODE - ELIETE LOPES'), 'ELIETE');
assert.equal(estabelecimento('PADARIA CENTRAL'), 'PADARIA CENTRAL');
const lancs = [];
// Netflix do Edimar: 59,90 dia 11 e 20,90 dia 21 todo mês; em nov o 20,90 virou 25,90
for (const [m, v2] of [['07', 20.9], ['08', 20.9], ['09', 20.9], ['10', 20.9], ['11', 25.9]]) {
  const pg = `2026-${String(Number(m) + 1).padStart(2, '0')}-15`;
  lancs.push(L('NETFLIX.COM', 59.9, `2026-${m}-11`, pg, 'a'), L('NETFLIX ENTRETENIMENTO', v2, `2026-${m}-21`, pg, 'a'));
  lancs.push(L('MERCADO BOM', 100, `2026-${m}-05`, pg));
}
lancs.push(L('JUROS ROTATIVO', 40, '2026-11-03', '2026-12-15', 'j'));         // fica só nas perdas
lancs.push(L('LOJA X', 80, '2026-11-08', '2026-12-15'), L('LOJA X', 80, '2026-11-09', '2026-12-15')); // duplicidade 1 dia
lancs.push(L('KIOSK ABC', 1, '2026-11-10', '2026-12-15'));                    // cobrança-teste
lancs.push(L('HOTEL NOVO', 900, '2026-11-12', '2026-12-15'));                 // nunca visto, valor alto
lancs.push(L('MERCADO BOM', 400, '2026-11-25', '2026-12-15'));                // acima do costume
lancs.push(L('APP NOVO', 19.9, '2026-10-02', '2026-11-15'), L('APP NOVO', 19.9, '2026-11-02', '2026-12-15')); // nova recorrente
const g = 'gp1';
lancs.push(L('TV LOJA', 100, '2026-11-01', '2026-12-15', 'm', { parcela_num: 2, parcela_total: 3, grupo_parcela: g }), L('TV LOJA', 100, '2026-11-01', '2026-12-15', 'm', { parcela_num: 2, parcela_total: 3, grupo_parcela: g }));
const a = analisarCasos(lancs, cats, ['2026-12']);
const tem = (grupo, nome) => a.casos.find((c) => c.grupo === grupo && c.nome.includes(nome));
assert.ok(tem('duplicidade', 'NETFLIX'), 'Netflix 2× no mês');
const reaj = tem('reajuste', 'NETFLIX'); assert.ok(reaj); assert.equal(reaj.valor, 5); assert.match(reaj.motivo, /20,90.*25,90/);
assert.ok(tem('duplicidade', 'LOJA X'));
assert.ok(tem('estranho', 'KIOSK'));
assert.ok(tem('estranho', 'HOTEL NOVO'));
assert.ok(tem('estranho', 'MERCADO BOM'));
assert.ok(tem('nova', 'APP NOVO'));
assert.ok(tem('parcela', 'TV LOJA'));
assert.ok(!a.casos.some((c) => c.nome.includes('JUROS')), 'juros fica só nas perdas');
assert.equal(a.abertos.length, a.casos.length);
// só cartões: lançamento de conta some
const sc = analisarCasos([...lancs, { ...L('PIX X', 999, '2026-11-10', '2026-12-10'), cartao_id: null, conta_id: 'c1' }], cats, ['2026-12'], {}, { soCartao: true });
assert.ok(!sc.casos.some((c) => c.nome === 'PIX X'));
// botões: só status, nunca mexem nos lançamentos
const antes = JSON.stringify(lancs);
let st = aplicarStatus({}, tem('duplicidade', 'NETFLIX'), 'ok', '', '2026-12-19');
st = aplicarStatus(st, reaj, 'contestar', 'protocolo 123', '2026-12-19');
const b = analisarCasos(lancs, cats, ['2026-12'], st);
assert.equal(JSON.stringify(lancs), antes);
assert.equal(b.contestar.length, 1); assert.equal(b.contestar[0].info.nota, 'protocolo 123'); assert.equal(b.emDisputa, 5);
assert.equal(b.fechados.length, 1); assert.equal(b.abertos.length, a.casos.length - 2);
// "É isso mesmo" vale para os meses seguintes (Netflix 2× em jan não volta)
const jan = [...lancs, L('NETFLIX.COM', 59.9, '2026-12-11', '2027-01-15', 'a'), L('NETFLIX ENTRETENIMENTO', 25.9, '2026-12-21', '2027-01-15', 'a')];
assert.equal(analisarCasos(jan, cats, ['2027-01'], st).casos.find((c) => c.grupo === 'duplicidade' && c.nome === 'NETFLIX').status, 'ok');
// resolvido guarda quando foi contestado; desfazer volta para aberto
st = aplicarStatus(st, b.contestar[0], 'resolvido', 'estornado', '2027-01-05');
const r = analisarCasos(lancs, cats, ['2026-12'], st).casos.find((c) => c.chave === reaj.chave);
assert.equal(r.status, 'resolvido'); assert.equal(r.info.contestadoEm, '2026-12-19');
st = aplicarStatus(st, r, 'desfazer');
assert.equal(analisarCasos(lancs, cats, ['2026-12'], st).casos.find((c) => c.chave === reaj.chave).status, 'aberto');
assert.equal(contestacaoAntiga({ em: '2026-11-01' }, '2026-12-19'), true);
assert.equal(contestacaoAntiga({ em: '2026-12-01' }, '2026-12-19'), false);
console.log('analise OK');
