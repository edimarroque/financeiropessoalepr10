// v1.6.11 (puro): resumo de cada importação e cobertura (períodos importados e buracos) por conta/cartão.
// Importações antigas (sem as colunas novas) são reconstruídas a partir dos lançamentos do lote.
import { arred, somarDias, diasEntre, somarMeses } from './calc.js';

export const TIPO_ROT = { fatura: '💳 Fatura', extrato: '🏦 Extrato', print: '📸 Print', planilha: '📊 Planilha', b3: '📈 B3', caixinha: '🐷 Caixinha' };
export const FONTE_ROT = { pagina: '🖥️ Página', telegram: '✈️ Telegram', drive: '📁 Drive', '': '❔ Não registrada' };
export const STATUS_ROT = { ok: '✅ Conferido', diferenca: '⚠️ Diferença', revisar: '⏳ A revisar' };
export const BURACO_DIAS = 7; // conta: mais de 7 dias sem nenhum extrato importado = possível buraco

const ehFutura = (l, maxMov) => l.parcela_num && l.data_pagamento > somarDias(maxMov, 45);

/** Tipo da importação a partir da origem gravada */
export function tipoDoLote(lote, lancs = []) {
  if (lote.origem === 'fatura_pdf') return 'fatura';
  if (lote.origem === 'extrato_pdf') return 'extrato';
  if (lote.origem === 'print') return 'print';
  if (lote.origem === 'planilha') return 'planilha';
  if (lote.origem === 'b3') return 'b3';
  if (lote.cartao_id) return 'fatura';
  if (lote.conta_id) return 'extrato';
  return lancs.some((l) => l.cartao_id && l.tipo !== 'pagamento_fatura') ? 'fatura' : 'extrato';
}

/** Nome do arquivo: coluna nova ou a última parte da descrição ("… · arquivo.pdf") */
export function arquivoDoLote(lote) {
  if (lote.arquivo) return lote.arquivo;
  const p = String(lote.descricao || '').split(' · ');
  return p.length > 1 ? p[p.length - 1] : '';
}

/** Chaves de destino ('conta:id' | 'cartao:id') de um lançamento visto do lado do extrato/fatura */
function destinoDoLanc(l) {
  if (l.cartao_id && l.tipo !== 'pagamento_fatura') return `cartao:${l.cartao_id}`;
  if (l.conta_id) return `conta:${l.conta_id}`;
  return null;
}

/**
 * Resumo de um lote. lancs = lançamentos DESTE lote. telegramIds = Set de lote_id vindos da caixa do Telegram.
 * Retorna { id, lote, tipo, fonte, status, arquivo, n, entradas, saidas, ini, fim, destinos: [{chave, ini, fim, vencs[]}], criado }
 */
export function infoLote(lote, lancs, telegramIds = new Set()) {
  const maxMov = lancs.map((l) => l.data_movimento).sort().pop() || String(lote.created_at).slice(0, 10);
  const porDest = new Map();
  let entradas = 0, saidas = 0;
  for (const l of lancs) {
    const v = Number(l.valor) || 0;
    if (l.tipo === 'entrada') entradas += v;
    else if (l.tipo === 'transferencia' && lote.conta_id && l.conta_destino_id === lote.conta_id) entradas += v;
    else saidas += v;
    const ch = destinoDoLanc(l);
    if (!ch) continue;
    if (!porDest.has(ch)) porDest.set(ch, { chave: ch, movs: [], vencs: new Set() });
    const d = porDest.get(ch);
    d.movs.push(l.data_movimento);
    if (ch.startsWith('cartao:') && l.data_pagamento && !ehFutura(l, maxMov)) d.vencs.add(l.data_pagamento.slice(0, 7));
  }
  // cartão de uma fatura PDF: só o vencimento da própria fatura (o menor; o resto são parcelas futuras)
  const tipo = tipoDoLote(lote, lancs);
  const destinos = [...porDest.values()].map((d) => {
    d.movs.sort();
    let vencs = [...d.vencs].sort();
    if (tipo === 'fatura' && lote.origem !== 'planilha' && vencs.length) vencs = [vencs[0]];
    return { chave: d.chave, ini: d.movs[0], fim: d.movs[d.movs.length - 1], vencs };
  });
  // destino gravado (v1.6.11) vem primeiro
  const principal = lote.cartao_id ? `cartao:${lote.cartao_id}` : lote.conta_id ? `conta:${lote.conta_id}` : null;
  if (principal) destinos.sort((a, b) => (b.chave === principal) - (a.chave === principal));
  const datas = destinos.flatMap((d) => [d.ini, d.fim]).filter(Boolean).sort();
  return {
    id: lote.id, lote, tipo,
    fonte: lote.fonte || (telegramIds.has(lote.id) ? 'telegram' : ''),
    status: lote.conferencia || 'revisar',
    arquivo: arquivoDoLote(lote),
    n: lancs.length || Number(lote.quantidade) || 0,
    entradas: arred(entradas), saidas: arred(saidas),
    ini: lote.periodo_ini || datas[0] || null, fim: lote.periodo_fim || datas[datas.length - 1] || null,
    destinos, criado: lote.created_at,
  };
}

