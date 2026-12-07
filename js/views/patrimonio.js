// Tela: Patrimônio — visão geral, metas, investimentos, dívidas/empréstimos e projeção de saldo (v1.5)
import * as db from '../db.js';
import { S, recarregarExtras, recarregarLancamentos, nomeCategoria } from '../state.js';
import { hoje, fmtData, arred, somarMeses, progressoMeta, mesesParaQuitar, projecaoSaldo, nomeMes, partes, MESES_CURTOS, montar, mesDe } from '../calc.js';
import { esc, brl, pct, numero, modal, toast, confirmar, comCarregando, barra } from '../ui.js';
import { barras, rosca, linhas, PALETA } from '../components/graficos.js';
import { aguardandoReinvestimento, composicao, saldoContaBRL, contaNoPatrimonio, registrarPatrimonio, valorInvEm, meuInv, ajusteTerceiro, gravarAjusteTerceiro } from '../servicos/patrimonio.js';
import { automatico, calcularInv, atualizarIndices, ultimosIndices, mapasIndices } from '../servicos/indices.js';
import { descreverRegra, NOMES_INDEXADOR, TEXTO_SUSPEITA, resumoMensal, taxaAnual, projetar, lerAportesColados, lerPeriodos, textoPeriodos, numerosCaixinha } from '../rendimento.js';
import { emReais, moedaFmt, cotacaoUSD } from '../servicos/cotacao.js';
import { abrirEmojis, CORES } from '../components/visual.js';
import { SUBTIPO_PIC, ehPic, resumoPic, picDoLancamento, comoAportePic, aportesFaltantes } from '../pic.js';

let aba = 'visao';
let horizonte = 6;

const CLASSES = { renda_fixa: ['🏦', 'Renda fixa'], renda_variavel: ['📈', 'Renda variável'], cripto: ['🪙', 'Cripto'], previdencia: ['🛡️', 'Previdência'], outro: ['💼', 'Outros'] };
const SUBTIPOS = {
  renda_fixa: ['Cofrinho/Caixinha', 'CDB', 'Tesouro Selic', 'Tesouro IPCA+', 'Tesouro Prefixado', 'LCI', 'LCA', 'CRI/CRA', 'Debênture', 'Poupança', 'Conta remunerada', 'Fundo RF'],
  renda_variavel: ['Ações', 'FII', 'ETF', 'BDR', 'Stocks (EUA)', 'REIT', 'Fundo de ações'],
  cripto: ['Bitcoin', 'Ethereum', 'Stablecoin', 'Outra cripto'], previdencia: ['PGBL', 'VGBL'], outro: [SUBTIPO_PIC, 'Outro'],
};
const TIPOS_DIVIDA = { emprestimo: 'Empréstimo', financiamento: 'Financiamento', cartao: 'Parcelamento de cartão', pessoa: 'Pessoa', consignado: 'Consignado', outro: 'Outro' };

const rotMes = (ref) => { const { y, m } = partes(ref + '-01'); return `${MESES_CURTOS[m - 1]}${m === 1 ? '/' + String(y).slice(2) : ''}`; };

export function render(el) {
  el.innerHTML = `
    <div class="topo-tela"><div><h1>Patrimônio</h1><p class="dica">Quanto você tem, quanto deve e para onde está indo.</p></div></div>
    <div class="abas" role="tablist">
      ${[['visao', '💎 Visão geral'], ['metas', `🎯 Metas (${S.metas.filter((m) => !m.concluida).length})`], ['investimentos', `📈 Investimentos (${S.investimentos.filter((i) => i.ativo).length})`],
        ['dividas', `🤝 Dívidas e empréstimos (${S.dividas.filter((d) => d.ativo).length})`], ['projecao', '🔮 Projeção de saldo']]
        .map(([v, t]) => `<button class="aba ${aba === v ? 'ativa' : ''}" data-aba="${v}" role="tab" aria-selected="${aba === v}">${t}</button>`).join('')}
    </div>
    <div data-conteudo></div>`;
  const c = el.querySelector('[data-conteudo]');
  const rerender = () => render(el);
  ({ visao, metas, investimentos, dividas, projecao })[aba](c, rerender);
  el.querySelectorAll('[data-aba]').forEach((b) => b.onclick = () => { aba = b.dataset.aba; rerender(); });
}

const recarregar = async () => { await recarregarExtras(); await registrarPatrimonio(); };

// =====================================================================
// Visão geral
// =====================================================================
function visao(el) {
  const c = composicao();
  const hist = S.patrimonio.slice(-12);
  const ant = hist.length > 1 ? hist[hist.length - 2] : null;
  const varMes = ant ? c.total - Number(ant.total) : null;
  const bens = [{ nome: 'Contas', valor: Math.max(0, c.contas), cor: '#6366f1' }, { nome: 'Investimentos', valor: c.investimentos, cor: '#10b981' }, { nome: 'A receber', valor: c.aReceber, cor: '#f59e0b' }].filter((x) => x.valor > 0);
  const porClasse = Object.entries(CLASSES).map(([k, [ic, nome]], i) => ({ nome: `${ic} ${nome}`, valor: S.investimentos.filter((x) => x.ativo && meuInv(x) && x.classe === k).reduce((s, x) => s + emReais(valorInvEm(x), x.moeda), 0), cor: PALETA[i] })).filter((x) => x.valor > 0);
  el.innerHTML = `
    <section class="kpis">
      <div class="kpi kpi-saldo"><small>Patrimônio líquido</small><b class="${c.total >= 0 ? '' : 'neg'}">${brl(c.total)}</b><span>${varMes === null ? 'primeiro registro' : `${varMes >= 0 ? '▲' : '▼'} ${brl(Math.abs(varMes))} vs. mês anterior`}</span></div>
      <div class="kpi kpi-contas"><small>Em contas</small><b>${brl(c.contas)}</b><span>${S.contas.filter(contaNoPatrimonio).length} conta(s)${c.beneficios ? ` · 🍽️ ${brl(c.beneficios)} em benefícios (fora)` : ''}${(() => { const a = aguardandoReinvestimento(); return a.total ? ` · <span data-aguardando title="Saldo parado em corretora${a.ultimaCompra ? ` — última compra em ${fmtData(a.ultimaCompra)}` : ''}">💤 ${brl(a.total)} aguardando reinvestimento (${a.contas.map((x) => esc(x.conta.nome)).join(', ')})</span>` : ''; })()}</span></div>
      <div class="kpi kpi-rec"><small>Investido</small><b>${brl(c.investimentos)}</b><span>${S.investimentos.filter((x) => x.ativo && meuInv(x)).length} aplicação(ões)</span></div>
      <div class="kpi kpi-desp"><small>Dívidas</small><b class="${c.dividas ? 'neg' : ''}">${brl(c.dividas)}</b><span>${c.aReceber ? `a receber ${brl(c.aReceber)}` : 'em aberto'}</span></div>
    </section>
    <div class="grade2">
      <section class="cartao-bloco span2"><h2>Evolução do patrimônio líquido</h2>
        ${hist.length ? barras(hist.map((h) => rotMes(h.mes)), [{ nome: 'Contas', cor: 'var(--acento)', valores: hist.map((h) => Number(h.contas)) }, { nome: 'Investimentos', cor: 'var(--verde)', valores: hist.map((h) => Number(h.investimentos)) }, { nome: 'Dívidas', cor: 'var(--vermelho)', valores: hist.map((h) => -Number(h.dividas)) }],
          { linha: { nome: 'Patrimônio líquido', cor: 'var(--acento-2)', valores: hist.map((h) => Number(h.total)) }, destaque: hist.length - 1 }) : '<p class="dica">O app registra o patrimônio todo mês automaticamente.</p>'}
      </section>
      <section class="cartao-bloco"><h2>Composição dos bens</h2>${rosca(bens, { centro: brl(bens.reduce((s, x) => s + x.valor, 0)), sub: 'bens' })}</section>
      <section class="cartao-bloco"><h2>Investimentos por classe</h2>${rosca(porClasse, { centro: brl(c.investimentos), sub: 'investido' })}</section>
      <section class="cartao-bloco span2"><div class="cab-lista"><h2>Metas</h2><button class="btn btn-peq" data-ir="metas">Ver metas →</button></div>
        ${S.metas.filter((m) => !m.concluida).slice(0, 4).map((m) => metaLinha(m)).join('') || '<p class="dica">Nenhuma meta ainda. Crie em “Metas”.</p>'}</section>
    </div>
    ${S.contas.some((x) => x.moeda === 'USD') || S.investimentos.some((x) => x.moeda === 'USD') ? `<p class="dica">Valores em dólar convertidos pela cotação de ${brl(cotacaoUSD())}.</p>` : ''}`;
  el.querySelectorAll('[data-ir]').forEach((b) => b.onclick = () => { aba = b.dataset.ir; el.closest('#tela') && render(el.closest('#tela')); });
}

function metaLinha(m) {
  const p = progressoMeta(m, S.metasMov);
  return `<div class="linha-grupo"><div class="lg-topo"><span>${esc(m.emoji)} ${esc(m.nome)}</span><span><b>${brl(p.atual)}</b> de ${brl(p.alvo)} · ${pct(p.p)}</span></div>
    <div class="barra"><div class="barra-preench" style="width:${(p.p * 100).toFixed(1)}%;background:${esc(m.cor)}"></div></div>
    <small>${m.prazo ? (p.atrasada ? `⏰ prazo passou (${fmtData(m.prazo)})` : `até ${fmtData(m.prazo)} · guardar ${brl(p.mensalNecessario)}/mês`) : 'sem prazo'}</small></div>`;
}

// =====================================================================
// Metas
// =====================================================================
function metas(el, rerender) {
  const abertas = S.metas.filter((m) => !m.concluida), feitas = S.metas.filter((m) => m.concluida);
  const mensal = abertas.reduce((s, m) => s + (progressoMeta(m, S.metasMov).mensalNecessario || 0), 0);
  el.innerHTML = `
    <div class="cab-lista"><p class="dica">Defina o objetivo, o valor e o prazo: o app calcula quanto guardar por mês e acompanha a evolução.${mensal ? ` Para cumprir todas no prazo: <b>${brl(mensal)}/mês</b>.` : ''}</p>
      <button class="btn btn-primario" data-nova>+ Meta</button></div>
    <div class="metas-grade">${abertas.map((m) => {
      const p = progressoMeta(m, S.metasMov);
      const movs = S.metasMov.filter((x) => x.meta_id === m.id);
      return `<section class="cartao-bloco meta" style="--meta:${esc(m.cor)}">
        <div class="meta-topo"><span class="meta-emoji">${esc(m.emoji)}</span><div><h2>${esc(m.nome)}</h2><small>${m.prazo ? `prazo ${fmtData(m.prazo)}` : 'sem prazo'}</small></div><button class="btn-icone" data-editar="${m.id}" aria-label="Editar">✎</button></div>
        <div class="meta-anel" style="--p:${(p.p * 100).toFixed(1)}"><b>${pct(p.p)}</b></div>
        <div class="resumo-tabela">
          <div><span>Guardado</span><b>${brl(p.atual)}</b></div><div><span>Objetivo</span><b>${brl(p.alvo)}</b></div><div><span>Falta</span><b>${brl(p.falta)}</b></div>
          ${p.mensalNecessario !== null ? `<div><span>Guardar por mês</span><b class="${p.atrasada ? 'neg' : ''}">${p.atrasada ? 'prazo vencido' : `${brl(p.mensalNecessario)} · ${p.mesesRestantes} mês(es)`}</b></div>` : ''}
        </div>
        ${movs.length >= 2 ? miniEvolucao(m, movs) : ''}
        <div class="acoes"><button class="btn btn-primario btn-peq" data-aportar="${m.id}">+ Guardar</button><button class="btn btn-peq" data-retirar="${m.id}">− Retirar</button>
          ${p.falta <= 0 ? `<button class="btn btn-peq" data-concluir="${m.id}">🏁 Concluir</button>` : ''}</div>
      </section>`;
    }).join('') || '<p class="dica">Nenhuma meta ainda. Ex.: Reserva de emergência, Viagem, Troca do carro.</p>'}</div>
    ${feitas.length ? `<details class="mt"><summary class="dica">Metas concluídas (${feitas.length})</summary>${feitas.map((m) => `<p>🏁 ${esc(m.emoji)} ${esc(m.nome)} — ${brl(m.valor_alvo)} <button class="btn-link" data-editar="${m.id}">editar</button></p>`).join('')}</details>` : ''}`;
  el.querySelector('[data-nova]').onclick = () => formMeta(null, rerender);
  el.querySelectorAll('[data-editar]').forEach((b) => b.onclick = () => formMeta(S.metas.find((m) => m.id === b.dataset.editar), rerender));
  el.querySelectorAll('[data-aportar]').forEach((b) => b.onclick = () => formMovMeta(S.metas.find((m) => m.id === b.dataset.aportar), 1, rerender));
  el.querySelectorAll('[data-retirar]').forEach((b) => b.onclick = () => formMovMeta(S.metas.find((m) => m.id === b.dataset.retirar), -1, rerender));
  el.querySelectorAll('[data-concluir]').forEach((b) => b.onclick = async () => { await comCarregando(b, async () => { await db.atualizar('metas', b.dataset.concluir, { concluida: true }); await recarregar(); }); toast('🏁 Meta concluída. Parabéns!'); rerender(); });
}

function miniEvolucao(m, movs) {
  let acc = Number(m.valor_inicial || 0);
  const pts = movs.slice().sort((a, b) => a.data.localeCompare(b.data)).map((x) => ({ data: x.data, v: (acc += Number(x.valor)) }));
  const max = Math.max(Number(m.valor_alvo), ...pts.map((p) => p.v));
  const W = 240, H = 46;
  const xy = pts.map((p, i) => `${(i / (pts.length - 1)) * W},${H - (p.v / max) * H}`).join(' ');
  return `<svg viewBox="0 -2 ${W} ${H + 4}" class="meta-mini" preserveAspectRatio="none"><polyline points="${xy}" fill="none" stroke="var(--meta)" stroke-width="2.5"/></svg>`;
}

