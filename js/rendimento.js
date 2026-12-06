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

/** v1.6.9.2: taxa por época — inv.periodos = [{ ate: 'AAAA-MM-DD', percentual }]; depois da última época vale inv.percentual */
export function percentualEm(inv, iso) {
  const ps = Array.isArray(inv.periodos) ? [...inv.periodos].filter((x) => x && x.ate && Number.isFinite(Number(x.percentual))).sort((a, b) => a.ate.localeCompare(b.ate)) : [];
  for (const x of ps) if (iso <= x.ate) return Number(x.percentual);
  return Number(inv.percentual || 0);
}
/** Lê o texto "até 31/12/2024 100" (uma linha por época) → [{ ate, percentual }] */
export function lerPeriodos(txt) {
  const itens = [], erros = [];
  for (const bruta of String(txt || '').split(/\n+/)) {
    const l = bruta.trim(); if (!l) continue;
    const m = l.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}).*?(\d+(?:[.,]\d+)?)\s*%?\s*$/);
    if (!m) { erros.push(l); continue; }
    const ate = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, pct = Number(m[4].replace(',', '.'));
    if (!(pct >= 0 && pct <= 1000)) { erros.push(l); continue; }
    itens.push({ ate, percentual: pct });
  }
  return { itens: itens.sort((a, b) => a.ate.localeCompare(b.ate)), erros };
}
export const textoPeriodos = (ps) => (Array.isArray(ps) ? ps : []).map((x) => `até ${x.ate.slice(8, 10)}/${x.ate.slice(5, 7)}/${x.ate.slice(0, 4)} ${String(x.percentual).replace('.', ',')}%`).join('\n');

