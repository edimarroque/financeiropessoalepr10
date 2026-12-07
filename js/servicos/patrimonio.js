// Patrimônio líquido = contas + investimentos + valores a receber − dívidas (tudo em reais)
import * as db from '../db.js';
import { S } from '../state.js';
import { saldoConta, hoje, mesDe, montar, partes, arred, somarMesRef } from '../calc.js';
import { emReais } from './cotacao.js';
import { automatico, valorAuto } from './indices.js';

/** Investimento que é meu (os de terceiros calculam igual, mas ficam fora do patrimônio) */
export const meuInv = (i) => !!i && !i.terceiro;

/** Conta que entra no patrimônio (contas de benefício, como Ticket Alimentação, são usadas em compras mas ficam fora) */
export const contaNoPatrimonio = (c) => !!c && c.ativo && !c.fora_patrimonio;
/** Conta de benefício: ativa e marcada como fora do patrimônio */
export const contaBeneficio = (c) => !!c && c.ativo && !!c.fora_patrimonio;

export const saldoContaBRL = (c, ate = hoje()) => emReais(saldoConta(c, S.lancs, ate), c.moeda);

/** v1.7.6: dinheiro parado em conta de corretora (ativa) = aguardando reinvestimento */
export function aguardandoReinvestimento(ate = hoje()) {
  const ultimaCompra = S.invOps.filter((o) => o.tipo === 'compra').map((o) => o.data).sort().pop() || null;
  const contas = S.contas.filter((c) => c.ativo && c.tipo === 'corretora').map((c) => ({ conta: c, saldo: saldoContaBRL(c, ate) })).filter((x) => x.saldo > 0.004);
  return { contas, total: arred(contas.reduce((s, x) => s + x.saldo, 0)), ultimaCompra };
}

/** Valor de um investimento numa data (pelo histórico; sem histórico, o valor atual se já existia) */
export function valorInvEm(inv, ate = hoje()) {
  if (automatico(inv)) return valorAuto(inv, ate);
  const h = S.invHist.filter((x) => x.investimento_id === inv.id && x.data <= ate).sort((a, b) => a.data.localeCompare(b.data));
  if (h.length) return Number(h[h.length - 1].valor_atual);
  if (inv.atualizado_em <= ate || (inv.created_at || '').slice(0, 10) <= ate) return Number(inv.valor_atual);
  return 0;
}

export function composicao(ate = hoje()) {
  const contas = arred(S.contas.filter(contaNoPatrimonio).reduce((s, c) => s + saldoContaBRL(c, ate), 0));
  const beneficios = arred(S.contas.filter(contaBeneficio).reduce((s, c) => s + saldoContaBRL(c, ate), 0));
  const investimentos = arred(S.investimentos.filter((i) => i.ativo && meuInv(i)).reduce((s, i) => s + emReais(ate === hoje() && !automatico(i) ? i.valor_atual : valorInvEm(i, ate), i.moeda), 0));
  const aReceber = arred(S.dividas.filter((d) => d.ativo && d.direcao === 'me_devem').reduce((s, d) => s + Number(d.saldo), 0));
  const dividas = arred(S.dividas.filter((d) => d.ativo && d.direcao === 'devo').reduce((s, d) => s + Number(d.saldo), 0));
  return { contas, beneficios, investimentos, aReceber, dividas, total: arred(contas + investimentos + aReceber - dividas) };
}

/**
 * Meses já gravados do histórico que mudam quando um investimento passa a ser (ou deixa de ser) de terceiros.
 * Só tira/soma o valor daquele investimento no fim de cada mês — o resto do mês gravado fica como está.
 */
