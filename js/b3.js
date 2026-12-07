// Carteira da B3 + extrato da Rico (v1.7.6) — regras puras, sem tela e sem banco.
// Entrada: abas lidas por js/import/xlsx.js. Saída: operações uma a uma (compras,
// proventos, eventos, portabilidade), quantidades por ativo e a conferência
// B3 × Rico que precisa estar ok antes de gravar.

export const CONTAS_CORRETORA = {
  rico: { nome: 'Rico', numero: '16694345', status: 'ativa', obs: 'Na B3 aparece como XP INVESTIMENTOS CCTVM S/A' },
  nuinvest: { nome: 'Nu Invest', numero: '892398', status: 'encerrada', obs: 'Migrada para a Rico em 13/02/2025' },
  xp: { nome: 'XP', numero: '3625499', status: 'encerrada', obs: 'Migrada para a Rico em 11/02/2025' },
  modal: { nome: 'Modal', numero: '', status: 'encerrada', obs: 'Só o day trade de 20/08/2020 (histórico, fora do patrimônio)' },
};
export const DATA_PORTABILIDADE = '2025-02-11';
// Mudanças de código: novo ← antigo
export const ANTIGO = { GARE11: 'GALG11', IRIM15: 'IRDM11', IRIM11: 'IRIM15' };
const NOVO = Object.fromEntries(Object.entries(ANTIGO).map(([n, a]) => [a, n]));

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const r6 = (n) => Math.round(n * 1e6) / 1e6;
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

