// v1.6.11.1 (puro, roda no navegador e no servidor): checklist do que trazer para o app em cada dia do mês.
// Itens padrão: extrato das contas (dias 1, 11, 21), fatura de cada cartão (dia 10), corretora (dia 1) e saldo de cada caixinha (dia 1).
// Check automático: extrato/corretora pelo período coberto nas importações; fatura pelo vencimento importado;
// caixinha pela conferência de saldo (investimentos_historico tipo 'saldo'). Marca manual ("✅ Trouxe") fica em prefs().checklist.marcas.
import { somarDias, diasNoMes, fmtData, partes } from './calc.js';
import { infosLotes, coberturas } from './importacoes.js';

export const INICIO_PADRAO = '2026-12-01'; // começa a contar daqui (antes disso não cobra pendência)
export const TOLERANCIA = 3; // extrato que termina até 3 dias antes do fim da janela conta como trazido (dias sem movimento)
export const TIPO_CK = {
  extrato: { icone: '🏦', rot: 'Extrato', como: 'OFX ou PDF do banco' },
  fatura: { icone: '💳', rot: 'Fatura', como: 'PDF sem senha (XP: + prints do app)' },
  corretora: { icone: '📈', rot: 'Corretora', como: 'extrato da corretora + B3 do mês' },
  saldo: { icone: '🐷', rot: 'Saldo', como: 'print do saldo' },
};
const pad = (n) => String(n).padStart(2, '0');

/** Itens padrão a partir dos cadastros ativos */
export function itensPadrao({ contas = [], cartoes = [], investimentos = [] }) {
  const itens = [];
  for (const c of contas.filter((x) => x.ativo)) {
    if (c.tipo === 'corretora') itens.push({ id: `corretora:${c.id}`, tipo: 'corretora', ref: c.id, nome: c.nome, dias: [1] });
    else if (c.tipo === 'banco' && !c.fora_patrimonio && !/dinheiro/i.test(c.nome)) itens.push({ id: `conta:${c.id}`, tipo: 'extrato', ref: c.id, nome: c.nome, dias: [1, 11, 21] });
  }
  for (const c of cartoes.filter((x) => x.ativo)) itens.push({ id: `cartao:${c.id}`, tipo: 'fatura', ref: c.id, nome: c.nome, dias: [10], venc: Number(c.dia_vencimento) || 15 });
  for (const i of investimentos.filter((x) => x.ativo !== false && /cofrinho|caixinha/i.test(x.subtipo || ''))) itens.push({ id: `inv:${i.id}`, tipo: 'saldo', ref: i.id, nome: i.nome, dias: [1] });
  return itens;
}

/** Itens com o que o usuário ajustou (cfg.itens[id] = { dias, oculto }) */
export function itensDoChecklist(cad, cfg = {}) {
  const aj = cfg.itens || {};
  return itensPadrao(cad).map((it) => {
    const a = aj[it.id] || {};
    const dias = Array.isArray(a.dias) && a.dias.length ? [...new Set(a.dias.map(Number).filter((d) => d >= 1 && d <= 31))].sort((x, y) => x - y) : it.dias;
    return { ...it, dias, oculto: !!a.oculto };
  });
}

/** Dias "1, 11, 21" → [1, 11, 21] */
export function lerDias(txt) {
  return [...new Set(String(txt).split(/[^0-9]+/).map(Number).filter((d) => d >= 1 && d <= 31))].sort((a, b) => a - b);
}

const diaNoMes = (ref, d) => { const { y, m } = partes(ref + '-01'); return `${ref}-${pad(Math.min(d, diasNoMes(y, m)))}`; };
const mesAnterior = (ref) => { const { y, m } = partes(ref + '-01'); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };
const mesSeguinte = (ref) => { const { y, m } = partes(ref + '-01'); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };

/** Ocorrências de um item num mês 'AAAA-MM': [{ chave, item, data, ini, fim, venc }] */
export function ocorrencias(item, ref) {
  return item.dias.map((d, k) => {
    const data = diaNoMes(ref, d);
    const o = { chave: `${item.id}|${data}`, item, data };
    if (item.tipo === 'extrato' || item.tipo === 'corretora') {
      // janela: do dia de checagem anterior (pode ser do mês passado) até a véspera
      const ant = k > 0 ? diaNoMes(ref, item.dias[k - 1]) : diaNoMes(mesAnterior(ref), item.dias[item.dias.length - 1]);
      o.ini = item.dias.length === 1 ? diaNoMes(mesAnterior(ref), d) : ant;
      o.fim = somarDias(data, -1);
    } else if (item.tipo === 'fatura') {
      const v = item.venc || 15;
      o.venc = v >= d ? diaNoMes(ref, v) : diaNoMes(mesSeguinte(ref), v);
    }
    return o;
  });
}

/**
 * Situação de cada ocorrência do mês.
 * dados = { contas, cartoes, investimentos, lotes, lancs, historico } · cfg = prefs().checklist
 * Retorna { ref, linhas: [{...ocorrência, status: 'ok'|'hoje'|'atrasado'|'futuro'|'antes', quando, manual, loteId, dias}], total, feitos, pendentes }
 */
