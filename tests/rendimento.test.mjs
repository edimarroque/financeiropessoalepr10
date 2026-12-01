// v1.6.9 — motor de rendimento dos cofrinhos (sem internet, sem banco)
import assert from 'node:assert/strict';
import { calcularRendimento, diaUtil, feriados, aliquotaIR, aliquotaIOF, diasUteisNoMes } from '../js/rendimento.js';

let n = 0; const t = (nome, fn) => { fn(); n++; console.log('ok -', nome); };
const cdi = (de, ate, v = 0.05) => { const m = new Map(); for (let d = de; d <= ate; d = new Date(new Date(d + 'T12:00:00Z').getTime() + 86400000).toISOString().slice(0, 10)) if (diaUtil(d)) m.set(d, v); return m; };
const inv = { indexador: 'CDI', percentual: 100, dias_uteis: true, cobra_ir: true, cobra_iof: true, saldo_base: 'bruto' };

t('feriados nacionais 2026 (Carnaval, Sexta Santa, Corpus Christi, 20/11)', () => {
  const f = feriados(2026);
  for (const d of ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04', '2026-11-20', '2026-11-02', '2026-12-25']) assert.ok(f.has(d), d);
  assert.equal(diaUtil('2026-11-20'), false); assert.equal(diaUtil('2026-11-21'), false); assert.equal(diaUtil('2026-11-23'), true);
  assert.equal(diasUteisNoMes('2026-11'), 19);
});
t('tabelas de IR e IOF', () => {
  assert.equal(aliquotaIR(180), 0.225); assert.equal(aliquotaIR(181), 0.2); assert.equal(aliquotaIR(721), 0.15);
  assert.equal(aliquotaIOF(1), 0.96); assert.equal(aliquotaIOF(29), 0.03); assert.equal(aliquotaIOF(30), 0);
});
t('R$ 1.000 a 100% do CDI rende só nos dias úteis após o aporte', () => {
  const ind = { CDI: cdi('2026-11-01', '2026-11-30') };
  const r = calcularRendimento(inv, [{ data: '2026-11-02', tipo: 'aporte', aporte: 1000, valor_atual: 1000 }], ind, '2026-11-30');
  // dias úteis de 03/11 a 30/11 (02/11 e 20/11 são feriados): 19
  const esperado = 1000 * Math.pow(1.0005, 19);
  assert.equal(r.bruto, Math.round(esperado * 100) / 100);
  assert.equal(r.dias.filter((d) => d.rendDia > 0).length, 19);
  assert.equal(r.principal, 1000);
  assert.ok(r.iof > 0 && r.ir > 0 && r.liquido < r.bruto);
});
t('cada aporte tem a própria data e faixa de IOF', () => {
  const ind = { CDI: cdi('2026-10-01', '2026-11-30') };
  const r = calcularRendimento(inv, [{ data: '2026-10-01', tipo: 'aporte', aporte: 1000 }, { data: '2026-11-25', tipo: 'aporte', aporte: 1000 }], ind, '2026-11-30');
  assert.ok(r.iof > 0, 'aporte de 25/11 ainda paga IOF');
  assert.equal(r.principal, 2000);
});
t('resgate tira dos aportes mais antigos primeiro', () => {
  const ind = { CDI: cdi('2026-10-01', '2026-11-30') };
  const r = calcularRendimento(inv, [{ data: '2026-10-01', tipo: 'aporte', aporte: 1000 }, { data: '2026-11-10', tipo: 'resgate', aporte: -500 }], ind, '2026-11-30');
  assert.ok(r.bruto > 500 && r.bruto < 520 && r.principal > 500 && r.principal < 510);
});
t('saldo real: diferença vira rendimento real do período e sugere o %', () => {
  const ind = { CDI: cdi('2026-11-01', '2026-11-30') };
  const est = calcularRendimento(inv, [{ data: '2026-11-02', tipo: 'aporte', aporte: 1000 }], ind, '2026-11-27').bruto;
  const real = Math.round((1000 + (est - 1000) * 1.02) * 100) / 100;
  const r = calcularRendimento(inv, [{ data: '2026-11-02', tipo: 'aporte', aporte: 1000 }, { data: '2026-11-27', tipo: 'saldo', valor_atual: real }], ind, '2026-11-30');
  const c = r.conferencias[0];
  assert.equal(c.real, real); assert.ok(Math.abs(c.diferenca - (real - est)) < 0.011);
  assert.ok(c.pctSugerido > 101.5 && c.pctSugerido < 102.5, String(c.pctSugerido));
  const somaReal = r.dias.filter((d) => d.data <= '2026-11-27').reduce((s, d) => s + d.rendReal, 0);
  assert.ok(Math.abs(somaReal - (real - 1000)) < 0.01, `${somaReal}`);
  assert.ok(r.dias.find((d) => d.data === '2026-11-30').saldo > real, 'segue rendendo a partir do saldo real');
});
t('sem índice do dia usa o último conhecido e avisa', () => {
  const ind = { CDI: cdi('2026-11-01', '2026-11-20') };
  const r = calcularRendimento(inv, [{ data: '2026-11-02', tipo: 'aporte', aporte: 1000 }], ind, '2026-11-30');
  assert.equal(r.usouEstimado, true); assert.ok(r.dias.at(-1).indiceEstimado);
});
t('prefixado 12% a.a. por 252 dias úteis ≈ 12%', () => {
  const r = calcularRendimento({ ...inv, indexador: 'PRE', percentual: 12 }, [{ data: '2026-01-02', tipo: 'aporte', aporte: 1000 }], {}, '2026-12-31');
  assert.ok(r.bruto > 1110 && r.bruto < 1125, String(r.bruto));
});
t('saldo real e aporte no mesmo dia seguem a ordem em que foram registrados', () => {
  const ind = { CDI: cdi('2026-11-01', '2026-11-30') };
  const r = calcularRendimento(inv, [{ data: '2026-11-03', tipo: 'aporte', aporte: 1000, created_at: '1' }, { data: '2026-11-27', tipo: 'saldo', valor_atual: 1010, created_at: '2' },
    { data: '2026-11-27', tipo: 'aporte', aporte: 500, created_at: '3' }], ind, '2026-11-27');
  assert.equal(r.bruto, 1510); assert.equal(r.principal, 1500); assert.ok(r.rendHoje >= 0);
});
console.log(`${n} testes ok`);
const { converterSGS, buscarSerie } = await import('../api/indices.js');
t('formato do Banco Central (SGS) → AAAA-MM-DD', () => {
  assert.deepEqual(converterSGS('CDI', [{ data: '27/11/2026', valor: '0.055131' }]), [{ data: '2026-11-27', valor: 0.055131 }]);
  assert.deepEqual(converterSGS('IPCA', [{ data: '01/10/2026', valor: '0.26' }]), [{ data: '2026-10-01', valor: 0.26 }]);
});
let urlPedida = '';
const r404 = await buscarSerie('IPCA', '2026-11-01', '2026-11-30', async (u) => { urlPedida = u; return { status: 404, ok: false }; });
t('SGS: URL certa e 404 = sem dados', () => { assert.deepEqual(r404, []); assert.match(urlPedida, /bcdata\.sgs\.433\/dados\?formato=json&dataInicial=01\/11\/2026&dataFinal=30\/11\/2026/); });
console.log('fim');
const R = await import('../js/rendimento.js');
t('colar vários aportes', () => {
  const { itens, erros } = R.lerAportesColados('15/01/2025 300,00\n20/02/25 R$ 1.200,50\n10/03/2025 resgate 150\n05/04/2025 -50\nlixo\n31/02/2025 10');
  assert.deepEqual(itens.map((x) => [x.data, x.valor, x.sinal]), [['2025-01-15', 300, 1], ['2025-02-20', 1200.5, 1], ['2025-03-10', 150, -1], ['2025-04-05', 50, -1]]);
  assert.equal(erros.length, 2);
});
t('resumo mensal separa aporte e rendimento e fecha com o saldo', () => {
  const ind = { CDI: cdi('2026-09-01', '2026-11-30') };
  const r = R.calcularRendimento(inv, [{ data: '2026-09-01', tipo: 'aporte', aporte: 1000 }, { data: '2026-10-15', tipo: 'aporte', aporte: 500 }], ind, '2026-11-30');
  const m = R.resumoMensal(r);
  assert.deepEqual(m.map((x) => x.mes), ['2026-09', '2026-10', '2026-11']);
  assert.equal(m[1].aportes, 500); assert.equal(m.at(-1).aplicado, 1500);
  assert.ok(Math.abs(m.at(-1).saldo - r.bruto) < 0.02);
  assert.ok(Math.abs(m.reduce((s, x) => s + x.rendimento, 0) - (r.bruto - 1500)) < 0.02);
});
t('projeção: 12% a.a. por 12 meses e meta', () => {
  const p = R.projetar({ saldo: 1000, aplicado: 1000, taxa: 0.12, meses: 12, inicio: '2026-11', meta: 1100 });
  assert.equal(p.saldo, 1120); assert.equal(p.meses[0].mes, '2026-12'); assert.equal(p.meses.at(-1).mes, '2027-11');
  assert.ok(p.metaEm && p.metaEm > '2026-11'); assert.ok(p.liquido < p.saldo);
  const c = R.projetar({ saldo: 0, aplicado: 0, taxa: 0, meses: 10, aporteMensal: 100, inicio: '2026-11' });
  assert.equal(c.saldo, 1000); assert.equal(c.aplicado, 1000);
});
console.log('fim2');
t('validação: saldo abaixo do aportado e rendimento alto demais', () => {
  const ind = { CDI: cdi('2026-09-01', '2026-11-30') };
  const a = R.calcularRendimento(inv, [{ data: '2026-09-01', tipo: 'aporte', aporte: 2000 }, { data: '2026-11-27', tipo: 'saldo', valor_atual: 1900 }], ind, '2026-11-30');
  assert.equal(a.conferencias[0].suspeita, 'abaixo'); assert.equal(a.conferencias[0].pctSugerido, null);
  const b = R.calcularRendimento(inv, [{ data: '2026-09-01', tipo: 'aporte', aporte: 2000 }, { data: '2026-11-27', tipo: 'saldo', valor_atual: 3500 }], ind, '2026-11-30');
  assert.equal(b.conferencias[0].suspeita, 'alto'); assert.equal(b.conferencias[0].pctSugerido, null);
});
console.log('fim3');
// v1.6.9.2
t('saldo líquido: rendimento do dia sai sem IR (22,5% no 1º semestre)', () => {
  const ind = { CDI: cdi('2026-09-01', '2026-11-30') };
  const b = R.calcularRendimento({ ...inv, percentual: 120 }, [{ data: '2026-09-01', tipo: 'aporte', aporte: 1000 }], ind, '2026-11-30');
  const l = R.calcularRendimento({ ...inv, percentual: 120, saldo_base: 'liquido' }, [{ data: '2026-09-01', tipo: 'aporte', aporte: 1000 }], ind, '2026-11-30');
  assert.ok(Math.abs(l.rendHoje - b.rendHoje * 0.775) <= 0.01, `${l.rendHoje} × ${b.rendHoje}`);
  assert.ok(l.rendMes < b.rendMes && l.rendMes > 0);
  assert.equal(b.impostosLotes.length, 1); assert.equal(b.impostosLotes[0].aliqIR, 0.225); assert.ok(Math.abs(b.aliqIR - 0.225) < 1e-9);
  assert.ok(Math.abs(b.ganho - (b.bruto - b.principal)) < 0.01);
});
t('limite: 120% até R$ 10 mil e 100% acima', () => {
  const ind = { CDI: cdi('2026-11-01', '2026-11-30') };
  const base = { ...inv, percentual: 120, limite_valor: 10000, pct_acima: 100 };
  const r = R.calcularRendimento(base, [{ data: '2026-11-02', tipo: 'aporte', aporte: 20000 }], ind, '2026-11-04');
  // 1º dia útil após o aporte (03/11): 10000×0,0006 + 10000×0,0005 = 11
  assert.equal(r.dias.find((d) => d.data === '2026-11-03').rendDia, 11);
  const s = R.calcularRendimento(base, [{ data: '2026-11-02', tipo: 'aporte', aporte: 5000 }], ind, '2026-11-04');
  assert.equal(s.dias.find((d) => d.data === '2026-11-03').rendDia, 3);
});
t('taxa por época: 100% até 31/10, depois 120%', () => {
  const ind = { CDI: cdi('2026-10-01', '2026-11-30') };
  const r = R.calcularRendimento({ ...inv, percentual: 120, periodos: [{ ate: '2026-10-31', percentual: 100 }] }, [{ data: '2026-10-01', tipo: 'aporte', aporte: 1000 }], ind, '2026-11-30');
  const out = r.dias.find((d) => d.data === '2026-10-02'), nov = r.dias.find((d) => d.data === '2026-11-03');
  assert.ok(Math.abs(out.rendDia / 1000 - 0.0005) < 0.00002); assert.ok(nov.rendDia / 1000 > 0.00059);
  const p = R.lerPeriodos('até 31/12/2024 100\nlixo\naté 30/06/2024 95,5%');
  assert.deepEqual(p.itens, [{ ate: '2024-06-30', percentual: 95.5 }, { ate: '2024-12-31', percentual: 100 }]); assert.equal(p.erros.length, 1);
  assert.equal(R.textoPeriodos(p.itens), 'até 30/06/2024 95,5%\naté 31/12/2024 100%');
});
console.log('fim4');
t('colar vários: valor de 4+ dígitos sem ponto de milhar', () => {
  const { itens } = R.lerAportesColados('26/11/2024 1139,28\n01/10/2024 R$ 1.200,50\n02/10/2024 12000\n03/10/2024 resgate 2500,5\n04/10/2024 300');
  assert.deepEqual(itens.map((x) => x.valor * x.sinal), [1200.5, 12000, -2500.5, 300, 1139.28]);
});
t('saldo líquido: resgatar o valor líquido todo zera o cofrinho', () => {
  const ind = { CDI: cdi('2026-01-01', '2026-11-30') };
  const base = { ...inv, saldo_base: 'liquido', cobra_iof: false };
  const a = R.calcularRendimento(base, [{ data: '2026-01-02', tipo: 'aporte', aporte: 1000 }], ind, '2026-03-02');
  const r = R.calcularRendimento(base, [{ data: '2026-01-02', tipo: 'aporte', aporte: 1000 }, { data: '2026-03-02', tipo: 'resgate', aporte: -a.liquido }], ind, '2026-06-30');
  assert.ok(r.bruto < 0.01 && r.liquido < 0.01, `${r.bruto}`);
  const m = R.resumoMensal(r, true); assert.ok(Math.abs(m.at(-1).saldo) < 0.02, JSON.stringify(m.at(-1)));
});
