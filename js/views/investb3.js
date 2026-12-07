// Tela: Importar carteira B3 + extrato Rico (v1.7.6) — lê os Excel, monta tudo e mostra a
// conferência. Nada é gravado sem aprovação.
import { esc, brl, toast, confirmar, comCarregando } from '../ui.js';
import { fmtData, hoje, nomeMes } from '../calc.js';
import * as db from '../db.js';
import { S, recarregarCadastros, recarregarLancamentos, recarregarLotes, recarregarExtras } from '../state.js';
import { lerXlsx } from '../import/xlsx.js';
import * as B from '../b3.js';

const NOME_TIPO = { b3_movimentacao: 'B3 · Movimentação', b3_negociacao: 'B3 · Negociação', b3_posicao: 'B3 · Posição', rico_extrato: 'Rico · Extrato da conta' };
const NOME_CORR = Object.fromEntries(Object.entries(B.CONTAS_CORRETORA).map(([k, v]) => [k, v.nome]));
const NOME_OP = {
  compra: 'Compras', venda: 'Vendas', portabilidade: 'Portabilidade (transferência entre corretoras)', daytrade: 'Day trade (histórico)',
  'provento:rendimento': 'Rendimentos (FII)', 'provento:dividendo': 'Dividendos', 'provento:jcp': 'JCP', 'provento:restituicao': 'Restituição de capital',
  'evento:bonificacao': 'Bonificações', 'evento:fracao': 'Frações retiradas', 'evento:venda_fracao': 'Frações vendidas (leilão)', 'evento:grupamento': 'Grupamentos',
  'evento:atualizacao': 'Mudança de código', 'evento:resgate': 'Resgates', 'evento:amortizacao': 'Amortizações do Tesouro',
};
let est = { arquivos: [], mov: [], neg: [], posicoes: [], rico: [] };
let gravado = null; // resumo da última gravação (mostrado na tela)

export function render(el) {
  el.innerHTML = `
    <div class="topo-tela"><div><h1>📈 Carteira B3 + Rico</h1><p class="dica">Importar → arquivos Excel da Área do Investidor B3 e do extrato da Rico</p></div>
      <div class="topo-acoes"><a class="btn" href="#/importar">← Importar</a></div></div>
    <section class="cartao-bloco">
      <h2>1. Escolha os arquivos (pode escolher todos de uma vez)</h2>
      <p class="dica">B3: Extratos → Movimentação e Negociação (Baixar, Excel) e Minha carteira → Posição. Rico: Extrato da conta em Excel (até 3 meses por arquivo — escolha todos). Ficam guardados no Drive em Aplicativo_Financeiro_WEB/06_Investimentos_Rico_B3. <b>Nada é gravado antes da sua aprovação.</b></p>
      <label class="arquivo"><input type="file" multiple accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-b3-arq><span>📎 Selecionar arquivos Excel (.xlsx)</span></label>
      <div data-b3-lista>${listaHTML()}</div>
    </section>
    <div data-b3-conf>${conferenciaHTML()}</div>`;
  el.querySelector('[data-b3-arq]').addEventListener('change', async (ev) => {
    const files = [...ev.target.files];
    for (const f of files) {
      try {
        const abas = await lerXlsx(await f.arrayBuffer());
        const tipo = B.tipoDoArquivo(abas);
        const info = { nome: f.name, tipo, linhas: 0, periodo: '' };
        est.arquivos = est.arquivos.filter((a) => a.nome !== f.name);
        if (tipo === 'b3_movimentacao') { est.mov = B.lerMovimentacao(abas); info.linhas = est.mov.length; info.periodo = periodo(est.mov); }
        else if (tipo === 'b3_negociacao') { est.neg = B.lerNegociacao(abas); info.linhas = est.neg.length; info.periodo = periodo(est.neg); }
        else if (tipo === 'b3_posicao') { const p = B.lerPosicao(abas); p.arquivo = f.name; p.ano = +((f.name.match(/20\d\d/g) || []).pop() || 0); est.posicoes = est.posicoes.filter((x) => x.arquivo !== f.name).concat(p); info.linhas = p.ativos.length + p.tesouro.length; info.periodo = p.ano ? String(p.ano) : ''; }
        else if (tipo === 'rico_extrato') { const r = B.lerExtratoRico(abas); r.arquivo = f.name; est.rico = est.rico.filter((x) => x.arquivo !== f.name).concat(r); info.linhas = r.linhas.length; info.periodo = r.de ? `${fmtData(r.de)} a ${fmtData(r.ate)}` : ''; }
        est.arquivos.push(info);
      } catch (e) {
        est.arquivos.push({ nome: f.name, tipo: null, erro: e.message });
      }
    }
    ev.target.value = '';
    gravado = null;
    if (!el.isConnected || !location.hash.startsWith('#/b3')) return; // saiu da tela enquanto lia os arquivos
    render(el);
    toast(`${files.length} arquivo(s) lido(s)`);
  });
  el.querySelectorAll('[data-b3-limpar]').forEach((b) => b.addEventListener('click', () => { est = { arquivos: [], mov: [], neg: [], posicoes: [], rico: [] }; gravado = null; render(el); }));
  el.querySelector('[data-b3-gravar]')?.addEventListener('click', (ev) => aprovarEGravar(ev.currentTarget, el));
}

