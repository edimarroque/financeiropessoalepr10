// v1.6.12.11: forma de pagamento/recebimento
import assert from 'node:assert/strict';
import { formaDoLancamento, resumoFormas } from '../js/formas.js';
const contas = [{ id: 'sal', nome: 'conta itau salario', tipo: 'banco' }, { id: 'tk', nome: 'Ticket', tipo: 'banco', fora_patrimonio: true }, { id: 'rico', nome: 'Rico', tipo: 'corretora' }];
const cp = (id) => contas.find((c) => c.id === id);
const cats = [{ id: 'est', nome: 'Estornos' }];
const S = (d, x = {}) => ({ tipo: 'saida', conta_id: 'sal', descricao_original: d, valor: 10, data_pagamento: '2026-12-05', ...x });
const E = (d, x = {}) => ({ ...S(d, x), tipo: 'entrada' });
assert.equal(formaDoLancamento(S('AIRBNB', { cartao_id: 'c', conta_id: null }), cp), 'credito');
assert.equal(formaDoLancamento(S('PIX ENVIADO GAS'), cp), 'pix');
assert.equal(formaDoLancamento(S('PAGAMENTO DE PIX QR CODE - X'), cp), 'pix');
assert.equal(formaDoLancamento(S('COMPRA DÉBITO - NAPOLETA'), cp), 'debito');
assert.equal(formaDoLancamento(S('RSCSS PostolpeAmar1011'), cp), 'debito');
assert.equal(formaDoLancamento(S('PAG BOLETO ENERGIA'), cp), 'boleto');
assert.equal(formaDoLancamento(S('SUPERMERCADO', { conta_id: 'tk' }), cp), 'ticket');
assert.equal(formaDoLancamento(E('REMUNERACAO/SALARIO'), cp), 'salario');
assert.equal(formaDoLancamento(E('PIX RECEBIDO EMW INFORMATICA'), cp), 'pix');
assert.equal(formaDoLancamento(E('REND PAGO APLIC AUT MAIS'), cp), 'rendimento');
assert.equal(formaDoLancamento(E('JUROS S/ CAPITAL', { conta_id: 'rico' }), cp), 'rendimento');
assert.equal(formaDoLancamento(E('CREDITO BENEFICIO', { conta_id: 'tk' }), cp), 'ticket');
const ls = [S('AIRBNB', { cartao_id: 'c', conta_id: null, valor: 2672.2 }), E('AIRBNB', { cartao_id: 'c', conta_id: null, valor: 2672.2, categoria_id: 'est' }),
  S('PIX X', { valor: 100 }), E('PIX RECEBIDO MAE', { valor: 30, categoria_id: 'est' }), E('REMUNERACAO SALARIO', { valor: 5000 })];
const r = resumoFormas(ls, { ini: '2026-12-01', fim: '2026-12-31', contaPorId: cp, categorias: cats });
assert.deepEqual(r.saidas.map((x) => [x.forma, x.total]), [['pix', 70]], 'estorno desconta da forma; crédito zerado some');
assert.deepEqual(r.entradas.map((x) => [x.forma, x.total]), [['salario', 5000]]);
console.log('formas OK');
