// v1.6.12.12: planejamento
import assert from 'node:assert/strict';
import { faseDoMes, valoresDoMes, divisaoCarteira, projetarRenda, cfgPlano, montarPlano } from '../js/planejamento.js';
const cfg = cfgPlano({ inicio: '2027-01' });
assert.deepEqual([faseDoMes(cfg, '2026-12').antes, faseDoMes(cfg, '2027-01').n, faseDoMes(cfg, '2027-04').pct, faseDoMes(cfg, '2028-06').pct], [true, 1, 20, 30]);
assert.deepEqual(valoresDoMes(5000, 15, cfg.divisao), { total: 750, reserva: 450, objetivos: 150, rico: 150 });
assert.equal(valoresDoMes(5000, 15, cfg.divisao, true).reserva, 0);
const d = divisaoCarteira({ rf: 5341.69, fii: 7791.63, acoes: 1672.7, parado: 2978.96 }, cfg.alvo, 144.51);
assert.equal(d.linhas.find((l) => l.k === 'fii').sugestao, 0);
assert.ok(Math.abs(d.linhas.reduce((s, l) => s + l.sugestao, 0) - (2978.96 + 144.51)) < 0.05, 'sugestão usa todo o dinheiro novo');
const pr = projetarRenda({ inicial: 0, aporteMes: 1000, taxaReal: 0, retirada: 0.5, meta: 60, anos: 2 });
assert.equal(pr.serie[1].patrimonio, 12000); assert.equal(pr.anoMeta, 1); assert.equal(pr.necessario, 12000);
const cats = [{ id: 's', nome: 'Salário Mensal Stefanini', tipo: 'receita' }, { id: 'g', nome: 'Mercado', tipo: 'despesa' }];
const L = (tipo, v, cat, d, conta = 'c') => ({ tipo, valor: v, categoria_id: cat, data_pagamento: d, data_movimento: d, situacao: 'pago', conta_id: conta });
const lancs = ['2026-08', '2026-09', '2026-10', '2026-11'].flatMap((m) => [L('entrada', 5000, 's', m + '-05'), L('entrada', 1000, 's', m + '-06', 'tk'), L('saida', 4000, 'g', m + '-10')]);
const p = montarPlano({ lancs, categorias: cats, contas: [{ id: 'tk', fora_patrimonio: true }], hojeIso: '2026-12-19', cfg: {}, reserva: { nome: 'R', saldo: 2000 }, carteira: { rf: 0, fii: 0, acoes: 0, parado: 0 }, proventos12m: 120 });
assert.equal(p.base, 5000, 'Ticket não entra no salário'); assert.equal(p.metaReserva, 12000); assert.equal(p.rendaAtual, 10);
assert.ok(p.fase.antes && p.mesesRes > 0 && p.fimReserva > '2027-01');
console.log('planejamento OK');
