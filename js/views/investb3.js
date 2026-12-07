// Tela: Importar carteira B3 + extrato Rico (v1.7.6) — lê os Excel, monta tudo e mostra a
// conferência. Nada é gravado sem aprovação.
import { esc, brl, toast } from '../ui.js';
import { fmtData } from '../calc.js';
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
    render(el);
    toast(`${files.length} arquivo(s) lido(s)`);
  });
  el.querySelectorAll('[data-b3-limpar]').forEach((b) => b.addEventListener('click', () => { est = { arquivos: [], mov: [], neg: [], posicoes: [], rico: [] }; render(el); }));
}

const periodo = (lst) => { const d = lst.map((x) => x.data).sort(); return d.length ? `${fmtData(d[0])} a ${fmtData(d[d.length - 1])}` : ''; };

function listaHTML() {
  if (!est.arquivos.length) return '';
  return `<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Arquivo</th><th>Tipo</th><th>Período</th><th class="num">Linhas</th></tr></thead><tbody>
    ${[...est.arquivos].sort((a, b) => ((a.tipo || 'z') + a.nome < (b.tipo || 'z') + b.nome ? -1 : 1)).map((a) => `<tr><td>${esc(a.nome)}</td><td>${a.tipo ? `✅ ${NOME_TIPO[a.tipo]}` : `⚠️ ${esc(a.erro || 'não reconhecido')}`}</td><td>${esc(a.periodo || '')}</td><td class="num">${a.linhas || ''}</td></tr>`).join('')}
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
      <div class="acoes"><span class="espaco"></span><button class="btn btn-primario" disabled title="Liberado na próxima etapa da v1.7.6">✅ Aprovar e gravar (próxima etapa)</button></div>
    </section>`;
}

/** Para testes: injeta arquivos já lidos */
export function _estado() { return est; }
