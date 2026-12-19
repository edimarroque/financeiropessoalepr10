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
  reservaInvId: null, objetivosInvId: null, contaOrigemId: null,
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
  const carteira = divisaoCarteira(d.carteira, cfg.alvo, fase.antes ? 0 : mes.rico); // antes do início: só o dinheiro parado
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

/**
 * v1.6.12.13: passos do mês em linguagem simples, com ✅ automático (aporte encontrado no app) ou manual ("✅ Fiz").
 * x = { plano (montarPlano), origem (nome da conta), reservaNome, objetivosNome, parado, marcas, hojeIso }
 * Retorna [{ chave, dia, icone, titulo, texto, valor, compras?, feito, quando, manual, status }]
 */
export function passosDoMes(x) {
  const p = x.plano, ref = p.ref, hj = x.hojeIso, dia = Number(hj.slice(8, 10));
  const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const marcas = x.marcas || {};
  const compras = p.carteira.linhas.filter((l) => l.sugestao >= 1).map((l) => ({ nome: l.nome, valor: l.sugestao }));
  const passos = [];
  if (p.fase.antes) {
    if ((x.parado || 0) >= 1) passos.push({ chave: `${ref}|parado`, dia: null, icone: '📈', titulo: 'Reinvestir o dinheiro parado na Rico',
      texto: `Na Rico você tem ${brl(x.parado)} parados. Compre:`, valor: x.parado, compras, auto: 0 });
    passos.push({ chave: `${ref}|criar-objetivos`, dia: null, icone: '🎯', titulo: 'Criar a Caixinha de Objetivos',
      texto: 'No Mercado Pago, crie uma caixinha “Objetivos”. No app, cadastre em Patrimônio → Investimentos (tipo Cofrinho/Caixinha) e escolha em ⚙️ Ajustar plano.',
      valor: 0, auto: x.objetivosNome ? 1 : 0 });
  } else {
    const c = p.calendario;
    const r = c.find((k) => k.destino === 'reserva'), o = c.find((k) => k.destino === 'objetivos'), ri = c.find((k) => k.destino === 'rico');
    if (r) passos.push({ chave: `${ref}|reserva`, dia: r.dia, icone: '🛟', titulo: 'Reserva de emergência',
      texto: `Transfira ${brl(r.valor)} da ${x.origem} para a ${x.reservaNome || 'caixinha da reserva'}.`, valor: r.valor, auto: r.feito >= r.valor - 0.01 ? r.feito : 0 });
    if (o) passos.push({ chave: `${ref}|objetivos`, dia: o.dia, icone: '🎯', titulo: 'Caixinha de objetivos',
      texto: `Transfira ${brl(o.valor)} da ${x.origem} para a ${x.objetivosNome || 'Caixinha de Objetivos (crie no Mercado Pago)'}.`, valor: o.valor, auto: o.feito >= o.valor - 0.01 ? o.feito : 0 });
    if (ri) passos.push({ chave: `${ref}|rico`, dia: ri.dia, icone: '📈', titulo: 'Longo prazo na Rico',
      texto: `Transfira ${brl(ri.valor)} da ${x.origem} para a Rico. Com o saldo que já está lá (proventos), compre:`, valor: ri.valor, compras, auto: ri.feito >= ri.valor - 0.01 ? ri.feito : 0 });
  }
  return passos.map((s) => {
    const m = marcas[s.chave];
    const feito = !!m || s.auto > 0;
    let status = 'feito';
    if (!feito) status = s.dia == null ? 'agora' : dia < s.dia ? 'futuro' : dia === s.dia ? 'hoje' : 'atrasado';
    return { ...s, feito, manual: !!m, quando: m?.em || null, status, atraso: status === 'atrasado' ? dia - s.dia : 0 };
  });
}

