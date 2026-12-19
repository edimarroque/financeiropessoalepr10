// v1.6.12.10: estornos descontam dos gastos (não contam como ganho), saldo igual
import assert from 'node:assert/strict';
import { resumoIntervalo, matrizAnual, porDia, ehEstorno } from '../js/calc.js';
const cats = [{ id: 'est', nome: 'Estornos', tipo: 'receita', grupo: 'Renda Passiva' }, { id: 'sal', nome: 'Salário', tipo: 'receita', grupo: 'Renda Ativa' },
  { id: 'via', nome: 'Férias / Viagens', tipo: 'despesa', grupo: 'Despesas Não Essenciais' }];
const L = (tipo, v, cat, d = '2026-12-05') => ({ tipo, valor: v, categoria_id: cat, data_pagamento: d, data_movimento: d, situacao: 'pago' });
const ls = [L('entrada', 5000, 'sal'), L('saida', 2672.2, 'via'), L('saida', 668.05, 'via'), L('entrada', 2672.2, 'est'), L('entrada', 338, 'est'), L('entrada', 100, 'est', '2026-12-20')];
ls[5].situacao = 'pendente';
const r = resumoIntervalo(ls, cats, '2026-12-01', '2026-12-31');
assert.equal(r.receitas, 5000);
assert.equal(r.despesas, 230.05);
assert.equal(r.saldo, 4769.95);
assert.equal(r.estornos, 3110.2);
assert.equal(r.aReceber, 0, 'estorno pendente não é "a receber"');
const pc = [...r.porCategoria.values()].find((x) => x.categoria?.id === 'est');
assert.equal(pc.tipo, 'saida'); assert.equal(Math.round(pc.total * 100) / 100, -3110.2);
assert.ok(ehEstorno(ls[3], cats)); assert.ok(!ehEstorno(ls[0], cats));
assert.equal(matrizAnual(ls, 2026, cats).get('est').tipo, 'saida');
assert.equal(porDia(ls, 2026, 12, cats).get(5).ganhos, 5000);
console.log('estornos OK');
