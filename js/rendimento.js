// Rendimento automático de cofrinhos/caixinhas e renda fixa pós/prefixada (v1.6.9) — regras puras, sem banco.
// Cada aporte é um "lote" com a própria data: rende a partir do dia útil seguinte e tem a própria faixa de IR/IOF.
// Índices (Banco Central/SGS): CDI e Selic em % ao dia (só dias úteis), IPCA em % no mês (chave = AAAA-MM-01).
// Ao informar o saldo real, a diferença vira rendimento real do período (distribuído pelos dias úteis) e o cálculo
// segue a partir do saldo real.

const r2 = (v) => Math.round(v * 100) / 100;
const dt = (iso) => new Date(iso + 'T12:00:00Z');
export const somaDia = (iso, n) => { const d = dt(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const diasCorridos = (a, b) => Math.round((dt(b) - dt(a)) / 86400000);

// ---------- feriados nacionais (calendário bancário/ANBIMA) ----------
function pascoa(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
const cacheFer = new Map();
export function feriados(y) {
  if (cacheFer.has(y)) return cacheFer.get(y);
  const p = pascoa(y);
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25'];
  if (y >= 2024) fixos.push('11-20'); // Consciência Negra (nacional desde 2024)
  const s = new Set([...fixos.map((x) => `${y}-${x}`), somaDia(p, -48), somaDia(p, -47), somaDia(p, -2), somaDia(p, 60)]);
  cacheFer.set(y, s);
  return s;
}
export const ehFeriado = (iso) => feriados(Number(iso.slice(0, 4))).has(iso);
export function diaUtil(iso) { const w = dt(iso).getUTCDay(); return w !== 0 && w !== 6 && !ehFeriado(iso); }
export function diasUteisNoMes(ref) { // ref = 'AAAA-MM'
  let n = 0; for (let d = `${ref}-01`; d.slice(0, 7) === ref; d = somaDia(d, 1)) if (diaUtil(d)) n++;
  return n;
}

// ---------- impostos ----------
const IOF = [100, 96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3];
export const aliquotaIOF = (dias) => (dias >= 30 ? 0 : IOF[Math.max(0, dias)] / 100);
export const aliquotaIR = (dias) => (dias <= 180 ? 0.225 : dias <= 360 ? 0.2 : dias <= 720 ? 0.175 : 0.15);
function impostos(inv, lote, ate) {
  const ganho = Math.max(0, lote.valor - lote.principal), dias = diasCorridos(lote.data, ate);
  const iof = inv.cobra_iof === false ? 0 : ganho * aliquotaIOF(dias);
  const ir = inv.cobra_ir === false ? 0 : (ganho - iof) * aliquotaIR(dias);
  return { iof, ir, fracLiq: ganho > 0 ? (ganho - iof - ir) / ganho : 1 };
}

export const NOMES_INDEXADOR = { CDI: 'CDI', SELIC: 'Selic', IPCA: 'IPCA+', PRE: 'Prefixado' };
export function descreverRegra(inv) {
  if (!inv?.indexador) return '';
  const p = String(Number(inv.percentual || 0)).replace('.', ',');
  const base = inv.indexador === 'PRE' ? `${p}% a.a. prefixado` : inv.indexador === 'IPCA' ? `IPCA + ${p}% a.a.` : `${p}% do ${NOMES_INDEXADOR[inv.indexador]}`;
  return `${base}${inv.dias_uteis === false ? ' · rende todo dia' : ' · dias úteis'}`;
}

/** Último valor conhecido da série até a data (e se ele é do próprio dia) */
function indiceEm(mapa, iso) {
  if (!mapa || !mapa.size) return { v: null, est: true };
  if (mapa.has(iso)) return { v: mapa.get(iso), est: false };
  let melhor = null;
  for (const k of mapa.keys()) if (k <= iso && (!melhor || k > melhor)) melhor = k;
  if (!melhor) melhor = [...mapa.keys()].sort()[0];
  return { v: mapa.get(melhor), est: true, de: melhor };
}

/** Fator de um dia útil pela regra (sem considerar "rende todo dia") */
function fatorDiaUtil(inv, iso, ind) {
  const p = Number(inv.percentual || 0);
  if (inv.indexador === 'PRE') return { f: Math.pow(1 + p / 100, 1 / 252), indice: null, est: false };
  if (inv.indexador === 'IPCA') {
    const ref = iso.slice(0, 7), x = indiceEm(ind.IPCA, `${ref}-01`);
    const m = x.v == null ? 0 : x.v;
    return { f: Math.pow(1 + m / 100, 1 / Math.max(1, diasUteisNoMes(ref))) * Math.pow(1 + p / 100, 1 / 252), indice: x.v, est: x.est };
  }
  const x = indiceEm(ind[inv.indexador], iso);
  return { f: 1 + ((x.v || 0) / 100) * (p / 100), indice: x.v, est: x.est };
}

/** Movimentos do histórico de um investimento → aportes/resgates e saldos reais informados */
export function separarHistorico(hist) {
  const ord = [...hist].sort((a, b) => a.data.localeCompare(b.data) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const eventos = [];
  for (const h of ord) {
    const ap = Number(h.aporte || 0);
    if (h.tipo === 'saldo') eventos.push({ data: h.data, saldo: Number(h.valor_atual) });
    else if (h.tipo === 'aporte' || h.tipo === 'resgate' || ap) eventos.push({ data: h.data, valor: Math.abs(ap), sinal: h.tipo === 'resgate' || (!h.tipo && ap < 0) ? -1 : 1 });
  }
  return { eventos, movs: eventos.filter((e) => e.saldo == null), saldos: eventos.filter((e) => e.saldo != null) };
}

/**
 * Calcula o investimento dia a dia até `ate`.
 * ind = { CDI: Map(data→% a.d.), SELIC: Map, IPCA: Map('AAAA-MM-01'→% a.m.) }
 * Devolve { dias[], bruto, liquido, iof, ir, principal, rendTotal, conferencias[], rendHoje, rendMes, usouEstimado }
 */
export function calcularRendimento(inv, hist, ind = {}, ate) {
  const { eventos, movs } = separarHistorico(hist);
  const vazio = { dias: [], bruto: 0, liquido: 0, iof: 0, ir: 0, principal: 0, rendTotal: 0, conferencias: [], rendHoje: 0, rendMes: 0, usouEstimado: false };
  if (!movs.length) return vazio;
  const lotes = [], dias = [], conferencias = [];
  let resgatadoGanho = 0, usouEstimado = false, iniPeriodo = 0; // índice em `dias` do 1º dia após a última conferência
  const todoDia = inv.dias_uteis === false;
  let ei = 0;
  for (let d = movs[0].data; d <= ate; d = somaDia(d, 1)) {
    const util = diaUtil(d);
    // 1) rendimento do dia (lotes de dias anteriores)
    let rendDia = 0, info = { indice: null, est: false };
    if (inv.indexador && (util || todoDia)) {
      let f;
      if (util) { info = fatorDiaUtil(inv, d, ind); f = info.f; } else { let u = somaDia(d, -1); while (!diaUtil(u)) u = somaDia(u, -1); info = fatorDiaUtil(inv, u, ind); f = info.f; }
      if (todoDia) f = Math.pow(f, 252 / 365);
      for (const l of lotes) if (l.data < d && l.valor > 0) { const novo = l.valor * f; rendDia += novo - l.valor; l.valor = novo; }
      if (info.est && rendDia) usouEstimado = true;
    }
    // 2) aportes, resgates e saldos reais do dia, na ordem em que foram registrados
    const linha = { data: d, util, indice: info.indice, indiceEstimado: !!info.est, rendDia, rendReal: null, mov: 0, saldo: 0, real: null };
    while (ei < eventos.length && eventos[ei].data === d) {
      const ev = eventos[ei++];
      if (ev.saldo == null) {
        if (ev.sinal > 0) lotes.push({ data: d, principal: ev.valor, valor: ev.valor });
        else {
          let falta = ev.valor;
          for (const l of lotes) {
            if (falta <= 0) break;
            if (l.valor <= 0) continue;
            const tira = Math.min(l.valor, falta), fr = tira / l.valor;
            resgatadoGanho += (l.valor - l.principal) * fr;
            l.principal *= 1 - fr; l.valor -= tira; falta -= tira;
          }
        }
        linha.mov += ev.sinal * ev.valor;
        continue;
      }
      // saldo real informado
      const real = ev.saldo, P = lotes.reduce((s, l) => s + l.principal, 0);
      const brutoAntes = lotes.reduce((s, l) => s + l.valor, 0);
      const liqAntes = lotes.reduce((s, l) => s + l.principal + (l.valor - l.principal) * impostos(inv, l, d).fracLiq, 0);
      const estimado = inv.saldo_base === 'liquido' ? liqAntes : brutoAntes;
      const base = lotes.reduce((s, l) => s + (l.valor - l.principal) * (inv.saldo_base === 'liquido' ? impostos(inv, l, d).fracLiq : 1), 0);
      if (Math.abs(base) > 0.005) { const k = (real - P) / base; for (const l of lotes) l.valor = l.principal + (l.valor - l.principal) * k; }
      else if (P > 0) { for (const l of lotes) l.valor += (real - estimado) * (l.principal / P); }
      const brutoDepois = lotes.reduce((s, l) => s + l.valor, 0), ajuste = brutoDepois - brutoAntes;
      // distribui a diferença pelo período desde a conferência anterior (proporcional ao estimado de cada dia útil)
      const periodo = [...dias.slice(iniPeriodo), linha];
      const estPer = periodo.reduce((s, x) => s + x.rendDia, 0), uteis = periodo.filter((x) => x.util).length || 1;
      const fator = estPer > 0.000001 ? (estPer + ajuste) / estPer : null;
      for (const x of periodo) x.rendReal = fator != null ? x.rendDia * fator : (x.util ? x.rendDia + ajuste / uteis : x.rendDia);
      const nUteis = periodo.filter((x) => x.util && x.data !== periodo[0].data).length;
      let pctSugerido = null;
      if (fator != null && nUteis >= 5 && Math.abs(fator - 1) > 0.005 && ['CDI', 'SELIC', 'PRE'].includes(inv.indexador)) pctSugerido = Math.round(Number(inv.percentual) * fator * 100) / 100;
      conferencias.push({ data: d, real, estimado: r2(estimado), diferenca: r2(real - estimado), rendEstimado: r2(estPer), rendReal: r2(estPer + ajuste), diasUteis: nUteis, pctSugerido });
      linha.real = real;
      iniPeriodo = dias.length + 1;
    }
    linha.saldo = lotes.reduce((s, l) => s + l.valor, 0);
    dias.push(linha);
  }
  let iof = 0, ir = 0;
  for (const l of lotes) { const t = impostos(inv, l, ate); iof += t.iof; ir += t.ir; }
  const bruto = lotes.reduce((s, l) => s + l.valor, 0), principal = lotes.reduce((s, l) => s + l.principal, 0);
  const val = (x) => (x.rendReal != null ? x.rendReal : x.rendDia);
  const rendHoje = dias.length && dias[dias.length - 1].data === ate ? val(dias[dias.length - 1]) : 0;
  const rendMes = dias.filter((x) => x.data.slice(0, 7) === ate.slice(0, 7)).reduce((s, x) => s + val(x), 0);
  for (const x of dias) { x.rendDia = r2(x.rendDia * 100) / 100; if (x.rendReal != null) x.rendReal = Math.round(x.rendReal * 10000) / 10000; x.saldo = r2(x.saldo); }
  return { dias, bruto: r2(bruto), liquido: r2(bruto - iof - ir), iof: r2(iof), ir: r2(ir), principal: r2(principal),
    rendTotal: r2(bruto - principal + resgatadoGanho), conferencias, rendHoje: Math.round(rendHoje * 100) / 100, rendMes: r2(rendMes), usouEstimado };
}