function formMeta(m, rerender) {
  modal(m ? 'Editar meta' : 'Nova meta financeira', `
    <form class="form">
      <div class="linha-emoji"><label>Ícone <span class="emoji-campo"><input name="emoji" maxlength="8" value="${esc(m?.emoji || '🎯')}"><button type="button" class="btn btn-peq" data-escolher-emoji>😀</button></span></label>
        <label>Objetivo <input name="nome" required maxlength="100" value="${esc(m?.nome || '')}" placeholder="Ex.: Reserva de emergência"></label></div>
      <div class="linha2"><label>Valor do objetivo <input name="alvo" inputmode="decimal" required value="${m ? String(m.valor_alvo).replace('.', ',') : ''}"></label>
        <label>Já tenho guardado <input name="inicial" inputmode="decimal" value="${m ? String(m.valor_inicial).replace('.', ',') : '0,00'}"></label></div>
      <label>Prazo <small>(opcional)</small><input type="date" name="prazo" value="${m?.prazo || ''}"></label>
      <div class="vc-cores">${CORES.slice(0, 12).map((c) => `<button type="button" class="vc-cor ${c === (m?.cor || '#4f46e5') ? 'sel' : ''}" style="background:${c}" data-cor="${c}" aria-label="Cor"></button>`).join('')}</div>
      <input type="hidden" name="cor" value="${esc(m?.cor || '#4f46e5')}">
      ${m ? `<label class="check"><input type="checkbox" name="concluida" ${m.concluida ? 'checked' : ''}> Concluída</label>` : ''}
      <div class="acoes">${m ? '<button type="button" class="btn btn-perigo" data-excluir>Excluir</button>' : ''}<span class="espaco"></span><button class="btn btn-primario">Salvar</button></div>
    </form>`, (el, fechar) => {
    const f = el.querySelector('form');
    el.querySelector('[data-escolher-emoji]').onclick = (e) => abrirEmojis(e.currentTarget, (em) => { f.emoji.value = em; });
    el.querySelectorAll('[data-cor]').forEach((b) => b.onclick = () => { f.cor.value = b.dataset.cor; el.querySelectorAll('[data-cor]').forEach((x) => x.classList.toggle('sel', x === b)); });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const alvo = numero(f.alvo.value), ini = numero(f.inicial.value || '0');
      if (!(alvo > 0)) return toast('Informe o valor do objetivo.', 'erro');
      if (!Number.isFinite(ini)) return toast('Valor guardado inválido.', 'erro');
      const dados = { nome: f.nome.value.trim(), emoji: f.emoji.value.trim() || '🎯', valor_alvo: alvo, valor_inicial: ini, prazo: f.prazo.value || null, cor: f.cor.value, concluida: m ? f.concluida.checked : false };
      await comCarregando(f.querySelector('.btn-primario'), async () => { m ? await db.atualizar('metas', m.id, dados) : await db.inserir('metas', [dados]); await recarregar(); });
      toast('Meta salva.'); fechar(); rerender();
    };
    const bx = el.querySelector('[data-excluir]');
    if (bx) bx.onclick = async () => {
      if (!(await confirmar('Excluir meta', `Excluir “${esc(m.nome)}” e o histórico dela? Lançamentos já feitos continuam.`, [{ valor: 'sim', rotulo: 'Excluir', classe: 'btn-perigo' }]))) return;
      await comCarregando(bx, async () => { await db.excluir('metas', m.id); await recarregar(); });
      toast('Meta excluída.'); fechar(); rerender();
    };
  });
}

function opcoesContas(sel) { return S.contas.filter((c) => c.ativo).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>🏦 ${esc(c.nome)}</option>`).join(''); }
function catPadrao(re) { return S.categorias.find((c) => c.tipo === 'despesa' && re.test(c.nome))?.id || ''; }
function opcoesCatDesp(sel) { return S.categorias.filter((c) => c.tipo === 'despesa' && c.ativo).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.emoji)} ${esc(c.nome)}</option>`).join(''); }

function formMovMeta(m, sinal, rerender) {
  modal(`${sinal > 0 ? 'Guardar para' : 'Retirar de'} “${m.nome}”`, `
    <form class="form">
      <div class="linha2"><label>Valor <input name="valor" inputmode="decimal" required placeholder="0,00"></label><label>Data <input type="date" name="data" value="${hoje()}" required></label></div>
      <label>Observação <input name="desc" maxlength="200" placeholder="opcional"></label>
      ${sinal > 0 ? `<label class="check"><input type="checkbox" name="lancar" checked> Lançar também como despesa em “Metas / Investimentos” (sai da conta)</label>
      <div class="linha2" data-bloco-lanc><label>Sai da conta <select name="conta">${opcoesContas(S.contas[0]?.id)}</select></label>
        <label>Categoria <select name="cat">${opcoesCatDesp(catPadrao(/meta/i))}</select></label></div>` : ''}
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario">Salvar</button></div>
    </form>`, (el, fechar) => {
    const f = el.querySelector('form');
    if (f.lancar) f.lancar.onchange = () => { el.querySelector('[data-bloco-lanc]').hidden = !f.lancar.checked; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = numero(f.valor.value);
      if (!(v > 0)) return toast('Informe o valor.', 'erro');
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        let lancId = null;
        if (sinal > 0 && f.lancar.checked) {
          const [l] = await db.inserir('lancamentos', [{ tipo: 'saida', valor: v, conta_id: f.conta.value, categoria_id: f.cat.value || null, data_movimento: f.data.value, data_pagamento: f.data.value,
            descricao: `Meta: ${m.nome}`, metodo: 'Transferência', situacao: f.data.value > hoje() ? 'pendente' : 'pago', origem: 'meta' }]);
          lancId = l.id; await recarregarLancamentos();
        }
        await db.inserir('metas_movimentos', [{ meta_id: m.id, data: f.data.value, valor: sinal * v, descricao: f.desc.value.trim(), lancamento_id: lancId }]);
        await recarregar();
      });
      const p = progressoMeta(m, S.metasMov);
      toast(p.falta <= 0 ? `🏁 Meta “${m.nome}” atingida!` : `Agora: ${brl(p.atual)} (${pct(p.p)}).`); fechar(); rerender();
    };
  });
}