/** Texto do aviso do Telegram com os passos pendentes até hoje */
export function textoPassosTelegram(passos) {
  const pend = passos.filter((s) => !s.feito && s.status !== 'futuro');
  if (!pend.length) return '';
  const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const e = (t) => String(t ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return `🧭 <b>Plano do mês</b>\n${pend.map((s) => `${s.icone} ${e(s.texto)}${s.compras?.length ? '\n   ' + s.compras.map((c) => `${e(c.nome)}: ${brl(c.valor)}`).join(' · ') : ''}`).join('\n')}\n\nDepois toque em “✅ Fiz” no app (Patrimônio → Planejamento).`;
}

/**
 * Plano no servidor (aviso do Telegram), sem o estado do navegador.
 * d = srv_dados (perfil, contas, categorias, lancamentos, investimentos) · x = srv_plano (historico, operacoes)
 */
export function passosNoServidor(d, x, hojeIso, saldoConta) {
  const cfg = cfgPlano(d.perfil?.preferencias?.planejamento);
  const meus = (d.investimentos || []).filter((i) => i.ativo && !i.terceiro);
  const cofr = (i) => /cofrinho|caixinha/i.test(i.subtipo || '');
  const reservaInv = meus.find((i) => i.id === cfg.reservaInvId) || meus.find((i) => cofr(i) && /reserva/i.test(i.nome)) || null;
  const objetivosInv = meus.find((i) => i.id === cfg.objetivosInvId) || null;
  const hist = x.historico || [];
  const valorAprox = (inv) => {
    if (!inv) return 0;
    const hs = hist.filter((h) => h.investimento_id === inv.id).sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const ultSaldo = [...hs].reverse().find((h) => h.tipo === 'saldo');
    const base = ultSaldo ? Number(ultSaldo.valor_atual) : Number(inv.valor_atual) || 0;
    return base + hs.filter((h) => h.tipo === 'aporte' && (!ultSaldo || h.data > ultSaldo.data)).reduce((s, h) => s + Number(h.aporte || 0), 0);
  };
  const classe = (i) => (i.subtipo === 'FII' ? 'fii' : /a[cç][oõ]es|ETF|BDR|Stocks|REIT/i.test(i.subtipo || '') ? 'acoes' : i.classe === 'renda_fixa' ? 'rf' : null);
  const corretoras = (d.contas || []).filter((c) => c.ativo && c.tipo === 'corretora');
  const carteira = { rf: 0, fii: 0, acoes: 0, parado: corretoras.reduce((s, c) => s + Math.max(0, saldoConta(c, d.lancamentos, hojeIso)), 0) };
  for (const i of meus) { if (cofr(i)) continue; const k = classe(i); if (k) carteira[k] += Number(i.valor_atual) || 0; }
  const ref = mesDe(hojeIso), umAno = new Date(Date.parse(hojeIso) - 365 * 86400000).toISOString().slice(0, 10);
  const ops = x.operacoes || [];
  const aporteNoMes = (inv) => (inv ? hist.filter((h) => h.investimento_id === inv.id && h.tipo === 'aporte' && mesDe(h.data) === ref && Number(h.aporte) > 0).reduce((s, h) => s + Number(h.aporte), 0) : 0);
  const ids = new Set(corretoras.map((c) => c.id));
  const rico = (d.lancamentos || []).filter((l) => l.tipo === 'transferencia' && ids.has(l.conta_destino_id) && mesDe(l.data_movimento) === ref).reduce((s, l) => s + Number(l.valor), 0)
    + ops.filter((o) => o.tipo === 'compra' && mesDe(o.data) === ref).reduce((s, o) => s + Number(o.valor || 0), 0);
  const plano = montarPlano({ lancs: d.lancamentos || [], categorias: d.categorias || [], contas: d.contas || [], hojeIso, cfg,
    reserva: reservaInv ? { nome: reservaInv.nome, saldo: valorAprox(reservaInv) } : null, objetivos: objetivosInv ? { nome: objetivosInv.nome, saldo: valorAprox(objetivosInv) } : null,
    carteira, proventos12m: ops.filter((o) => o.tipo === 'provento' && o.data > umAno).reduce((s, o) => s + Number(o.valor || 0), 0),
    feitoNoMes: { reserva: aporteNoMes(reservaInv), objetivos: aporteNoMes(objetivosInv), rico } });
  const origem = (d.contas || []).find((c) => c.id === cfg.contaOrigemId) || (d.contas || []).find((c) => c.ativo && c.tipo === 'banco' && /sal[aá]rio/i.test(c.nome));
  const passos = passosDoMes({ plano, origem: origem?.nome || 'sua conta', reservaNome: reservaInv?.nome, objetivosNome: objetivosInv?.nome, parado: carteira.parado, marcas: cfg.marcas || {}, hojeIso });
  const dia = Number(hojeIso.slice(8, 10));
  const diaDeAvisar = !plano.fase.antes && [cfg.diaReserva, cfg.diaInvestir].some((x0) => dia === x0 || dia === x0 + 2);
  return { plano, passos, diaDeAvisar };
}
