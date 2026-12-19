// v1.6.12.12 (puro): Planejamento — quanto investir por mês, quando (dias de recebimento), para onde,
// reserva de emergência, carteira de longo prazo × divisão alvo e projeção da renda passiva.
import { resumoMes, somarMesRef, mesDe, arred, partes, montar } from './calc.js';

export const PADRAO_PLANO = {
  inicio: '2027-01',                       // mês em que começa a fase 1
  fases: [15, 20, 25, 30],                 // % da base em cada fase (3 meses cada; a última fica valendo)
  mesesFase: 3,
  base: 'salario',                         // 'salario' (Stefanini) | 'renda' (salário + pró-labore)
  divisao: { reserva: 60, objetivos: 20, rico: 20 },   // % do valor do mês
  alvo: { rf: 40, fii: 40, acoes: 20 },    // divisão alvo da carteira de longo prazo
  reservaMeses: 3,
  metaRenda: 5000, taxaReal: 6, retirada: 0.5, // % ao ano acima da inflação; % ao mês de retirada sustentável
  diaReserva: 5, diaInvestir: 20,
  reservaInvId: null, objetivosInvId: null,
};

export const cfgPlano = (c = {}) => ({ ...PADRAO_PLANO, ...(c || {}), divisao: { ...PADRAO_PLANO.divisao, ...(c?.divisao || {}) }, alvo: { ...PADRAO_PLANO.alvo, ...(c?.alvo || {}) } });

const ehSalario = (cat) => !!cat && /^sal[aá]rio/i.test(cat.nome || '');
const ehProLabore = (cat) => !!cat && /pr[oó]-?labore/i.test(cat.nome || '');

/** Médias dos últimos n meses completos (antes do mês atual): salário, pró-labore, ganhos, gastos */
export function medias(lancs, categorias, hojeIso, n = 4, contas = []) {
  const cats = new Map(categorias.map((c) => [c.id, c]));
  const fora = new Set(contas.filter((c) => c.fora_patrimonio).map((c) => c.id)); // benefício (Ticket) não é salário em dinheiro
  const atual = mesDe(hojeIso);
  const refs = Array.from({ length: n }, (_, i) => somarMesRef(atual, -(i + 1))).filter((ref) => lancs.some((l) => mesDe(l.data_pagamento) === ref));
  const k = refs.length || 1;
  let sal = 0, pro = 0, gastos = 0, ganhos = 0;
  for (const ref of refs) {
    const r = resumoMes(lancs, categorias, ref);
    gastos += r.despesas; ganhos += r.receitas;
  }
  for (const l of lancs) {
    if (l.tipo !== 'entrada' || !refs.includes(mesDe(l.data_pagamento))) continue;
    const c = cats.get(l.categoria_id);
    if (ehSalario(c) && !fora.has(l.conta_id)) sal += Number(l.valor);
    else if (ehProLabore(c)) pro += Number(l.valor);
  }
  return { meses: refs.length, salario: arred(sal / k), proLabore: arred(pro / k), ganhos: arred(ganhos / k), gastos: arred(gastos / k), sobra: arred((ganhos - gastos) / k) };
}

/** Fase do plano no mês (1..n) — antes do início devolve a fase 1 com antes = true */
export function faseDoMes(cfg, ref) {
  const { y: y0, m: m0 } = partes(cfg.inicio + '-01'), { y, m } = partes(ref + '-01');
  const passados = (y - y0) * 12 + (m - m0);
  if (passados < 0) return { n: 1, pct: cfg.fases[0], antes: true, mesesAte: -passados };
  const i = Math.min(cfg.fases.length - 1, Math.floor(passados / cfg.mesesFase));
  const proxima = i < cfg.fases.length - 1 ? somarMesRef(cfg.inicio, (i + 1) * cfg.mesesFase) : null;
  return { n: i + 1, pct: cfg.fases[i], antes: false, proxima };
}

/** Valores do mês por destino. reservaCompleta = a parte da reserva vai para o longo prazo */
export function valoresDoMes(base, pct, divisao, reservaCompleta = false) {
  const total = arred(base * pct / 100);
  const reserva = reservaCompleta ? 0 : arred(total * divisao.reserva / 100);
  const objetivos = arred(total * divisao.objetivos / 100);
  const rico = arred(total - reserva - objetivos);
  return { total, reserva, objetivos, rico };
}

/** Divisão atual da carteira de longo prazo × alvo e onde pôr o próximo aporte (completa o que está mais abaixo do alvo) */
export function divisaoCarteira(cart, alvo, aporte = 0) {
  const classes = [['rf', 'Renda fixa (Tesouro)'], ['fii', 'FIIs'], ['acoes', 'Ações']];
  const total = classes.reduce((s, [k]) => s + (cart[k] || 0), 0);
  const novoTotal = total + aporte + (cart.parado || 0);
  const linhas = classes.map(([k, nome]) => ({ k, nome, valor: arred(cart[k] || 0), pct: total ? ((cart[k] || 0) / total) * 100 : 0, alvo: alvo[k] || 0 }));
  // quanto falta em cada classe para chegar no alvo com o dinheiro novo (aporte + parado)
  let livre = aporte + (cart.parado || 0);
  const faltas = linhas.map((l) => ({ ...l, falta: Math.max(0, (novoTotal * l.alvo) / 100 - l.valor) }));
  const somaFaltas = faltas.reduce((s, l) => s + l.falta, 0) || 1;
  for (const l of faltas) l.sugestao = livre > 0 ? arred(Math.min(l.falta, (l.falta / somaFaltas) * livre)) : 0;
  const usado = faltas.reduce((s, l) => s + l.sugestao, 0);
  livre = arred(livre - usado);
  if (livre > 0.01) for (const l of faltas) l.sugestao = arred(l.sugestao + (livre * l.alvo) / 100);
  return { total: arred(total), linhas: faltas };
}

