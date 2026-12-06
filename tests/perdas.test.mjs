// v1.6.12.1: regras do painel "Onde estou perdendo dinheiro"
import assert from 'node:assert/strict';
import { analisarPerdas, tipoPerda } from '../js/perdas.js';
const cats = [{ id: 'j', nome: 'Juros', grupo: 'Despesas Essenciais' }, { id: 'a', nome: 'Assinaturas', grupo: 'Despesas Não Essenciais' }, { id: 'm', nome: 'Mercado', grupo: 'Despesas Essenciais' }];
const L = (id, desc, valor, data, cat = 'm', extra = {}) => ({ id, tipo: 'saida', descricao_original: desc, descricao: desc, valor, data_movimento: data, data_pagamento: data, categoria_id: cat, conta_id: 'c1', ...extra });
assert.equal(tipoPerda(L('', 'JUROS LIMITE DA CONTA', 1, '2026-01-01')), 'juros');
assert.equal(tipoPerda(L('', 'IOF Rotativo', 1, '2026-01-01')), 'iof');
assert.equal(tipoPerda(L('', 'Multa Contratual', 1, '2026-01-01')), 'multa');
assert.equal(tipoPerda(L('', 'Encargos de Refinanciamento', 1, '2026-01-01')), 'juros');
assert.equal(tipoPerda(L('', 'TARIFA PACOTE SERVICOS', 1, '2026-01-01')), 'tarifa');
assert.equal(tipoPerda(L('', 'SUPERMERCADO BH', 1, '2026-01-01')), null);
const lancs = [
  L('1', 'JUROS LIMITE DA CONTA', 212.66, '2026-10-01', 'j'), L('2', 'IOF', 5, '2026-10-01', 'j'),
  L('3', 'PADARIA X', 12, '2026-10-05'), L('4', 'PADARIA X', 12, '2026-10-05'),                  // duplicado
  L('5', 'NETFLIX', 55.9, '2026-10-03', 'a'), L('6', 'NETFLIX', 55.9, '2026-10-20', 'a'),        // assinatura repetida
  L('7', 'LOJA', 100, '2026-10-06', 'm', { parcela_total: 3 }), L('8', 'LOJA', 100, '2026-10-06', 'm', { parcela_total: 3 }), // parcelas não são duplicadas
  L('9', 'MERCADO', 200, '2026-07-10'), L('10', 'MERCADO', 200, '2026-08-10'), L('11', 'MERCADO', 200, '2026-09-10'), L('12', 'MERCADO', 700, '2026-10-10'),
];
const a = analisarPerdas(lancs, cats, ['2026-10']);
assert.equal(a.total, 212.66 + 5 + 12 + 55.9);
assert.deepEqual(a.itens.map((i) => i.tipo).sort(), ['assinatura', 'duplicado', 'iof', 'juros']);
assert.equal(a.acima.length, 1); assert.equal(a.acima[0].categoria.id, 'm');
assert.equal(a.assinaturas.length, 1);
// "É necessário para mim" para de apontar
const b = analisarPerdas(lancs, cats, ['2026-10'], [{ chave: a.itens.find((i) => i.tipo === 'duplicado').chave }, { chave: 'padrao:m' }]);
assert.equal(b.total, 212.66 + 5 + 55.9); assert.equal(b.acima.length, 0);
console.log('perdas OK');