// =====================================================================
// Investimentos (v1.6.9: cofrinhos com rendimento automático pela regra da instituição)
// =====================================================================
const INSTITUICOES = ['Mercado Pago', 'Nubank', 'PicPay', 'Inter', 'Itaú', 'PagBank', 'C6 Bank', 'Banco do Brasil', 'Caixa', 'Bradesco', 'Santander', 'Sicoob', 'XP', 'Rico', 'Nomad'];
const sinalBrl = (v) => `${v >= 0 ? '+' : ''}${brl(v)}`;
const sinalBrl2 = (v, i) => `${v >= 0 ? '+' : '−'}${moedaFmt(Math.abs(v), i.moeda)}`;
const sinalPct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2).replace('.', ',')}%`;
const cl = (v) => (v >= 0 ? 'pos' : 'neg');
const num2 = (v, c = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const ultimaConferencia = (i) => S.invHist.filter((h) => h.investimento_id === i.id && h.tipo === 'saldo').sort((a, b) => b.data.localeCompare(a.data))[0] || null;
function textoIndice(inv, d) {
  if (inv.indexador === 'PRE') return `${num2(inv.percentual)}% a.a.`;
  if (d.indice == null) return '—';
  const nome = inv.indexador === 'IPCA' ? 'IPCA mês' : NOMES_INDEXADOR[inv.indexador];
  return `${nome} ${num2(d.indice, inv.indexador === 'IPCA' ? 2 : 4)}%${d.indiceEstimado ? ' <small class="pill pill-amarela">estimado</small>' : ''}`;
}

/** v1.6.9.2: quanto de IR/IOF entra no valor (saldo líquido) ou sairia no resgate (saldo bruto) */
const pctTxt = (x) => `${(x * 100).toFixed(1).replace('.0', '').replace('.', ',')}%`;
function textoIR(i, r) {
  if (i.cobra_ir === false && i.cobra_iof === false) return '';
  const imp = r.ir + r.iof; if (!(imp > 0.004)) return '';
  const aliq = r.aliqIR ? ` (IR ${pctTxt(r.aliqIR)})` : '';
  return i.saldo_base === 'liquido'
    ? `<br><small class="dica-ir" title="O app calcula o bruto e desconta o imposto, como a instituição mostra">bruto ${brl(r.bruto)} − imposto ${brl(imp)}${aliq}</small>`
    : `<br><small class="dica-ir">imposto se resgatar: ${brl(imp)}${aliq}</small>`;
}

// v1.7.6: carteira da B3 (operações uma a uma, quantidades, proventos por ano e dinheiro aguardando reinvestimento)
const CORR = { rico: 'Rico', xp: 'XP', nuinvest: 'Nu Invest', modal: 'Modal' };
const CL_B3 = { acao: 'Ação', fii: 'FII', tesouro: 'Tesouro', futuro: 'Futuro' };
const qtdFmt = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 6 });
function carteiraB3HTML() {
  const ops = S.invOps; if (!ops.length) return '';
  const prov = ops.filter((o) => o.tipo === 'provento');
  const porAno = {}; for (const o of prov) { const a = o.data.slice(0, 4); porAno[a] = arred((porAno[a] || 0) + Number(o.valor || 0)); }
  const ult = {}; for (const o of [...ops].sort((a, b) => a.data.localeCompare(b.data))) if (o.qtd_depois != null && o.classe !== 'futuro') ult[o.ticker] = o;
  const provT = {}; for (const o of prov) provT[o.ticker] = arred((provT[o.ticker] || 0) + Number(o.valor || 0));
  const ativos = Object.values(ult).filter((o) => Number(o.qtd_depois) > 1e-6).sort((a, b) => a.classe.localeCompare(b.classe) || a.ticker.localeCompare(b.ticker));
  const ag = aguardandoReinvestimento();
  const dt = ops.filter((o) => o.tipo === 'daytrade');
  return `<section class="cartao-bloco" data-carteira-b3><div class="cab-lista"><h2>📈 Carteira B3</h2><span class="pill">${ops.length} operações desde ${fmtData(ops.map((o) => o.data).sort()[0])}</span></div>
    <div class="resumo-linha">
      <div><small>Proventos recebidos</small><b class="pos">${brl(Object.values(porAno).reduce((a, b) => a + b, 0))}</b><span class="dica">${Object.entries(porAno).map(([a, v]) => `${a}: ${brl(v)}`).join(' · ')}</span></div>
      ${ag.total ? `<div data-aguardando><small>💤 Aguardando reinvestimento</small><b>${brl(ag.total)}</b><span class="dica">${ag.contas.map((x) => esc(x.conta.nome)).join(', ')}${ag.ultimaCompra ? ` · última compra ${fmtData(ag.ultimaCompra)}` : ''}</span></div>` : ''}
      <div><small>Ativos na carteira</small><b>${ativos.length}</b><span class="dica">quantidade pelos movimentos da B3</span></div>
    </div>
    <p class="dica">Proventos antigos ficam só aqui; como receita (Rendimento de Investimentos) entram apenas a partir do mês em que o app já tem os outros lançamentos.${dt.length ? ` Day trade na Modal (${fmtData(dt[0].data)}, ${dt.length} ordens): só histórico, fora do patrimônio.` : ''}</p>
    <div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Ativo</th><th>Classe</th><th class="num">Quantidade</th><th class="num">Proventos</th><th>Última operação</th></tr></thead><tbody>
      ${ativos.map((o) => `<tr><td><b>${esc(o.ticker)}</b></td><td>${CL_B3[o.classe] || esc(o.classe)}</td><td class="num">${qtdFmt(o.qtd_depois)}</td><td class="num">${provT[o.ticker] ? brl(provT[o.ticker]) : '—'}</td><td><small>${fmtData(o.data)}</small></td></tr>`).join('')}
    </tbody></table></div>
    <details data-b3-ops><summary class="dica">Ver todas as operações (${ops.length})</summary><div data-b3-ops-corpo></div></details></section>`;
}
function operacoesB3HTML() {
  const ops = [...S.invOps].sort((a, b) => b.data.localeCompare(a.data));
  return `<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Data</th><th>Operação</th><th class="num">Qtd.</th><th class="num">Valor</th><th>Corretora</th></tr></thead><tbody>
    ${ops.map((o) => `<tr class="${o.no_patrimonio ? '' : 'suave'}"><td>${fmtData(o.data)}</td><td>${esc(o.descricao)}</td><td class="num">${Number(o.qtd) ? qtdFmt(o.qtd) : ''}</td><td class="num">${o.valor != null ? brl(o.valor) : '—'}</td><td>${esc(CORR[o.corretora] || o.corretora)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function investimentos(el, rerender) {
  const ativos = S.investimentos.filter((i) => i.ativo);
  const meus = ativos.filter(meuInv), deles = ativos.filter((i) => !meuInv(i));
  const calc = new Map(ativos.filter(automatico).map((i) => [i.id, calcularInv(i)]));
  const atual = (i) => (automatico(i) ? valorInvEm(i) : Number(i.valor_atual));
  const soma = (lista, f) => lista.reduce((s, i) => s + emReais(f(i), i.moeda), 0);
  // v1.6.10: dinheiro de terceiros fica fora do Valor atual, Aplicado, Rendimento e do patrimônio
  const tot = soma(meus, atual), apl = soma(meus, (i) => numerosCaixinha(i, S.invHist, calc.get(i.id) || null, atual(i), hoje()).coloquei);
  const ganho = tot - apl;
  const calcMeus = meus.filter((i) => calc.has(i.id)).map((i) => calc.get(i.id));
  const hojeAuto = calcMeus.reduce((s, r) => s + r.rendHoje, 0), mesAuto = calcMeus.reduce((s, r) => s + r.rendMes, 0);
  const ult = ultimosIndices();
  // v1.6.12.1: cada aplicação vira um cartão com 4 quadradinhos em R$ (Coloquei · Rendeu · No mês/ano · Tenho hoje)
  const nums = new Map(ativos.map((i) => [i.id, numerosCaixinha(i, S.invHist, calc.get(i.id) || null, atual(i), hoje())]));
  const mf = (v, i) => moedaFmt(v, i.moeda);
  const cartao = (i) => { const a = atual(i), r = calc.get(i.id), n = nums.get(i.id), conf = r ? ultimaConferencia(i) : null;
    const info = r ? [descreverRegra(i), i.instituicao, conf ? `conferido ${fmtData(conf.data)}` : 'sem conferência'].filter(Boolean).join(' · ')
      : ehPic(i) ? (() => { const p = resumoPic(i, S.invHist); return [i.instituicao, `${p.pagas}/${p.total || '?'} parcelas`, p.termino ? `termina ${fmtData(p.termino)}` : '', `saldo ${fmtData(p.saldoData)}`].filter(Boolean).join(' · '); })()
      : [i.subtipo, i.instituicao, i.rentabilidade].filter(Boolean).join(' · ') + `${i.vencimento ? ` · vence ${fmtData(i.vencimento)}` : ''} · atualizado ${fmtData(i.atualizado_em)}`;
    const pctR = n.pct == null ? '' : `<em class="${cl(n.pct)}">${sinalPct(n.pct)}</em> · `;
    return `<article class="inv-card" data-inv="${i.id}">
      <div class="inv-cab"><div class="inv-nome"><b>${esc(i.nome)}</b>${r ? ' <span class="pill" title="Rendimento calculado sozinho">🤖 automático</span>' : ''}${i.terceiro ? ` <span class="pill pill-amarela" title="Não entra no seu patrimônio">🤝 ${esc(i.terceiro_de || 'de terceiros')}</span>` : ''}<br><small>${esc(info)}</small></div>
        <div class="acoes-linha">${r ? `<button class="btn btn-peq" data-calculo="${i.id}" title="Ver cálculo dia a dia">🧮</button>` : ''}${ehPic(i) ? `<button class="btn btn-peq" data-pic="${i.id}" title="Parcelas, saldo e evolução do PIC">🎟️</button>` : ''}<button class="btn btn-peq" data-atualizar="${i.id}" title="${r ? 'Informar saldo real' : 'Atualizar valor'}">🔄</button><button class="btn btn-peq" data-aporte="${i.id}" title="Aporte/resgate">±</button><button class="btn btn-peq" data-editar="${i.id}" title="Editar">✎</button></div></div>
      <div class="inv-quad">
        <div class="q q-col"><small>Coloquei</small><b>${mf(n.coloquei, i)}</b><span>${n.retirado ? `${mf(n.depositado, i)} depositado − ${mf(n.retirado, i)} retirado` : r ? 'soma dos aportes' : 'valor aplicado'}</span></div>
        <div class="q q-rend"><small>Rendeu</small><b class="${cl(n.rendeu)}">${sinalBrl2(n.rendeu, i)}</b><span>${pctR}desde o início${r && i.saldo_base === 'liquido' ? ' · líquido' : ''}</span></div>
        <div class="q q-mes"><small>No mês · no ano</small>${n.mes == null ? '<b class="suave">—</b><span>atualize o valor para ver</span>' : `<b class="${cl(n.mes)}">${sinalBrl2(n.mes, i)}</b><span>${sinalBrl2(n.ano, i)} em ${hoje().slice(0, 4)}${r.rendHoje ? ` · ${sinalBrl2(r.rendHoje, i)} hoje` : ''}</span>`}</div>
        <div class="q q-hoje"><small>Tenho hoje</small><b>${r ? '≈ ' : ''}${mf(a, i)}</b><span>${n.seResgatar != null ? `se resgatar hoje recebo <b>${brl(n.seResgatar)}</b>` : r && i.saldo_base === 'liquido' && n.imposto > 0.004 ? `já sem ${brl(n.imposto)} de imposto` : i.moeda === 'USD' ? brl(emReais(a, 'USD')) : r ? 'estimado pelo índice' : `atualizado ${fmtData(i.atualizado_em)}`}</span></div>
      </div>
      ${i.meta ? `<div class="meta-inv">${barra(a, Number(i.meta))}<small>meta ${brl(i.meta)} · ${pct(Math.min(1, a / Number(i.meta)))}</small></div>` : ''}</article>`; };
  const tabela = (lista) => `<div class="inv-lista">${lista.map(cartao).join('')}</div>`;
  const tD = soma(deles, atual), aD = soma(deles, (i) => nums.get(i.id).coloquei), gD = tD - aD;
  const hD = deles.filter((i) => calc.has(i.id)).reduce((s, i) => s + calc.get(i.id).rendHoje, 0);
  el.innerHTML = `
    <div class="cab-lista"><p class="dica">Cofrinhos/caixinhas rendem sozinhos pela regra da instituição (índices oficiais do Banco Central). Os demais: atualize o valor de vez em quando.</p>
      <div class="acoes-linha"><button class="btn" data-cofrinho>+ Cofrinho</button><button class="btn btn-primario" data-novo>+ Investimento</button></div></div>
    <div class="resumo-linha"><div><small>Valor atual</small><b>${brl(tot)}</b></div><div><small>Coloquei</small><b>${brl(apl)}</b></div>
      <div><small>Rendimento</small><b class="${ganho >= 0 ? 'pos' : 'neg'}">${brl(ganho)}</b></div><div><small>Rentab. total</small><b class="${ganho >= 0 ? 'pos' : 'neg'}">${apl ? (ganho / apl * 100).toFixed(2).replace('.', ',') + '%' : '—'}</b></div></div>
    ${deles.length ? '<p class="dica">Os valores acima são só seus — o dinheiro de terceiros está na seção “🤝 De terceiros”, abaixo.</p>' : ''}
    ${calc.size ? `<p class="dica" data-indices>${calcMeus.length ? `🤖 Rendimento estimado dos seus automáticos: <b class="${hojeAuto >= 0 ? 'pos' : 'neg'}">${sinalBrl(hojeAuto)}</b> hoje · <b class="${mesAuto >= 0 ? 'pos' : 'neg'}">${sinalBrl(mesAuto)}</b> no mês.` : ''}
      Índices do Banco Central: ${ult.CDI ? `CDI ${num2(ult.CDI.valor, 4)}% ao dia (${fmtData(ult.CDI.data)})` : 'CDI ainda não carregado'}${ult.SELIC ? ` · Selic ${num2(ult.SELIC.valor, 4)}% ao dia` : ''}${ult.IPCA ? ` · IPCA ${num2(ult.IPCA.valor)}% (${nomeMes(Number(ult.IPCA.data.slice(5, 7)))})` : ''}
      <button class="btn-link" data-atualizar-indices>atualizar índices</button></p>` : ''}
    ${Object.entries(CLASSES).map(([k, [ic, nome]]) => {
      const lista = meus.filter((i) => i.classe === k);
      if (!lista.length) return '';
      const st = soma(lista, atual);
      return `<section class="cartao-bloco"><div class="cab-lista"><h2>${ic} ${nome}</h2><span class="pill">${brl(st)} · ${tot ? pct(st / tot) : '—'}</span></div>${tabela(lista)}</section>`;
    }).join('') || (deles.length ? '' : '<p class="dica">Nenhum investimento cadastrado.</p>')}
    ${deles.length ? `<section class="cartao-bloco bloco-terceiros" data-terceiros><div class="cab-lista"><h2>🤝 De terceiros</h2><span class="pill pill-amarela">${brl(tD)}</span></div>
      <p class="dica">Dinheiro de outras pessoas guardado com você: calcula igual (CDI, IR, dia a dia, saldo real), mas não entra no seu patrimônio.</p>
      <div class="resumo-linha"><div><small>Total de terceiros</small><b>${brl(tD)}</b></div><div><small>Coloquei</small><b>${brl(aD)}</b></div><div><small>Rendimento</small><b class="${gD >= 0 ? 'pos' : 'neg'}">${brl(gD)}</b></div>${deles.some((i) => calc.has(i.id)) ? `<div><small>Hoje</small><b class="${hD >= 0 ? 'pos' : 'neg'}">${sinalBrl(hD)}</b></div>` : ''}</div>
      ${tabela(deles)}</section>` : ''}
    ${carteiraB3HTML()}
    ${S.investimentos.some((i) => !i.ativo) ? `<details><summary class="dica">Encerrados (${S.investimentos.filter((i) => !i.ativo).length})</summary>${S.investimentos.filter((i) => !i.ativo).map((i) => `<p>${esc(i.nome)} <button class="btn-link" data-editar="${i.id}">editar</button></p>`).join('')}</details>` : ''}`;
  const ops = el.querySelector('[data-b3-ops]');
  if (ops) ops.ontoggle = () => { if (ops.open && !ops.dataset.ok) { ops.dataset.ok = '1'; ops.querySelector('[data-b3-ops-corpo]').innerHTML = operacoesB3HTML(); } };
  el.querySelector('[data-novo]').onclick = () => formInvest(null, rerender);
  el.querySelector('[data-cofrinho]').onclick = () => formInvest(null, rerender, true);
  const achar = (id) => S.investimentos.find((i) => i.id === id);
  el.querySelectorAll('[data-editar]').forEach((b) => b.onclick = () => formInvest(achar(b.dataset.editar), rerender));
  el.querySelectorAll('[data-atualizar]').forEach((b) => b.onclick = () => { const i = achar(b.dataset.atualizar); (automatico(i) ? formSaldoReal : formAtualizarInv)(i, rerender); });
  el.querySelectorAll('[data-aporte]').forEach((b) => b.onclick = () => formAporte(achar(b.dataset.aporte), rerender));
  el.querySelectorAll('[data-calculo]').forEach((b) => b.onclick = () => verCalculo(achar(b.dataset.calculo), rerender));
  el.querySelectorAll('[data-pic]').forEach((b) => b.onclick = () => verPic(achar(b.dataset.pic), rerender));
  const bi = el.querySelector('[data-atualizar-indices]');
  if (bi) bi.onclick = async () => { const n = await comCarregando(bi, () => atualizarIndices(true)); toast(n ? `${n} valor(es) novos do Banco Central.` : 'Índices já estão em dia.'); rerender(); };
}

function formInvest(i, rerender, cofrinho = false) {
  const ehCofre = cofrinho || !!i?.cofrinho;
  const auto = cofrinho || !!i?.indexador;
  const classe = i?.classe || 'renda_fixa';
  const subs = (k, sel) => SUBTIPOS[k].map((s) => `<option ${s === sel ? 'selected' : ''}>${esc(s)}</option>`).join('');
  const ix = i?.indexador || 'CDI';
  modal(i ? `Editar ${ehCofre ? 'cofrinho' : 'investimento'}` : (ehCofre ? 'Novo cofrinho / caixinha' : 'Novo investimento'), `
    <form class="form">
      <label>Nome <input name="nome" required maxlength="100" value="${esc(i?.nome || '')}" placeholder="${ehCofre ? 'Ex.: Caixinha Reserva Mercado Pago' : 'Ex.: CDB Banco XP 110% CDI'}"></label>
      <div class="linha2"><label>Classe <select name="classe">${Object.entries(CLASSES).map(([k, [ic, n]]) => `<option value="${k}" ${k === classe ? 'selected' : ''}>${ic} ${n}</option>`).join('')}</select></label>
        <label>Tipo <select name="subtipo">${subs(classe, i?.subtipo || (ehCofre ? 'Cofrinho/Caixinha' : ''))}</select></label></div>
      <div class="linha2"><label>Instituição <input name="inst" maxlength="60" list="lista-inst" value="${esc(i?.instituicao || '')}" placeholder="Mercado Pago, Nubank, PicPay, Inter…"></label>
        <label>Moeda <select name="moeda"><option value="BRL">R$ Real</option><option value="USD" ${i?.moeda === 'USD' ? 'selected' : ''}>US$ Dólar</option></select></label></div>
      <datalist id="lista-inst">${INSTITUICOES.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <fieldset class="regra-auto" data-pic-campos ${ehPic(i) ? '' : 'hidden'}>
        <p class="dica">🎟️ Capitalização (PIC): cada débito do extrato da conta abaixo com o texto indicado vira aporte no PIC (transferência, não despesa).</p>
        <div class="linha2"><label>Conta que paga <select name="picConta"><option value="">—</option>${opcoesContas(i?.conta_id)}</select></label>
          <label>Nº do título <input name="picTitulo" maxlength="30" value="${esc(i?.pic_titulo || '')}" placeholder="Ex.: 00108815"></label></div>
        <div class="linha2"><label>Valor da parcela <input name="picParcela" inputmode="decimal" value="${i?.pic_parcela ? String(Number(i.pic_parcela)).replace('.', ',') : ''}" placeholder="96,90"></label>
          <label>Total de parcelas <input name="picTotal" inputmode="numeric" value="${i?.pic_total || ''}" placeholder="60"></label></div>
        <div class="linha2"><label>1ª parcela <input type="date" name="picInicio" value="${i?.pic_inicio || ''}"></label>
          <label>Texto no extrato <input name="picPadrao" maxlength="30" value="${esc(i?.pic_padrao || 'CAP PIC')}"></label></div>
        ${i ? '' : `<div class="linha2"><label>Parcelas já pagas <input name="picPagas" inputmode="numeric" placeholder="Ex.: 28"></label>
          <label>Saldo do título hoje <small>(opcional)</small><input name="picSaldo" inputmode="decimal"></label></div>
        <p class="dica">As parcelas já pagas entram como aportes mensais a partir da 1ª parcela.</p>`}
      </fieldset>
      <label class="check"><input type="checkbox" name="terceiro" ${i?.terceiro ? 'checked' : ''}> 🤝 Dinheiro de outra pessoa (não entra no meu patrimônio)</label>
      <label data-de-quem ${i?.terceiro ? '' : 'hidden'}>De quem <input name="terceiroDe" maxlength="60" value="${esc(i?.terceiro_de || '')}" placeholder="Ex.: Maria (mãe)"></label>
      <label class="check"><input type="checkbox" name="auto" ${auto ? 'checked' : ''}> 🤖 Calcular o rendimento sozinho pela regra da instituição</label>
      <fieldset class="regra-auto" data-regra ${auto ? '' : 'hidden'}>
        <div class="linha2"><label>Rende pelo <select name="indexador">${Object.entries(NOMES_INDEXADOR).map(([k, n]) => `<option value="${k}" ${k === ix ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label><span data-rot-pct>${ix === 'PRE' ? 'Taxa (% ao ano)' : ix === 'IPCA' ? 'IPCA + (% ao ano)' : '% do índice'}</span><input name="percentual" inputmode="decimal" value="${i?.percentual != null ? String(Number(i.percentual)).replace('.', ',') : '100'}"></label></div>
        <div class="linha2"><label class="check"><input type="checkbox" name="uteis" ${i?.dias_uteis === false ? '' : 'checked'}> Rende só em dias úteis (sem feriados nacionais)</label>
          <label>Saldo que a instituição mostra <select name="base"><option value="bruto">Bruto (antes do IR)</option><option value="liquido" ${i?.saldo_base === 'liquido' ? 'selected' : ''}>Líquido (já sem IR/IOF)</option></select></label></div>
        <div class="linha2"><label class="check"><input type="checkbox" name="ir" ${i?.cobra_ir === false ? '' : 'checked'}> Cobra IR regressivo (22,5% → 15%)</label>
          <label class="check"><input type="checkbox" name="iof" ${i?.cobra_iof === false ? '' : 'checked'}> Cobra IOF nos 30 primeiros dias</label></div>
        <label>Meta <small>(opcional)</small><input name="meta" inputmode="decimal" value="${i?.meta ? String(i.meta).replace('.', ',') : ''}" placeholder="Ex.: 10.000,00"></label>
        <div class="linha2"><label>O % vale até <small>(opcional, R$)</small><input name="limite" inputmode="decimal" value="${i?.limite_valor ? String(Number(i.limite_valor)).replace('.', ',') : ''}" placeholder="Ex.: 10.000 (Mercado Pago)"></label>
          <label>Acima do limite rende <small>(% do índice)</small><input name="pctAcima" inputmode="decimal" value="${i?.pct_acima != null ? String(Number(i.pct_acima)).replace('.', ',') : '100'}"></label></div>
        <label>Taxa diferente em outras épocas <small>(opcional — uma linha por época: “até DD/MM/AAAA %”)</small>
          <textarea name="periodos" rows="2" placeholder="até 31/12/2024 100">${esc(textoPeriodos(i?.periodos))}</textarea></label>
        <p class="dica" data-periodos-prev>Depois da última data vale o % acima. Ex.: “até 31/12/2024 100” = rendia 100% até essa data.</p>
        <p class="dica">Cada aporte rende a partir do dia útil seguinte e tem a própria faixa de IR/IOF. CDI, Selic e IPCA vêm do Banco Central.</p>
      </fieldset>
      ${i ? '' : `<div class="linha2"><label><span data-rot-apl>${auto ? 'Primeiro aporte' : 'Valor aplicado'}</span><input name="aplicado" inputmode="decimal" required></label>
        <label data-so-auto ${auto ? '' : 'hidden'}>Data do aporte <input type="date" name="dataApl" value="${hoje()}"></label>
        <label data-so-manual ${auto ? 'hidden' : ''}>Valor atual <input name="atual" inputmode="decimal" placeholder="igual ao aplicado"></label></div>
        <label data-so-auto ${auto ? '' : 'hidden'}>Saldo de hoje na instituição <small>(opcional — já confere o cálculo)</small><input name="saldoHoje" inputmode="decimal"></label>`}
      ${i && !auto ? `<div class="linha2"><label>Valor aplicado <input name="aplicado" inputmode="decimal" required value="${String(i.valor_aplicado).replace('.', ',')}"></label>
        <label>Valor atual <input name="atual" inputmode="decimal" value="${String(i.valor_atual).replace('.', ',')}"></label></div>` : ''}
      <div class="linha2"><label>Rentabilidade <small>(texto)</small><input name="rent" maxlength="40" value="${esc(i?.rentabilidade || '')}" placeholder="110% CDI, IPCA+6%…"></label>
        <label>Vencimento <small>(opcional)</small><input type="date" name="venc" value="${i?.vencimento || ''}"></label></div>
      <label>Liquidez <input name="liq" maxlength="40" value="${esc(i?.liquidez || (ehCofre ? 'Diária' : ''))}" placeholder="Diária, D+30, no vencimento…"></label>
      ${i ? `<label class="check"><input type="checkbox" name="ativo" ${i.ativo ? 'checked' : ''}> Ativo (desmarque quando resgatar tudo)</label>` : ''}
      <div class="acoes">${i ? '<button type="button" class="btn btn-perigo" data-excluir>Excluir</button>' : ''}<span class="espaco"></span><button class="btn btn-primario">Salvar</button></div>
    </form>`, (el, fechar) => {
    const f = el.querySelector('form');
    const picOn = () => { const p = f.subtipo.value === SUBTIPO_PIC; el.querySelector('[data-pic-campos]').hidden = !p;
      el.querySelectorAll('[data-rot-apl]').forEach((x) => x.closest('.linha2').hidden = p && !i); if (f.aplicado && !i) f.aplicado.required = !p; f.auto.closest('label').hidden = p; if (p) { f.auto.checked = false; alternar(); } };
    f.classe.onchange = () => { f.subtipo.innerHTML = subs(f.classe.value); picOn(); };
    f.subtipo.onchange = picOn;
    const alternar = () => {
      const a = f.auto.checked;
      el.querySelector('[data-regra]').hidden = !a;
      el.querySelectorAll('[data-so-auto]').forEach((x) => x.hidden = !a);
      el.querySelectorAll('[data-so-manual]').forEach((x) => x.hidden = a);
      const ra = el.querySelector('[data-rot-apl]'); if (ra) ra.textContent = a ? 'Primeiro aporte' : 'Valor aplicado';
    };
    f.auto.onchange = alternar;
    if (ehPic(i)) picOn();
    f.terceiro.onchange = () => { el.querySelector('[data-de-quem]').hidden = !f.terceiro.checked; if (f.terceiro.checked) f.terceiroDe.focus(); };
    f.indexador.onchange = () => { const v = f.indexador.value; el.querySelector('[data-rot-pct]').textContent = v === 'PRE' ? 'Taxa (% ao ano)' : v === 'IPCA' ? 'IPCA + (% ao ano)' : '% do índice'; if (v === 'PRE' || v === 'IPCA') { if (f.percentual.value === '100') f.percentual.value = ''; } else if (!f.percentual.value) f.percentual.value = '100'; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const a = f.auto.checked;
      const pctV = numero(f.percentual.value), meta = f.meta.value.trim() ? numero(f.meta.value) : null;
      if (a && !(Number.isFinite(pctV) && pctV >= 0 && pctV <= 1000)) return toast('Informe o % (ex.: 100 para 100% do CDI).', 'erro');
      const limV = f.limite.value.trim() ? numero(f.limite.value) : null, pAcima = f.pctAcima.value.trim() ? numero(f.pctAcima.value) : 100;
      if (limV != null && !(limV > 0)) return toast('Limite inválido.', 'erro');
      if (!(Number.isFinite(pAcima) && pAcima >= 0 && pAcima <= 1000)) return toast('% acima do limite inválido.', 'erro');
      const per = lerPeriodos(f.periodos.value);
      if (per.erros.length) return toast(`Não entendi: ${per.erros[0]} (use “até 31/12/2024 100”).`, 'erro');
      const dados = { nome: f.nome.value.trim(), classe: f.classe.value, subtipo: f.subtipo.value, instituicao: f.inst.value.trim(), moeda: f.moeda.value,
        rentabilidade: f.rent.value.trim() || (a ? descreverRegra({ indexador: f.indexador.value, percentual: pctV, dias_uteis: true }).split(' · ')[0] : ''),
        vencimento: f.venc.value || null, liquidez: f.liq.value.trim(), ativo: i ? f.ativo.checked : true, cofrinho: ehCofre,
        indexador: a ? f.indexador.value : null, percentual: a ? pctV : null, dias_uteis: f.uteis.checked, cobra_ir: f.ir.checked, cobra_iof: f.iof.checked,
        saldo_base: f.base.value, meta: Number.isFinite(meta) && meta > 0 ? meta : null,
        limite_valor: a && limV ? limV : null, pct_acima: a ? pAcima : null, periodos: a && per.itens.length ? per.itens : null,
        terceiro: f.terceiro.checked, terceiro_de: f.terceiro.checked ? (f.terceiroDe.value.trim() || null) : null };
      if (dados.terceiro && !dados.terceiro_de) return toast('Informe de quem é o dinheiro.', 'erro');
      const pic = dados.subtipo === SUBTIPO_PIC; let picHist = null;
      if (pic) {
        const parc = numero(f.picParcela.value), tot = parseInt(f.picTotal.value, 10);
        if (!(parc > 0) || !(tot > 0) || !f.picInicio.value || !f.picConta.value) return toast('PIC: informe conta, parcela, total de parcelas e data da 1ª.', 'erro');
        Object.assign(dados, { conta_id: f.picConta.value, pic_titulo: f.picTitulo.value.trim() || null, pic_parcela: parc, pic_total: tot, pic_inicio: f.picInicio.value,
          pic_padrao: f.picPadrao.value.trim() || 'CAP PIC', indexador: null, percentual: null, cofrinho: false, rentabilidade: dados.rentabilidade || 'Capitalização' });
        if (!i) {
          const n = f.picPagas.value.trim() ? parseInt(f.picPagas.value, 10) : 0, sal = f.picSaldo.value.trim() ? numero(f.picSaldo.value) : null;
          if (!(n >= 0 && n <= tot) || (sal != null && !(sal >= 0))) return toast('PIC: parcelas pagas ou saldo inválidos.', 'erro');
          const pago = arred(n * parc);
          picHist = { n, parc, sal };
          Object.assign(dados, { valor_aplicado: pago, valor_atual: sal ?? pago, atualizado_em: hoje() });
        }
      } else Object.assign(dados, { conta_id: null, pic_titulo: null, pic_parcela: null, pic_total: null, pic_inicio: null, pic_padrao: null });
      // mudou de dono (meu ↔ terceiros): mostra os meses já gravados do histórico que mudam e só grava com confirmação
      let ajuste = [];
      if (i && !!i.terceiro !== dados.terceiro) {
        ajuste = ajusteTerceiro(i, dados.terceiro);
        if (ajuste.length) {
          const tab = `<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Mês</th><th class="num">Investido antes</th><th class="num">depois</th><th class="num">Patrimônio antes</th><th class="num">depois</th></tr></thead><tbody>${ajuste.map((x) => `<tr><td>${esc(x.mes)}</td><td class="num">${brl(x.antesInv)}</td><td class="num">${brl(x.depoisInv)}</td><td class="num">${brl(x.antesTotal)}</td><td class="num"><b>${brl(x.depoisTotal)}</b></td></tr>`).join('')}</tbody></table></div>`;
          const r = await confirmar('Ajustar o histórico do patrimônio?', `${dados.terceiro ? `“${esc(i.nome)}” vai sair do seu patrimônio.` : `“${esc(i.nome)}” vai voltar para o seu patrimônio.`} Estes meses já gravados mudam (o mês atual se ajusta sozinho):${tab}`,
            [{ valor: 'nao', rotulo: 'Só daqui pra frente' }, { valor: 'sim', rotulo: 'Ajustar os meses', classe: 'btn-primario' }]);
          if (!r) return;
          if (r !== 'sim') ajuste = [];
        }
      }
      let apl = null, atu = null, saldoHoje = null;
      if (f.aplicado && !picHist) {
        apl = numero(f.aplicado.value);
        atu = !a && f.atual?.value.trim() ? numero(f.atual.value) : apl;
        saldoHoje = a && f.saldoHoje?.value.trim() ? numero(f.saldoHoje.value) : null;
        if (!Number.isFinite(apl) || apl < 0 || !Number.isFinite(atu) || (saldoHoje != null && !(saldoHoje >= 0))) return toast('Valores inválidos.', 'erro');
        if (a && f.dataApl.value > hoje()) return toast('A data do aporte não pode ser no futuro.', 'erro');
        if (!a || !i) Object.assign(dados, { valor_aplicado: apl, valor_atual: saldoHoje ?? atu, atualizado_em: saldoHoje != null ? hoje() : (a ? f.dataApl.value : hoje()) });
      }
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        if (i) {
          await db.atualizar('investimentos', i.id, dados);
          if (!a && atu != null && Number(i.valor_atual) !== atu) await db.inserir('investimentos_historico', [{ investimento_id: i.id, data: hoje(), valor_atual: atu, aporte: 0 }]);
          if (ajuste.length) await gravarAjusteTerceiro(ajuste);
        } else {
          const [n] = await db.inserir('investimentos', [dados]);
          if (picHist) {
            const hist = Array.from({ length: picHist.n }, (_, k) => ({ investimento_id: n.id, data: somarMeses(dados.pic_inicio, k), valor_atual: 0, aporte: picHist.parc, tipo: 'aporte' }));
            if (picHist.sal != null) hist.push({ investimento_id: n.id, data: hoje(), valor_atual: picHist.sal, aporte: 0, tipo: 'saldo' });
            if (hist.length) await db.inserir('investimentos_historico', hist);
          } else {
          const dt = a ? f.dataApl.value : hoje();
          const hist = [{ investimento_id: n.id, data: dt, valor_atual: apl, aporte: apl, tipo: 'aporte' }];
          if (saldoHoje != null) hist.push({ investimento_id: n.id, data: hoje(), valor_atual: saldoHoje, aporte: 0, tipo: 'saldo' });
          if (!a) hist[0].valor_atual = atu;
          await db.inserir('investimentos_historico', hist);
          }
        }
        await recarregarExtras();
        if (a) await atualizarIndices(true).catch((er) => toast(`Índices do Banco Central: ${er.message}`, 'erro'));
        await registrarPatrimonio();
      });
      toast(ehCofre ? 'Cofrinho salvo.' : 'Investimento salvo.'); fechar(); rerender();
    };
    const bx = el.querySelector('[data-excluir]');
    if (bx) bx.onclick = async () => {
      if (!(await confirmar('Excluir investimento', `Excluir “${esc(i.nome)}” e o histórico? (Para resgate, prefira desmarcar “Ativo”.)`, [{ valor: 'sim', rotulo: 'Excluir', classe: 'btn-perigo' }]))) return;
      await comCarregando(bx, async () => { await db.excluir('investimentos', i.id); await recarregar(); });
      toast('Excluído.'); fechar(); rerender();
    };
  });
}

function formAtualizarInv(i, rerender) {
  modal(`Atualizar valor — ${i.nome}`, `
    <form class="form"><p class="dica">Valor anterior: <b>${moedaFmt(i.valor_atual, i.moeda)}</b> em ${fmtData(i.atualizado_em)}. Copie o valor bruto que aparece na corretora/banco hoje.</p>
      <div class="linha2"><label>Valor atual (${i.moeda === 'USD' ? 'US$' : 'R$'}) <input name="v" inputmode="decimal" required></label><label>Data <input type="date" name="d" value="${hoje()}"></label></div>
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario">Salvar</button></div></form>`, (el, fechar) => {
    const f = el.querySelector('form');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = numero(f.v.value);
      if (!Number.isFinite(v) || v < 0) return toast('Valor inválido.', 'erro');
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        await db.atualizar('investimentos', i.id, { valor_atual: v, atualizado_em: f.d.value });
        await db.inserir('investimentos_historico', [{ investimento_id: i.id, data: f.d.value, valor_atual: v, aporte: 0, tipo: 'saldo' }]);
        await recarregar();
      });
      const g = v - Number(i.valor_atual);
      toast(`Atualizado: ${g >= 0 ? '+' : ''}${moedaFmt(g, i.moeda)} desde a última vez.`); fechar(); rerender();
    };
  });
}