/** Projeção ano a ano: patrimônio de longo prazo e renda mensal sustentável (em dinheiro de hoje) */
export function projetarRenda({ inicial, aporteMes, aporteAte = null, aporteDepois = null, mesesAte = 0, taxaReal, retirada, anos = 25, meta = 0 }) {
  const r = (1 + taxaReal / 100) ** (1 / 12) - 1;
  let p = inicial; const serie = [{ ano: 0, patrimonio: arred(p), renda: arred(p * retirada / 100) }];
  let anoMeta = meta && p * retirada / 100 >= meta ? 0 : null;
  for (let m = 1; m <= anos * 12; m++) {
    const ap = aporteAte != null && m <= mesesAte ? aporteAte : (aporteDepois ?? aporteMes);
    p = p * (1 + r) + ap;
    if (m % 12 === 0) {
      const renda = p * retirada / 100;
      serie.push({ ano: m / 12, patrimonio: arred(p), renda: arred(renda) });
      if (anoMeta == null && meta && renda >= meta) anoMeta = m / 12;
    }
  }
  return { serie, anoMeta, necessario: meta ? arred(meta / (retirada / 100)) : null };
}

/** Meses até a reserva chegar na meta com o aporte mensal (rendendo ~0,45% ao mês) */
export function mesesParaReserva(saldo, meta, aporte, taxaMes = 0.0045) {
  if (saldo >= meta) return 0;
  if (aporte <= 0) return null;
  let s = saldo;
  for (let m = 1; m <= 600; m++) { s = s * (1 + taxaMes) + aporte; if (s >= meta) return m; }
  return null;
}

/**
 * Tudo da tela. d = { lancs, categorias, contas, hojeIso, cfg, reserva:{nome,saldo}|null, objetivos:{nome,saldo}|null,
 *   carteira:{rf,fii,acoes,parado}, proventos12m, feitoNoMes:{reserva,objetivos,rico} }
 */
export function montarPlano(d) {
  const cfg = cfgPlano(d.cfg);
  const med = medias(d.lancs, d.categorias, d.hojeIso, 4, d.contas || []);
  const base = cfg.base === 'renda' ? arred(med.salario + med.proLabore) : med.salario;
  const ref = mesDe(d.hojeIso);
  const fase = faseDoMes(cfg, ref);
  const metaReserva = arred(med.gastos * cfg.reservaMeses);
  const saldoReserva = d.reserva?.saldo || 0;
  const reservaCompleta = saldoReserva >= metaReserva && metaReserva > 0;
  const mes = valoresDoMes(base, fase.pct, cfg.divisao, reservaCompleta);
  const fases = cfg.fases.map((pct, i) => ({ n: i + 1, pct, de: somarMesRef(cfg.inicio, i * cfg.mesesFase), ...valoresDoMes(base, pct, cfg.divisao) }));
  // meses até completar a reserva seguindo as fases (antes do início não há aporte)
  let mesesRes = saldoReserva >= metaReserva ? 0 : null;
  if (mesesRes == null && metaReserva > 0) {
    let s = saldoReserva;
    for (let i = 1; i <= 600; i++) {
      const f = faseDoMes(cfg, somarMesRef(ref, i));
      s = s * 1.0045 + (f.antes ? 0 : valoresDoMes(base, f.pct, cfg.divisao).reserva);
      if (s >= metaReserva) { mesesRes = i; break; }
    }
  }
  const fimReserva = mesesRes != null ? somarMesRef(ref, mesesRes) : null;
  const carteira = divisaoCarteira(d.carteira, cfg.alvo, mes.rico);
  const inicialLP = arred(carteira.total + (d.carteira.parado || 0));
  const ultima = valoresDoMes(base, cfg.fases[cfg.fases.length - 1], cfg.divisao);
  const proj = projetarRenda({
    inicial: inicialLP, aporteMes: ultima.rico, aporteAte: ultima.rico, mesesAte: mesesRes ?? 0,
    aporteDepois: arred(ultima.rico + ultima.reserva), taxaReal: cfg.taxaReal, retirada: cfg.retirada, meta: cfg.metaRenda,
  });
  const rendaAtual = arred((d.proventos12m || 0) / 12);
  const calendario = [
    { dia: cfg.diaReserva, destino: 'reserva', nome: '🛟 Reserva de emergência', onde: d.reserva?.nome || 'Caixinha (escolha em ⚙️)', valor: mes.reserva, feito: d.feitoNoMes?.reserva || 0 },
    { dia: cfg.diaInvestir, destino: 'objetivos', nome: '🎯 Caixinha de objetivos', onde: d.objetivos?.nome || 'crie a caixinha e escolha em ⚙️', valor: mes.objetivos, feito: d.feitoNoMes?.objetivos || 0 },
    { dia: cfg.diaInvestir, destino: 'rico', nome: '📈 Longo prazo (Rico) + proventos do mês', onde: 'Rico', valor: mes.rico, feito: d.feitoNoMes?.rico || 0 },
  ].filter((c) => c.valor > 0);
  return { cfg, med, base, ref, fase, mes, fases, metaReserva, saldoReserva, reservaCompleta, mesesRes, fimReserva, carteira, proj, rendaAtual, calendario, inicialLP };
}

/** Data do último dia do mês ref (para filtros) */
export const fimDoMes = (ref) => { const { y, m } = partes(ref + '-01'); return montar(y, m, 31); };