/** Todos os lotes resumidos (mais novo primeiro) */
export function infosLotes(lotes, lancs, telegramIds = new Set()) {
  const porLote = new Map();
  for (const l of lancs) if (l.lote_id) { if (!porLote.has(l.lote_id)) porLote.set(l.lote_id, []); porLote.get(l.lote_id).push(l); }
  return lotes.map((lt) => infoLote(lt, porLote.get(lt.id) || [], telegramIds))
    .sort((a, b) => String(b.criado).localeCompare(String(a.criado)));
}

/** Meses 'AAAA-MM' entre a e b (inclusive) */
function mesesEntre(a, b) {
  const r = [];
  for (let m = a; m <= b && r.length < 240; m = somarMeses(m + '-01', 1).slice(0, 7)) r.push(m);
  return r;
}

/**
 * Cobertura por destino.
 * Conta: segmentos [{ini, fim, loteId}] juntos e buracos [{ini, fim, dias}] com mais de BURACO_DIAS sem extrato.
 * Cartão: meses de vencimento importados (vencs) e meses faltando entre o primeiro e o último (buracos).
 */
export function coberturas(infos, hojeIso) {
  const mapa = new Map();
  for (const inf of infos) for (const d of inf.destinos) {
    if (!mapa.has(d.chave)) mapa.set(d.chave, { chave: d.chave, tipo: d.chave.split(':')[0], id: d.chave.split(':')[1], segs: [], vencs: new Map() });
    const c = mapa.get(d.chave);
    if (c.tipo === 'conta') c.segs.push({ ini: d.ini, fim: d.fim, loteId: inf.id });
    else for (const v of d.vencs) if (!c.vencs.has(v)) c.vencs.set(v, inf.id);
  }
  const out = [];
  for (const c of mapa.values()) {
    if (c.tipo === 'conta') {
      const segs = c.segs.filter((s) => s.ini && s.fim).sort((a, b) => a.ini.localeCompare(b.ini));
      const buracos = [];
      let fimAte = null;
      for (const s of segs) {
        const vazio = fimAte ? diasEntre(fimAte, s.ini) - 2 : 0; // dias sem nenhum extrato entre os dois
        if (vazio > BURACO_DIAS) buracos.push({ ini: somarDias(fimAte, 1), fim: somarDias(s.ini, -1), dias: vazio });
        if (!fimAte || s.fim > fimAte) fimAte = s.fim;
      }
      out.push({ ...c, segs, buracos, ini: segs[0]?.ini || null, fim: fimAte, semImportarDias: fimAte ? diasEntre(fimAte, hojeIso) - 1 : null });
    } else {
      const vs = [...c.vencs.keys()].sort();
      const buracos = vs.length ? mesesEntre(vs[0], vs[vs.length - 1]).filter((m) => !c.vencs.has(m)) : [];
      out.push({ ...c, meses: vs, buracos, ini: vs[0] || null, fim: vs[vs.length - 1] || null });
    }
  }
  return out;
}

/** Filtro da lista. f = { destino:'conta:id'|'cartao:id', tipo, status, fonte, de, ate } (datas comparam com a data da importação) */
export function filtrarInfos(infos, f = {}) {
  return infos.filter((i) => (!f.destino || i.destinos.some((d) => d.chave === f.destino))
    && (!f.tipo || i.tipo === f.tipo) && (!f.status || i.status === f.status)
    && (!f.fonte || (f.fonte === '-' ? !i.fonte : i.fonte === f.fonte))
    && (!f.de || String(i.criado).slice(0, 10) >= f.de) && (!f.ate || String(i.criado).slice(0, 10) <= f.ate));
}

/** Conferência gravada na importação: itens [{rotulo, arquivo, app}] → status 'ok' | 'diferenca' | 'revisar' */
export function statusConferencia(itens) {
  if (!itens.length) return 'revisar';
  return itens.every((i) => Math.abs(Number(i.arquivo) - Number(i.app)) < 0.02) ? 'ok' : 'diferenca';
}

/** Lançamentos do lote que parecem repetidos com outro lançamento do app (mesmo destino, data e valor, outro lote) */
export function repetidosDoLote(loteId, lancs) {
  const meus = lancs.filter((l) => l.lote_id === loteId);
  return meus.filter((l) => lancs.some((x) => x.id !== l.id && x.lote_id !== loteId && destinoDoLanc(x) === destinoDoLanc(l)
    && x.data_movimento === l.data_movimento && Math.abs(Number(x.valor) - Number(l.valor)) < 0.005 && x.tipo === l.tipo));
}