/** Fator de um dia útil pela regra (sem considerar "rende todo dia"); pFixo = % forçado (ex.: acima do limite) */
function fatorDiaUtil(inv, iso, ind, pFixo = null) {
  const p = pFixo != null ? pFixo : percentualEm(inv, iso);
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
  const vazio = { dias: [], bruto: 0, liquido: 0, iof: 0, ir: 0, principal: 0, rendTotal: 0, conferencias: [], rendHoje: 0, rendMes: 0, usouEstimado: false, ganho: 0, aliqIR: 0, impostosLotes: [] };
  if (!movs.length) return vazio;
  const lotes = [], dias = [], conferencias = [];
  let resgatadoGanho = 0, usouEstimado = false, iniPeriodo = 0; // índice em `dias` do 1º dia após a última conferência
  const todoDia = inv.dias_uteis === false;
  let ei = 0;
  for (let d = movs[0].data; d <= ate; d = somaDia(d, 1)) {
    const util = diaUtil(d);
    // 1) rendimento do dia (lotes de dias anteriores)
    let rendDia = 0, rendDiaLiq = 0, info = { indice: null, est: false };
    if (inv.indexador && (util || todoDia)) {
      let f, ref = d;
      if (!util) { ref = somaDia(d, -1); while (!diaUtil(ref)) ref = somaDia(ref, -1); }
      info = fatorDiaUtil(inv, ref, ind); f = info.f;
      // v1.6.9.2: limite — o % vale até `limite_valor`; o que passar rende `pct_acima` (ex.: Mercado Pago 120% até R$ 10 mil, 100% acima)
      const lim = Number(inv.limite_valor || 0);
      if (lim > 0) {
        const total = lotes.reduce((s, l) => s + (l.data < d && l.valor > 0 ? l.valor : 0), 0);
        if (total > lim) { const f2 = fatorDiaUtil(inv, ref, ind, Number(inv.pct_acima ?? 100)).f; f = 1 + (lim * (f - 1) + (total - lim) * (f2 - 1)) / total; }
      }
      if (todoDia) f = Math.pow(f, 252 / 365);
      for (const l of lotes) if (l.data < d && l.valor > 0) {
        const novo = l.valor * f, inc = novo - l.valor, dd = diasCorridos(l.data, d);
        rendDia += inc;
        rendDiaLiq += inc * (inv.cobra_iof === false ? 1 : 1 - aliquotaIOF(dd)) * (inv.cobra_ir === false ? 1 : 1 - aliquotaIR(dd));
        l.valor = novo;
      }
      if (info.est && rendDia) usouEstimado = true;
    }
    // 2) aportes, resgates e saldos reais do dia, na ordem em que foram registrados
    const linha = { data: d, util, indice: info.indice, indiceEstimado: !!info.est, rendDia, fracLiq: rendDia > 0 ? rendDiaLiq / rendDia : 1, rendReal: null, mov: 0, saldo: 0, real: null };
    while (ei < eventos.length && eventos[ei].data === d) {
      const ev = eventos[ei++];
      if (ev.saldo == null) {
        if (ev.sinal > 0) lotes.push({ data: d, principal: ev.valor, valor: ev.valor });
        else {
          // v1.6.9.3: com saldo líquido, o resgate informado é o valor líquido (o que caiu na conta) —
          // sai do valor líquido de cada lote; o IR daquele pedaço some junto (foi pago). Resgatar tudo zera.
          const liqRes = inv.saldo_base === 'liquido';
          let falta = ev.valor;
          for (const l of lotes) {
            if (falta <= 0.000001) break;
            if (l.valor <= 0) continue;
            const disp = liqRes ? l.principal + (l.valor - l.principal) * impostos(inv, l, d).fracLiq : l.valor;
            if (disp <= 0) continue;
            const tira = Math.min(disp, falta), fr = tira / disp;
            resgatadoGanho += (l.valor - l.principal) * fr;
            l.principal *= 1 - fr; l.valor *= 1 - fr; falta -= tira;
            if (l.valor < 0.005) { l.valor = 0; l.principal = 0; }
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
      // validação: saldo abaixo do que foi aportado, rendimento negativo ou mais que o dobro do índice = provavelmente falta lançar aporte/resgate
      const suspeita = real < P - 0.01 ? 'abaixo' : (estPer + ajuste) < -0.01 ? 'negativo' : fator != null && estPer > 1 && fator > 2 ? 'alto' : null;
      let pctSugerido = null;
      if (!suspeita && fator != null && nUteis >= 5 && Math.abs(fator - 1) > 0.005 && ['CDI', 'SELIC', 'PRE'].includes(inv.indexador)) pctSugerido = Math.round(Number(inv.percentual) * fator * 100) / 100;
      conferencias.push({ data: d, real, estimado: r2(estimado), diferenca: r2(real - estimado), rendEstimado: r2(estPer), rendReal: r2(estPer + ajuste), diasUteis: nUteis, pctSugerido, suspeita, aplicado: r2(P) });
      linha.real = real;
      iniPeriodo = dias.length + 1;
    }
    linha.saldo = lotes.reduce((s, l) => s + l.valor, 0);
    dias.push(linha);
  }
  let iof = 0, ir = 0;
  const impostosLotes = [];
  for (const l of lotes) {
    const t = impostos(inv, l, ate); iof += t.iof; ir += t.ir;
    if (l.valor > 0.005) { const dd = diasCorridos(l.data, ate); impostosLotes.push({ data: l.data, principal: r2(l.principal), valor: r2(l.valor), ganho: r2(l.valor - l.principal), dias: dd,
      aliqIR: inv.cobra_ir === false ? 0 : aliquotaIR(dd), aliqIOF: inv.cobra_iof === false ? 0 : aliquotaIOF(dd), ir: r2(t.ir), iof: r2(t.iof) }); }
  }
  const bruto = lotes.reduce((s, l) => s + l.valor, 0), principal = lotes.reduce((s, l) => s + l.principal, 0);
  // v1.6.9.2: com saldo líquido, o rendimento do dia/mês também sai sem IR/IOF (igual ao que a instituição credita)
  const liqBase = inv.saldo_base === 'liquido';
  const val = (x) => (x.rendReal != null ? x.rendReal : x.rendDia) * (liqBase ? (x.fracLiq ?? 1) : 1);
  const rendHoje = dias.length && dias[dias.length - 1].data === ate ? val(dias[dias.length - 1]) : 0;
  const rendMes = dias.filter((x) => x.data.slice(0, 7) === ate.slice(0, 7)).reduce((s, x) => s + val(x), 0);
  for (const x of dias) { x.rendLiq = Math.round((x.rendReal != null ? x.rendReal : x.rendDia) * (x.fracLiq ?? 1) * 10000) / 10000; x.rendDia = r2(x.rendDia * 100) / 100; if (x.rendReal != null) x.rendReal = Math.round(x.rendReal * 10000) / 10000; x.saldo = r2(x.saldo); }
  return { dias, bruto: r2(bruto), liquido: r2(bruto - iof - ir), iof: r2(iof), ir: r2(ir), principal: r2(principal),
    rendTotal: r2(bruto - principal + resgatadoGanho), conferencias, rendHoje: Math.round(rendHoje * 100) / 100, rendMes: r2(rendMes), usouEstimado,
    ganho: r2(bruto - principal), aliqIR: bruto - principal - iof > 0.005 ? ir / (bruto - principal - iof) : 0, impostosLotes };
}

// ---------- resumo mês a mês, projeção e colar vários aportes (v1.6.9) ----------
const valDia = (x) => (x.rendReal != null ? x.rendReal : x.rendDia);

/** Mês a mês a partir do cálculo: aportes, resgates, rendimento (real quando conferido) e saldo no fim do mês */
export function resumoMensal(r, liquido = false) { // v1.6.9.3: liquido = rendimento já sem IR (igual ao extrato da instituição)
  const meses = new Map();
  let saldo = 0, aplicado = 0;
  for (const d of r.dias) {
    const ref = d.data.slice(0, 7);
    if (!meses.has(ref)) meses.set(ref, { mes: ref, aportes: 0, resgates: 0, rendimento: 0, saldo: 0, aplicado: 0, conferido: false });
    const m = meses.get(ref), v = liquido ? (d.rendLiq ?? valDia(d)) : valDia(d);
    if (d.mov > 0) m.aportes += d.mov; else if (d.mov < 0) m.resgates -= d.mov;
    m.rendimento += v; saldo += d.mov + v; aplicado += d.mov;
    m.saldo = saldo; m.aplicado = aplicado; if (d.real != null || d.rendReal != null) m.conferido = true;
  }
  return [...meses.values()].map((m) => ({ ...m, aportes: r2(m.aportes), resgates: r2(m.resgates), rendimento: r2(m.rendimento), saldo: r2(m.saldo), aplicado: r2(m.aplicado),
    pct: m.saldo - m.rendimento - m.aportes + m.resgates > 0 ? m.rendimento / (m.saldo - m.rendimento - m.aportes + m.resgates) : null }));
}

/** Taxa anual que a regra dá hoje (último índice conhecido) */
export function taxaAnual(inv, ind = {}) {
  const p = Number(inv.percentual || 0);
  const ult = (mapa) => { if (!mapa || !mapa.size) return null; const k = [...mapa.keys()].sort().pop(); return mapa.get(k); };
  if (inv.indexador === 'PRE') return p / 100;
  if (inv.indexador === 'IPCA') { const m = ult(ind.IPCA) ?? 0.4; return Math.pow(1 + m / 100, 12) * (1 + p / 100) - 1; }
  const d = ult(ind[inv.indexador]); if (d == null) return null;
  return Math.pow(1 + (d / 100) * (p / 100), 252) - 1;
}

/**
 * Projeção mês a mês a partir do saldo de hoje: taxa anual constante + aporte mensal opcional.
 * IR estimado no resgate pela idade média (simplificado: 15% se o horizonte passar de 2 anos).
 */
export function projetar({ saldo, aplicado, taxa, meses, aporteMensal = 0, cobraIR = true, inicio, meta = null }) {
  const fm = Math.pow(1 + (taxa || 0), 1 / 12) - 1;
  const out = []; let s = saldo, a = aplicado, metaEm = meta && saldo >= meta ? inicio : null;
  for (let i = 1; i <= meses; i++) {
    s = s * (1 + fm) + aporteMensal; a += aporteMensal;
    const ref = (() => { const [y, m] = inicio.split('-').map(Number); const t = y * 12 + (m - 1) + i; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; })();
    if (meta && !metaEm && s >= meta) metaEm = ref;
    out.push({ mes: ref, saldo: r2(s), aplicado: r2(a) });
  }
  const fim = out[out.length - 1] || { saldo, aplicado };
  const ganho = Math.max(0, fim.saldo - fim.aplicado), aliq = !cobraIR ? 0 : meses > 24 ? 0.15 : meses > 12 ? 0.175 : meses > 6 ? 0.2 : 0.225;
  return { meses: out, saldo: fim.saldo, aplicado: r2(fim.aplicado), rendimento: r2(fim.saldo - fim.aplicado), liquido: r2(fim.saldo - ganho * aliq), aliquota: aliq, metaEm };
}

/** Lê linhas coladas: "15/01/2025 300,00", "15/01/25 R$ 1.200,50", "20/03/2025 -150" ou "20/03/2025 resgate 150" */
export function lerAportesColados(texto) {
  const ok = [], erros = [];
  for (const bruta of String(texto || '').split(/\r?\n/)) {
    const l = bruta.trim(); if (!l) continue;
    const md = l.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    const resto = md ? l.replace(md[0], ' ') : l;
    const mv = resto.match(/-?\s*(?:R\$\s*)?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?(?!\d)|-?\s*(?:R\$\s*)?\d+(?:[.,]\d{1,2})?/); // v1.6.9.2: “1139,28” (sem ponto de milhar) lia 113
    if (!md || !mv) { erros.push(bruta); continue; }
    const ano = md[3].length === 2 ? `20${md[3]}` : md[3];
    const data = `${ano}-${md[2].padStart(2, '0')}-${md[1].padStart(2, '0')}`;
    let num = mv[0].replace(/R\$|\s/g, '');
    const neg = num.startsWith('-'); num = num.replace('-', '');
    num = /,\d{1,2}$/.test(num) ? num.replace(/\./g, '').replace(',', '.') : num.replace(/,/g, '');
    const valor = Number(num);
    const d = dt(data);
    if (!(valor > 0) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== data) { erros.push(bruta); continue; }
    ok.push({ data, valor: r2(valor), sinal: neg || /resgate|retirada|saque/i.test(resto) ? -1 : 1 });
  }
  return { itens: ok.sort((a, b) => a.data.localeCompare(b.data)), erros };
}

export const TEXTO_SUSPEITA = {
  abaixo: 'Saldo real menor que o total aportado: falta lançar algum resgate ou há aporte com data/valor errado?',
  negativo: 'Rendimento negativo no período: confira se falta lançar um resgate ou se algum aporte está com a data errada.',
  alto: 'Rendeu mais que o dobro do índice no período: provavelmente falta lançar algum aporte (confira o extrato).',
};

/**
 * v1.6.12.1: números de uma caixinha/investimento em R$, para os quadradinhos de cada aplicação.
 * coloquei = depositado − retirado (resgates com o imposto incluído, como saem da caixinha);
 * rendeu = tenho hoje − coloquei. r = calcularRendimento (null para investimento manual).
 */
export function numerosCaixinha(inv, hist, r, atual, hojeIso) {
  let depositado = 0, retirado = 0;
  const { movs } = separarHistorico((hist || []).filter((h) => h.investimento_id === inv.id));
  if (r && movs.length) for (const m of movs) { if (m.sinal > 0) depositado += m.valor; else retirado += m.valor; }
  else depositado = Number(inv.valor_aplicado || 0);
  const coloquei = depositado - retirado, rendeu = atual - coloquei;
  let mes = null, ano = null;
  if (r) {
    mes = r.rendMes;
    const y = String(hojeIso).slice(0, 4);
    ano = resumoMensal(r, inv.saldo_base === 'liquido').filter((m) => m.mes.startsWith(y)).reduce((s, m) => s + m.rendimento, 0);
  }
  const imp = r ? r.ir + r.iof : 0;
  const seResgatar = r && inv.saldo_base !== 'liquido' && imp > 0.004 ? r.liquido : null;
  return { depositado: r2(depositado), retirado: r2(retirado), coloquei: r2(coloquei), rendeu: r2(rendeu), pct: coloquei > 0.005 ? rendeu / coloquei : null,
    mes: mes == null ? null : r2(mes), ano: ano == null ? null : r2(ano), tenho: r2(atual), seResgatar, imposto: r2(imp) };
}
