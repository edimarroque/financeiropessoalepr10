// v1.7.6: leitor de Excel + carteira B3/Rico com os arquivos reais (pasta B3_DIR, fora do Git)
import fs from 'fs';
import assert from 'assert/strict';
import { lerXlsx } from '../js/import/xlsx.js';
import * as B from '../js/b3.js';
assert.equal(B.numero('R$ 1.234,56'), 1234.56); assert.equal(B.numero('-R$ 0,03'), -0.03); assert.equal(B.numero('-'), null);
assert.equal(B.dataIso('13/05/2024'), '2024-05-13'); assert.equal(B.tickerDe('BBDC3 - BANCO BRADESCO S/A'), 'BBDC3');
assert.equal(B.corretoraDe('XP INVESTIMENTOS CCTVM S/A', '2024-01-01', 'C', 'Compra'), 'xp');
assert.equal(B.corretoraDe('XP INVESTIMENTOS CCTVM S/A.', '2025-02-11', 'D', 'Transferência'), 'xp');
assert.equal(B.corretoraDe('XP INVESTIMENTOS CCTVM S/A.', '2025-02-11', 'C', 'Transferência'), 'rico');
assert.equal(B.classificarRico('RENDIMENTOS DE CLIENTES XPML11 S/ 7').ticker, 'XPML11');
assert.equal(B.classificarRico('PAGAMENTO DE RESGATE DE RENDA VARIÁVEL BRIRDMCTF004').ticker, 'IRDM11');
const D = process.env.B3_DIR || 'tests/fixtures/b3';
if (!fs.existsSync(D)) { console.log('OK b3 (só regras; sem arquivos reais em', D + ')'); process.exit(0); }
const arqs = fs.readdirSync(D).filter((f) => f.endsWith('.xlsx'));
let mov = [], neg = [], pos = null; const ext = [];
for (const f of arqs) {
  const abas = await lerXlsx(fs.readFileSync(`${D}/${f}`)); const t = B.tipoDoArquivo(abas);
  if (t === 'b3_movimentacao') mov = B.lerMovimentacao(abas); else if (t === 'b3_negociacao') neg = B.lerNegociacao(abas);
  else if (t === 'b3_posicao' && /2026/.test(f)) pos = B.lerPosicao(abas); else if (t === 'rico_extrato') ext.push(B.lerExtratoRico(abas));
}
const carteira = B.montarCarteira({ mov, neg }); const rico = B.juntarExtratosRico(ext);
const conf = B.conferir({ carteira, posicao: pos, rico }); const c = (id) => conf.find((x) => x.id === id);
assert.deepEqual(pos.totais, { acoes: 1672.7, fiis: 7791.63, tesouro: 5341.69 });
assert.deepEqual(c('prov_ano').obtido, { 2022: 287.38, 2023: 609.97, 2024: 1012.22, 2025: 997.82, 2026: 875.55 });
assert.ok(c('qtd').ok, JSON.stringify(c('qtd').detalhe));
assert.ok(c('rico_cadeia').ok && c('rico_buracos').ok && c('desconhecido').ok);
assert.equal(rico.saldoInicial, 10); assert.equal(rico.saldoFinal, 2978.96); assert.equal(rico.dataFinal, '2026-12-04'); assert.equal(rico.projetado, 2980.62);
assert.ok(c('rico_b3').detalhe.every((d) => d.aceita));
assert.equal(c('tesouro').obtido.resgates[0].ricoLiquido, 446.36);
const r = B.resumoGravacao({ carteira, rico });
assert.equal(r.inicio, '2020-08-20'); assert.equal(r.porTipo.portabilidade, 24); assert.equal(r.compraPorAno[2022], 5410.83);
// v1.7.6 parte 2: plano de gravação
pos.ano = 2026;
const pl = B.planoGravacao({ carteira, posicoes: [pos], rico, inicioApp: '2026-08-01' });
const saldo = (k, ini) => pl.lancamentos.reduce((s, l) => s + ((l.destino === k || (l.tipo === 'entrada' && l.conta === k)) ? l.valor : l.conta === k ? -l.valor : 0), ini);
assert.equal(+saldo('rico', pl.contas.rico.saldo_inicial).toFixed(2), 2978.96, 'saldo da Rico pelos lançamentos');
assert.equal(+saldo('nuinvest', 0).toFixed(2), 0, 'Nu Invest zerada'); assert.equal(pl.totais.sobraNuInvest, 24);
assert.equal(+saldo('xp', pl.contas.xp.saldo_inicial).toFixed(2), 0, 'XP zerada');
assert.ok(pl.lancamentos.filter((l) => l.tipo === 'entrada').every((l) => l.data_pagamento >= '2026-08-01' && l.categoria === 'rendimento'), 'receita só a partir de 08/2026');
assert.ok(!pl.lancamentos.some((l) => l.tipo !== 'entrada' && l.tipo !== 'transferencia'), 'nada de despesa');
assert.equal(pl.operacoes.length, carteira.operacoes.length); assert.ok(pl.operacoes.filter((o) => o.tipo === 'daytrade').every((o) => !o.no_patrimonio));
assert.equal(new Set(pl.operacoes.map((o) => o.chave_dedup)).size, pl.operacoes.length); assert.equal(new Set(pl.lancamentos.map((o) => o.chave_dedup)).size, pl.lancamentos.length);
assert.deepEqual([pl.investimentos.fiis.valor_atual, pl.investimentos.acoes.valor_atual, pl.investimentos.tesouro.valor_atual], [7791.63, 1672.7, 5341.69]);
const pl2 = B.planoGravacao({ carteira, posicoes: [pos], rico, inicioApp: '2026-08-01', chavesLanc: new Set(pl.lancamentos.map((l) => l.chave_dedup)), chavesOps: new Set(pl.operacoes.map((o) => o.chave_dedup)) });
assert.equal(pl2.lancamentos.length + pl2.operacoes.length, 0, 'importar de novo não duplica');
// v1.7.7: resultado por ativo (preço médio, valorização, vendas, proventos)
const { resultadoCarteira } = await import('../js/carteira.js');
const posAt = pl.posicoesAtivos.filter((x) => x.data === '2026-12-04');
assert.equal(posAt.length, 20); assert.equal(+posAt.reduce((s, x) => s + x.valor, 0).toFixed(2), 14806.02);
const rc = resultadoCarteira(pl.operacoes, posAt);
assert.equal(rc.totais.valor, 14806.02); assert.equal(rc.totais.proventos, 3782.94); assert.equal(rc.totais.ativos, 20);
assert.equal(rc.totais.total, 4248.62, 'resultado total da carteira'); assert.equal(rc.porClasse.fii.total, 1190.43);
console.log('OK b3: carteira e conferência batem com a B3 e a Rico; plano de gravação confere (Rico 2.978,96, Nu Invest e XP zeradas)');
