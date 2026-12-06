// v1.6.12.1 (puro): "Onde estou perdendo dinheiro" — juros, IOF, multas, tarifas, gastos duplicados,
// assinaturas repetidas e gastos acima do padrão. Mês de um lançamento = data de pagamento (como no resto do app).
// `necessarios` = itens marcados como "É necessário para mim" ({ chave, nome, tipo, em }): deixam de ser apontados.

const r2 = (v) => Math.round(v * 100) / 100;
export const normTexto = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/\d+\s*\/\s*\d+/g, ' ').replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
const texto = (l) => l.descricao_original || l.descricao || '';

export const TIPOS_PERDA = {
  juros: { icone: '💸', nome: 'Juros', dica: 'cheque especial, rotativo, refinanciamento, mora' },
  iof: { icone: '🏛️', nome: 'IOF', dica: 'imposto cobrado no rotativo, no limite e em financiamentos' },
  multa: { icone: '⚠️', nome: 'Multas', dica: 'atraso e multas contratuais' },
  tarifa: { icone: '🏦', nome: 'Tarifas', dica: 'pacote de serviços, anuidade, tarifas avulsas' },
  duplicado: { icone: '👯', nome: 'Gastos duplicados', dica: 'mesmo valor, mesmo estabelecimento, mesmo dia' },
  assinatura: { icone: '🔁', nome: 'Assinaturas repetidas', dica: 'a mesma assinatura cobrada mais de uma vez no mês' },
};

/** Tipo de perda de um gasto pelo texto do banco (ou pela categoria Juros) */
export function tipoPerda(l, nomeCat = '') {
  const t = normTexto(texto(l)), c = normTexto(nomeCat);
  if (/\bIOF\b/.test(t)) return 'iof';
  if (/\bMULTA\b/.test(t)) return 'multa';
  if (/\bJUROS?\b|\bENCARGOS?\b|ROTATIV|REFINANC|\bMORA\b|CHEQUE ESPECIAL/.test(t)) return 'juros';
  if (/\bTARIFA|\bTAR\b|ANUIDADE|PACOTE (DE )?SERV|CESTA (DE )?SERV/.test(t)) return 'tarifa';
  if (c === 'JUROS') return 'juros';
  return null;
}

const ehAssinatura = (nomeCat) => normTexto(nomeCat).startsWith('ASSINATURA');
export const chaveGasto = (tipo, l) => `${tipo}:${normTexto(texto(l))}`;

/**
 * lancs: todos os lançamentos; cats: categorias; refs: meses ('AAAA-MM') a analisar; necessarios: lista de marcados.
 * Devolve { itens[], porMes: Map(ref → total perdido), total, acima[] (gastos acima do padrão; não somam no perdido), assinaturas[] }
 */