/** Cofrinho automático: informar o saldo real → a diferença vira rendimento real; % sugerido só com confirmação */
function formSaldoReal(i, rerender) {
  const base = i.saldo_base === 'liquido' ? 'líquido' : 'bruto';
  modal(`Saldo real — ${i.nome}`, `
    <form class="form"><p class="dica">Copie o saldo <b>${base}</b> que aparece no app da instituição. A diferença para o estimado vira rendimento real, distribuído pelos dias úteis desde a última conferência, e o cálculo continua a partir do saldo real.</p>
      <div class="linha2"><label>Saldo real (${i.moeda === 'USD' ? 'US$' : 'R$'}) <input name="v" inputmode="decimal" required></label><label>Data <input type="date" name="d" value="${hoje()}" max="${hoje()}"></label></div>
      <div class="resumo-linha r2" data-prev></div><p class="dica" data-aviso-saldo></p>
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario">Salvar</button></div></form>`, (el, fechar) => {
    const f = el.querySelector('form');
    const prev = () => {
      const est = valorInvEm(i, f.d.value || hoje()), v = numero(f.v.value), apl = calcularInv(i, f.d.value || hoje()).principal;
      const aviso = !Number.isFinite(v) ? '' : v < apl - 0.01 ? `⚠️ Menor que o total aportado até essa data (${brl(apl)}). Falta lançar algum resgate?`
        : est > 0 && Math.abs(v - est) / est > 0.05 ? `⚠️ Diferença grande (${((v - est) / est * 100).toFixed(1).replace('.', ',')}%). Confira se todos os aportes e resgates estão lançados com a data certa (botão ± → “Lançar vários de uma vez”).` : '';
      el.querySelector('[data-prev]').innerHTML = `<div><small>Estimado pelo app em ${fmtData(f.d.value || hoje())}</small><b>${moedaFmt(est, i.moeda)}</b></div>
        <div><small>Diferença</small><b class="${Number.isFinite(v) ? (v - est >= 0 ? 'pos' : 'neg') : ''}" data-dif>${Number.isFinite(v) ? `${v - est >= 0 ? '+' : ''}${moedaFmt(v - est, i.moeda)}` : '—'}</b></div>`;
      el.querySelector('[data-aviso-saldo]').innerHTML = aviso;
    };
    f.v.oninput = prev; f.d.onchange = prev; prev();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = numero(f.v.value), d = f.d.value || hoje();
      if (!Number.isFinite(v) || v < 0) return toast('Valor inválido.', 'erro');
      if (d > hoje()) return toast('A data não pode ser no futuro.', 'erro');
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        await db.inserir('investimentos_historico', [{ investimento_id: i.id, data: d, valor_atual: v, aporte: 0, tipo: 'saldo' }]);
        const ultima = ultimaConferencia(i);
        if (!ultima || d >= ultima.data) await db.atualizar('investimentos', i.id, { valor_atual: v, atualizado_em: d });
        await recarregar();
      });
      fechar();
      const inv = S.investimentos.find((x) => x.id === i.id);
      const c = calcularInv(inv).conferencias.filter((x) => x.data === d).pop();
      toast(c?.suspeita ? `⚠️ ${TEXTO_SUSPEITA[c.suspeita]}` : c ? `Conferido: diferença de ${c.diferenca >= 0 ? '+' : ''}${moedaFmt(c.diferenca, i.moeda)} virou rendimento real.` : 'Saldo real gravado.', c?.suspeita ? 'erro' : 'ok');
      rerender();
      if (c?.pctSugerido != null) await sugerirPercentual(inv, c, rerender);
    };
  });
}