export function ajusteTerceiro(inv, virouTerceiro) {
  const atual = mesDe(hoje()), sinal = virouTerceiro ? -1 : 1;
  return S.patrimonio.filter((p) => p.mes < atual).map((p) => {
    const { y, m } = partes(p.mes + '-01');
    const v = arred(emReais(valorInvEm(inv, montar(y, m, 31)), inv.moeda));
    if (!v) return null;
    const inv2 = arred(Number(p.investimentos) + sinal * v), tot2 = arred(Number(p.total) + sinal * v);
    return { mes: p.mes, antesInv: Number(p.investimentos), depoisInv: inv2, antesTotal: Number(p.total), depoisTotal: tot2, linha: { ...p, investimentos: inv2, total: tot2 } };
  }).filter(Boolean);
}

/**
 * Meses já gravados do histórico que mudam quando uma conta passa a ficar fora do patrimônio (benefício) ou volta.
 * Só tira/soma o saldo daquela conta no fim de cada mês — o resto do mês gravado fica como está.
 */
export function ajusteContaFora(conta, virouFora) {
  const atual = mesDe(hoje()), sinal = virouFora ? -1 : 1;
  return S.patrimonio.filter((p) => p.mes < atual).map((p) => {
    const { y, m } = partes(p.mes + '-01');
    const fim = montar(y, m, 31);
    if (conta.data_saldo > fim) return null;
    const v = arred(saldoContaBRL(conta, fim));
    if (!v) return null;
    const ct2 = arred(Number(p.contas) + sinal * v), tot2 = arred(Number(p.total) + sinal * v);
    return { mes: p.mes, antesContas: Number(p.contas), depoisContas: ct2, antesTotal: Number(p.total), depoisTotal: tot2, linha: { ...p, contas: ct2, total: tot2 } };
  }).filter(Boolean);
}

export async function gravarAjusteTerceiro(lista) {
  if (!lista.length) return;
  const linhas = lista.map(({ linha: l }) => ({ mes: l.mes, contas: l.contas, investimentos: l.investimentos, a_receber: l.a_receber, dividas: l.dividas, total: l.total, updated_at: new Date().toISOString() }));
  const salvos = await db.salvarVarios('patrimonio_mensal', linhas, 'user_id,mes');
  for (const s of salvos) { const i = S.patrimonio.findIndex((p) => p.mes === s.mes); if (i >= 0) S.patrimonio[i] = s; }
}

/** Grava a foto do patrimônio do mês atual e completa meses anteriores que tenham lançamentos (até 12) */
export async function registrarPatrimonio() {
  if (!S.contas.length) return;
  const atual = mesDe(hoje());
  const linhas = [];
  const c = composicao();
  const ex = S.patrimonio.find((p) => p.mes === atual);
  if (!ex || Math.abs(Number(ex.total) - c.total) >= 0.01) linhas.push({ mes: atual, contas: c.contas, investimentos: c.investimentos, a_receber: c.aReceber, dividas: c.dividas, total: c.total });
  const primeiro = S.lancs.reduce((m, l) => (l.data_pagamento < m ? l.data_pagamento : m), hoje());
  for (let i = 1; i <= 12; i++) {
    const ref = somarMesRef(atual, -i);
    if (ref < mesDe(primeiro)) break;
    if (S.patrimonio.some((p) => p.mes === ref)) continue;
    const { y, m } = partes(ref + '-01');
    const x = composicao(montar(y, m, 31));
    linhas.push({ mes: ref, contas: x.contas, investimentos: x.investimentos, a_receber: x.aReceber, dividas: x.dividas, total: x.total });
  }
  if (!linhas.length) return;
  try {
    const salvos = await db.salvarVarios('patrimonio_mensal', linhas.map((l) => ({ ...l, updated_at: new Date().toISOString() })), 'user_id,mes');
    for (const s of salvos) { const i = S.patrimonio.findIndex((p) => p.mes === s.mes); if (i >= 0) S.patrimonio[i] = s; else S.patrimonio.push(s); }
    S.patrimonio.sort((a, b) => a.mes.localeCompare(b.mes));
  } catch (e) { console.warn('patrimônio', e.message); }
}