export function checklistDoMes(dados, cfg = {}, ref, hojeIso) {
  const itens = itensDoChecklist(dados, cfg).filter((i) => !i.oculto);
  const infos = infosLotes(dados.lotes || [], dados.lancs || []);
  const cobs = new Map(coberturas(infos, hojeIso).map((c) => [c.chave, c]));
  const inicio = cfg.inicio || INICIO_PADRAO;
  const marcas = cfg.marcas || {};
  // até onde cada conta está coberta, com a data em que cada lote foi importado
  const cobertoConta = (id) => infos.filter((i) => i.destinos.some((d) => d.chave === `conta:${id}`) || i.lote.conta_id === id)
    .map((i) => { const d = i.destinos.find((x) => x.chave === `conta:${id}`); return { fim: [i.lote.periodo_fim, d?.fim].filter(Boolean).sort().pop(), criado: String(i.criado).slice(0, 10), id: i.id }; })
    .filter((x) => x.fim);
  const linhas = [];
  for (const it of itens) for (const o of ocorrencias(it, ref)) {
    const l = { ...o, status: 'futuro', quando: null, manual: false, loteId: null };
    const m = marcas[o.chave];
    if (m) { l.status = 'ok'; l.quando = m.em; l.manual = true; l.nota = m.nota || ''; }
    else if (it.tipo === 'extrato' || it.tipo === 'corretora') {
      const alvo = o.data > hojeIso ? o.fim : somarDias(o.fim, -TOLERANCIA); // janela ainda aberta: só vale se já cobriu tudo
      const ok = cobertoConta(it.ref).filter((x) => x.fim >= alvo).sort((a, b) => a.criado.localeCompare(b.criado))[0];
      if (ok) { l.status = 'ok'; l.quando = ok.criado; l.loteId = ok.id; }
    } else if (it.tipo === 'fatura') {
      const c = cobs.get(`cartao:${it.ref}`);
      const loteId = c?.vencs?.get(o.venc.slice(0, 7));
      if (loteId) { l.status = 'ok'; l.loteId = loteId; l.quando = String(infos.find((i) => i.id === loteId)?.criado || '').slice(0, 10) || null; }
    } else if (it.tipo === 'saldo') {
      const h = (dados.historico || []).filter((x) => x.investimento_id === it.ref && x.tipo === 'saldo' && x.data >= somarDias(o.data, -6)).sort((a, b) => a.data.localeCompare(b.data))[0];
      if (h) { l.status = 'ok'; l.quando = String(h.created_at || h.data).slice(0, 10); }
    }
    if (l.status !== 'ok') {
      if (o.data < inicio) l.status = 'antes';
      else if (o.data > hojeIso) l.status = 'futuro';
      else if (o.data === hojeIso) l.status = 'hoje';
      else { l.status = 'atrasado'; l.dias = Math.round((Date.parse(hojeIso) - Date.parse(o.data)) / 86400000); }
    }
    linhas.push(l);
  }
  linhas.sort((a, b) => a.data.localeCompare(b.data) || a.item.tipo.localeCompare(b.item.tipo) || a.item.nome.localeCompare(b.item.nome));
  const contam = linhas.filter((l) => l.status !== 'antes');
  return { ref, linhas, total: contam.length, feitos: contam.filter((l) => l.status === 'ok').length,
    pendentes: contam.filter((l) => l.status === 'atrasado' || l.status === 'hoje') };
}

/** Pendências até hoje: mês atual + mês anterior (a partir do início do checklist) */
export function pendenciasAte(dados, cfg, hojeIso) {
  const ref = hojeIso.slice(0, 7);
  return [...checklistDoMes(dados, cfg, mesAnterior(ref), hojeIso).pendentes, ...checklistDoMes(dados, cfg, ref, hojeIso).pendentes];
}

/** Texto de uma pendência (Painel, Telegram) */
export function textoPendencia(l) {
  const t = TIPO_CK[l.item.tipo];
  const per = l.item.tipo === 'fatura' ? `venc. ${fmtData(l.venc).slice(0, 5)}`
    : l.item.tipo === 'saldo' ? `saldo de fim de mês`
      : `${fmtData(l.ini).slice(0, 5)} a ${fmtData(l.fim).slice(0, 5)}`;
  const atraso = l.status === 'hoje' ? 'hoje' : `${l.dias} dia(s) de atraso`;
  return `${t.icone} ${l.item.nome} (${per}) — ${atraso}`;
}

/** O bot avisa no dia de checagem e 2 dias depois, se ainda houver pendência */
export function diaDeAvisar(dados, cfg, hojeIso) {
  const itens = itensDoChecklist(dados, cfg).filter((i) => !i.oculto);
  const d = Number(hojeIso.slice(8, 10));
  return itens.some((i) => i.dias.some((x) => x === d || x + 2 === d));
}