async function sugerirPercentual(inv, c, rerender) {
  const nome = inv.indexador === 'PRE' ? '% ao ano' : `% do ${NOMES_INDEXADOR[inv.indexador]}`;
  const atual = num2(inv.percentual), novo = num2(c.pctSugerido);
  const r = await confirmar('Ajustar a regra?', `Entre as conferências (${c.diasUteis} dias úteis), o rendimento real equivale a <b>${novo}${nome}</b>; o cadastro está com <b>${atual}${nome}</b>.<br>Quer ajustar para os próximos cálculos? (O que já passou continua pelo saldo real.)`,
    [{ valor: 'manter', rotulo: `Manter ${atual}%`, classe: '' }, { valor: 'ajustar', rotulo: `Ajustar para ${novo}%`, classe: 'btn-primario' }]);
  if (r !== 'ajustar') return;
  await db.atualizar('investimentos', inv.id, { percentual: c.pctSugerido, rentabilidade: descreverRegra({ ...inv, percentual: c.pctSugerido }).split(' · ')[0] });
  await recarregar();
  toast(`Regra ajustada para ${novo}${nome}.`); rerender();
}

/** Tela "Ver cálculo": gráficos (aporte × rendimento, evolução e projeção), mês a mês e dia a dia */
let abaCalc = 'grafico', projAnos = 2, projAporte = null;
function verCalculo(i, rerender) {
  const r = calcularInv(i);
  const meses = resumoMensal(r, i.saldo_base === 'liquido');
  const totApor = meses.reduce((s, m) => s + m.aportes, 0), totResg = meses.reduce((s, m) => s + m.resgates, 0);
  const ult12 = meses.slice(-12), rend12 = ult12.reduce((s, m) => s + m.rendimento, 0);
  const ini12 = ult12.length ? ult12[0].mes : '9999';
  const rend12Liq = r.dias.filter((d) => d.data.slice(0, 7) >= ini12).reduce((s, d) => s + (d.rendLiq || 0), 0);
  const liqV = i.saldo_base === 'liquido', rendTot = liqV ? meses.reduce((t, m) => t + m.rendimento, 0) : r.rendTotal, saldoV = liqV ? r.liquido : r.bruto;
  const mediaMes = meses.length ? rendTot / meses.length : 0;
  const aporteMedio = (() => { const u = meses.slice(-12); return u.length ? Math.round(u.reduce((s, m) => s + m.aportes - m.resgates, 0) / u.length) : 0; })();
  if (projAporte == null) projAporte = Math.max(0, aporteMedio);
  let tudo = false;
  const rotM = (ref) => { const { y, m } = partes(ref + '-01'); return `${MESES_CURTOS[m - 1]}/${String(y).slice(2)}`; };
  const linhasDia = () => {
    const ds = r.dias.filter((d) => d.util || d.mov || d.real != null).reverse();
    return (tudo ? ds : ds.slice(0, 45)).map((d) => {
      const dif = d.rendReal != null ? d.rendReal - d.rendDia : null;
      return `<tr class="${d.real != null ? 'linha-conferida' : ''}"><td>${fmtData(d.data)}${d.mov ? `<br><small class="${d.mov > 0 ? 'pos' : 'neg'}">${d.mov > 0 ? 'aporte +' : 'resgate −'}${brl(Math.abs(d.mov))}</small>` : ''}${d.real != null ? '<br><small class="pill">saldo real</small>' : ''}</td>
        <td class="num">${brl(d.saldo)}</td><td class="num">${d.util || i.dias_uteis === false ? textoIndice(i, d) : '<small>sem rendimento</small>'}</td>
        <td class="num">${brl(d.rendDia)}</td><td class="num">${d.rendReal != null ? brl(d.rendReal) : '<small>—</small>'}</td><td class="num">${d.rendDia || d.rendReal ? brl(d.rendLiq) : '<small>—</small>'}</td>
        <td class="num ${dif == null ? '' : dif >= 0 ? 'pos' : 'neg'}">${dif == null ? '<small>—</small>' : `${dif >= 0 ? '+' : ''}${brl(dif)}`}</td></tr>`;
    }).join('');
  };
  const graficos = () => {
    const taxa = taxaAnual(i, mapasIndices());
    const p = projetar({ saldo: r.bruto, aplicado: r.principal, taxa, meses: projAnos * 12, aporteMensal: projAporte, cobraIR: i.cobra_ir !== false, inicio: hoje().slice(0, 7), meta: i.meta ? Number(i.meta) : null });
    const hist = meses.slice(-36), proj = p.meses;
    const rot = [...hist.map((m) => rotM(m.mes)), ...proj.map((m) => rotM(m.mes))], corte = hist.length - 1;
    const saldoS = [...hist.map((m) => m.saldo), ...proj.map((m) => m.saldo)], aplS = [...hist.map((m) => m.aplicado), ...proj.map((m) => m.aplicado)];
    return `
      <div class="resumo-linha"><div><small>Você colocou</small><b>${brl(totApor - totResg)}</b><span class="dica">${brl(totApor)} em aportes${totResg ? ` − ${brl(totResg)} resgatados` : ''}</span></div>
        <div><small>Rendeu (subiu)${liqV ? ' · líquido' : ''}</small><b class="${cl(rendTot)}">${sinalBrl(rendTot)}</b><span class="dica">${r.principal ? ((saldoV / Math.max(1, totApor - totResg) - 1) * 100).toFixed(2).replace('.', ',') + '% sobre o que entrou' : ''}</span></div>
        <div><small>Últimos 12 meses</small><b class="${cl(rend12)}">${sinalBrl(rend12)}</b><span class="dica">${i.cobra_ir !== false ? `líquido ≈ ${brl(rend12Liq)} · ` : ''}média ${brl(mediaMes)}/mês</span></div>
        <div><small>Este mês · hoje${i.saldo_base === 'liquido' ? ' (líquido)' : ''}</small><b class="${cl(r.rendMes)}">${sinalBrl(r.rendMes)}</b><span class="dica">${sinalBrl(r.rendHoje)} hoje</span></div></div>
      <h3>Aportes × rendimento por mês</h3>
      ${hist.length ? barras(hist.map((m) => rotM(m.mes)), [{ nome: 'Aportes', cor: '#6366f1', valores: hist.map((m) => m.aportes - m.resgates) }, { nome: 'Rendimento', cor: '#10b981', valores: hist.map((m) => m.rendimento) }], { altura: 200, maxRotulos: 9 }) : '<p class="dica">Sem meses ainda.</p>'}
      <h3>Evolução e projeção</h3>
      <div class="linha2 proj-campos"><label>Projetar por <select data-proj-anos>${[1, 2, 3, 5, 10].map((a) => `<option value="${a}" ${a === projAnos ? 'selected' : ''}>${a} ano${a > 1 ? 's' : ''}</option>`).join('')}</select></label>
        <label>Aporte por mês <small>(começa pela média dos últimos 12)</small><input data-proj-aporte inputmode="decimal" value="${String(projAporte).replace('.', ',')}"></label></div>
      ${linhas(rot, [{ nome: 'Saldo (aporte + rendimento)', cor: '#10b981', valores: saldoS, area: true }, { nome: 'Só o que você colocou', cor: '#6366f1', valores: aplS }], { corte })}
      <p class="dica">${taxa == null ? '⚠️ Sem índice do Banco Central ainda — a projeção considera 0%.' : `Projeção com a regra de hoje (≈ ${(taxa * 100).toFixed(2).replace('.', ',')}% ao ano)${projAporte ? ` e ${brl(projAporte)} por mês` : ''}; os índices mudam, então é uma estimativa.`}</p>
      <div class="resumo-linha"><div><small>Em ${projAnos} ano${projAnos > 1 ? 's' : ''} (bruto)</small><b>${brl(p.saldo)}</b></div><div><small>Colocado até lá</small><b>${brl(p.aplicado)}</b></div>
        <div><small>Rendimento até lá</small><b class="${cl(p.rendimento)}">${sinalBrl(p.rendimento)}</b></div><div><small>Líquido (IR ${(p.aliquota * 100).toString().replace('.', ',')}%)</small><b>${brl(p.liquido)}</b></div></div>
      ${i.meta ? `<p class="dica">🎯 Meta ${brl(i.meta)}: ${p.metaEm ? (p.metaEm <= hoje().slice(0, 7) ? 'já atingida.' : `atingida em <b>${nomeMes(Number(p.metaEm.slice(5)))} de ${p.metaEm.slice(0, 4)}</b> nesse ritmo.`) : `não chega em ${projAnos} ano(s) nesse ritmo.`}</p>` : ''}`;
  };
  const porMes = () => `${i.saldo_base === 'liquido' ? '<p class="dica">Mês a mês em valores líquidos (já sem IR), como no extrato da instituição. O imposto está em “🧾 Como o imposto foi calculado”, acima.</p>' : ''}<div class="tabela-rolagem"><table class="tabela tabela-calculo"><thead><tr><th>Mês</th><th class="num">Aportes</th><th class="num">Resgates</th><th class="num">Rendimento</th><th class="num">Rend. %</th><th class="num">Colocado</th><th class="num">Saldo no fim</th></tr></thead><tbody>
    ${meses.slice().reverse().map((m) => `<tr><td>${rotM(m.mes)}${m.conferido ? ' <small class="pill">real</small>' : ''}</td><td class="num">${m.aportes ? brl(m.aportes) : '—'}</td><td class="num">${m.resgates ? brl(m.resgates) : '—'}</td>
      <td class="num ${cl(m.rendimento)}">${sinalBrl(m.rendimento)}</td><td class="num">${m.pct != null ? (m.pct * 100).toFixed(2).replace('.', ',') + '%' : '—'}</td><td class="num">${brl(m.aplicado)}</td><td class="num"><b>${brl(m.saldo)}</b></td></tr>`).join('')}
    </tbody><tfoot><tr><td><b>Total</b></td><td class="num"><b>${brl(totApor)}</b></td><td class="num"><b>${brl(totResg)}</b></td><td class="num ${cl(rendTot)}"><b>${sinalBrl(rendTot)}</b></td><td></td><td></td><td class="num"><b>${brl(saldoV)}</b></td></tr></tfoot></table></div>`;
  const diaADia = () => `${r.conferencias.length ? `<h3>Conferências (saldo real)</h3><div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Data</th><th class="num">Estimado</th><th class="num">Real</th><th class="num">Diferença</th><th class="num">Rendeu est. → real</th><th></th></tr></thead><tbody>
      ${r.conferencias.slice().reverse().map((c, k) => `<tr><td>${fmtData(c.data)}<br><small>${c.diasUteis} dia(s) úteis</small></td><td class="num">${brl(c.estimado)}</td><td class="num"><b>${brl(c.real)}</b>${c.suspeita ? ' ⚠️' : ''}</td>
        <td class="num ${c.diferenca >= 0 ? 'pos' : 'neg'}">${c.diferenca >= 0 ? '+' : ''}${brl(c.diferenca)}</td><td class="num">${brl(c.rendEstimado)} → ${brl(c.rendReal)}</td>
        <td>${c.pctSugerido != null && k === 0 ? `<button class="btn btn-peq" data-sugerir>≈ ${num2(c.pctSugerido)}%: ajustar?</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="dica">Ainda sem saldo real informado. Use 🔄 para conferir com o app da instituição.</p>'}
    <h3>Dia a dia</h3>
    <div class="tabela-rolagem"><table class="tabela tabela-calculo"><thead><tr><th>Data</th><th class="num">Saldo</th><th class="num">Índice do dia</th><th class="num">Rendeu (estimado)</th><th class="num">Rendeu (real)</th><th class="num" title="Sem IR/IOF, pela faixa de cada aporte">Líquido</th><th class="num">Diferença</th></tr></thead><tbody data-linhas>${linhasDia()}</tbody></table></div>
    ${r.dias.filter((d) => d.util || d.mov).length > 45 ? '<button class="btn-link" data-tudo>mostrar todos os dias</button>' : ''}`;
  modal(`Ver cálculo — ${i.nome}`, `
    <p class="dica">${esc(descreverRegra(i))} · ${i.cobra_ir === false ? 'sem IR' : 'IR regressivo'} · ${i.cobra_iof === false ? 'sem IOF' : 'IOF nos 30 primeiros dias'} · saldo ${i.saldo_base === 'liquido' ? 'líquido' : 'bruto'} na instituição.</p>
    <div class="resumo-linha"><div><small>Aplicado</small><b>${brl(r.principal)}</b></div><div><small>Saldo bruto</small><b>${brl(r.bruto)}</b></div>
      <div><small>${i.saldo_base === 'liquido' ? 'Imposto já descontado' : 'IOF + IR se resgatar hoje'}</small><b class="neg">${brl(r.iof + r.ir)}</b>${r.aliqIR ? `<span class="dica">IR médio ${pctTxt(r.aliqIR)} sobre ${brl(r.ganho - r.iof)} de rendimento</span>` : ''}</div><div><small>Líquido</small><b>${brl(r.liquido)}</b></div></div>
    ${r.impostosLotes.length && (i.cobra_ir !== false || i.cobra_iof !== false) ? `<details class="como-ir"><summary>🧾 Como o imposto foi calculado</summary>
      <p class="dica">O IR é cobrado só sobre o rendimento, e a alíquota depende de quanto tempo cada aporte está guardado: até 180 dias 22,5% · 181 a 360 dias 20% · 361 a 720 dias 17,5% · mais de 720 dias 15%. IOF só nos 30 primeiros dias. ${i.saldo_base === 'liquido' ? 'Como a instituição mostra o saldo líquido, o app já desconta esse valor do saldo e do rendimento do dia.' : 'O saldo mostrado é bruto; o imposto só sai no resgate.'}</p>
      <div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Aporte de</th><th class="num">Ainda guardado</th><th class="num">Rendeu</th><th class="num">Dias</th><th class="num">IR</th><th class="num">Imposto</th><th class="num">Líquido</th></tr></thead><tbody>
      ${r.impostosLotes.map((l) => `<tr><td>${fmtData(l.data)}</td><td class="num">${brl(l.principal)}</td><td class="num pos">${brl(l.ganho)}</td><td class="num">${l.dias}</td><td class="num">${pctTxt(l.aliqIR)}${l.aliqIOF ? `<br><small>+ IOF ${pctTxt(l.aliqIOF)}</small>` : ''}</td><td class="num neg">${brl(l.ir + l.iof)}</td><td class="num"><b>${brl(l.valor - l.ir - l.iof)}</b></td></tr>`).join('')}
      </tbody><tfoot><tr><td><b>Total</b></td><td class="num"><b>${brl(r.principal)}</b></td><td class="num pos"><b>${brl(r.ganho)}</b></td><td></td><td></td><td class="num neg"><b>${brl(r.ir + r.iof)}</b></td><td class="num"><b>${brl(r.liquido)}</b></td></tr></tfoot></table></div></details>` : ''}
    ${r.conferencias.some((c) => c.suspeita) ? `<div class="aviso" data-suspeita>⚠️ ${esc(TEXTO_SUSPEITA[r.conferencias.filter((c) => c.suspeita).pop().suspeita])} (conferência de ${fmtData(r.conferencias.filter((c) => c.suspeita).pop().data)})</div>` : ''}
    ${r.usouEstimado ? '<p class="dica">⚠️ Dias marcados “estimado” usam o último índice publicado pelo Banco Central; são corrigidos quando ele publicar ou quando você informar o saldo real.</p>' : ''}
    <div class="abas" role="tablist">${[['grafico', '📈 Gráficos e projeção'], ['mes', '📅 Mês a mês'], ['dia', '🗓️ Dia a dia']].map(([v, t]) => `<button class="aba ${abaCalc === v ? 'ativa' : ''}" data-calc-aba="${v}">${t}</button>`).join('')}</div>
    <div data-calc></div>`, (el, fechar) => {
    const desenhar = () => {
      const c = el.querySelector('[data-calc]');
      c.innerHTML = abaCalc === 'grafico' ? graficos() : abaCalc === 'mes' ? porMes() : diaADia();
      el.querySelectorAll('[data-calc-aba]').forEach((b) => b.classList.toggle('ativa', b.dataset.calcAba === abaCalc));
      const sa = c.querySelector('[data-proj-anos]'); if (sa) sa.onchange = () => { projAnos = Number(sa.value); desenhar(); };
      const ap = c.querySelector('[data-proj-aporte]'); if (ap) ap.onchange = () => { const v = numero(ap.value); projAporte = Number.isFinite(v) && v >= 0 ? v : 0; desenhar(); };
      const bt = c.querySelector('[data-tudo]');
      if (bt) bt.onclick = () => { tudo = true; c.querySelector('[data-linhas]').innerHTML = linhasDia(); bt.remove(); };
      const bs = c.querySelector('[data-sugerir]');
      if (bs) bs.onclick = () => { fechar(); sugerirPercentual(i, r.conferencias[r.conferencias.length - 1], rerender); };
    };
    el.querySelectorAll('[data-calc-aba]').forEach((b) => b.onclick = () => { abaCalc = b.dataset.calcAba; desenhar(); });
    desenhar();
  });
}

// ---------- v1.6.10.2: PIC (capitalização) — parcelas, saldo, desconto e evolução ----------
/** Lançamentos "CAP PIC" ainda gravados como despesa (antes → depois), para ligar ao PIC só com confirmação */
const picPendentes = (i) => S.lancs.filter((l) => !l.investimento_id && picDoLancamento(l, [i])).sort((a, b) => a.data_pagamento.localeCompare(b.data_pagamento));
async function ligarPic(i, lista) {
  for (const l of lista) { const n = comoAportePic(l, i); await db.atualizar('lancamentos', l.id, { tipo: n.tipo, investimento_id: i.id, conta_destino_id: null, categoria_id: null }); }
  const novos = aportesFaltantes(i, S.invHist, lista.map((l) => comoAportePic(l, i)));
  if (novos.length) {
    await db.inserir('investimentos_historico', novos);
    await db.atualizar('investimentos', i.id, { valor_aplicado: arred(Number(i.valor_aplicado) + novos.reduce((t, h) => t + h.aporte, 0)) });
  }
  return novos.length;
}
function verPic(i, rerender) {
  const p = resumoPic(i, S.invHist), pend = picPendentes(i), ligados = S.lancs.filter((l) => l.investimento_id === i.id).length;
  const conta = S.contas.find((c) => c.id === i.conta_id);
  const pctDif = p.pago ? p.diferenca / p.pago : 0;
  const rot = p.meses.map((m) => rotMes(m.mes));
  modal(`🎟️ ${i.nome}`, `
    <div class="pic-tela">
      <p class="dica">${esc([i.instituicao, i.pic_titulo ? `título ${i.pic_titulo}` : '', conta ? `débito na ${conta.nome} (“${i.pic_padrao || 'CAP PIC'}”)` : '', i.vencimento ? `vencimento do título ${fmtData(i.vencimento)}` : ''].filter(Boolean).join(' · '))}</p>
      <div class="pic-contador"><div><b data-pic-cont>${p.pagas}/${p.total}</b><small>parcelas pagas · ${pct(p.pctPago)}</small></div>${barra(p.pagas, p.total)}</div>
      <div class="resumo-linha">
        <div><small>Total pago</small><b>${brl(p.pago)}</b><span class="dica">${p.pagas} × ${brl(p.parcela)}</span></div>
        <div><small>Falta pagar</small><b>${brl(p.faltaValor)}</b><span class="dica">${p.faltam} parcela(s)</span></div>
        <div><small>Última parcela</small><b>${p.termino ? fmtData(p.termino) : '—'}</b><span class="dica">${p.proxima ? `próxima ${fmtData(p.proxima)}` : 'quitado'}</span></div>
        <div><small>Contrato</small><b>${brl(p.totalContrato)}</b><span class="dica">${p.total} × ${brl(p.parcela)}</span></div></div>
      <div class="resumo-linha">
        <div><small>Saldo do título</small><b>${brl(p.saldo)}</b><span class="dica">em ${fmtData(p.saldoData)} <button class="btn-link" data-pic-saldo>🔄 saldo real</button></span></div>
        <div><small>Diferença pago × saldo</small><b class="${cl(p.diferenca)}" data-pic-dif>${sinalBrl(p.diferenca)}</b><span class="dica">${p.diferenca < 0 ? `desconto de ${pctTxt(-pctDif)} (carregamento do título)` : 'saldo acima do pago'}</span></div></div>
      ${p.atrasadas ? `<p class="aviso">⚠️ Pela data da 1ª parcela, ${p.esperadas} já deveriam estar pagas — faltam ${p.atrasadas} no app. Importe o extrato da ${esc(conta?.nome || 'conta')} ou lance pelo botão ±.</p>` : ''}
      ${pend.length ? `<section class="cartao-bloco" data-pic-pend><h3>🔗 ${pend.length} débito(s) “${esc(i.pic_padrao || 'CAP PIC')}” ainda contados como despesa</h3>
        <p class="dica">Confira antes/depois. Ao confirmar, viram transferência para o PIC (saem das despesas; o saldo da conta não muda). A parcela do mês que já estiver no PIC não é contada de novo.</p>
        <div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Data</th><th>Descrição</th><th class="num">Valor</th><th>Antes</th><th>Depois</th></tr></thead><tbody>
        ${pend.map((l) => `<tr><td>${fmtData(l.data_pagamento)}</td><td>${esc(l.descricao)}</td><td class="num">${brl(l.valor)}</td><td>${l.tipo === 'saida' ? `Despesa · ${esc(nomeCategoria(l.categoria_id) || 'sem categoria')}` : 'Transferência sem destino'}</td><td>↔️ Transferência → 🎟️ ${esc(i.nome)}</td></tr>`).join('')}
        </tbody></table></div><div class="acoes"><span class="espaco"></span><button class="btn btn-primario" data-pic-ligar>Transformar em aporte no PIC</button></div></section>` : ''}
      <p class="dica">${ligados} débito(s) do extrato ligado(s) a este PIC. Os próximos “${esc(i.pic_padrao || 'CAP PIC')}” importados já entram como aporte, sem duplicar.</p>
      <h3>📈 Evolução mês a mês</h3>
      ${p.meses.length > 1 ? linhas(rot, [{ nome: 'Pago acumulado', cor: '#6366f1', valores: p.meses.map((m) => m.pagoAcum), area: true }, { nome: 'Saldo do título (real)', cor: '#10b981', valores: p.meses.map((m) => m.saldo) }]) : ''}
      <div class="tabela-rolagem"><table class="tabela" data-pic-meses><thead><tr><th>Mês</th><th class="num">Parcela</th><th class="num">Nº</th><th class="num">Pago acumulado</th><th class="num">Saldo real</th><th class="num">Diferença</th></tr></thead><tbody>
      ${p.meses.slice().reverse().map((m) => `<tr><td>${rotMes(m.mes)} ${m.mes.slice(0, 4)}</td><td class="num">${m.qtd ? brl(m.parcela) : '—'}</td><td class="num">${m.qtd ? `${m.num}/${p.total}` : ''}</td><td class="num">${brl(m.pagoAcum)}</td><td class="num">${m.saldo != null ? brl(m.saldo) : '—'}</td><td class="num ${m.saldo != null ? cl(m.saldo - m.pagoAcum) : ''}">${m.saldo != null ? sinalBrl(m.saldo - m.pagoAcum) : ''}</td></tr>`).join('')}
      </tbody></table></div>
    </div>`, (el, fechar) => {
    el.querySelector('[data-pic-saldo]').onclick = () => { fechar(); formAtualizarInv(i, rerender); };
    const bl = el.querySelector('[data-pic-ligar]');
    if (bl) bl.onclick = async () => {
      const novos = aportesFaltantes(i, S.invHist, pend.map((l) => comoAportePic(l, i)));
      if (!(await confirmar('Transformar em aporte no PIC?', `${pend.length} lançamento(s) deixam de ser despesa e viram transferência para “${esc(i.nome)}”. ${novos.length ? `${novos.length} parcela(s) nova(s) entram no PIC (${novos.map((h) => fmtData(h.data)).join(', ')}).` : 'As parcelas desses meses já estão no PIC: nenhuma parcela nova.'}`, [{ valor: 'sim', rotulo: 'Confirmar', classe: 'btn-primario' }]))) return;
      await comCarregando(bl, async () => { await ligarPic(i, pend); await recarregarLancamentos(); await recarregar(); });
      toast(`${pend.length} débito(s) ligado(s) ao PIC.`); fechar(); rerender(); verPic(S.investimentos.find((x) => x.id === i.id), rerender);
    };
  });
}

// ---------- v1.6.9.2: aportes, resgates e saldos lançados — editar ou excluir ----------
const movsDe = (i) => S.invHist.filter((h) => h.investimento_id === i.id && (h.tipo === 'aporte' || h.tipo === 'resgate' || h.tipo === 'saldo' || Number(h.aporte)))
  .sort((a, b) => b.data.localeCompare(a.data) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
const tipoMov = (h) => (h.tipo === 'saldo' ? 'saldo' : h.tipo === 'resgate' || (!h.tipo && Number(h.aporte) < 0) ? 'resgate' : 'aporte');
const ROT_MOV = { aporte: '➕ Aporte', resgate: '➖ Resgate', saldo: '✅ Saldo real' };
/** Lançamento na conta criado junto com o aporte/resgate (mesma data, valor e descrição) */
function lancLigado(i, h) {
  const t = tipoMov(h); if (t === 'saldo') return null;
  const v = Math.abs(Number(h.aporte)), desc = `${t === 'aporte' ? 'Aporte' : 'Resgate'}: ${i.nome}`;
  return S.lancs.find((l) => l.origem === 'investimento' && l.descricao === desc && l.data_movimento === h.data && Math.abs(Number(l.valor) - emReais(v, i.moeda)) < 0.01) || null;
}
function movsLancadosHTML(i) {
  const ms = movsDe(i);
  if (!ms.length) return '';
  return `<details class="movs-lancados" data-movs><summary>📜 Lançados (${ms.length}) — editar ou excluir</summary>
    <div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Data</th><th>Tipo</th><th class="num">Valor</th><th></th></tr></thead><tbody>
    ${ms.map((h) => { const t = tipoMov(h), v = t === 'saldo' ? Number(h.valor_atual) : Math.abs(Number(h.aporte));
      return `<tr data-mov="${h.id}"><td>${fmtData(h.data)}</td><td>${ROT_MOV[t]}</td><td class="num ${t === 'aporte' ? 'pos' : t === 'resgate' ? 'neg' : ''}">${t === 'resgate' ? '−' : ''}${moedaFmt(v, i.moeda)}</td>
        <td class="num acoes-linha"><button type="button" class="btn btn-peq" data-mov-editar="${h.id}" title="Editar">✎</button><button type="button" class="btn btn-peq" data-mov-excluir="${h.id}" title="Excluir">🗑</button></td></tr>`; }).join('')}
    </tbody></table></div><p class="dica">Ao editar ou excluir, o app refaz o cálculo do rendimento desde o começo.</p></details>`;
}
/** Acerta aplicado (e atual, nos manuais) do investimento quando um aporte/resgate muda */
async function acertarTotais(i, delta) {
  if (!delta) return;
  const patch = { valor_aplicado: arred(Math.max(0, Number(i.valor_aplicado || 0) + delta)) };
  if (!automatico(i)) patch.valor_atual = arred(Math.max(0, Number(i.valor_atual || 0) + delta));
  await db.atualizar('investimentos', i.id, patch);
}
/** Saldo manual: o valor atual volta a ser o último saldo que sobrou no histórico */
async function acertarSaldoManual(i) {
  if (automatico(i)) return;
  const resto = S.invHist.filter((h) => h.investimento_id === i.id).sort((a, b) => a.data.localeCompare(b.data)).pop();
  if (resto) await db.atualizar('investimentos', i.id, { valor_atual: Number(resto.valor_atual), atualizado_em: resto.data });
}
function ligarMovsLancados(el, i, fechar, rerender) {
  const achar = (id) => S.invHist.find((h) => h.id === id);
  el.querySelectorAll('[data-mov-editar]').forEach((b) => b.onclick = () => { const h = achar(b.dataset.movEditar); if (!h) return; fechar(); formEditarMov(i, h, rerender); });
  el.querySelectorAll('[data-mov-excluir]').forEach((b) => b.onclick = async () => {
    const h = achar(b.dataset.movExcluir); if (!h) return;
    const t = tipoMov(h), v = t === 'saldo' ? Number(h.valor_atual) : Math.abs(Number(h.aporte)), lig = lancLigado(i, h);
    const txt = `Excluir ${ROT_MOV[t].slice(2).toLowerCase()} de <b>${moedaFmt(v, i.moeda)}</b> em <b>${fmtData(h.data)}</b>?${lig ? '<br>Há também um lançamento na conta com esse valor e data.' : ''}`;
    const r = await confirmar('Excluir lançamento do investimento', txt, lig
      ? [{ valor: 'so', rotulo: 'Excluir só aqui', classe: '' }, { valor: 'ambos', rotulo: 'Excluir aqui e na conta', classe: 'btn-perigo' }]
      : [{ valor: 'so', rotulo: 'Excluir', classe: 'btn-perigo' }]);
    if (!r) return;
    await db.excluir('investimentos_historico', h.id);
    if (t !== 'saldo') await acertarTotais(i, -Number(h.aporte)); 
    if (r === 'ambos' && lig) { await db.excluir('lancamentos', lig.id); await recarregarLancamentos(); }
    await recarregar();
    if (t === 'saldo') await acertarSaldoManual(S.investimentos.find((x) => x.id === i.id) || i);
    if (t === 'saldo' && !automatico(i)) await recarregar();
    toast('Excluído. O rendimento foi recalculado.'); fechar(); rerender();
  });
}
function formEditarMov(i, h, rerender) {
  const t = tipoMov(h), v = t === 'saldo' ? Number(h.valor_atual) : Math.abs(Number(h.aporte)), lig = lancLigado(i, h);
  modal(`Editar lançamento — ${i.nome}`, `
    <form class="form">
      ${t === 'saldo' ? '<p class="dica">Saldo real informado no 🔄.</p>' : `<div class="seg seg2"><label><input type="radio" name="op" value="1" ${t === 'aporte' ? 'checked' : ''}><span>➕ Aporte</span></label><label><input type="radio" name="op" value="-1" ${t === 'resgate' ? 'checked' : ''}><span>➖ Resgate</span></label></div>`}
      <div class="linha2"><label>${t === 'saldo' ? 'Saldo' : 'Valor'} (${i.moeda === 'USD' ? 'US$' : 'R$'}) <input name="v" inputmode="decimal" required value="${String(v).replace('.', ',')}"></label>
        <label>Data <input type="date" name="d" value="${h.data}" max="${hoje()}"></label></div>
      ${lig ? '<label class="check"><input type="checkbox" name="lig" checked> Ajustar também o lançamento na conta (mesmo valor e data)</label>' : ''}
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario">Salvar</button></div></form>`, (el, fechar) => {
    const f = el.querySelector('form');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const nv = numero(f.v.value), d = f.d.value;
      if (!(Number.isFinite(nv) && (t === 'saldo' ? nv >= 0 : nv > 0))) return toast('Informe o valor.', 'erro');
      if (!d || d > hoje()) return toast('Data inválida.', 'erro');
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        if (t === 'saldo') {
          await db.atualizar('investimentos_historico', h.id, { data: d, valor_atual: nv });
        } else {
          const s = Number(f.querySelector('[name=op]:checked').value), novo = arred(s * nv);
          await db.atualizar('investimentos_historico', h.id, { data: d, aporte: novo, tipo: s > 0 ? 'aporte' : 'resgate' });
          await acertarTotais(i, novo - Number(h.aporte));
          if (lig && f.lig?.checked) {
            await db.atualizar('lancamentos', lig.id, { valor: emReais(nv, i.moeda), data_movimento: d, data_pagamento: d, tipo: s > 0 ? 'saida' : 'entrada',
              situacao: s > 0 ? 'pago' : 'recebido', descricao: `${s > 0 ? 'Aporte' : 'Resgate'}: ${i.nome}`, ...((s > 0) !== (t === 'aporte') ? { categoria_id: null } : {}) });
            await recarregarLancamentos();
          }
        }
        await recarregar();
        if (t === 'saldo') { await acertarSaldoManual(S.investimentos.find((x) => x.id === i.id) || i); if (!automatico(i)) await recarregar(); }
      });
      toast('Lançamento corrigido. O rendimento foi recalculado.'); fechar(); rerender();
    };
  });
}

