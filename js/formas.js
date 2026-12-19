// v1.6.12.11 (puro): forma de pagamento/recebimento de cada lançamento, para o gráfico "Por forma de pagamento".
// Regras pelo cartão/conta e pelo texto original do banco (o campo "metodo" nem sempre vem certo das importações).
import { arred, ehEstorno } from './calc.js';

export const FORMAS_SAIDA = {
  credito: { nome: '💳 Crédito (cartões)', cor: '#8b5cf6' },
  pix: { nome: '⚡ Pix', cor: '#14b8a6' },
  debito: { nome: '🏦 Débito na conta', cor: '#2563eb' },
  boleto: { nome: '🧾 Boleto', cor: '#f59e0b' },
  ticket: { nome: '🍽️ Ticket / benefício', cor: '#ec4899' },
  outros: { nome: 'Outros', cor: '#94a3b8' },
};
export const FORMAS_ENTRADA = {
  salario: { nome: '💼 Salário, férias e 13º', cor: '#2563eb' },
  pix: { nome: '⚡ Pix / transferência', cor: '#14b8a6' },
  rendimento: { nome: '📈 Rendimentos', cor: '#22c55e' },
  ticket: { nome: '🍽️ Ticket / benefício', cor: '#ec4899' },
  outros: { nome: 'Outros', cor: '#94a3b8' },
};

const txt = (l) => `${l.descricao_original || ''} ${l.descricao || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

/** 'credito' | 'pix' | 'debito' | 'boleto' | 'ticket' | 'outros' (saídas e estornos) · 'salario' | 'pix' | 'rendimento' | 'ticket' | 'outros' (entradas) */
export function formaDoLancamento(l, contaPorId = () => null, cats = []) {
  const conta = l.conta_id ? contaPorId(l.conta_id) : null;
  const t = txt(l), m = String(l.metodo || '').toLowerCase();
  if (l.tipo === 'saida' || ehEstorno(l, cats)) {
    if (l.cartao_id) return 'credito';
    if (conta?.fora_patrimonio) return 'ticket';
    if (/\bPIX\b/.test(t) || m === 'pix') return 'pix';
    if (/BOLETO|\bTITULO|CONVENIO|DARF|GPS\b/.test(t) || m === 'boleto') return 'boleto';
    if (/DEBITO|\bRSC?C?SS?\b|\bRSHOP\b|\bRSCCS\b|\bPAY\b|\bCARTAO\b|\bVISA ELECTRON|\bMAESTRO/.test(t) || m.startsWith('d')) return 'debito';
    if (m === 'crédito' || m === 'credito') return 'credito';
    return conta ? 'debito' : 'outros';
  }
  if (conta?.fora_patrimonio) return 'ticket';
  if (conta?.tipo === 'corretora' || /\bREND\b|RENDIMENT|JUROS S\/ CAP|DIVIDEND|APLIC AUT/.test(t) || m === 'corretora') return 'rendimento';
  if (/SALARIO|REMUNERACAO|FOLHA|\bFERIAS\b|13 ?SAL|ADIANT/.test(t)) return 'salario';
  if (/\bPIX\b|\bTED\b|\bDOC\b|TRANSF/.test(t) || m === 'pix') return 'pix';
  return 'outros';
}

/** Totais por forma no intervalo (pela data de pagamento, como o resto do app). Estorno desconta da forma da compra. */
export function resumoFormas(lancs, { ini, fim, contaPorId = () => null, categorias = [] } = {}) {
  const sai = new Map(), ent = new Map();
  const add = (m, k, v) => { const x = m.get(k) || { forma: k, total: 0, qtd: 0 }; x.total += v; x.qtd++; m.set(k, x); };
  for (const l of lancs) {
    if ((l.tipo !== 'entrada' && l.tipo !== 'saida') || l.data_pagamento < ini || l.data_pagamento > fim) continue;
    const f = formaDoLancamento(l, contaPorId, categorias), v = Number(l.valor) || 0;
    if (l.tipo === 'saida') add(sai, f, v);
    else if (ehEstorno(l, categorias)) add(sai, f, -v);
    else add(ent, f, v);
  }
  const lista = (m, ref) => [...m.values()].map((x) => ({ ...x, total: arred(x.total), ...ref[x.forma] })).filter((x) => x.total > 0.004).sort((a, b) => b.total - a.total);
  return { saidas: lista(sai, FORMAS_SAIDA), entradas: lista(ent, FORMAS_ENTRADA) };
}
