// v1.6.12.6 (puro): seção "🔍 Análise" de Onde perco dinheiro — casos para o Edimar conferir.
// Só aponta; nunca altera lançamentos. Mês de um lançamento = data de pagamento (como no resto do app).
// Grupos: duplicidade, reajuste, nova (cobrança nova que se repete), estranho (desconhecido/fora do normal), parcela.
// `status` = prefs().analise: { [chave]: { status: 'ok'|'contestar'|'resolvido', em, nota, ... } }.
// "É isso mesmo" grava a chave do PADRÃO (`aprender`), para não apontar de novo nos meses seguintes;
// "Vou contestar"/"Resolvido" gravam a chave do CASO (com o mês).

import { normTexto, tipoPerda } from './perdas.js';

const r2 = (v) => Math.round(v * 100) / 100;
const texto = (l) => l.descricao_original || l.descricao || '';
const refDe = (l) => String(l.data_pagamento || '').slice(0, 7);
const dataDe = (l) => l.data_movimento || l.data_pagamento;
const somarRef = (ref, n) => { const [y, m] = ref.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const diaDoMes = (l) => Number(String(dataDe(l)).slice(8, 10));

export const GRUPOS_ANALISE = {
  duplicidade: { icone: '🔁', nome: 'Duplicidades', dica: 'mesma cobrança duas vezes, ou a mesma assinatura cobrada mais de uma vez no mês' },
  reajuste: { icone: '📈', nome: 'Reajustes e aumentos', dica: 'cobrança fixa que veio mais cara, ou conta acima da média' },
  nova: { icone: '🆕', nome: 'Cobranças novas que se repetem', dica: 'começou a aparecer todo mês e não existia antes' },
  estranho: { icone: '❓', nome: 'Desconhecidos e fora do normal', dica: 'lugar nunca visto com valor alto, valor muito acima do costume, cobrança-teste' },
  parcela: { icone: '🧾', nome: 'Parcelas estranhas', dica: 'parcela repetida ou depois do fim' },
};

// Prefixos de intermediadores e palavras sem valor para identificar o estabelecimento
const PREFIXOS = /^(PG|PAG|MP|EBN|DL|IFD|IFOOD|PAYPAL|PICPAY|SPEEDPA|STONE|SUMUP|GETNET|CIELO|PIX|PAGAMENTO|COMPRA|DEBITO|CREDITO|QR|CODE|QRS|TRANSF|TED|DOC|ENVIADO|RECEBIDO|RS[A-Z]{3,4}|DE|DO|DA|EM|NO|NA|O|A|E)$/;
const GENERICAS = new Set(['SUPERMERCADO', 'SUPERMECADO', 'MERCADO', 'PADARIA', 'POSTO', 'LOJA', 'LOJAS', 'DROGARIA', 'FARMACIA', 'RESTAURANTE', 'AUTO', 'CASA', 'BAR', 'PANIFICADORA', 'ACOUGUE', 'OFICINA', 'POINT', 'MUNDO', 'BANCO', 'CLINICA', 'COMERCIAL', 'DISTRIBUIDORA', 'MART', 'MINI', 'CENTRO', 'GRUPO']);

/** Nome-chave do estabelecimento: "NETFLIX.COM" e "NETFLIX ENTRETENIMENTO" → "NETFLIX"; "PADARIA CENTRAL" fica com 2 palavras */
export function estabelecimento(desc) {
  const p = normTexto(desc).split(' ').filter((w) => w.length >= 2 && !PREFIXOS.test(w) && !/^(COM|BR|WWW|LTDA|SA|ME|EIRELI)$/.test(w));
  if (!p.length) return normTexto(desc);
  return GENERICAS.has(p[0]) && p[1] ? `${p[0]} ${p[1]}` : p[0];
}

const ehAssinatura = (cat) => normTexto(cat?.nome).startsWith('ASSINATURA');
const ignorarCat = (cat) => { const g = normTexto(cat?.grupo); return g.includes('INVESTIMENTO') || g.includes('META'); };
const proximo = (a, b, tol = 0.01) => Math.abs(Number(a) - Number(b)) <= tol;

/**
 * lancs: todos os lançamentos; cats: categorias; refs: meses ('AAAA-MM'); status: prefs().analise; opcoes: { cartoes, contas, soCartao }
 * Devolve { casos[] (todos, com .status), abertos[], contestar[], fechados[], porGrupo }
 */
export function analisarCasos(lancs, cats, refs, status = {}, opcoes = {}) {
  const catPorId = new Map(cats.map((c) => [c.id, c]));
  const nomeOrigem = (l) => (l.cartao_id ? (opcoes.cartoes || []).find((c) => c.id === l.cartao_id)?.nome : (opcoes.contas || []).find((c) => c.id === l.conta_id)?.nome) || '';
  const saidas = lancs.filter((l) => l.tipo === 'saida' && l.data_pagamento && Number(l.valor) > 0 && !ignorarCat(catPorId.get(l.categoria_id)) && !tipoPerda(l, catPorId.get(l.categoria_id)?.nome))
    .map((l) => ({ l, est: estabelecimento(texto(l)), ref: refDe(l), cat: catPorId.get(l.categoria_id) }));
  const primeiroRef = saidas.reduce((m, x) => (x.ref < m ? x.ref : m), '9999-99');
  const porEst = new Map();
  for (const x of saidas) { if (!porEst.has(x.est)) porEst.set(x.est, []); porEst.get(x.est).push(x); }
  const doRef = (est, ref) => (porEst.get(est) || []).filter((x) => x.ref === ref);
  const casos = [];
  const linha = (x) => ({ id: x.l.id, data: dataDe(x.l), valor: Number(x.l.valor), texto: texto(x.l), origem: nomeOrigem(x.l), cartao: !!x.l.cartao_id });
  const add = (c) => {
    if (opcoes.soCartao && !c.lancs.some((l) => l.cartao)) return;
    if (casos.some((o) => o.chave === c.chave)) return;
    casos.push(c);
  };
  const usados = new Set(); // ids já apontados como duplicidade (para não repetir no mesmo grupo)

  for (const ref of refs) {
    const doMes = saidas.filter((x) => x.ref === ref);
    const comHist = somarRef(ref, -3) >= primeiroRef; // pelo menos 3 meses de histórico antes
    // ---- 1) Duplicidades
    // 1a) mesmo estabelecimento e mesmo valor em até 5 dias (não parcelado), salvo se é hábito (mesmo valor nos 3 meses anteriores)
    const grupos = new Map();
    for (const x of doMes) {
      if (x.l.parcela_total > 1) continue;
      const k = `${x.est}|${Number(x.l.valor).toFixed(2)}`;
      if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(x);
    }
    for (const [k, g] of grupos) {
      if (g.length < 2) continue;
      g.sort((a, b) => dataDe(a.l).localeCompare(dataDe(b.l)));
      const perto = g.filter((x, i) => g.some((y, j) => j !== i && Math.abs(dias(dataDe(x.l), dataDe(y.l))) <= 5));
      const [est, valor] = k.split('|');
      if (perto.length < 2 || (Number(valor) < 30 && new Set(perto.map((x) => dataDe(x.l))).size > 1)) continue; // valor pequeno: só no mesmo dia
      const habito = [1, 2, 3].every((n) => (porEst.get(est) || []).some((y) => y.ref === somarRef(ref, -n) && proximo(y.l.valor, valor)));
      if (habito && !ehAssinatura(perto[0].cat)) continue;
      perto.forEach((x) => usados.add(x.l.id));
      const mesmoDia = new Set(perto.map((x) => dataDe(x.l))).size === 1;
      add({ grupo: 'duplicidade', ref, chave: `dup:${est}:${valor}:${ref}`, aprender: `dup:${est}:${valor}`, nome: perto[0].l.descricao || texto(perto[0].l),
        motivo: `Mesmo estabelecimento e mesmo valor ${mesmoDia ? 'no mesmo dia' : `em ${Math.abs(dias(dataDe(perto[0].l), dataDe(perto[perto.length - 1].l)))} dia(s)`} (${perto.length}×).`,
        valor: r2(Number(valor) * (perto.length - 1)), lancs: perto.map(linha) });
    }
    // 1b) assinatura (ou cobrança mensal) do mesmo serviço mais de uma vez no mês, com valores diferentes ou em lugares diferentes
    const assin = new Map();
    for (const x of doMes) if (ehAssinatura(x.cat)) { if (!assin.has(x.est)) assin.set(x.est, []); assin.get(x.est).push(x); }
    for (const [est, g] of assin) {
      if (g.length < 2 || g.every((x) => usados.has(x.l.id))) continue;
      const lugares = new Set(g.map((x) => x.l.cartao_id || x.l.conta_id));
      g.sort((a, b) => dataDe(a.l).localeCompare(dataDe(b.l)));
      add({ grupo: 'duplicidade', ref, chave: `assin2:${est}:${ref}`, aprender: `assin2:${est}`, nome: est,
        motivo: `Assinatura cobrada ${g.length}× no mês${lugares.size > 1 ? ` em ${lugares.size} lugares diferentes (cartão/conta)` : ''}. Confira se são planos diferentes ou cobrança a mais.`,
        valor: r2(g.reduce((s, x) => s + Number(x.l.valor), 0) - Math.max(...g.map((x) => Number(x.l.valor)))), lancs: g.map(linha) });
    }
    // ---- 2) Reajustes: cobrança que existia nos 2 meses anteriores (mais perto no dia do mês) e veio mais cara
    for (const x of doMes) {
      if (x.l.parcela_total > 1) continue;
      const hist = (porEst.get(x.est) || []);
      const par = (n) => hist.filter((y) => y.ref === somarRef(ref, -n) && Math.abs(diaDoMes(y.l) - diaDoMes(x.l)) <= 6)
        .sort((a, b) => Math.abs(diaDoMes(a.l) - diaDoMes(x.l)) - Math.abs(diaDoMes(b.l) - diaDoMes(x.l)))[0];
      const p1 = par(1), p2 = par(2);
      if (!p1 || !p2) continue;
      if (doRef(x.est, ref).length > 3) continue; // lugar de compras frequentes (padaria, mercado): não é cobrança fixa
      const v = Number(x.l.valor), v1 = Number(p1.l.valor), v2 = Number(p2.l.valor);
      const estavel = proximo(v1, v2, Math.max(0.5, v1 * 0.02));
      if (estavel && v > v1 * 1.03 && v - v1 >= 1) {
        add({ grupo: 'reajuste', ref, chave: `reaj:${x.est}:${v1.toFixed(2)}>${v.toFixed(2)}:${ref}`, aprender: `reaj:${x.est}:${v.toFixed(2)}`, nome: x.l.descricao || texto(x.l),
          motivo: `Era ${v1.toFixed(2).replace('.', ',')} nos meses anteriores e veio ${v.toFixed(2).replace('.', ',')} (+${Math.round((v / v1 - 1) * 1000) / 10}%).`,
          valor: r2(v - v1), lancs: [linha(p2), linha(p1), linha(x)] });
      } else if (!estavel) {
        const media = (v1 + v2) / 2;
        if (v > media * 1.3 && v - media >= 20) add({ grupo: 'reajuste', ref, chave: `media:${x.est}:${ref}`, aprender: `media:${x.est}:${ref}`, nome: x.l.descricao || texto(x.l),
          motivo: `Conta que varia: veio ${Math.round((v / media - 1) * 100)}% acima da média dos 2 meses anteriores.`, valor: r2(v - media), lancs: [linha(p2), linha(p1), linha(x)] });
      }
    }
    if (!comHist) continue;
    // ---- 3) Novas que se repetem: aparece neste mês e no anterior com valor parecido, e nunca antes disso
    const vistosNoMes = new Set();
    for (const x of doMes) {
      if (vistosNoMes.has(x.est) || x.l.parcela_total > 1) continue;
      vistosNoMes.add(x.est);
      const hist = porEst.get(x.est) || [];
      const ant = hist.filter((y) => y.ref === somarRef(ref, -1));
      const antigos = hist.some((y) => y.ref < somarRef(ref, -1));
      if (antigos || !ant.length || doRef(x.est, ref).length > 2 || ant.length > 2) continue;
      const parecido = ant.find((y) => proximo(y.l.valor, x.l.valor, Math.max(1, Number(x.l.valor) * 0.1)));
      if (!ehAssinatura(x.cat) && (!parecido || !x.l.cartao_id)) continue; // na conta (PIX/débito), só assinaturas
      add({ grupo: 'nova', ref, chave: `nova:${x.est}:${ref}`, aprender: `nova:${x.est}`, nome: x.l.descricao || texto(x.l),
        motivo: 'Começou no mês passado e repetiu neste mês. Pode ser assinatura nova, teste grátis que virou cobrança ou algo que você não reconhece.',
        valor: Number(x.l.valor), lancs: [linha(parecido || ant[0]), linha(x)] });
    }
    // ---- 4) Desconhecidos e fora do normal
    for (const x of doMes) {
      const v = Number(x.l.valor);
      const antes = (porEst.get(x.est) || []).filter((y) => y.ref < ref || (y.ref === ref && dataDe(y.l) < dataDe(x.l)));
      if (x.l.parcela_total > 1 && x.l.parcela_num > 1) continue;
      if (!antes.length && x.l.cartao_id && v <= 2) {
        add({ grupo: 'estranho', ref, chave: `teste:${x.l.id}`, aprender: `teste:${x.est}`, nome: x.l.descricao || texto(x.l),
          motivo: 'Cobrança muito baixa de um lugar nunca visto no cartão. Fraudadores costumam testar o cartão assim.', valor: v, lancs: [linha(x)] });
      } else if (!antes.length && v >= (x.l.cartao_id ? 150 : 500)) {
        add({ grupo: 'estranho', ref, chave: `novo:${x.l.id}`, aprender: `novo:${x.est}`, nome: x.l.descricao || texto(x.l),
          motivo: 'Primeira vez que este estabelecimento aparece, com valor alto. Você reconhece?', valor: v, lancs: [linha(x)] });
      } else if (antes.length >= 3) {
        const vals = antes.map((y) => Number(y.l.valor)).sort((a, b) => a - b);
        const mediana = vals[Math.floor(vals.length / 2)];
        if (v > mediana * 2 && v - mediana >= 50) add({ grupo: 'estranho', ref, chave: `alto:${x.l.id}`, aprender: `alto:${x.l.id}`, nome: x.l.descricao || texto(x.l),
          motivo: `Valor bem acima do costume neste lugar (normalmente ~${mediana.toFixed(2).replace('.', ',')}).`, valor: r2(v - mediana), lancs: [linha(x)] });
      }
    }
  }
  // ---- 5) Parcelas estranhas (no período)
  const doPeriodo = new Set(refs);
  const parc = lancs.filter((l) => l.tipo === 'saida' && l.parcela_total > 1);
  const porGrupo = new Map();
  for (const l of parc) { const k = l.grupo_parcela || `${l.cartao_id}|${normTexto(texto(l))}|${l.parcela_total}|${Number(l.valor).toFixed(2)}`; if (!porGrupo.has(k)) porGrupo.set(k, []); porGrupo.get(k).push(l); }
  for (const [k, g] of porGrupo) {
    for (const l of g) {
      const ref = refDe(l); if (!doPeriodo.has(ref)) continue;
      const iguais = g.filter((y) => y.parcela_num === l.parcela_num);
      const x = { l, est: estabelecimento(texto(l)), ref };
      if (l.parcela_num > l.parcela_total) {
        add({ grupo: 'parcela', ref, chave: `parc-fim:${l.id}`, aprender: `parc-fim:${l.id}`, nome: l.descricao || texto(l),
          motivo: `Parcela ${l.parcela_num}/${l.parcela_total}: passou do número de parcelas.`, valor: Number(l.valor), lancs: [linha(x)] });
      } else if (iguais.length > 1 && iguais[0].id === l.id) {
        add({ grupo: 'parcela', ref, chave: `parc-rep:${k}:${l.parcela_num}`, aprender: `parc-rep:${k}:${l.parcela_num}`, nome: l.descricao || texto(l),
          motivo: `A parcela ${l.parcela_num}/${l.parcela_total} aparece ${iguais.length}×.`, valor: r2(Number(l.valor) * (iguais.length - 1)), lancs: iguais.map((y) => linha({ l: y })) });
      }
    }
  }
  // mesma compra parcelada importada 2× (grupos diferentes, mesmo texto/valor/parcela no mesmo mês e cartão)
  const vistos = new Map();
  for (const l of parc) {
    const ref = refDe(l); if (!doPeriodo.has(ref) || !l.grupo_parcela) continue;
    const k = `${ref}|${l.cartao_id || l.conta_id}|${normTexto(texto(l))}|${l.parcela_num}/${l.parcela_total}|${Number(l.valor).toFixed(2)}`;
    if (!vistos.has(k)) vistos.set(k, []); vistos.get(k).push(l);
  }
  for (const [k, g] of vistos) if (new Set(g.map((l) => l.grupo_parcela)).size > 1) {
    const l = g[0];
    add({ grupo: 'parcela', ref: refDe(l), chave: `parc-dup:${k}`, aprender: `parc-dup:${k}`, nome: l.descricao || texto(l),
      motivo: `A mesma parcela ${l.parcela_num}/${l.parcela_total} aparece em ${g.length} compras parceladas diferentes. Pode ter sido importada 2×.`, valor: r2(Number(l.valor) * (g.length - 1)), lancs: g.map((y) => linha({ l: y })) });
  }

  // status
  for (const c of casos) {
    const s = status[c.chave] || null, ok = status[c.aprender]?.status === 'ok' ? status[c.aprender] : null;
    c.status = s?.status || (ok ? 'ok' : 'aberto');
    c.info = s || ok || null;
  }
  const ordem = (a, b) => b.ref.localeCompare(a.ref) || b.valor - a.valor;
  casos.sort(ordem);
  const abertos = casos.filter((c) => c.status === 'aberto');
  const contestar = casos.filter((c) => c.status === 'contestar');
  const fechados = casos.filter((c) => c.status === 'resolvido' || c.status === 'ok');
  return { casos, abertos, contestar, fechados, emDisputa: r2(contestar.reduce((s, c) => s + c.valor, 0)) };
}

/** Contestações abertas há mais de `limite` dias (hoje = 'AAAA-MM-DD') */
export const contestacaoAntiga = (info, hoje, limite = 30) => !!info?.em && dias(info.em, hoje) > limite;

/** Novo objeto de status depois de um clique (puro). acao: 'ok' | 'contestar' | 'resolvido' | 'desfazer' */
export function aplicarStatus(status, caso, acao, nota = '', hoje = new Date().toISOString().slice(0, 10)) {
  const s = { ...status };
  delete s[caso.chave];
  if (s[caso.aprender]?.status === 'ok' && acao === 'desfazer') delete s[caso.aprender];
  if (acao === 'ok') s[caso.aprender] = { status: 'ok', em: hoje, nome: caso.nome, grupo: caso.grupo, nota };
  else if (acao === 'contestar' || acao === 'resolvido') s[caso.chave] = { status: acao, em: hoje, nome: caso.nome, grupo: caso.grupo, valor: caso.valor, ref: caso.ref, nota, ...(acao === 'resolvido' && status[caso.chave]?.status === 'contestar' ? { contestadoEm: status[caso.chave].em } : {}) };
  return s;
}
