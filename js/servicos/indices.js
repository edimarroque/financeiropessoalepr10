// Índices do Banco Central guardados no Supabase (public.indices_bcb) e cálculo dos investimentos com regra automática.
import * as db from '../db.js';
import { S } from '../state.js';
import { hoje } from '../calc.js';
import { chamarApi } from './api.js';
import { calcularRendimento, somaDia } from '../rendimento.js';

/** Mapas por série a partir das linhas gravadas */
export function mapasIndices() {
  const m = { CDI: new Map(), SELIC: new Map(), IPCA: new Map() };
  for (const r of S.indices || []) if (m[r.serie]) m[r.serie].set(r.data, Number(r.valor));
  return m;
}
let cacheMapas = null, cacheChave = '';
function mapas() {
  const k = `${(S.indices || []).length}`;
  if (!cacheMapas || cacheChave !== k) { cacheMapas = mapasIndices(); cacheChave = k; }
  return cacheMapas;
}

export const automatico = (i) => !!(i && i.indexador);
function histDe(i) {
  const h = S.invHist.filter((x) => x.investimento_id === i.id);
  if (h.some((x) => x.tipo === 'aporte' || x.tipo === 'resgate' || (!x.tipo && Number(x.aporte)))) return h;
  // investimento antigo que passou a ser automático sem aportes registrados: parte do aplicado na data do cadastro
  const ini = (i.created_at || i.atualizado_em || '').slice(0, 10) || i.atualizado_em;
  const base = [{ data: ini, tipo: 'aporte', aporte: Number(i.valor_aplicado || i.valor_atual || 0) }];
  if (i.atualizado_em && Number(i.valor_atual) !== Number(i.valor_aplicado)) base.push({ data: i.atualizado_em >= ini ? i.atualizado_em : ini, tipo: 'saldo', valor_atual: Number(i.valor_atual) });
  return [...base, ...h.filter((x) => x.tipo === 'saldo')];
}

/** Cálculo completo (dia a dia) de um investimento com regra automática */
export function calcularInv(i, ate = hoje()) { return calcularRendimento(i, histDe(i), mapas(), ate); }

/** Valor do investimento numa data: regra automática (saldo que a instituição mostra: bruto ou líquido) ou o informado */
export function valorAuto(i, ate = hoje()) {
  const r = calcularInv(i, ate);
  return i.saldo_base === 'liquido' ? r.liquido : r.bruto;
}

/** Primeira data que os cálculos precisam (aporte mais antigo dos investimentos automáticos) */
function inicioNecessario() {
  const ids = new Set(S.investimentos.filter(automatico).map((i) => i.id));
  const datas = S.invHist.filter((h) => ids.has(h.investimento_id)).map((h) => h.data).sort();
  return datas[0] || null;
}

/**
 * Busca no Banco Central o que falta (no máximo a cada 6 h) e grava no Supabase.
 * Nada é buscado se não houver investimento com regra automática.
 */
export async function atualizarIndices(forcar = false) {
  const ini = inicioNecessario();
  if (!ini) return 0;
  const ultimo = (serie) => (S.indices || []).filter((r) => r.serie === serie).reduce((m, r) => (r.data > m ? r.data : m), '');
  const primeiro = (S.indices || []).filter((r) => r.serie === 'CDI').reduce((m, r) => (!m || r.data < m ? r.data : m), '');
  let desde = ultimo('CDI') ? somaDia(ultimo('CDI'), 1) : ini;
  if (primeiro && ini < primeiro) desde = ini;            // aporte antigo cadastrado depois: completa para trás
  const ipcaDesde = ultimo('IPCA') ? somaDia(ultimo('IPCA'), 32).slice(0, 8) + '01' : ini.slice(0, 8) + '01';
  if (desde > hoje() && ipcaDesde > hoje()) return 0;
  let marca = 0; try { marca = Number(localStorage.getItem('indicesBCB') || 0); } catch { /* */ }
  if (!forcar && Date.now() - marca < 6 * 3600000) return 0;
  const j = await chamarApi('indices', { desde: desde < ipcaDesde ? desde : ipcaDesde, series: ['CDI', 'SELIC', 'IPCA'] });
  const linhas = [];
  for (const s of ['CDI', 'SELIC', 'IPCA']) for (const x of j[s] || []) linhas.push({ serie: s, data: x.data, valor: x.valor });
  if (linhas.length) {
    const salvos = [];
    for (let i = 0; i < linhas.length; i += 500) salvos.push(...await db.salvarVarios('indices_bcb', linhas.slice(i, i + 500), 'user_id,serie,data'));
    const k = (r) => `${r.serie}|${r.data}`, novos = new Map(salvos.map((r) => [k(r), r]));
    S.indices = [...(S.indices || []).filter((r) => !novos.has(k(r))), ...salvos];
  }
  try { localStorage.setItem('indicesBCB', String(Date.now())); } catch { /* */ }
  return linhas.length;
}

/** Último valor conhecido de cada série (para mostrar na tela) */
export function ultimosIndices() {
  const out = {};
  for (const r of S.indices || []) if (!out[r.serie] || r.data > out[r.serie].data) out[r.serie] = { data: r.data, valor: Number(r.valor) };
  return out;
}
