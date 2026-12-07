// v1.7.7 (puro): resultado da carteira B3 por ativo — preço médio, lucro/prejuízo, proventos e resultado total.
// Entrada: operações (investimentos_operacoes ou montarCarteira) + posição por ativo (preço/valor atual).
import { ANTIGO } from './b3.js';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const NOVO = Object.fromEntries(Object.entries(ANTIGO).map(([n, a]) => [a, n]));
const ORDEM = { compra: 0, venda: 1, bonificacao: 2, atualizacao: 3, grupamento: 3, fracao: 4, venda_fracao: 5, resgate: 5, amortizacao: 6 };

/**
 * ops: [{data, tipo, subtipo, ticker, classe, qtd, valor, no_patrimonio}]
 * posicao: [{ticker, classe, qtd, preco, valor, aplicado?}] (mais recente)
 * Retorna { ativos: [...], totais, porClasse, proventosAno }
 */
export function resultadoCarteira(ops, posicao = []) {
  const A = {};
  const at = (t, classe) => (A[t] ||= { ticker: t, classe, qtd: 0, custo: 0, realizado: 0, proventos: 0, compras: 0, vendas: 0, primeira: null, ultima: null, codigos: [t] });
  const lista = ops.filter((o) => o.no_patrimonio !== false && o.tipo !== 'daytrade' && o.tipo !== 'portabilidade')
    .sort((a, b) => (a.data !== b.data ? (a.data < b.data ? -1 : 1) : (ORDEM[a.subtipo || a.tipo] ?? 9) - (ORDEM[b.subtipo || b.tipo] ?? 9)));
  const proventosAno = {};
  for (const o of lista) {
    const t = o.ticker; const q = Number(o.qtd) || 0; const v = Number(o.valor) || 0;
    if (o.tipo === 'provento') { const a = at(t, o.classe); a.proventos = r2(a.proventos + v); const y = o.data.slice(0, 4); proventosAno[y] = r2((proventosAno[y] || 0) + v); continue; }
    if (o.tipo === 'compra') { const a = at(t, o.classe); a.qtd += q; a.custo += v; a.compras = r2(a.compras + v); a.primeira ||= o.data; a.ultima = o.data; continue; }
    const a = A[t]; if (!a && !(o.subtipo === 'atualizacao' && ANTIGO[t])) continue;
    const pm = a && a.qtd > 0 ? a.custo / a.qtd : 0;
    if (o.tipo === 'venda') { a.realizado = r2(a.realizado + v - pm * q); a.custo -= pm * q; a.qtd -= q; a.vendas = r2(a.vendas + v); a.ultima = o.data; continue; }
    if (o.tipo !== 'evento') continue;
    if (o.subtipo === 'bonificacao') a.qtd += q;                       // ações de graça: custo igual, preço médio cai
    else if (o.subtipo === 'fracao') { a.custo -= pm * q; a.qtd -= q; a.fracaoCusto = r2((a.fracaoCusto || 0) + pm * q); }
    else if (o.subtipo === 'venda_fracao') { a.realizado = r2(a.realizado + v - (a.fracaoCusto || 0)); a.fracaoCusto = 0; a.vendas = r2(a.vendas + v); }
    else if (o.subtipo === 'grupamento') a.qtd = q;
    else if (o.subtipo === 'atualizacao') {
      const ant = ANTIGO[t];
      if (ant && A[ant] && !A[t]) { const v0 = A[ant]; delete A[ant]; A[t] = { ...v0, ticker: t, qtd: q, codigos: [...v0.codigos, t] }; }
      else if (a) a.qtd = q;
    } else if (o.subtipo === 'resgate' || o.subtipo === 'amortizacao') {
      // Tesouro/fundo: dinheiro que voltou. Resgate tira a parte proporcional do custo; amortização devolve parte do principal.
      if (o.subtipo === 'resgate' && a.qtd > 0 && q) { const c = pm * Math.min(q, a.qtd); a.realizado = r2(a.realizado + v - c); a.custo -= c; a.qtd -= Math.min(q, a.qtd); }
      else { a.custo -= v; }
      a.vendas = r2(a.vendas + v);
    }
    const b = A[t]; if (b && Math.abs(b.qtd) < 1e-6) { b.qtd = 0; b.custo = 0; }
  }
  // código que mudou sem linha de atualização (ex.: GALG11 → GARE11)
  for (const [novo, ant] of Object.entries(ANTIGO)) if (A[ant] && !A[novo] && posicao.some((p) => p.ticker === novo)) { A[novo] = { ...A[ant], ticker: novo, codigos: [...A[ant].codigos, novo] }; delete A[ant]; }
  const pos = Object.fromEntries(posicao.map((p) => [p.ticker, p]));
  const ativos = Object.values(A).map((a) => {
    const p = pos[a.ticker];
    const qtd = p ? Number(p.qtd) : a.qtd;
    const custo = a.classe === 'tesouro' && p?.aplicado ? Number(p.aplicado) : Math.max(0, a.custo);
    const valor = p ? Number(p.valor) : 0;
    const naoRealizado = qtd > 0 ? r2(valor - custo) : 0;
    const total = r2(naoRealizado + a.realizado + a.proventos);
    const base = a.compras || custo;
    return { ticker: a.ticker, classe: a.classe, codigos: a.codigos, qtd, precoMedio: qtd > 0 ? custo / qtd : 0, precoAtual: p ? Number(p.preco || (qtd ? valor / qtd : 0)) : 0,
      custo: r2(custo), valor: r2(valor), naoRealizado, pctNaoRealizado: custo > 0 && qtd > 0 ? naoRealizado / custo : null,
      realizado: a.realizado, proventos: a.proventos, total, pctTotal: base > 0 ? total / base : null, compras: a.compras, vendas: a.vendas,
      aberto: qtd > 0, primeira: a.primeira, ultima: a.ultima };
  }).sort((x, y) => (y.aberto - x.aberto) || y.valor - x.valor || x.ticker.localeCompare(y.ticker));
  const soma = (l, k) => r2(l.reduce((s, a) => s + (a[k] || 0), 0));
  const resumo = (l) => { const ab = l.filter((a) => a.aberto); const t = { valor: soma(ab, 'valor'), custo: soma(ab, 'custo'), naoRealizado: soma(ab, 'naoRealizado'), realizado: soma(l, 'realizado'), proventos: soma(l, 'proventos'), compras: soma(l, 'compras'), vendas: soma(l, 'vendas'), ativos: ab.length };
    t.total = r2(t.naoRealizado + t.realizado + t.proventos); t.pctTotal = t.compras ? t.total / t.compras : null; t.pctNaoRealizado = t.custo ? t.naoRealizado / t.custo : null; return t; };
  const porClasse = Object.fromEntries(['fii', 'acao', 'tesouro'].map((c) => [c, resumo(ativos.filter((a) => a.classe === c))]));
  return { ativos, totais: resumo(ativos), porClasse, proventosAno };
}