const periodo = (lst) => { const d = lst.map((x) => x.data).sort(); return d.length ? `${fmtData(d[0])} a ${fmtData(d[d.length - 1])}` : ''; };

function listaHTML() {
  if (!est.arquivos.length) return '';
  return `<div class="tabela-rolagem"><table class="tabela b3-arquivos"><thead><tr><th>Arquivo</th><th>Tipo</th><th>Período</th><th class="num">Linhas</th></tr></thead><tbody>
    ${[...est.arquivos].sort((a, b) => ((a.tipo || 'z') + a.nome < (b.tipo || 'z') + b.nome ? -1 : 1)).map((a) => `<tr><td class="b3-arq-nome">${esc(a.nome)}</td><td class="b3-arq-tipo">${a.tipo ? `✅ ${NOME_TIPO[a.tipo]}` : `⚠️ ${esc(a.erro || 'não reconhecido')}`}</td><td class="b3-arq-per">${esc(a.periodo || '')}</td><td class="num b3-arq-n">${a.linhas ? `${a.linhas}<small> linhas</small>` : ''}</td></tr>`).join('')}
  </tbody></table></div><div class="acoes"><span class="espaco"></span><button class="btn btn-peq" data-b3-limpar>Limpar e começar de novo</button></div>`;
}

const falta = () => [!est.mov.length && 'Movimentação (B3)', !est.neg.length && 'Negociação (B3)', !est.posicoes.length && 'Posição mais recente (B3)', !est.rico.length && 'Extratos da Rico'].filter(Boolean);
const selo = (ok, aceita) => (ok ? (aceita ? '<span class="pill pill-amarela">aceita</span>' : '<span class="pill pill-verde">✅ confere</span>') : '<span class="pill pill-vermelha">⚠️ diferença</span>');
const qtdTxt = (n) => (Number.isInteger(n) ? String(n) : n.toLocaleString('pt-BR', { maximumFractionDigits: 6 }));

/** Tudo montado a partir dos arquivos escolhidos (exportado para os testes) */
export function montar() {
  const carteira = B.montarCarteira({ mov: est.mov, neg: est.neg });
  const posicao = [...est.posicoes].sort((a, b) => b.ano - a.ano)[0] || null;
  const rico = est.rico.length ? B.juntarExtratosRico(est.rico) : null;
  return { carteira, posicao, rico, conf: B.conferir({ carteira, posicao, rico }), resumo: B.resumoGravacao({ carteira, rico }) };
}

