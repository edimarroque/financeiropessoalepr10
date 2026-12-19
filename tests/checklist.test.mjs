// v1.6.11.1: regras do checklist de importações (sem internet, dados fictícios)
import assert from 'node:assert/strict';
import { itensDoChecklist, ocorrencias, checklistDoMes, pendenciasAte, lerDias, diaDeAvisar, textoPendencia } from '../js/checklist.js';
import { textoChecklist } from '../api/cron.js';

const cad = {
  contas: [{ id: 'cs', nome: 'Itaú salário', tipo: 'banco', ativo: true }, { id: 'cp', nome: 'Itaú pessoal', tipo: 'banco', ativo: true },
    { id: 'tk', nome: 'Ticket', tipo: 'banco', ativo: true, fora_patrimonio: true }, { id: 'din', nome: 'Dinheiro', tipo: 'banco', ativo: true },
    { id: 'rico', nome: 'Rico', tipo: 'corretora', ativo: true }, { id: 'xp', nome: 'XP', tipo: 'corretora', ativo: false }],
  cartoes: [{ id: 'cx', nome: 'Cartão XP', ativo: true, dia_vencimento: 15 }],
  investimentos: [{ id: 'mp', nome: 'Reserva MP', ativo: true, subtipo: 'Cofrinho/Caixinha' }, { id: 'ac', nome: 'Rico · Ações', ativo: true, subtipo: 'Ações' }],
};
const itens = itensDoChecklist(cad);
assert.deepEqual(itens.map((i) => i.id), ['conta:cs', 'conta:cp', 'corretora:rico', 'cartao:cx', 'inv:mp'], 'Ticket, Dinheiro, inativas e ações fora');
assert.deepEqual(itens.find((i) => i.id === 'conta:cs').dias, [1, 11, 21]);
assert.deepEqual(lerDias('21, 1;11 x 40'), [1, 11, 21]);
assert.deepEqual(itensDoChecklist(cad, { itens: { 'conta:cs': { dias: [5], oculto: true } } }).find((i) => i.id === 'conta:cs'), { ...itens[0], dias: [5], oculto: true });

// janelas
const oc = ocorrencias(itens[0], '2026-12');
assert.deepEqual(oc.map((o) => [o.data, o.ini, o.fim]), [['2026-12-01', '2026-11-21', '2026-11-30'], ['2026-12-11', '2026-12-01', '2026-12-10'], ['2026-12-21', '2026-12-11', '2026-12-20']]);
assert.equal(ocorrencias(itens[3], '2026-12')[0].venc, '2026-12-15');
assert.equal(ocorrencias({ ...itens[3], dias: [20] }, '2026-12')[0].venc, '2027-01-15', 'vence depois: próximo mês');
assert.deepEqual(ocorrencias(itens[2], '2026-12').map((o) => [o.ini, o.fim]), [['2026-11-01', '2026-11-30']]);

// situação
const dados = { ...cad,
  lotes: [
    { id: 'L1', origem: 'extrato_pdf', conta_id: 'cs', periodo_ini: '2026-11-20', periodo_fim: '2026-12-18', created_at: '2026-12-19T10:00:00Z' },
    { id: 'L2', origem: 'extrato_pdf', conta_id: 'cp', periodo_ini: '2026-11-15', periodo_fim: '2026-12-04', created_at: '2026-12-05T10:00:00Z' },
    { id: 'L3', origem: 'fatura_pdf', cartao_id: 'cx', created_at: '2026-12-19T09:00:00Z' },
    { id: 'L4', origem: 'b3', conta_id: 'rico', periodo_ini: '2020-01-01', periodo_fim: '2026-12-01', created_at: '2026-12-07T09:00:00Z' },
  ],
  lancs: [{ id: 'x1', lote_id: 'L3', cartao_id: 'cx', tipo: 'saida', valor: 10, data_movimento: '2026-11-20', data_pagamento: '2026-12-15' }],
  historico: [{ investimento_id: 'mp', tipo: 'saldo', data: '2026-11-30', created_at: '2026-12-01T12:00:00Z' }],
};
const r = checklistDoMes(dados, {}, '2026-12', '2026-12-19');
const st = Object.fromEntries(r.linhas.map((l) => [l.chave, l.status]));
assert.equal(st['conta:cs|2026-12-01'], 'ok'); assert.equal(st['conta:cs|2026-12-11'], 'ok');
assert.equal(st['conta:cs|2026-12-21'], 'futuro', 'janela aberta só vale coberta até o fim (18/12 < 20/12)');
assert.equal(st['conta:cp|2026-12-01'], 'ok'); assert.equal(st['conta:cp|2026-12-11'], 'atrasado');
assert.equal(st['cartao:cx|2026-12-10'], 'ok'); assert.equal(st['corretora:rico|2026-12-01'], 'ok'); assert.equal(st['inv:mp|2026-12-01'], 'ok');
assert.equal(r.linhas.find((l) => l.chave === 'cartao:cx|2026-12-10').quando, '2026-12-19');
assert.equal(r.pendentes.length, 1); assert.equal(r.pendentes[0].dias, 8);
assert.equal(r.feitos, 6); assert.equal(r.total, 9);
// marca manual
const r2 = checklistDoMes(dados, { marcas: { 'conta:cp|2026-12-11': { em: '2026-12-19' } } }, '2026-12', '2026-12-19');
assert.equal(r2.pendentes.length, 0); assert.ok(r2.linhas.find((l) => l.chave === 'conta:cp|2026-12-11').manual);
// antes do início não cobra
const rn = checklistDoMes(dados, {}, '2026-11', '2026-12-19');
assert.ok(rn.linhas.every((l) => l.status === 'ok' || l.status === 'antes'));
assert.equal(pendenciasAte(dados, {}, '2026-12-19').length, 1);
assert.match(textoPendencia(r.pendentes[0]), /Itaú pessoal \(01\/12 a 10\/12\) — 8 dia\(s\) de atraso/);
// dia de avisar: 1, 3, 10, 11, 12, 13, 21, 23
assert.equal(diaDeAvisar(dados, {}, '2026-12-13'), true); assert.equal(diaDeAvisar(dados, {}, '2026-12-19'), false);
assert.match(textoChecklist(r.pendentes), /Trazer para o app/);
assert.equal(textoChecklist([]), '');
console.log('checklist.test ok');
