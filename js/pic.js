// v1.6.10.2 — PIC Itaú (título de capitalização): regras puras, sem banco (rodam no navegador e nos testes)
import { somarMeses, mesDe, hoje as hojeISO, arred } from './calc.js';

export const SUBTIPO_PIC = 'Capitalização (PIC)';
export const ehPic = (i) => !!i && i.subtipo === SUBTIPO_PIC;

const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
/** Texto do extrato que identifica a parcela (padrão "CAP PIC") */
export function ehDebitoPic(desc, padrao) { return norm(desc).includes(norm(padrao || 'CAP PIC')); }

/** PIC ativo ligado à conta cujo padrão bate com a descrição do lançamento */
export function picDoLancamento(l, investimentos) {
  if (!l || !l.conta_id || l.cartao_id) return null;
  if (l.tipo !== 'saida' && l.tipo !== 'transferencia') return null;
  if (l.tipo === 'transferencia' && l.conta_destino_id) return null;
  return investimentos.find((i) => ehPic(i) && i.ativo !== false && i.conta_id === l.conta_id
    && ehDebitoPic(l.descricao_original || l.descricao, i.pic_padrao)) || null;
}

/** Converte (cópia) o lançamento "CAP PIC" em transferência para o PIC — não é despesa */
export function comoAportePic(l, inv) {
  return { ...l, tipo: 'transferencia', investimento_id: inv.id, conta_destino_id: null, categoria_id: null, cartao_id: null };
}

/** Aportes já registrados no PIC (investimentos_historico) */
export const aportesPic = (inv, hist) => hist.filter((h) => h.investimento_id === inv.id && Number(h.aporte) > 0 && h.tipo !== 'saldo')
  .sort((a, b) => a.data.localeCompare(b.data));

/** Parcelas a registrar no histórico para os lançamentos do PIC — uma por mês, sem duplicar o que já existe */
export function aportesFaltantes(inv, hist, lancs) {
  const meses = new Set(aportesPic(inv, hist).map((h) => mesDe(h.data)));
  const novos = [];
  for (const l of lancs.filter((x) => x.investimento_id === inv.id).sort((a, b) => a.data_pagamento.localeCompare(b.data_pagamento))) {
    const m = mesDe(l.data_pagamento);
    if (meses.has(m)) continue;
    meses.add(m);
    novos.push({ investimento_id: inv.id, data: l.data_pagamento, valor_atual: 0, aporte: Number(l.valor), tipo: 'aporte' });
  }
  return novos;
}

/** Resumo do PIC: contador de parcelas, pago, falta, término, saldo, desconto e evolução mês a mês */
export function resumoPic(inv, hist, hoje = hojeISO()) {
  const aps = aportesPic(inv, hist);
  const parcela = Number(inv.pic_parcela) || 0, total = Number(inv.pic_total) || 0, inicio = inv.pic_inicio;
  const pagas = aps.length, pago = arred(aps.reduce((s, h) => s + Number(h.aporte), 0));
  const faltam = Math.max(0, total - pagas);
  const termino = inicio && total ? somarMeses(inicio, total - 1) : null;
  const proxima = inicio && faltam ? somarMeses(inicio, pagas) : null;
  // parcelas que já deveriam ter sido pagas até hoje (pela data da 1ª)
  let esperadas = 0;
  if (inicio && total) while (esperadas < total && somarMeses(inicio, esperadas) <= hoje) esperadas++;
  const saldos = hist.filter((h) => h.investimento_id === inv.id && h.tipo === 'saldo').sort((a, b) => a.data.localeCompare(b.data));
  const ult = saldos[saldos.length - 1] || null;
  const saldo = ult ? Number(ult.valor_atual) : Number(inv.valor_atual) || 0;
  const saldoData = ult ? ult.data : inv.atualizado_em;
  // evolução mês a mês (da 1ª parcela até o mês atual ou do último registro)
  const meses = [];
  if (aps.length || saldos.length) {
    const ini = mesDe([aps[0]?.data, saldos[0]?.data, inicio].filter(Boolean).sort()[0]);
    const fim = [mesDe(hoje), aps.length ? mesDe(aps[aps.length - 1].data) : '', saldos.length ? mesDe(saldos[saldos.length - 1].data) : ''].sort().pop();
    let acum = 0, n = 0;
    for (let m = ini; m <= fim; m = somarMeses(m + '-01', 1).slice(0, 7)) {
      const doMes = aps.filter((h) => mesDe(h.data) === m);
      const v = doMes.reduce((s, h) => s + Number(h.aporte), 0);
      acum = arred(acum + v); n += doMes.length;
      const s = saldos.filter((h) => mesDe(h.data) === m).pop();
      meses.push({ mes: m, parcela: arred(v), qtd: doMes.length, num: n, pagoAcum: acum, saldo: s ? Number(s.valor_atual) : null, saldoData: s?.data || null });
    }
  }
  return {
    parcela, total, pagas, pago, faltam, faltaValor: arred(faltam * parcela), termino, proxima,
    esperadas, atrasadas: Math.max(0, esperadas - pagas), totalContrato: arred(total * parcela),
    saldo, saldoData, diferenca: arred(saldo - pago), pctPago: total ? pagas / total : 0, meses,
  };
}