function formAporte(i, rerender) {
  modal(`Aporte ou resgate — ${i.nome}`, `
    <form class="form">
      <div class="seg seg2"><label><input type="radio" name="op" value="1" checked><span>➕ Aporte</span></label><label><input type="radio" name="op" value="-1"><span>➖ Resgate</span></label></div>
      <div class="linha2"><label>Valor (${i.moeda === 'USD' ? 'US$' : 'R$'}) <input name="v" inputmode="decimal" required></label><label>Data <input type="date" name="d" value="${hoje()}"></label></div>
      ${automatico(i) ? '<p class="dica">Este aporte rende a partir do dia útil seguinte, com a própria faixa de IR/IOF.</p>' : ''}
      ${!automatico(i) ? '' : `<details class="colar-varios" data-varios><summary>📋 Lançar vários de uma vez (aportes antigos)</summary>
        <p class="dica">Uma linha por depósito: data e valor. Para resgate, use “-” ou a palavra resgate. Ex.:<br><code>15/01/2025 300,00</code><br><code>20/02/2025 1.200,50</code><br><code>10/03/2025 resgate 150</code></p>
        <textarea name="varios" rows="6" placeholder="15/01/2025 300,00"></textarea><p class="dica" data-varios-prev></p></details>`}
      ${movsLancadosHTML(i)}
      ${i.terceiro ? `<p class="dica">🤝 Dinheiro de ${esc(i.terceiro_de || 'outra pessoa')}: não é despesa nem receita sua, por isso “Registrar também na conta” vem desmarcado.</p>` : ''}
      <label class="check" data-lancar-l><input type="checkbox" name="lancar" ${i.terceiro ? '' : 'checked'}> Registrar também na conta (aporte = despesa em Metas/Investimentos; resgate = receita)</label>
      <div class="linha2" data-bl ${i.terceiro ? 'hidden' : ''}><label>Conta <select name="conta">${opcoesContas(S.contas[0]?.id)}</select></label>
        <label data-cat-a>Categoria <select name="cat">${opcoesCatDesp(catPadrao(/invest/i))}</select></label></div>
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario">Salvar</button></div></form>`, (el, fechar) => {
    const f = el.querySelector('form');
    ligarMovsLancados(el, i, fechar, rerender);
    const op = () => Number(f.querySelector('[name=op]:checked').value);
    f.lancar.onchange = () => { el.querySelector('[data-bl]').hidden = !f.lancar.checked; };
    f.querySelectorAll('[name=op]').forEach((r) => r.onchange = () => { el.querySelector('[data-cat-a]').hidden = op() < 0; });
    const det = el.querySelector('[data-varios]') || { open: false };
    const prevVarios = () => {
      const { itens, erros } = lerAportesColados(f.varios.value);
      const ap = itens.filter((x) => x.sinal > 0), rs = itens.filter((x) => x.sinal < 0);
      el.querySelector('[data-varios-prev]').innerHTML = itens.length || erros.length ? `✅ ${ap.length} aporte(s) = ${brl(ap.reduce((t, x) => t + x.valor, 0))}${rs.length ? ` · ${rs.length} resgate(s) = ${brl(rs.reduce((t, x) => t + x.valor, 0))}` : ''}${erros.length ? `<br>⚠️ ${erros.length} linha(s) não entendida(s): ${esc(erros.slice(0, 3).join(' | '))}` : ''}` : '';
      const usando = det.open && f.varios.value.trim();
      f.v.required = !usando; f.v.closest('.linha2').hidden = !!usando; el.querySelector('[data-lancar-l]').hidden = !!usando; el.querySelector('.seg').hidden = !!usando;
      if (usando) el.querySelector('[data-bl]').hidden = true; else el.querySelector('[data-bl]').hidden = !f.lancar.checked;
    };
    if (f.varios) { f.varios.oninput = prevVarios; det.ontoggle = prevVarios; }
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (det.open && f.varios?.value.trim()) {
        const { itens, erros } = lerAportesColados(f.varios.value);
        if (!itens.length) return toast('Nenhuma linha com data e valor.', 'erro');
        if (itens.some((x) => x.data > hoje())) return toast('Há data no futuro.', 'erro');
        if (erros.length && !(await confirmar('Linhas não entendidas', `${erros.length} linha(s) serão ignoradas:<br>${esc(erros.slice(0, 5).join(' | '))}`, [{ valor: 'sim', rotulo: 'Continuar', classe: 'btn-primario' }]))) return;
        await comCarregando(f.querySelector('.btn-primario'), async () => {
          await db.inserir('investimentos_historico', itens.map((x) => ({ investimento_id: i.id, data: x.data, valor_atual: 0, aporte: x.sinal * x.valor, tipo: x.sinal > 0 ? 'aporte' : 'resgate' })));
          const liq = itens.reduce((t, x) => t + x.sinal * x.valor, 0);
          await db.atualizar('investimentos', i.id, { valor_aplicado: arred(Math.max(0, Number(i.valor_aplicado) + liq)) });
          if (automatico(i)) await atualizarIndices(true).catch(() => {});
          await recarregar();
        });
        toast(`${itens.length} movimento(s) lançado(s) com as datas de cada um.`); fechar(); rerender();
        return;
      }
      const v = numero(f.v.value);
      if (!(v > 0)) return toast('Informe o valor.', 'erro');
      const s = op();
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        const auto = automatico(i);
        const base = auto ? valorInvEm(i, f.d.value) : Number(i.valor_atual), baseApl = auto ? calcularInv(i, f.d.value).principal : Number(i.valor_aplicado);
        const novoAtual = arred(Math.max(0, base + s * v)), novoApl = arred(Math.max(0, baseApl + s * v));
        await db.atualizar('investimentos', i.id, auto ? { valor_aplicado: novoApl } : { valor_atual: novoAtual, valor_aplicado: novoApl, atualizado_em: f.d.value });
        await db.inserir('investimentos_historico', [{ investimento_id: i.id, data: f.d.value, valor_atual: novoAtual, aporte: s * v, tipo: s > 0 ? 'aporte' : 'resgate' }]);
        if (f.lancar.checked) {
          const brlV = emReais(v, i.moeda);
          const catRec = S.categorias.find((c) => c.tipo === 'receita' && /rend|invest|passiva/i.test(c.nome))?.id || null;
          await db.inserir('lancamentos', [{ tipo: s > 0 ? 'saida' : 'entrada', valor: brlV, conta_id: f.conta.value, categoria_id: s > 0 ? (f.cat.value || null) : catRec,
            data_movimento: f.d.value, data_pagamento: f.d.value, descricao: `${s > 0 ? 'Aporte' : 'Resgate'}: ${i.nome}`, metodo: 'Transferência',
            situacao: s > 0 ? 'pago' : 'recebido', origem: 'investimento' }]);
          await recarregarLancamentos();
        }
        if (auto) await atualizarIndices(true).catch(() => {});
        await recarregar();
      });
      toast(s > 0 ? 'Aporte registrado.' : 'Resgate registrado.'); fechar(); rerender();
    };
  });
}