/** '13/05/2024', '2024-05-13' ou número de série → 'AAAA-MM-DD' */
export function dataIso(v) {
  if (v == null || v === '' || v === '-') return null;
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
/** 1234.5, 'R$ 1.234,50', '-R$ 0,03', '-' → número (ou null) */
export function numero(v) {
  if (typeof v === 'number') return v;
  if (v == null) return null;
  let s = String(v).replace(/R\$|\s/g, '');
  if (!s || s === '-') return null;
  if (/,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const acharCabecalho = (linhas, ...nomes) => linhas.findIndex((l) => {
  const c = (l || []).map(norm);
  return nomes.every((n) => c.includes(norm(n)));
});
const indices = (cab, nomes) => Object.fromEntries(Object.entries(nomes).map(([k, n]) => [k, cab.map(norm).indexOf(norm(n))]));

export function tickerDe(produto) {
  const s = String(produto || '').trim();
  if (/^tesouro/i.test(s)) return s.replace(/\s+/g, ' ');
  if (/^futuro/i.test(s)) return s.split('-').pop().trim();
  return s.split(' - ')[0].trim().toUpperCase();
}
export function classeDe(ticker) {
  if (/^tesouro/i.test(ticker)) return 'tesouro';
  if (/^WIN|^WDO|^IND|^DOL/.test(ticker)) return 'futuro';
  if (/11$|1[2-5]$/.test(ticker)) return 'fii';
  return 'acao';
}

/** Qual arquivo é (pelas colunas) */
export function tipoDoArquivo(abas) {
  const todas = abas.flatMap((a) => a.linhas.slice(0, 20).map((l) => (l || []).map(norm).join('|'))).join('\n');
  if (/ENTRADA\/SAIDA\|DATA\|MOVIMENTACAO/.test(todas)) return 'b3_movimentacao';
  if (/DATA DO NEGOCIO\|TIPO DE MOVIMENTACAO/.test(todas)) return 'b3_negociacao';
  if (/CODIGO DE NEGOCIACAO/.test(todas) && /VALOR ATUALIZADO/.test(todas)) return 'b3_posicao';
  if (/EXTRATO DA CONTA/.test(todas) && /CONTA RICO/.test(todas)) return 'rico_extrato';
  return null;
}

export function lerMovimentacao(abas) {
  const out = [];
  for (const a of abas) {
    const h = acharCabecalho(a.linhas, 'Entrada/Saída', 'Movimentação', 'Produto');
    if (h < 0) continue;
    const i = indices(a.linhas[h], { es: 'Entrada/Saída', data: 'Data', mov: 'Movimentação', prod: 'Produto', inst: 'Instituição', qtd: 'Quantidade', preco: 'Preço unitário', valor: 'Valor da Operação' });
    for (const l of a.linhas.slice(h + 1)) {
      const data = dataIso(l[i.data]); if (!data) continue;
      const ticker = tickerDe(l[i.prod]);
      out.push({ data, es: norm(l[i.es]).startsWith('C') ? 'C' : 'D', mov: String(l[i.mov] || '').trim(), produto: String(l[i.prod] || '').trim(),
        ticker, classe: classeDe(ticker), inst: String(l[i.inst] || '').trim(), qtd: numero(l[i.qtd]) ?? 0, preco: numero(l[i.preco]), valor: numero(l[i.valor]) });
    }
  }
  return out;
}

export function lerNegociacao(abas) {
  const out = [];
  for (const a of abas) {
    const h = acharCabecalho(a.linhas, 'Data do Negócio', 'Tipo de Movimentação');
    if (h < 0) continue;
    const i = indices(a.linhas[h], { data: 'Data do Negócio', tipo: 'Tipo de Movimentação', mercado: 'Mercado', inst: 'Instituição', cod: 'Código de Negociação', qtd: 'Quantidade', preco: 'Preço', valor: 'Valor' });
    for (const l of a.linhas.slice(h + 1)) {
      const data = dataIso(l[i.data]); if (!data) continue;
      const mercado = String(l[i.mercado] || '').trim();
      let ticker = String(l[i.cod] || '').trim().toUpperCase();
      if (/fracion/i.test(mercado)) ticker = ticker.replace(/F$/, '');
      out.push({ data, tipo: /venda/i.test(l[i.tipo]) ? 'venda' : 'compra', mercado, inst: String(l[i.inst] || '').trim(), ticker,
        classe: /futuro/i.test(mercado) ? 'futuro' : classeDe(ticker), qtd: numero(l[i.qtd]) ?? 0, preco: numero(l[i.preco]), valor: numero(l[i.valor]) });
    }
  }
  return out;
}

export function lerPosicao(abas) {
  const ativos = [], tesouro = [];
  for (const a of abas) {
    const hT = acharCabecalho(a.linhas, 'Produto', 'Indexador', 'Vencimento');
    if (hT >= 0) {
      const i = indices(a.linhas[hT], { prod: 'Produto', inst: 'Instituição', venc: 'Vencimento', qtd: 'Quantidade', aplic: 'Valor Aplicado', bruto: 'Valor bruto', liq: 'Valor líquido', valor: 'Valor Atualizado' });
      for (const l of a.linhas.slice(hT + 1)) {
        if (!/^tesouro/i.test(l[i.prod] || '')) continue;
        tesouro.push({ ticker: tickerDe(l[i.prod]), classe: 'tesouro', inst: l[i.inst], vencimento: dataIso(l[i.venc]), qtd: numero(l[i.qtd]) ?? 0,
          aplicado: numero(l[i.aplic]) ?? 0, bruto: numero(l[i.bruto]) ?? 0, liquido: numero(l[i.liq]) ?? 0, valor: numero(l[i.valor]) ?? 0 });
      }
      continue;
    }
    const h = acharCabecalho(a.linhas, 'Código de Negociação', 'Valor Atualizado');
    if (h < 0) continue;
    const i = indices(a.linhas[h], { prod: 'Produto', inst: 'Instituição', conta: 'Conta', cod: 'Código de Negociação', qtd: 'Quantidade', preco: 'Preço de Fechamento', valor: 'Valor Atualizado' });
    const fundo = /fundo/i.test(a.nome);
    for (const l of a.linhas.slice(h + 1)) {
      const t = String(l[i.cod] || '').trim().toUpperCase(); if (!t) continue;
      ativos.push({ ticker: t, nome: String(l[i.prod] || '').split(' - ').slice(1).join(' - ').trim(), classe: fundo ? 'fii' : 'acao',
        inst: l[i.inst], conta: String(l[i.conta] ?? ''), qtd: numero(l[i.qtd]) ?? 0, preco: numero(l[i.preco]) ?? 0, valor: numero(l[i.valor]) ?? 0 });
    }
  }
  const soma = (lst) => r2(lst.reduce((s, x) => s + x.valor, 0));
  return { ativos, tesouro, totais: { acoes: soma(ativos.filter((x) => x.classe === 'acao')), fiis: soma(ativos.filter((x) => x.classe === 'fii')), tesouro: soma(tesouro) } };
}

const RICO_REGRAS = [
  [/^RENDIMENTOS DE CLIENTES (\S+)/, 'provento', 'rendimento'],
  [/^DIVIDENDOS DE CLIENTES (\S+)/, 'provento', 'dividendo'],
  [/^JUROS S\/ CAPITAL DE CLIENTES (\S+)/, 'provento', 'jcp'],
  [/^PAGAMENTO RESTITUI\S* DE CAPITAL EM DINHEIRO (\S+)/, 'provento', 'restituicao'],
  [/^FRA\S+ DE A\S+ (\S+)/, 'venda_fracao', ''],
  [/^IRRF AMORTIZA/, 'ir', 'amortizacao'],
  [/^AMORTIZA\S+ - TESOURO/, 'amortizacao', ''],
  [/^IRRF S\/T\S+ TESOURO/, 'ir', 'resgate_tesouro'],
  [/^LIQUIDA\S+ TESOURO DIRETO/, 'resgate_tesouro', ''],
  [/^PAGAMENTO DE RESGATE DE RENDA VARI\S+ (\S+)/, 'resgate', ''],
  [/^TED .*CTA (\d+).*RECEBIMENTO/, 'transferencia_entrada', ''],
];
const ISIN_TICKER = { BRIRDMCTF004: 'IRDM11' };

export function classificarRico(texto) {
  const t = norm(texto);
  for (const [re, tipo, sub] of RICO_REGRAS) {
    const m = t.match(re);
    if (m) {
      let ticker = m[1] && !/^\d+$/.test(m[1]) ? m[1] : null;
      if (ticker && ISIN_TICKER[ticker]) ticker = ISIN_TICKER[ticker];
      return { tipo, subtipo: sub, ticker, origemConta: tipo === 'transferencia_entrada' ? m[1] : null };
    }
  }
  return { tipo: 'outro', subtipo: '', ticker: null };
}

export function lerExtratoRico(abas) {
  const linhas = []; let conta = null, de = null, ate = null, projetado = null;
  for (const a of abas) {
    for (const l of a.linhas) {
      for (const c of l || []) {
        if (typeof c !== 'string') continue;
        let m = c.match(/Conta Rico:\s*(\d+)/); if (m) conta = m[1];
        m = c.match(/De:\s*(\S+)\s*At[ée]:\s*(\S+)/); if (m) { de = dataIso(m[1]); ate = dataIso(m[2]); }
      }
      if ((l || []).some((c) => typeof c === 'string' && /saldo total projetado/i.test(c))) projetado = numero(l.filter((c) => c != null).pop());
    }
    const h = acharCabecalho(a.linhas, 'Movimentação', 'Liquidação', 'Lançamento');
    if (h < 0) continue;
    const i = indices(a.linhas[h], { mov: 'Movimentação', liq: 'Liquidação', lanc: 'Lançamento', valor: 'Valor (R$)', saldo: 'Saldo (R$)' });
    for (const l of a.linhas.slice(h + 1)) {
      const data = dataIso(l[i.mov]);
      if (!data) { if ((l || []).some((c) => /lan[çc]amentos futuros/i.test(String(c)))) break; continue; }
      const texto = String(l[i.lanc] || '').replace(/\s+/g, ' ').trim();
      linhas.push({ data, liquidacao: dataIso(l[i.liq]) || data, texto, valor: numero(l[i.valor]) ?? 0, saldo: numero(l[i.saldo]), ...classificarRico(texto) });
    }
  }
  return { conta, de, ate, projetado, linhas };
}

/** Junta vários extratos da Rico: tira repetidos, põe em ordem e confere a cadeia de saldos */
export function juntarExtratosRico(extratos) {
  const periodos = extratos.map((e) => ({ de: e.de, ate: e.ate, n: e.linhas.length })).sort((a, b) => (a.de < b.de ? -1 : 1));
  // cada arquivo vem do mais novo para o mais antigo: inverte mantendo a ordem do próprio banco
  const vistos = new Set(); const todas = [];
  for (const e of [...extratos].sort((a, b) => (a.de < b.de ? -1 : 1))) {
    for (const l of [...e.linhas].reverse()) {
      const k = [l.data, l.texto, l.valor, l.saldo].join('|');
      if (vistos.has(k)) continue; vistos.add(k); todas.push(l);
    }
  }
  const quebras = [];
  for (let k = 1; k < todas.length; k++) {
    if (todas[k].saldo == null || todas[k - 1].saldo == null) continue;
    if (Math.abs(r2(todas[k - 1].saldo + todas[k].valor) - todas[k].saldo) > 0.005) quebras.push({ data: todas[k].data, texto: todas[k].texto, esperado: r2(todas[k - 1].saldo + todas[k].valor), extrato: todas[k].saldo });
  }
  const buracos = [];
  for (let k = 1; k < periodos.length; k++) {
    const fimAnt = new Date(periodos[k - 1].ate + 'T12:00:00Z'); fimAnt.setUTCDate(fimAnt.getUTCDate() + 1);
    if (fimAnt.toISOString().slice(0, 10) < periodos[k].de) buracos.push({ de: fimAnt.toISOString().slice(0, 10), ate: periodos[k].de });
  }
  const ini = todas[0]; const fim = todas[todas.length - 1];
  return { linhas: todas, periodos, quebras, buracos, saldoInicial: ini ? r2(ini.saldo - ini.valor) : 0, saldoFinal: fim ? fim.saldo : 0,
    dataFinal: periodos.length ? periodos[periodos.length - 1].ate : fim?.data || null, ultimoMovimento: fim?.data || null, projetado: extratos.map((e) => e.projetado).find((x) => x != null) ?? null, conta: extratos.map((e) => e.conta).find(Boolean) || null };
}

/** Corretora de uma linha da B3 (a B3 mostra Rico e XP com o mesmo nome) */
export function corretoraDe(inst, data, es, mov) {
  const n = norm(inst);
  if (/MODAL/.test(n)) return 'modal';
  if (/NU INVEST|EASYNVEST/.test(n)) return 'nuinvest';
  if (/RICO/.test(n)) return 'rico';
  if (/XP INVEST/.test(n)) {
    if (data < DATA_PORTABILIDADE) return 'xp';
    if (data === DATA_PORTABILIDADE && /TRANSFER/.test(norm(mov)) && es === 'D') return 'xp';
    return 'rico';
  }
  return 'outra';
}

const PROVENTO = { RENDIMENTO: 'rendimento', DIVIDENDO: 'dividendo', 'JUROS SOBRE CAPITAL PROPRIO': 'jcp', 'RESTITUICAO DE CAPITAL': 'restituicao' };
const ehDireito = (t) => /1[234]$/.test(t) && !ANTIGO[t];

/**
 * Monta a carteira inteira: operações uma a uma + quantidades por ativo.
 * Tipos: compra, venda, provento (subtipo), evento (bonificacao, fracao, grupamento,
 * atualizacao, resgate, amortizacao, venda_fracao), portabilidade, daytrade.
 */
export function montarCarteira({ mov = [], neg = [] }) {
  const ops = [];
  for (const n of neg) {
    const corretora = corretoraDe(n.inst, n.data, 'C', '');
    if (n.classe === 'futuro') { ops.push({ data: n.data, tipo: 'daytrade', subtipo: n.tipo, ticker: n.ticker, classe: 'futuro', qtd: n.qtd, preco: n.preco, valor: n.valor, corretora }); continue; }
    ops.push({ data: n.data, tipo: n.tipo, ticker: n.ticker, classe: n.classe, qtd: n.qtd, preco: n.preco, valor: n.valor, corretora });
  }
  for (const m of mov) {
    const k = norm(m.mov); const corretora = corretoraDe(m.inst, m.data, m.es, m.mov);
    const base = { data: m.data, ticker: m.ticker, classe: m.classe, qtd: m.qtd, preco: m.preco, valor: m.valor, corretora };
    if (m.classe === 'futuro') continue; // já veio pela negociação
    if (/TRANSFERIDO$/.test(k) || /LIQUIDACAO$/.test(k) || /DIREITO|CESSAO/.test(k)) continue;
    if (m.es === 'C' && PROVENTO[k]) { ops.push({ ...base, tipo: 'provento', subtipo: PROVENTO[k] }); continue; }
    if (k === 'COMPRA' && m.classe === 'tesouro') { ops.push({ ...base, tipo: 'compra' }); continue; }
    if (k === 'TRANSFERENCIA') {
      if (ehDireito(m.ticker)) continue;
      if (m.es === 'C') ops.push({ ...base, tipo: 'portabilidade', valor: null, de: null, corretora: 'rico' });
      else { const p = [...ops].reverse().find((o) => o.tipo === 'portabilidade' && o.data === m.data && o.ticker === m.ticker && !o.de); if (p) p.de = corretora; else ops.push({ ...base, tipo: 'portabilidade', valor: null, de: corretora, corretora: 'rico', pendente: true }); }
      continue;
    }
    const sub = { 'BONIFICACAO EM ATIVOS': 'bonificacao', 'FRACAO EM ATIVOS': 'fracao', GRUPAMENTO: 'grupamento', ATUALIZACAO: 'atualizacao', 'LEILAO DE FRACAO': 'venda_fracao', RESGATE: 'resgate', AMORTIZACAO: 'amortizacao' }[k];
    if (sub) { ops.push({ ...base, tipo: 'evento', subtipo: sub }); continue; }
    ops.push({ ...base, tipo: 'desconhecido', subtipo: m.mov });
  }
  // a Debito de portabilidade às vezes vem antes da Credito: casa as que ficaram sobrando
  for (const p of ops.filter((o) => o.tipo === 'portabilidade' && o.pendente)) {
    const c = ops.find((o) => o.tipo === 'portabilidade' && !o.pendente && !o.de && o.data === p.data && o.ticker === p.ticker);
    if (c) { c.de = p.de; p.remover = true; }
  }
  const lista = ops.filter((o) => !o.remover).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));

  // quantidades
  const atualizacoes = new Set(lista.filter((o) => o.subtipo === 'atualizacao').map((o) => `${o.data}|${o.ticker}`));
  const qtd = {}; const ORDEM = { compra: 0, venda: 1, bonificacao: 2, atualizacao: 3, grupamento: 3, fracao: 4, resgate: 5 };
  const porDia = [...lista].sort((a, b) => (a.data !== b.data ? (a.data < b.data ? -1 : 1) : (ORDEM[a.subtipo || a.tipo] ?? 9) - (ORDEM[b.subtipo || b.tipo] ?? 9)));
  for (const o of porDia) {
    const t = o.ticker;
    if (o.tipo === 'compra') qtd[t] = (qtd[t] || 0) + o.qtd;
    else if (o.tipo === 'venda') qtd[t] = (qtd[t] || 0) - o.qtd;
    else if (o.tipo === 'evento') {
      if (o.subtipo === 'bonificacao') qtd[t] = (qtd[t] || 0) + o.qtd;
      else if (o.subtipo === 'fracao') qtd[t] = (qtd[t] || 0) - o.qtd;
      else if (o.subtipo === 'grupamento') { o.antes = qtd[t] || 0; qtd[t] = o.qtd; }
      else if (o.subtipo === 'atualizacao') {
        if (NOVO[t] && atualizacoes.has(`${o.data}|${NOVO[t]}`)) { o.ignorar = true; continue; } // linha do código antigo
        const ant = ANTIGO[t]; o.de = ant; o.antes = ant ? qtd[ant] || 0 : 0;
        if (ant) qtd[ant] = 0; qtd[t] = o.qtd;
      } else if (o.subtipo === 'resgate' && o.classe === 'tesouro') qtd[t] = (qtd[t] || 0) - o.qtd;
    }
    qtd[t] = r6(qtd[t] || 0);
    o.qtdDepois = qtd[t];
  }
  for (const t of Object.keys(qtd)) if (Math.abs(qtd[t]) < 1e-6) delete qtd[t];
  return { operacoes: lista.filter((o) => !o.ignorar), quantidades: qtd };
}

const ano = (d) => d.slice(0, 4);
const somaPor = (lst, chave, val = (x) => x.valor) => { const o = {}; for (const x of lst) { const k = chave(x); o[k] = r2((o[k] || 0) + (val(x) || 0)); } return o; };

/** Diferenças já conhecidas e aceitas pelo Edimar (07/12/2026) */
export const ACEITAS = [
  { chave: '2025-02-14', motivo: 'Proventos de 14/02/2025 caíram na Nu Invest (portabilidade em andamento) e foram sacados depois — R$ 24,00' },
  { chave: 'arredondamento', motivo: 'Arredondamento de R$ 0,01' },
  { chave: 'tesouro', motivo: 'Tesouro: a B3 mostra o valor bruto; o app usa o líquido da Rico (IR e custódia separados)' },
];

/**
 * Conferência antes de gravar. Devolve itens { titulo, ok, esperado, obtido, detalhe, aceita }.
 */
export function conferir({ carteira, posicao, rico }) {
  const itens = []; const ops = carteira.operacoes;
  // 1) quantidades = posição
  if (posicao) {
    const pos = Object.fromEntries([...posicao.ativos, ...posicao.tesouro].map((p) => [p.ticker, p.qtd]));
    const todos = new Set([...Object.keys(pos), ...Object.keys(carteira.quantidades).filter((t) => classeDe(t) !== 'futuro')]);
    const dif = [...todos].filter((t) => Math.abs((pos[t] || 0) - (carteira.quantidades[t] || 0)) > 1e-6)
      .map((t) => ({ ticker: t, posicao: pos[t] || 0, calculado: carteira.quantidades[t] || 0 }));
    itens.push({ id: 'qtd', titulo: 'Quantidade de cada ativo = posição da B3', ok: !dif.length, obtido: `${todos.size - dif.length} de ${todos.size} batem`, detalhe: dif });
    itens.push({ id: 'pos', titulo: 'Posição B3 por classe', ok: true, obtido: posicao.totais, detalhe: [] });
  }
  // 2) proventos por ano (B3)
  const prov = ops.filter((o) => o.tipo === 'provento');
  itens.push({ id: 'prov_ano', titulo: 'Proventos por ano (B3)', ok: true, obtido: somaPor(prov, (o) => ano(o.data)), detalhe: [] });
  // 3) Rico: cadeia de saldos, buracos e saldo final
  if (rico) {
    itens.push({ id: 'rico_cadeia', titulo: 'Extrato Rico: saldo após cada movimento confere', ok: !rico.quebras.length, obtido: `${rico.linhas.length} movimentos`, detalhe: rico.quebras });
    itens.push({ id: 'rico_buracos', titulo: 'Extratos Rico cobrem o período sem buracos', ok: !rico.buracos.length, obtido: rico.periodos.length ? `${rico.periodos[0].de} a ${rico.periodos[rico.periodos.length - 1].ate}` : '—', detalhe: rico.buracos });
    itens.push({ id: 'rico_saldo', titulo: 'Saldo da Rico no fim do extrato', ok: true, obtido: { data: rico.dataFinal, saldo: rico.saldoFinal, projetado: rico.projetado }, detalhe: [] });
    // 4) proventos Rico × B3 por data e ativo
    const b3r = prov.filter((o) => o.corretora === 'rico' && o.data >= rico.periodos[0]?.de && o.data <= (rico.dataFinal || '9999'));
    const ricoP = rico.linhas.filter((l) => l.tipo === 'provento');
    const kB = somaPor(b3r, (o) => `${o.data}|${o.ticker}`); const kR = somaPor(ricoP, (l) => `${l.data}|${l.ticker}`);
    const chaves = new Set([...Object.keys(kB), ...Object.keys(kR)]);
    const difs = [];
    for (const k of chaves) {
      const d = r2((kR[k] || 0) - (kB[k] || 0));
      if (Math.abs(d) < 0.005) continue;
      const [data, ticker] = k.split('|');
      const aceita = data === '2025-02-14' ? ACEITAS[0].motivo : Math.abs(d) <= 0.011 ? ACEITAS[1].motivo : null;
      difs.push({ data, ticker, b3: kB[k] || 0, rico: kR[k] || 0, dif: d, aceita });
    }
    // proventos que caíram numa corretora antiga depois da portabilidade (ex.: Nu Invest em 14/02/2025)
    for (const o of prov.filter((x) => x.corretora !== 'rico' && x.data > DATA_PORTABILIDADE)) {
      difs.push({ data: o.data, ticker: o.ticker, b3: o.valor, rico: 0, dif: r2(-o.valor), corretora: o.corretora, aceita: o.data === '2025-02-14' ? ACEITAS[0].motivo : o.valor <= 0.011 ? ACEITAS[1].motivo : null });
    }
    difs.sort((a, b) => (a.data < b.data ? -1 : 1));
    const pares = [...chaves].length - difs.filter((x) => !x.corretora).length;
    const foraRico = r2(difs.filter((x) => x.corretora && x.data === '2025-02-14').reduce((t, x) => t + x.b3, 0));
    itens.push({ id: 'rico_b3', titulo: 'Proventos Rico × B3 (data e ativo)', ok: difs.every((x) => x.aceita), obtido: `${pares} batem · ${difs.length} diferença(s)${foraRico ? ` · R$ ${foraRico.toFixed(2).replace('.', ',')} fora da Rico` : ''}`, detalhe: difs });
    // 5) Tesouro: bruto B3 × líquido Rico
    const resB3 = ops.filter((o) => o.tipo === 'evento' && o.subtipo === 'resgate' && o.classe === 'tesouro' && o.corretora === 'rico');
    const tes = resB3.map((o) => {
      const liq = rico.linhas.filter((l) => l.data === o.data && (l.tipo === 'resgate_tesouro' || (l.tipo === 'ir' && l.subtipo === 'resgate_tesouro')));
      const bruto = r2(liq.filter((l) => l.tipo === 'resgate_tesouro').reduce((s, l) => s + l.valor, 0));
      const ir = r2(liq.filter((l) => l.tipo === 'ir').reduce((s, l) => s + l.valor, 0));
      return { data: o.data, ticker: o.ticker, b3: o.valor, ricoBruto: bruto, ir, ricoLiquido: r2(bruto + ir), aceita: ACEITAS[2].motivo };
    });
    const amB3 = r2(ops.filter((o) => o.subtipo === 'amortizacao' && o.corretora === 'rico').reduce((s, o) => s + (o.valor || 0), 0));
    const amR = r2(rico.linhas.filter((l) => l.tipo === 'amortizacao').reduce((s, l) => s + l.valor, 0));
    const amIR = r2(rico.linhas.filter((l) => l.tipo === 'ir' && l.subtipo === 'amortizacao').reduce((s, l) => s + l.valor, 0));
    itens.push({ id: 'tesouro', titulo: 'Tesouro: resgates e amortizações (usa o líquido da Rico)', ok: true, obtido: { resgates: tes, amortizacao: { b3: amB3, rico: amR, ir: amIR, liquido: r2(amR + amIR) } }, detalhe: [] });
  }
  // 6) operações não reconhecidas
  const desc = ops.filter((o) => o.tipo === 'desconhecido');
  itens.push({ id: 'desconhecido', titulo: 'Todas as linhas da B3 reconhecidas', ok: !desc.length, obtido: desc.length ? `${desc.length} não reconhecida(s)` : 'ok', detalhe: desc });
  return itens;
}

/** Resumo do que será gravado (contas, operações por tipo, saldo aguardando reinvestimento) */
export function resumoGravacao({ carteira, rico }) {
  const ops = carteira.operacoes;
  const porTipo = {};
  for (const o of ops) { const k = o.tipo === 'evento' || o.tipo === 'provento' ? `${o.tipo}:${o.subtipo}` : o.tipo; porTipo[k] = (porTipo[k] || 0) + 1; }
  const porCorretora = {};
  for (const o of ops.filter((x) => x.tipo === 'compra')) porCorretora[o.corretora] = r2((porCorretora[o.corretora] || 0) + o.valor);
  const compraAno = somaPor(ops.filter((o) => o.tipo === 'compra' && o.classe !== 'tesouro'), (o) => ano(o.data));
  const vendaAno = somaPor(ops.filter((o) => o.tipo === 'venda'), (o) => ano(o.data));
  const dt = ops.filter((o) => o.tipo === 'daytrade');
  const resultadoDT = r2(dt.reduce((s, o) => s + (o.subtipo === 'venda' ? 1 : -1) * (o.valor || 0), 0));
  return {
    contas: CONTAS_CORRETORA,
    inicio: ops[0]?.data || null,
    porTipo, compraPorCorretora: porCorretora, compraPorAno: compraAno, vendaPorAno: vendaAno,
    daytrade: { operacoes: dt.length, resultadoPontos: resultadoDT, data: dt[0]?.data || null },
    aguardandoReinvestimento: rico ? { valor: rico.saldoFinal, data: rico.dataFinal, projetado: rico.projetado, ultimaCompra: [...ops].reverse().find((o) => o.tipo === 'compra')?.data || null } : null,
    movimentosRico: rico ? rico.linhas.length : 0,
  };
}

// ---------------------------------------------------------------------
// v1.7.6 parte 2 — plano do que será gravado (puro: a tela resolve os ids)
// ---------------------------------------------------------------------
/** Investimentos da carteira (um por classe) */
export const INV_B3 = {
  acoes: { nome: 'Rico · Ações', classe: 'renda_variavel', subtipo: 'Ações', instituicao: 'Rico', liquidez: 'D+2' },
  fiis: { nome: 'Rico · FIIs', classe: 'renda_variavel', subtipo: 'FII', instituicao: 'Rico', liquidez: 'D+2' },
  tesouro: { nome: 'Rico · Tesouro Direto', classe: 'renda_fixa', subtipo: 'Tesouro Direto', instituicao: 'Rico', liquidez: 'D+1' },
};
export const invDaClasse = (c) => ({ acao: 'acoes', fii: 'fiis', tesouro: 'tesouro' }[c] || null);
const NOME_PROV = { rendimento: 'Rendimento', dividendo: 'Dividendo', jcp: 'JCP', restituicao: 'Restituição de capital' };
const NOME_EVENTO = { bonificacao: 'Bonificação', fracao: 'Fração retirada', venda_fracao: 'Venda de frações (leilão)', grupamento: 'Grupamento', atualizacao: 'Mudança de código', resgate: 'Resgate', amortizacao: 'Amortização' };

/** Texto de uma operação da B3 (para a lista da página Investimentos) */
export function descricaoOperacao(o) {
  const corr = CONTAS_CORRETORA[o.corretora]?.nome || o.corretora;
  if (o.tipo === 'compra') return o.corretora === 'rico' ? `Compra ${o.ticker}` : `Compra ${o.ticker} (aporte na corretora ${corr})`;
  if (o.tipo === 'venda') return `Venda ${o.ticker}`;
  if (o.tipo === 'provento') return `${NOME_PROV[o.subtipo] || 'Provento'} ${o.ticker}${o.corretora !== 'rico' ? ` (na ${corr})` : ''}`;
  if (o.tipo === 'portabilidade') return `Portabilidade ${o.ticker}: ${CONTAS_CORRETORA[o.de]?.nome || o.de || '?'} → Rico (transferência entre corretoras)`;
  if (o.tipo === 'daytrade') return `Day trade ${o.ticker} (${o.subtipo}) — histórico, fora do patrimônio`;
  if (o.tipo === 'evento') return `${NOME_EVENTO[o.subtipo] || o.subtipo} ${o.ticker}${o.de ? ` (era ${o.de})` : ''}`;
  return `${o.subtipo || o.tipo} ${o.ticker}`;
}

const contaDoNumero = (num) => Object.keys(CONTAS_CORRETORA).find((k) => CONTAS_CORRETORA[k].numero && CONTAS_CORRETORA[k].numero === String(num)) || null;

/** Texto de uma linha do extrato da Rico */
function descricaoRico(l) {
  const t = l.ticker || '';
  if (l.tipo === 'provento') return `${NOME_PROV[l.subtipo] || 'Provento'} ${t}`.trim();
  if (l.tipo === 'venda_fracao') return `Venda de frações ${t}`.trim();
  if (l.tipo === 'ir') return l.subtipo === 'amortizacao' ? 'IR retido — amortização do Tesouro' : 'IR retido — resgate do Tesouro';
  if (l.tipo === 'amortizacao') return 'Amortização — Tesouro Direto';
  if (l.tipo === 'resgate_tesouro') return 'Resgate — Tesouro Direto (valor bruto)';
  if (l.tipo === 'resgate') return `Resgate ${t}`.trim();
  if (l.tipo === 'transferencia_entrada') { const c = contaDoNumero(l.origemConta); return c ? `TED da ${CONTAS_CORRETORA[c].nome} (saldo na portabilidade)` : 'TED recebida'; }
  return l.texto;
}
const invDaLinhaRico = (l) => {
  if (['ir', 'amortizacao', 'resgate_tesouro'].includes(l.tipo)) return 'tesouro';
  return l.ticker ? invDaClasse(classeDe(l.ticker)) : null;
};

/**
 * Tudo o que será gravado, com referências simbólicas: conta 'rico'|'xp'|'nuinvest'|'modal', inv 'acoes'|'fiis'|'tesouro',
 * categoria 'rendimento'. inicioApp = 1º dia do mês em que o app já tem os outros lançamentos ('AAAA-MM-01').
 * chavesLanc / chavesOps = chaves já gravadas (não duplica ao importar de novo).
 */
export function planoGravacao({ carteira, posicoes = [], rico, inicioApp, chavesLanc = new Set(), chavesOps = new Set() }) {
  const ops = carteira.operacoes;
  const lancs = [];
  const add = (l) => lancs.push({ origem: 'b3', metodo: 'Corretora', ...l });
  // 1) Extrato da Rico: uma linha = um lançamento (saldo após cada movimento igual ao banco)
  const tedPorConta = {};
  for (const l of rico?.linhas || []) {
    const base = { data_movimento: l.data, data_pagamento: l.data, valor: r2(Math.abs(l.valor)), descricao: descricaoRico(l), descricao_original: l.texto,
      chave_dedup: `rico:${l.data}|${l.valor}|${l.saldo}|${l.texto}`, inv: invDaLinhaRico(l) };
    if (!base.valor) continue;
    if (l.tipo === 'provento' && l.data >= inicioApp) add({ ...base, tipo: 'entrada', conta: 'rico', categoria: 'rendimento', situacao: 'recebido' });
    else if (l.tipo === 'transferencia_entrada') {
      const c = contaDoNumero(l.origemConta);
      if (c) tedPorConta[c] = r2((tedPorConta[c] || 0) + base.valor);
      add({ ...base, inv: null, tipo: 'transferencia', conta: c, destino: 'rico', situacao: 'pago' });
    } else if (l.valor > 0) add({ ...base, tipo: 'transferencia', conta: null, destino: 'rico', situacao: 'pago' });
    else add({ ...base, tipo: 'transferencia', conta: 'rico', destino: null, situacao: 'pago' });
  }
  // 2) Sobra da Nu Invest: proventos que caíram lá depois da portabilidade → saque zerando a conta
  // (decisão do Edimar: só os de 14/02/2025 = R$ 24,00; o R$ 0,01 de 07/03/2025 é arredondamento e fica só na página Investimentos)
  const sobra = ops.filter((o) => o.tipo === 'provento' && o.corretora === 'nuinvest' && o.data === ACEITAS[0].chave);
  const vistos = {};
  for (const o of sobra) {
    const k = `b3nu:${o.data}|${o.ticker}|${o.valor}`; vistos[k] = (vistos[k] || 0) + 1;
    add({ data_movimento: o.data, data_pagamento: o.data, valor: r2(o.valor), descricao: `${NOME_PROV[o.subtipo] || 'Provento'} ${o.ticker} (caiu na Nu Invest durante a portabilidade)`,
      descricao_original: descricaoOperacao(o), chave_dedup: `${k}#${vistos[k]}`, inv: invDaClasse(o.classe), tipo: 'transferencia', conta: null, destino: 'nuinvest', situacao: 'pago' });
  }
  const totSobra = r2(sobra.reduce((s, o) => s + o.valor, 0));
  if (totSobra > 0) {
    const d = sobra.map((o) => o.data).sort().pop();
    add({ data_movimento: d, data_pagamento: d, valor: totSobra, descricao: `Saque da sobra da Nu Invest (proventos de ${d.split('-').reverse().join('/')}) — conta zerada`,
      descricao_original: 'Saque da sobra da Nu Invest', chave_dedup: `b3nu:saque:${d}|${totSobra}`, inv: null, tipo: 'transferencia', conta: 'nuinvest', destino: null, situacao: 'pago' });
  }
  // 3) Operações da B3, uma por uma
  const cont = {}; const operacoes = [];
  for (const o of ops) {
    const base = `b3op:${o.data}|${o.tipo}|${o.subtipo || ''}|${o.ticker}|${o.qtd}|${o.valor ?? ''}|${o.corretora}|${o.de || ''}`;
    cont[base] = (cont[base] || 0) + 1;
    operacoes.push({ data: o.data, tipo: o.tipo, subtipo: o.subtipo || '', ticker: o.ticker, classe: o.classe, qtd: o.qtd || 0, preco: o.preco ?? null,
      valor: o.valor ?? null, qtd_depois: o.qtdDepois ?? null, corretora: o.corretora, de_corretora: o.de || null, conta: CONTAS_CORRETORA[o.corretora] ? o.corretora : null,
      inv: invDaClasse(o.classe), no_patrimonio: o.tipo !== 'daytrade', descricao: descricaoOperacao(o), chave_dedup: `${base}#${cont[base]}` });
  }
  // 4) Contas (Rico ativa; antigas encerradas/migradas)
  const dt = ops.find((o) => o.tipo === 'daytrade');
  const contas = {
    rico: { saldo_inicial: rico ? rico.saldoInicial : 0, data_saldo: rico?.periodos[0]?.de || DATA_PORTABILIDADE, ativo: true },
    xp: { saldo_inicial: tedPorConta.xp || 0, data_saldo: DATA_PORTABILIDADE, ativo: false },
    nuinvest: { saldo_inicial: tedPorConta.nuinvest || 0, data_saldo: DATA_PORTABILIDADE, ativo: false },
    modal: { saldo_inicial: 0, data_saldo: dt?.data || '2020-08-01', ativo: false },
  };
  for (const [k, c] of Object.entries(contas)) {
    const d = CONTAS_CORRETORA[k];
    Object.assign(c, { nome: d.nome, tipo: 'corretora', numero: d.numero || null, observacao: d.obs + (k === 'xp' && c.saldo_inicial ? ` · saldo em dinheiro de R$ ${c.saldo_inicial.toFixed(2).replace('.', ',')} enviado à Rico por TED` : '') + (k === 'nuinvest' && totSobra ? ` · sobra de R$ ${totSobra.toFixed(2).replace('.', ',')} sacada` : ''), icone: '📈', cor: k === 'rico' ? '#ff6b00' : '#64748b' });
  }
  // 5) Investimentos (um por classe): valor da posição mais recente e custo líquido aproximado
  const ordem = [...posicoes].sort((a, b) => a.ano - b.ano);
  const ultima = ordem[ordem.length - 1] || null;
  const dataPos = (p) => (rico?.dataFinal && p.ano === Number(rico.dataFinal.slice(0, 4)) ? rico.dataFinal : `${p.ano}-12-31`);
  const totalCl = (p, k) => (k === 'acoes' ? p.totais.acoes : k === 'fiis' ? p.totais.fiis : p.totais.tesouro);
  const aplicado = {};
  for (const o of ops) {
    const k = invDaClasse(o.classe); if (!k || o.valor == null) continue;
    const s = o.tipo === 'compra' ? 1 : o.tipo === 'venda' || (o.tipo === 'evento' && ['resgate', 'amortizacao', 'venda_fracao'].includes(o.subtipo)) ? -1 : 0;
    aplicado[k] = r2((aplicado[k] || 0) + s * o.valor);
  }
  const investimentos = Object.fromEntries(Object.entries(INV_B3).map(([k, d]) => [k, { ...d, valor_aplicado: Math.max(0, aplicado[k] || 0),
    valor_atual: ultima ? totalCl(ultima, k) : 0, atualizado_em: ultima ? dataPos(ultima) : null, ativo: true }]));
  const historico = [];
  for (const p of ordem) for (const k of Object.keys(INV_B3)) { const v = totalCl(p, k); if (v > 0) historico.push({ inv: k, data: dataPos(p), valor_atual: v, aporte: 0, tipo: 'saldo' }); }
  // v1.7.7: posição por ativo em cada data (preço/valor de cada ativo)
  const posicoesAtivos = [];
  for (const p of ordem) {
    const porT = {}; // o mesmo ativo pode vir em mais de uma linha (corretoras diferentes): soma
    for (const x of [...p.ativos, ...p.tesouro]) {
      const y = porT[x.ticker] ||= { data: dataPos(p), ticker: x.ticker, classe: x.classe, qtd: 0, valor: 0, aplicado: x.aplicado != null ? 0 : null, inv: invDaClasse(x.classe), preco: x.preco ?? null };
      y.qtd = r6(y.qtd + x.qtd); y.valor = r2(y.valor + x.valor); if (x.aplicado != null) y.aplicado = r2((y.aplicado || 0) + x.aplicado);
    }
    for (const y of Object.values(porT)) { if (y.preco == null && y.qtd) y.preco = r6(y.valor / y.qtd); posicoesAtivos.push(y); }
  }

  const novosLanc = lancs.filter((l) => !chavesLanc.has(l.chave_dedup));
  const novasOps = operacoes.filter((o) => !chavesOps.has(o.chave_dedup));
  return { lancamentos: novosLanc, operacoes: novasOps, contas, investimentos, historico, posicoesAtivos, inicioApp,
    totais: { lancamentos: lancs.length, operacoes: operacoes.length, jaGravadosLanc: lancs.length - novosLanc.length, jaGravadasOps: operacoes.length - novasOps.length,
      receitas: r2(novosLanc.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + l.valor, 0)), nReceitas: novosLanc.filter((l) => l.tipo === 'entrada').length, sobraNuInvest: totSobra } };
}

/** Dinheiro parado na corretora: saldo da conta e data da última compra */
export function ultimaCompra(ops = []) { return ops.filter((o) => o.tipo === 'compra').map((o) => o.data).sort().pop() || null; }