export function analisarPerdas(lancs, cats, refs, necessarios = []) {
  const catPorId = new Map(cats.map((c) => [c.id, c]));
  const marcados = new Set(necessarios.map((n) => n.chave));
  const doMes = new Set(refs);
  const saidas = lancs.filter((l) => l.tipo === 'saida' && l.data_pagamento);
  const itens = [], porMes = new Map(refs.map((r) => [r, 0]));
  const add = (it) => { if (marcados.has(it.chave)) return; itens.push(it); porMes.set(it.ref, r2((porMes.get(it.ref) || 0) + it.valor)); };

  // 1) juros, IOF, multas e tarifas
  for (const l of saidas) {
    const ref = l.data_pagamento.slice(0, 7); if (!doMes.has(ref)) continue;
    const tp = tipoPerda(l, catPorId.get(l.categoria_id)?.nome);
    if (tp) add({ tipo: tp, chave: chaveGasto(tp, l), ref, valor: Number(l.valor), nome: l.descricao || texto(l), data: l.data_movimento || l.data_pagamento, ids: [l.id] });
  }
  // 2) duplicados: mesmo dia, mesmo valor, mesmo texto do banco, mesma conta/cartão (as cópias a mais contam como perdidas)
  const grupos = new Map();
  for (const l of saidas) {
    const ref = l.data_pagamento.slice(0, 7); if (!doMes.has(ref) || tipoPerda(l, catPorId.get(l.categoria_id)?.nome)) continue;
    if (l.parcela_total > 1) continue;
    const k = [l.data_movimento || l.data_pagamento, Number(l.valor).toFixed(2), normTexto(texto(l)), l.cartao_id || l.conta_id || ''].join('|');
    if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(l);
  }
  for (const g of grupos.values()) if (g.length > 1) {
    const l = g[0];
    add({ tipo: 'duplicado', chave: chaveGasto('duplicado', l), ref: l.data_pagamento.slice(0, 7), valor: r2(Number(l.valor) * (g.length - 1)), nome: `${l.descricao || texto(l)} (${g.length}×)`, data: l.data_movimento || l.data_pagamento, ids: g.map((x) => x.id) });
  }
  // 3) assinaturas: a mesma cobrada mais de uma vez no mês (repetida) + lista do mês para revisar
  const assin = new Map(), assinaturas = [];
  for (const l of saidas) {
    const ref = l.data_pagamento.slice(0, 7); if (!doMes.has(ref) || !ehAssinatura(catPorId.get(l.categoria_id)?.nome)) continue;
    const k = `${ref}|${normTexto(texto(l))}`;
    if (!assin.has(k)) assin.set(k, []); assin.get(k).push(l);
  }
  for (const g of assin.values()) {
    const l = g[0], ref = l.data_pagamento.slice(0, 7);
    const ch = chaveGasto('assinatura', l);
    if (g.length > 1) {
      const dup = g.slice(1).reduce((s, x) => s + Number(x.valor), 0);
      // se já entrou como duplicado (mesmo dia e valor), não conta de novo
      if (!itens.some((it) => it.tipo === 'duplicado' && g.every((x) => it.ids.includes(x.id)))) add({ tipo: 'assinatura', chave: ch, ref, valor: r2(dup), nome: `${l.descricao || texto(l)} (${g.length}× no mês)`, data: l.data_movimento || l.data_pagamento, ids: g.map((x) => x.id) });
    }
    if (!marcados.has(`revisar:${normTexto(texto(l))}`)) assinaturas.push({ chave: `revisar:${normTexto(texto(l))}`, ref, nome: l.descricao || texto(l), valor: r2(g.reduce((s, x) => s + Number(x.valor), 0)), qtd: g.length });
  }
  // 4) acima do padrão: categoria no mês > 1,5 × média dos 3 meses anteriores com gasto, e pelo menos R$ 50 a mais
  const acima = [];
  const totCat = new Map(); // `${cat}|${ref}` → total
  for (const l of saidas) {
    const cat = catPorId.get(l.categoria_id); if (!cat) continue;
    const g = normTexto(cat.grupo); if (g.includes('INVESTIMENTO') || g.includes('META') || normTexto(cat.nome) === 'JUROS') continue;
    const k = `${l.categoria_id}|${l.data_pagamento.slice(0, 7)}`; totCat.set(k, (totCat.get(k) || 0) + Number(l.valor));
  }
  const antes = (ref, n) => { const [y, m] = ref.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 7); };
  for (const ref of refs) for (const c of cats) {
    const v = totCat.get(`${c.id}|${ref}`); if (!v) continue;
    const ant = [1, 2, 3].map((n) => totCat.get(`${c.id}|${antes(ref, n)}`)).filter((x) => x > 0);
    if (ant.length < 2) continue;
    const media = ant.reduce((s, x) => s + x, 0) / ant.length;
    const chave = `padrao:${c.id}`;
    if (v > media * 1.5 && v - media >= 50 && !marcados.has(chave)) acima.push({ tipo: 'padrao', chave, ref, categoria: c, valor: r2(v), media: r2(media), aMais: r2(v - media) });
  }
  itens.sort((a, b) => b.valor - a.valor); acima.sort((a, b) => b.aMais - a.aMais); assinaturas.sort((a, b) => b.valor - a.valor);
  return { itens, porMes, total: r2(itens.reduce((s, i) => s + i.valor, 0)), acima, assinaturas };
}
