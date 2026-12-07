// v1.7.7: Patrimônio → aba "📊 Carteira B3" — visão limpa da carteira: quanto tenho, quanto investi,
// lucro/prejuízo por ativo (valorização + vendas + proventos), proventos por ano e todas as operações.
import { S } from '../state.js';
import { fmtData, hoje, somarMeses } from '../calc.js';
import { esc, brl } from '../ui.js';
import { barras } from '../components/graficos.js';
import { resultadoCarteira } from '../carteira.js';
import { aguardandoReinvestimento } from '../servicos/patrimonio.js';

const CL = { fii: ['🏢', 'FIIs'], acao: ['📊', 'Ações'], tesouro: ['🏛️', 'Tesouro Direto'] };
const CORR = { rico: 'Rico', xp: 'XP', nuinvest: 'Nu Invest', modal: 'Modal' };
let filtro = '';      // '' | fii | acao | tesouro
let busca = '';       // filtro das operações

const sinal = (v) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : ''}${brl(Math.abs(v))}`;
const pctTxt = (x) => (x == null ? '' : `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1).replace('.', ',')}%`);
const cl = (v) => (v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : '');
const curto = (t) => t.replace(/^Tesouro\s+/i, '');
const qtdFmt = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** Posição mais recente por ativo */
export function posicaoAtual() {
  const d = S.invPos.map((p) => p.data).sort().pop();
  return { data: d || null, linhas: S.invPos.filter((p) => p.data === d) };
}

export const temCarteira = () => S.invOps.length > 0;

export function calcular() {
  const pos = posicaoAtual();
  return { ...resultadoCarteira(S.invOps, pos.linhas), dataPos: pos.data };
}

export function render(el) {
  if (!temCarteira()) { el.innerHTML = '<p class="dica">Nenhuma carteira importada. Use Importar → “📈 Carteira B3 + Rico”.</p>'; return; }
  const r = calcular(); const t = r.totais; const ag = aguardandoReinvestimento();
  const ano = new Date().getFullYear();
  const desde = somarMeses(hoje().slice(0, 7) + '-01', -11);
  const prov12 = S.invOps.filter((o) => o.tipo === 'provento' && o.data >= desde).reduce((s, o) => s + Number(o.valor || 0), 0);
  const ativos = r.ativos.filter((a) => a.aberto && (!filtro || a.classe === filtro));
  const fechados = r.ativos.filter((a) => !a.aberto && (!filtro || a.classe === filtro));
  const maxAbs = Math.max(1, ...ativos.map((a) => Math.abs(a.total)));
  const anos = Object.keys(r.proventosAno).sort();

  el.innerHTML = `
    <section class="kpis cart-kpis">
      <div class="kpi kpi-saldo"><small>Tenho hoje</small><b>${brl(t.valor)}</b><span>${t.ativos} ativos · posição B3 de ${fmtData(r.dataPos)}</span></div>
      <div class="kpi"><small>Investido</small><b>${brl(t.custo)}</b><span>custo dos ativos que tenho hoje (preço médio)</span></div>
      <div class="kpi ${t.total >= 0 ? 'kpi-rec' : 'kpi-desp'}"><small>Resultado total</small><b class="${cl(t.total)}">${sinal(t.total)}</b><span><b class="${cl(t.total)}">${pctTxt(t.pctTotal)}</b> sobre tudo que comprei (${brl(t.compras)})</span></div>
      <div class="kpi kpi-rec"><small>Proventos recebidos</small><b class="pos">${brl(t.proventos)}</b><span>${brl(prov12)} nos últimos 12 meses · ≈ ${brl(prov12 / 12)}/mês</span></div>
    </section>
    <section class="cartao-bloco cart-conta">
      <div class="cart-soma">
        <div><small>Valorização dos ativos</small><b class="${cl(t.naoRealizado)}">${sinal(t.naoRealizado)}</b><span>${pctTxt(t.pctNaoRealizado)} · vale hoje × custou</span></div>
        <i>+</i>
        <div><small>Lucro nas vendas/resgates</small><b class="${cl(t.realizado)}">${sinal(t.realizado)}</b><span>já realizado</span></div>
        <i>+</i>
        <div><small>Proventos</small><b class="pos">${sinal(t.proventos)}</b><span>dividendos, rendimentos e JCP</span></div>
        <i>=</i>
        <div class="cart-total"><small>Resultado total</small><b class="${cl(t.total)}">${sinal(t.total)}</b><span>${t.total >= 0 ? '✅ você está no lucro' : '⚠️ no prejuízo'}</span></div>
      </div>
      ${ag.total ? `<p class="aguardando" data-aguardando>💤 <b>${brl(ag.total)}</b> parado na ${ag.contas.map((x) => esc(x.conta.nome)).join(', ')}, aguardando reinvestimento<small>${ag.ultimaCompra ? ` · última compra em ${fmtData(ag.ultimaCompra)}` : ''}</small></p>` : ''}
    </section>

    <div class="cart-classes">
      ${['', 'fii', 'acao', 'tesouro'].map((c) => { const k = c ? r.porClasse[c] : t;
        return `<button class="cart-classe ${filtro === c ? 'ativa' : ''}" data-filtro="${c}"><span>${c ? `${CL[c][0]} ${CL[c][1]}` : '🧺 Tudo'}</span><b>${brl(k.valor)}</b><small class="${cl(k.total)}">${sinal(k.total)} ${pctTxt(k.pctTotal)}</small></button>`; }).join('')}
    </div>

    <section class="cartao-bloco">
      <div class="cab-lista"><h2>Ganho ou perda por ativo</h2><span class="dica">valorização + vendas + proventos</span></div>
      <div class="cart-barras">
        ${[...ativos].sort((a, b) => b.total - a.total).map((a) => `<div class="cb-linha" data-dica="${esc(`${a.ticker}\nValorização ${sinal(a.naoRealizado)}\nProventos ${sinal(a.proventos)}${a.realizado ? `\nVendas ${sinal(a.realizado)}` : ''}\nResultado ${sinal(a.total)}`)}">
          <span class="cb-nome" title="${esc(a.ticker)}">${esc(curto(a.ticker))}</span>
          <div class="cb-trilho"><div class="cb-meio"></div><div class="cb-barra ${a.total >= 0 ? 'pos' : 'neg'}" style="${a.total >= 0 ? 'left:50%' : `right:50%`};width:${Math.max(0.8, Math.abs(a.total) / maxAbs * 50).toFixed(1)}%"></div></div>
          <b class="${cl(a.total)}">${sinal(a.total)}</b></div>`).join('')}
      </div>
    </section>

    <section class="cartao-bloco">
      <div class="cab-lista"><h2>${filtro ? `${CL[filtro][0]} ${CL[filtro][1]}` : 'O que eu tenho'}</h2><span class="pill">${ativos.length} ativo(s)</span></div>
      <div class="tabela-rolagem"><table class="tabela cart-tabela"><thead><tr><th>Ativo</th><th class="num opc">Qtd.</th><th class="num opc">Preço médio</th><th class="num opc">Preço hoje</th><th class="num">Tenho hoje</th><th class="num">Valorização</th><th class="num opc">Proventos</th><th class="num">Resultado</th></tr></thead><tbody>
        ${ativos.map((a) => `<tr><td><b>${esc(a.ticker)}</b><small class="dica"> ${CL[a.classe]?.[1] || ''}</small></td><td class="num opc">${qtdFmt(a.qtd)}</td><td class="num opc">${brl(a.precoMedio)}</td><td class="num opc">${brl(a.precoAtual)}</td>
          <td class="num"><b>${brl(a.valor)}</b></td><td class="num ${cl(a.naoRealizado)}">${sinal(a.naoRealizado)}<small> ${pctTxt(a.pctNaoRealizado)}</small></td><td class="num opc pos">${a.proventos ? brl(a.proventos) : '—'}</td>
          <td class="num"><b class="${cl(a.total)}">${sinal(a.total)}</b></td></tr>`).join('')}
      </tbody></table></div>
      <p class="dica">Valorização = quanto vale hoje − quanto custou (preço médio, já contando bonificações). Resultado = valorização + lucro em vendas + proventos. No celular, gire a tela para ver todas as colunas.</p>
      ${fechados.length ? `<details><summary class="dica">Já vendidos/resgatados (${fechados.length}) · resultado ${sinal(fechados.reduce((s, a) => s + a.total, 0))}</summary>
        <div class="tabela-rolagem"><table class="tabela"><tbody>${fechados.map((a) => `<tr><td>${esc(a.ticker)}</td><td class="num">vendi ${brl(a.vendas)}</td><td class="num pos">${a.proventos ? `proventos ${brl(a.proventos)}` : ''}</td><td class="num"><b class="${cl(a.total)}">${sinal(a.total)}</b></td></tr>`).join('')}</tbody></table></div></details>` : ''}
    </section>

    <section class="cartao-bloco">
      <div class="cab-lista"><h2>Proventos por ano</h2><span class="pill">${brl(t.proventos)}</span></div>
      ${barras(anos, [{ nome: 'Proventos', cor: 'var(--verde)', valores: anos.map((a) => r.proventosAno[a]) }], { altura: 190, destaque: anos.indexOf(String(ano)) })}
    </section>

    <details class="cartao-bloco" data-cart-ops><summary><b>Todas as operações</b> <small class="dica">(${S.invOps.length} desde ${fmtData(S.invOps.map((o) => o.data).sort()[0])})</small></summary>
      <label class="cart-busca">Buscar ativo <input type="search" data-busca value="${esc(busca)}" placeholder="ex.: BTLG11"></label>
      <div data-cart-ops-corpo></div></details>`;

  el.querySelectorAll('[data-filtro]').forEach((b) => b.onclick = () => { filtro = b.dataset.filtro; render(el); });
  const ops = el.querySelector('[data-cart-ops]'); const corpo = el.querySelector('[data-cart-ops-corpo]');
  const desenharOps = () => { corpo.innerHTML = operacoesHTML(); };
  ops.ontoggle = () => { if (ops.open && !corpo.innerHTML) desenharOps(); };
  el.querySelector('[data-busca]').oninput = (e) => { busca = e.target.value; if (ops.open) desenharOps(); };
}

function operacoesHTML() {
  const b = busca.trim().toUpperCase();
  const lista = S.invOps.filter((o) => !b || o.ticker.toUpperCase().includes(b) || (o.descricao || '').toUpperCase().includes(b)).sort((x, y) => y.data.localeCompare(x.data));
  return `<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Data</th><th>Operação</th><th class="num">Qtd.</th><th class="num">Valor</th><th>Corretora</th></tr></thead><tbody>
    ${lista.slice(0, 400).map((o) => `<tr class="${o.no_patrimonio ? '' : 'suave'}"><td>${fmtData(o.data)}</td><td>${esc(o.descricao)}</td><td class="num">${Number(o.qtd) ? qtdFmt(o.qtd) : ''}</td><td class="num">${o.valor != null ? brl(o.valor) : '—'}</td><td>${esc(CORR[o.corretora] || o.corretora)}</td></tr>`).join('')}
  </tbody></table></div>${lista.length > 400 ? `<p class="dica">Mostrando 400 de ${lista.length}. Use a busca para achar um ativo.</p>` : ''}`;
}