// =====================================================================
// Dívidas e empréstimos
// =====================================================================
function dividas(el, rerender) {
  const ativas = S.dividas.filter((d) => d.ativo);
  const devo = ativas.filter((d) => d.direcao === 'devo'), meDevem = ativas.filter((d) => d.direcao === 'me_devem');
  const parcelasMes = devo.reduce((s, d) => s + Number(d.parcela_valor || 0), 0);
  const card = (d) => {
    const pagos = S.dividasPag.filter((p) => p.divida_id === d.id);
    const quitado = Number(d.valor_original) ? 1 - Number(d.saldo) / Number(d.valor_original) : 0;
    const sim = d.parcela_valor ? mesesParaQuitar(d.saldo, d.taxa_mensal, d.parcela_valor) : null;
    return `<section class="cartao-bloco divida">
      <div class="cab-lista"><div><h2>${d.direcao === 'devo' ? '🔻' : '🔺'} ${esc(d.nome)}</h2><small>${esc(TIPOS_DIVIDA[d.tipo] || d.tipo)}${d.pessoa ? ' · ' + esc(d.pessoa) : ''}${d.taxa_mensal ? ` · juros ${String(d.taxa_mensal).replace('.', ',')}% a.m.` : ''}${d.dia_vencimento ? ` · vence dia ${d.dia_vencimento}` : ''}</small></div>
        <button class="btn-icone" data-editar="${d.id}" aria-label="Editar">✎</button></div>
      <div class="cc-numeros"><div><small>${d.direcao === 'devo' ? 'Saldo devedor' : 'Falta receber'}</small><b class="${d.direcao === 'devo' ? 'neg' : 'pos'}">${brl(d.saldo)}</b></div>
        <div><small>Original</small><b>${brl(d.valor_original)}</b></div>
        <div><small>Parcelas</small><b>${d.parcelas_total ? `${d.parcelas_pagas}/${d.parcelas_total}` : pagos.length || '—'}</b></div></div>
      ${barra(quitado, 1, 'barra-meta')}<small>${pct(quitado)} ${d.direcao === 'devo' ? 'quitado' : 'recebido'}${sim ? ` · no ritmo de ${brl(d.parcela_valor)}/mês: quita em ${sim.meses} mês(es), ${brl(sim.jurosTotal)} de juros` : d.parcela_valor && d.taxa_mensal ? ' · ⚠️ a parcela não cobre os juros' : ''}</small>
      <div class="acoes mt"><button class="btn btn-primario btn-peq" data-pagar="${d.id}">${d.direcao === 'devo' ? '💸 Registrar pagamento' : '💰 Registrar recebimento'}</button>
        ${pagos.length ? `<details><summary class="dica">Histórico (${pagos.length})</summary>${pagos.slice().reverse().map((p) => `<small>${fmtData(p.data)} · ${brl(p.valor)}${Number(p.juros) ? ` (juros ${brl(p.juros)})` : ''}</small><br>`).join('')}</details>` : ''}</div>
    </section>`;
  };
  el.innerHTML = `
    <div class="cab-lista"><p class="dica">Empréstimos, financiamentos, parcelamentos e dinheiro emprestado para alguém. O saldo entra no patrimônio e as parcelas na projeção.</p>
      <button class="btn btn-primario" data-novo>+ Dívida / empréstimo</button></div>
    <div class="resumo-linha"><div><small>Eu devo</small><b class="neg">${brl(devo.reduce((s, d) => s + Number(d.saldo), 0))}</b></div><div><small>Me devem</small><b class="pos">${brl(meDevem.reduce((s, d) => s + Number(d.saldo), 0))}</b></div>
      <div><small>Parcelas/mês</small><b>${brl(parcelasMes)}</b></div><div><small>Ativas</small><b>${ativas.length}</b></div></div>
    ${devo.length ? `<h3>Eu devo</h3><div class="metas-grade">${devo.map(card).join('')}</div>` : ''}
    ${meDevem.length ? `<h3>Me devem</h3><div class="metas-grade">${meDevem.map(card).join('')}</div>` : ''}
    ${!ativas.length ? '<p class="dica">Nenhuma dívida ou empréstimo em aberto. 🎉</p>' : ''}
    ${S.dividas.some((d) => !d.ativo) ? `<details class="mt"><summary class="dica">Quitadas (${S.dividas.filter((d) => !d.ativo).length})</summary>${S.dividas.filter((d) => !d.ativo).map((d) => `<p>✅ ${esc(d.nome)} — ${brl(d.valor_original)} <button class="btn-link" data-editar="${d.id}">editar</button></p>`).join('')}</details>` : ''}`;
  el.querySelector('[data-novo]').onclick = () => formDivida(null, rerender);
  el.querySelectorAll('[data-editar]').forEach((b) => b.onclick = () => formDivida(S.dividas.find((d) => d.id === b.dataset.editar), rerender));
  el.querySelectorAll('[data-pagar]').forEach((b) => b.onclick = () => formPagarDivida(S.dividas.find((d) => d.id === b.dataset.pagar), rerender));
}