function conferenciaHTML() {
  if (!est.mov.length && !est.neg.length) return '';
  const f = falta();
  const { carteira, posicao, rico, conf, resumo } = montar();
  const item = (id) => conf.find((c) => c.id === id);
  const tudoOk = conf.every((c) => c.ok) && !f.length;
  const prov = item('prov_ano').obtido;
  const ag = resumo.aguardandoReinvestimento;
  const pos = posicao?.totais;
  const linhaConf = (c) => {
    let det = '';
    if (c.id === 'qtd' && c.detalhe.length) det = `<p class="dica">${c.detalhe.map((d) => `${esc(d.ticker)}: posição ${qtdTxt(d.posicao)} × calculado ${qtdTxt(d.calculado)}`).join(' · ')}</p>`;
    if (c.id === 'rico_b3' && c.detalhe.length) det = `<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Data</th><th>Ativo</th><th class="num">B3</th><th class="num">Rico</th><th>Situação</th></tr></thead><tbody>${c.detalhe.map((d) => `<tr><td>${fmtData(d.data)}</td><td>${esc(d.ticker)}${d.corretora ? ` <small>(${esc(NOME_CORR[d.corretora] || d.corretora)})</small>` : ''}</td><td class="num">${brl(d.b3)}</td><td class="num">${brl(d.rico)}</td><td>${d.aceita ? `<span class="pill pill-amarela">aceita</span> <small>${esc(d.aceita)}</small>` : '<span class="pill pill-vermelha">verificar</span>'}</td></tr>`).join('')}</tbody></table></div>`;
    if (c.id === 'rico_cadeia' && c.detalhe.length) det = `<p class="dica">${c.detalhe.slice(0, 5).map((d) => `${fmtData(d.data)} ${esc(d.texto)}: esperado ${brl(d.esperado)}, extrato ${brl(d.extrato)}`).join('<br>')}</p>`;
    if (c.id === 'rico_buracos' && c.detalhe.length) det = `<p class="dica">Falta extrato de ${c.detalhe.map((d) => `${fmtData(d.de)} a ${fmtData(d.ate)}`).join(', ')}</p>`;
    if (c.id === 'desconhecido' && c.detalhe.length) det = `<p class="dica">${c.detalhe.slice(0, 8).map((d) => `${fmtData(d.data)} ${esc(d.subtipo)} ${esc(d.ticker)}`).join(' · ')}</p>`;
    if (c.id === 'tesouro') {
      const t = c.obtido;
      det = `<p class="dica">${t.resgates.map((r) => `Resgate ${esc(r.ticker)} em ${fmtData(r.data)}: B3 ${brl(r.b3)} · Rico bruto ${brl(r.ricoBruto)} − IR ${brl(-r.ir)} = <b>${brl(r.ricoLiquido)} líquido</b> (usado no app)`).join('<br>')}${t.resgates.length ? '<br>' : ''}Amortizações na Rico: bruto ${brl(t.amortizacao.rico)} − IR ${brl(-t.amortizacao.ir)} = <b>${brl(t.amortizacao.liquido)}</b> (B3 mostra ${brl(t.amortizacao.b3)} bruto)</p>`;
    }
    const valor = typeof c.obtido === 'string' ? esc(c.obtido) : '';
    return `<div class="b3-linha"><span>${selo(c.ok, c.detalhe.length && c.detalhe.every((d) => d.aceita))} ${esc(c.titulo)}</span><b>${valor}</b></div>${det}`;
  };
  const qtds = posicao ? [...posicao.ativos, ...posicao.tesouro] : [];
  return `
    ${f.length ? `<section class="cartao-bloco"><p class="aviso">Faltam arquivos para a conferência completa: <b>${f.map(esc).join(', ')}</b>.</p></section>` : ''}
    <div class="kpis kpis-3">
      ${ag ? `<div class="kpi kpi-saldo"><small>💤 Dinheiro aguardando reinvestimento</small><b>${brl(ag.valor)}</b><span>saldo parado na Rico em ${fmtData(ag.data)}${ag.projetado != null && Math.abs(ag.projetado - ag.valor) > 0.005 ? ` · ${brl(ag.projetado)} com o que já caiu depois` : ''} · última compra em ${fmtData(ag.ultimaCompra)}</span></div>` : ''}
      ${pos ? `<div class="kpi"><small>📊 Posição B3 ${posicao.ano || ''}</small><b>${brl(pos.acoes + pos.fiis + pos.tesouro)}</b><span>FIIs ${brl(pos.fiis)} · Ações ${brl(pos.acoes)} · Tesouro ${brl(pos.tesouro)}</span></div>` : ''}
      <div class="kpi kpi-rec"><small>💰 Proventos recebidos (B3)</small><b>${brl(Object.values(prov).reduce((s, v) => s + v, 0))}</b><span>${Object.entries(prov).map(([a, v]) => `${a}: ${brl(v)}`).join(' · ')}</span></div>
    </div>
    <section class="cartao-bloco">
      <h2>2. Conferência ${tudoOk ? '<span class="pill pill-verde">tudo confere</span>' : ''}</h2>
      ${conf.filter((c) => !['pos', 'prov_ano', 'rico_saldo'].includes(c.id)).map(linhaConf).join('')}
      ${rico ? `<div class="b3-linha"><span>${selo(true)} Saldo da Rico em ${fmtData(rico.dataFinal)} (último movimento ${fmtData(rico.ultimoMovimento)})</span><b>${brl(rico.saldoFinal)}</b></div>` : ''}
    </section>
    ${qtds.length ? `<section class="cartao-bloco"><h2>Quantidades: calculado pelos movimentos × posição B3</h2>
      <div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Ativo</th><th>Classe</th><th class="num">Calculado</th><th class="num">Posição B3</th><th class="num">Valor B3</th><th></th></tr></thead><tbody>
      ${qtds.map((p) => { const c = carteira.quantidades[p.ticker] || 0; const ok = Math.abs(c - p.qtd) < 1e-6; return `<tr><td>${esc(p.ticker)}</td><td>${{ acao: 'Ação', fii: 'FII', tesouro: 'Tesouro' }[p.classe]}</td><td class="num">${qtdTxt(c)}</td><td class="num">${qtdTxt(p.qtd)}</td><td class="num">${brl(p.valor)}</td><td>${ok ? '✅' : '⚠️'}</td></tr>`; }).join('')}
      </tbody></table></div></section>` : ''}
    <section class="cartao-bloco">
      <h2>3. O que será gravado</h2>
      <p class="dica">Histórico desde ${fmtData(resumo.inicio)}. Cada lançamento com data, ativo, quantidade, preço e a corretora da época.</p>
      <div class="grade2">
        <div><h3>Contas</h3>${Object.values(resumo.contas).map((c) => `<div class="b3-linha"><span>${c.status === 'ativa' ? '🟢' : '⚪'} ${esc(c.nome)}${c.numero ? ` · conta ${esc(c.numero)}` : ''}<br><small class="dica">${esc(c.obs)}</small></span><b>${c.status === 'ativa' ? 'ativa' : 'encerrada/migrada'}</b></div>`).join('')}</div>
        <div><h3>Lançamentos</h3>${Object.entries(resumo.porTipo).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="b3-linha"><span>${esc(NOME_OP[k] || k)}</span><b>${n}</b></div>`).join('')}
          <div class="b3-linha"><span>Movimentos do extrato Rico (com saldo após cada um)</span><b>${resumo.movimentosRico}</b></div></div>
      </div>
      <p class="dica">Compras por corretora: ${Object.entries(resumo.compraPorCorretora).map(([k, v]) => `${esc(NOME_CORR[k] || k)} ${brl(v)}`).join(' · ')}. Compras de ações/FIIs por ano: ${Object.entries(resumo.compraPorAno).map(([a, v]) => `${a} ${brl(v)}`).join(' · ')}${Object.keys(resumo.vendaPorAno).length ? `; vendas: ${Object.entries(resumo.vendaPorAno).map(([a, v]) => `${a} ${brl(v)}`).join(' · ')}` : ''}.
      ${resumo.daytrade.operacoes ? ` Day trade na Modal em ${fmtData(resumo.daytrade.data)}: ${resumo.daytrade.operacoes} ordens, fica só como histórico e não entra no patrimônio.` : ''}</p>
      <p class="dica">Receita: os proventos entram como <b>Rendimento de Investimentos</b> só a partir de <b>${nomeMes(inicioDoApp().slice(0, 7)).toLowerCase()}</b> (mês em que o app já tem os outros lançamentos). Antes disso ficam na página Investimentos e no extrato da Rico como transferência, sem contar como receita.</p>
      ${gravado ? `<p class="aviso ok" data-b3-gravado>✅ Gravado: ${gravado.texto}. Veja em <a href="#/contas">Contas</a>, <a href="#/patrimonio">Patrimônio → Investimentos</a> e <a href="#/importacoes">Histórico de importações</a>.</p>` : ''}
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario" data-b3-gravar ${tudoOk ? '' : 'disabled title="Só libera quando a conferência estiver toda ok"'}>✅ Aprovar e gravar</button></div>
    </section>`;
}

/** 1º dia do mês em que o app já tem os outros lançamentos (a partir dele os proventos viram receita) */
export function inicioDoApp() {
  const d = S.lancs.filter((l) => l.origem !== 'b3').map((l) => l.data_pagamento).sort()[0] || hoje();
  return d.slice(0, 7) + '-01';
}

const li = (t) => `<li>${t}</li>`;
async function aprovarEGravar(btn, el) {
  const m = montar();
  const posicoes = est.posicoes.filter((p) => p.ano && (p.ativos.length || p.tesouro.length));
  const inicioApp = inicioDoApp();
  const plano = B.planoGravacao({ carteira: m.carteira, posicoes, rico: m.rico, inicioApp,
    chavesLanc: new Set(S.lancs.map((l) => l.chave_dedup).filter(Boolean)), chavesOps: new Set(S.invOps.map((o) => o.chave_dedup)) });
  const contaJa = (k) => S.contas.find((c) => c.nome === plano.contas[k].nome);
  const invJa = (k) => S.investimentos.find((i) => i.nome === plano.investimentos[k].nome);
  const contasNovas = Object.keys(plano.contas).filter((k) => !contaJa(k));
  const invNovos = Object.keys(plano.investimentos).filter((k) => !invJa(k));
  const invMudar = Object.keys(plano.investimentos).filter((k) => { const i = invJa(k), n = plano.investimentos[k];
    return i && n.atualizado_em && n.atualizado_em >= i.atualizado_em && Math.abs(Number(i.valor_atual) - n.valor_atual) > 0.004; });
  const histNovos = plano.historico.filter((h) => { const i = invJa(h.inv); return !i || !S.invHist.some((x) => x.investimento_id === i.id && x.data === h.data && x.tipo === 'saldo'); });
  const posNovas = plano.posicoesAtivos.filter((x) => !S.invPos.some((y) => y.data === x.data && y.ticker === x.ticker));
  const { totais: t } = plano;
  if (!posNovas.length && !contasNovas.length && !invNovos.length && !invMudar.length && !plano.lancamentos.length && !plano.operacoes.length && !histNovos.length) {
    toast('Nada novo para gravar: tudo já está no app.'); return;
  }
  const NOMES = Object.fromEntries(Object.entries(plano.contas).map(([k, c]) => [k, c.nome]));
  const texto = `<p>Confira o que vai ser gravado:</p><ul>
    ${contasNovas.length ? li(`Contas novas: ${contasNovas.map((k) => `<b>${esc(NOMES[k])}</b> (${plano.contas[k].ativo ? 'ativa' : 'encerrada/migrada'})`).join(', ')}`) : ''}
    ${Object.keys(plano.contas).filter(contaJa).length ? li(`Contas que já existem (não serão alteradas): ${Object.keys(plano.contas).filter(contaJa).map((k) => esc(NOMES[k])).join(', ')}`) : ''}
    ${invNovos.length ? li(`Investimentos novos: ${invNovos.map((k) => `<b>${esc(plano.investimentos[k].nome)}</b> ${brl(plano.investimentos[k].valor_atual)}`).join(', ')}`) : ''}
    ${invMudar.map((k) => li(`<b>Alteração</b> em ${esc(invJa(k).nome)}: valor atual ${brl(invJa(k).valor_atual)} → <b>${brl(plano.investimentos[k].valor_atual)}</b> (posição B3 de ${fmtData(plano.investimentos[k].atualizado_em)})`)).join('')}
    ${li(`<b>${plano.lancamentos.length}</b> lançamento(s) novo(s) nas contas Rico/Nu Invest/XP${t.jaGravadosLanc ? ` · ${t.jaGravadosLanc} já estavam gravados (ignorados)` : ''}`)}
    ${t.nReceitas ? li(`Destes, <b>${t.nReceitas}</b> proventos a partir de ${fmtData(inicioApp)} entram como receita (Rendimento de Investimentos): <b>${brl(t.receitas)}</b>`) : ''}
    ${li(`<b>${plano.operacoes.length}</b> operação(ões) da B3 para a página Investimentos${t.jaGravadasOps ? ` · ${t.jaGravadasOps} já gravadas (ignoradas)` : ''}`)}
    ${posNovas.length ? li(`${posNovas.length} preço(s)/valor(es) de ativo da posição B3 (lucro ou prejuízo por ativo)`) : ''}
    ${histNovos.length ? li(`${histNovos.length} foto(s) da posição por ano (gráfico do investimento)`) : ''}
    ${plano.lancamentos.some((l) => l.conta === 'nuinvest') ? li(`Nu Invest: sobra de ${brl(t.sobraNuInvest)} (proventos de 14/02/2025) sacada, conta zerada`) : ''}
    </ul><p class="dica">Nada do que já está gravado é apagado. Para desfazer, use o Histórico de importações.</p>`;
  if (!(await confirmar('Aprovar e gravar?', texto, [{ valor: 'sim', rotulo: '✅ Gravar', classe: 'btn-primario' }]))) return;
  await comCarregando(btn, async () => {
    const conta = {}; const inv = {};
    for (const k of Object.keys(plano.contas)) {
      const ja = contaJa(k);
      if (ja) conta[k] = ja.id;
      else { const c = plano.contas[k]; [{ id: conta[k] }] = await db.inserir('contas', [{ nome: c.nome, saldo_inicial: c.saldo_inicial, data_saldo: c.data_saldo, ativo: c.ativo, tipo: c.tipo, numero: c.numero, observacao: c.observacao, icone: c.icone, cor: c.cor }]); }
    }
    for (const k of Object.keys(plano.investimentos)) {
      const ja = invJa(k), n = plano.investimentos[k];
      if (ja) { inv[k] = ja.id; if (invMudar.includes(k)) await db.atualizar('investimentos', ja.id, { valor_atual: n.valor_atual, atualizado_em: n.atualizado_em }); }
      else [{ id: inv[k] }] = await db.inserir('investimentos', [{ ...n, atualizado_em: n.atualizado_em || hoje(), conta_id: conta.rico, rentabilidade: 'Posição B3' }]);
    }
    const catRend = S.categorias.find((c) => c.tipo === 'receita' && /rendimento/i.test(c.nome))?.id || null;
    let lote = null;
    if (plano.lancamentos.length || plano.operacoes.length) {
      const datas = [...plano.lancamentos.map((l) => l.data_pagamento), ...plano.operacoes.map((o) => o.data)].sort();
      [lote] = await db.inserir('lotes_importacao', [{ origem: 'b3', fonte: 'pagina', conta_id: conta.rico,
        descricao: `📈 Carteira B3 + Rico · ${plano.lancamentos.length} movimentos de conta + ${plano.operacoes.length} operações · ${est.arquivos.length} arquivos`,
        quantidade: plano.lancamentos.length, total: Math.round(plano.lancamentos.reduce((s, l) => s + l.valor, 0) * 100) / 100,
        arquivo: est.arquivos.map((a) => a.nome).join(', '), periodo_ini: datas[0], periodo_fim: datas[datas.length - 1], conferencia: 'ok',
        conferencia_info: { operacoes: plano.operacoes.length, inicio_receita: inicioApp, saldo_rico: m.rico?.saldoFinal ?? null, data_saldo: m.rico?.dataFinal ?? null, posicao: m.posicao?.totais || null } }]);
    }
    if (plano.lancamentos.length) {
      await db.inserir('lancamentos', plano.lancamentos.map(({ conta: c, destino, inv: iv, categoria, ...l }) => ({ ...l,
        conta_id: c ? conta[c] : null, conta_destino_id: destino ? conta[destino] : null, investimento_id: iv ? inv[iv] : null,
        categoria_id: categoria === 'rendimento' ? catRend : null, lote_id: lote?.id || null })));
    }
    if (plano.operacoes.length) {
      await db.inserir('investimentos_operacoes', plano.operacoes.map(({ conta: c, inv: iv, ...o }) => ({ ...o, conta_id: c ? conta[c] : null, investimento_id: iv ? inv[iv] : null, lote_id: lote?.id || null })));
    }
    if (posNovas.length) await db.inserir('investimentos_posicoes', posNovas.map(({ inv: iv, ...x }) => ({ ...x, investimento_id: inv[iv] || null, lote_id: lote?.id || null })));
    if (histNovos.length) await db.inserir('investimentos_historico', histNovos.map(({ inv: iv, ...h }) => ({ ...h, investimento_id: inv[iv] })));
    await Promise.all([recarregarCadastros(), recarregarLancamentos(), recarregarLotes()]);
    await recarregarExtras();
    gravado = { texto: `${contasNovas.length} conta(s), ${plano.lancamentos.length} lançamento(s), ${plano.operacoes.length} operação(ões)${invNovos.length ? `, ${invNovos.length} investimento(s)` : ''}${invMudar.length ? `, ${invMudar.length} valor(es) atualizado(s)` : ''}` };
    toast('Carteira gravada ✅');
    render(el);
  });
}

/** Para testes: injeta arquivos já lidos */
export function _estado() { return est; }
