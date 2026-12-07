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
console.log('OK b3: carteira e conferência batem com a B3 e a Rico');