function formDivida(d, rerender) {
  modal(d ? 'Editar dívida / empréstimo' : 'Nova dívida / empréstimo', `
    <form class="form">
      <div class="seg seg2"><label><input type="radio" name="direcao" value="devo" ${d?.direcao !== 'me_devem' ? 'checked' : ''}><span>🔻 Eu devo</span></label><label><input type="radio" name="direcao" value="me_devem" ${d?.direcao === 'me_devem' ? 'checked' : ''}><span>🔺 Me devem</span></label></div>
      <label>Descrição <input name="nome" required maxlength="100" value="${esc(d?.nome || '')}" placeholder="Ex.: Empréstimo consignado, Financiamento do carro"></label>
      <div class="linha2"><label>Tipo <select name="tipo">${Object.entries(TIPOS_DIVIDA).map(([k, v]) => `<option value="${k}" ${k === d?.tipo ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Banco ou pessoa <input name="pessoa" maxlength="60" value="${esc(d?.pessoa || '')}"></label></div>
      <div class="linha2"><label>Valor original <input name="original" inputmode="decimal" required value="${d ? String(d.valor_original).replace('.', ',') : ''}"></label>
        <label>Saldo em aberto hoje <input name="saldo" inputmode="decimal" value="${d ? String(d.saldo).replace('.', ',') : ''}" placeholder="igual ao original"></label></div>
      <div class="linha3"><label>Parcela <input name="parcela" inputmode="decimal" value="${d?.parcela_valor ? String(d.parcela_valor).replace('.', ',') : ''}"></label>
        <label>Nº parcelas <input type="number" name="ptotal" min="1" max="600" value="${d?.parcelas_total || ''}"></label>
        <label>Já pagas <input type="number" name="ppagas" min="0" max="600" value="${d?.parcelas_pagas || 0}"></label></div>
      <div class="linha2"><label>Juros ao mês (%) <input name="taxa" inputmode="decimal" value="${d?.taxa_mensal != null ? String(d.taxa_mensal).replace('.', ',') : ''}" placeholder="ex.: 1,99"></label>
        <label>Dia do vencimento <input type="number" name="dia" min="1" max="31" value="${d?.dia_vencimento || ''}"></label></div>
      <label>Observações <input name="obs" maxlength="300" value="${esc(d?.obs || '')}"></label>
      ${d ? `<label class="check"><input type="checkbox" name="ativo" ${d.ativo ? 'checked' : ''}> Em aberto (desmarque quando quitar)</label>` : ''}
      <div class="acoes">${d ? '<button type="button" class="btn btn-perigo" data-excluir>Excluir</button>' : ''}<span class="espaco"></span><button class="btn btn-primario">Salvar</button></div>
    </form>`, (el, fechar) => {
    const f = el.querySelector('form');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const orig = numero(f.original.value), saldo = f.saldo.value.trim() ? numero(f.saldo.value) : orig;
      if (!(orig > 0) || !Number.isFinite(saldo) || saldo < 0) return toast('Confira os valores.', 'erro');
      const taxa = f.taxa.value.trim() ? numero(f.taxa.value) : null, parc = f.parcela.value.trim() ? numero(f.parcela.value) : null;
      const dados = { nome: f.nome.value.trim(), direcao: f.querySelector('[name=direcao]:checked').value, tipo: f.tipo.value, pessoa: f.pessoa.value.trim(), valor_original: orig, saldo,
        parcela_valor: parc > 0 ? parc : null, parcelas_total: Number(f.ptotal.value) || null, parcelas_pagas: Number(f.ppagas.value) || 0,
        taxa_mensal: Number.isFinite(taxa) ? taxa : null, dia_vencimento: Number(f.dia.value) || null, obs: f.obs.value.trim(), ativo: d ? f.ativo.checked : true };
      await comCarregando(f.querySelector('.btn-primario'), async () => { d ? await db.atualizar('dividas', d.id, dados) : await db.inserir('dividas', [dados]); await recarregar(); });
      toast('Salvo.'); fechar(); rerender();
    };
    const bx = el.querySelector('[data-excluir]');
    if (bx) bx.onclick = async () => {
      if (!(await confirmar('Excluir', `Excluir “${esc(d.nome)}” e o histórico de pagamentos?`, [{ valor: 'sim', rotulo: 'Excluir', classe: 'btn-perigo' }]))) return;
      await comCarregando(bx, async () => { await db.excluir('dividas', d.id); await recarregar(); });
      toast('Excluído.'); fechar(); rerender();
    };
  });
}

function formPagarDivida(d, rerender) {
  const devo = d.direcao === 'devo';
  const jurosSug = d.taxa_mensal ? arred(Number(d.saldo) * Number(d.taxa_mensal) / 100) : 0;
  const catJuros = S.categorias.find((c) => c.tipo === 'despesa' && /juros/i.test(c.nome))?.id || '';
  modal(`${devo ? 'Pagamento' : 'Recebimento'} — ${d.nome}`, `
    <form class="form">
      <div class="linha2"><label>Valor ${devo ? 'pago' : 'recebido'} <input name="v" inputmode="decimal" required value="${d.parcela_valor ? String(d.parcela_valor).replace('.', ',') : ''}"></label><label>Data <input type="date" name="d" value="${hoje()}"></label></div>
      ${devo ? `<label>Desse valor, quanto foi juros <small>(sugestão: ${brl(jurosSug)})</small><input name="juros" inputmode="decimal" value="${String(jurosSug).replace('.', ',')}"></label>` : ''}
      <label class="check"><input type="checkbox" name="lancar" checked> Lançar na conta (${devo ? 'despesa' : 'receita'})</label>
      <div class="linha2" data-bl><label>Conta <select name="conta">${opcoesContas(S.contas[0]?.id)}</select></label>
        ${devo ? `<label>Categoria <select name="cat">${opcoesCatDesp(catJuros)}</select></label>` : ''}</div>
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario">Salvar</button></div></form>`, (el, fechar) => {
    const f = el.querySelector('form');
    f.lancar.onchange = () => { el.querySelector('[data-bl]').hidden = !f.lancar.checked; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = numero(f.v.value), j = devo ? (numero(f.juros.value || '0') || 0) : 0;
      if (!(v > 0) || j < 0 || j > v) return toast('Confira os valores.', 'erro');
      await comCarregando(f.querySelector('.btn-primario'), async () => {
        let lancId = null;
        if (f.lancar.checked) {
          const catRec = S.categorias.find((c) => c.tipo === 'receita' && /outr|divers|extra/i.test(c.nome))?.id || null;
          const [l] = await db.inserir('lancamentos', [{ tipo: devo ? 'saida' : 'entrada', valor: v, conta_id: f.conta.value, categoria_id: devo ? (f.cat.value || null) : catRec,
            data_movimento: f.d.value, data_pagamento: f.d.value, descricao: `${devo ? 'Pagamento' : 'Recebimento'}: ${d.nome}`, metodo: 'Boleto', situacao: devo ? 'pago' : 'recebido', origem: 'divida' }]);
          lancId = l.id; await recarregarLancamentos();
        }
        await db.inserir('dividas_pagamentos', [{ divida_id: d.id, data: f.d.value, valor: v, juros: j, lancamento_id: lancId }]);
        const saldo = arred(Math.max(0, Number(d.saldo) - (v - j)));
        await db.atualizar('dividas', d.id, { saldo, parcelas_pagas: (d.parcelas_pagas || 0) + 1, ativo: saldo > 0 });
        await recarregar();
      });
      toast(Number(d.saldo) - v <= 0 ? '✅ Quitado!' : 'Registrado.'); fechar(); rerender();
    };
  });
}

// =====================================================================
// Projeção de saldo
// =====================================================================
function projecao(el, rerender) {
  const saldoHoje = S.contas.filter(contaNoPatrimonio).reduce((s, c) => s + saldoContaBRL(c), 0);
  const fora = new Set(S.contas.filter((c) => c.fora_patrimonio).map((c) => c.id));
  const lancsProj = fora.size ? S.lancs.filter((l) => !fora.has(l.conta_id)) : S.lancs;
  const parcelasDividas = S.dividas.filter((d) => d.ativo && d.direcao === 'devo').reduce((s, d) => s + Number(d.parcela_valor || 0), 0);
  const p = projecaoSaldo({ saldoHoje, lancs: lancsProj, recorrentes: S.recorrentes, cartoes: S.cartoes, meses: horizonte, parcelasDividas });
  const pior = p.reduce((m, x) => (x.fim < m.fim ? x : m), p[0]);
  el.innerHTML = `
    <div class="cab-lista"><p class="dica">Parte do saldo de hoje nas contas (${brl(saldoHoje)}) e soma o que está pendente: receitas, contas a pagar, faturas de cartão (inclui parcelas futuras), recorrentes${parcelasDividas ? ' e parcelas de dívidas' : ''}.</p>
      <div class="seg-peq">${[3, 6, 12].map((n) => `<button class="${n === horizonte ? 'sel' : ''}" data-h="${n}">${n} meses</button>`).join('')}</div></div>
    ${pior.fim < 0 ? `<div class="aviso erro">🚨 Pela projeção, o saldo fica negativo em <b>${nomeMes(pior.ref)}</b> (${brl(pior.fim)}). Reveja gastos ou antecipe receitas.</div>` : `<div class="aviso ok">✅ O saldo projetado fica positivo nos próximos ${horizonte} meses. Menor saldo: ${brl(pior.fim)} em ${nomeMes(pior.ref)}.</div>`}
    <section class="cartao-bloco">${barras(p.map((x) => rotMes(x.ref)), [{ nome: 'Entradas', cor: 'var(--verde)', valores: p.map((x) => x.entradas) }, { nome: 'Saídas + faturas', cor: 'var(--vermelho)', valores: p.map((x) => x.saidas + x.faturas + x.dividas) }],
      { linha: { nome: 'Saldo no fim do mês', cor: 'var(--acento)', valores: p.map((x) => x.fim) } })}</section>
    <section class="cartao-bloco"><div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Mês</th><th class="num">Começa</th><th class="num">Entradas</th><th class="num">Contas</th><th class="num">Faturas</th>${parcelasDividas ? '<th class="num">Dívidas</th>' : ''}<th class="num">Termina</th></tr></thead>
      <tbody>${p.map((x) => `<tr><td>${nomeMes(x.ref)}</td><td class="num">${brl(x.inicio)}</td><td class="num pos">${brl(x.entradas)}</td><td class="num neg">${brl(x.saidas)}</td><td class="num neg">${brl(x.faturas)}</td>${parcelasDividas ? `<td class="num neg">${brl(x.dividas)}</td>` : ''}<td class="num"><b class="${x.fim >= 0 ? '' : 'neg'}">${brl(x.fim)}</b></td></tr>`).join('')}</tbody>
    </table></div><p class="dica">Dica: cadastre salário, aluguel e assinaturas como <b>recorrentes</b> para a projeção ficar mais precisa.</p></section>`;
  el.querySelectorAll('[data-h]').forEach((b) => b.onclick = () => { horizonte = Number(b.dataset.h); rerender(); });
}

void montar; void mesDe; void nomeCategoria;
