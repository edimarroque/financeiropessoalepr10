// Tela: Contas bancárias (v1.6.12) — no estilo de Cartões: uma caixa por conta com saldo, entradas/saídas,
// gráfico do saldo, extrato com saldo dia a dia e conferência com o banco.
import { S, nomeCategoria, contaPorId, cartaoPorId } from '../state.js';
import { extratoConta, saldoConta, fmtData, hoje, arred, intervalo, MESES } from '../calc.js';
import { esc, brl } from '../ui.js';
import { periodoHTML, ligarPeriodo, rotuloPeriodo } from '../components/periodo.js';
import { selo, textoInvestimento } from '../components/visual.js';
import { linhas as grafLinhas } from '../components/graficos.js';
import { emReais, moedaFmt } from '../servicos/cotacao.js';
import { abrirFormLancamento } from './form-lancamento.js';
import { conferirSaldo } from './painel.js';
import { aguardandoReinvestimento } from '../servicos/patrimonio.js';

const extratoAberto = new Set();     // contas com o extrato expandido
const filtro = {};                    // conta id -> { de, ate, texto, so: '' | 'entradas' | 'saidas' }
let mostrarInativas = false;

function contraparte(conta, l) {
  if (l.tipo === 'transferencia' && l.investimento_id) return textoInvestimento(l, contaPorId, S.investimentos);
  if (l.tipo === 'transferencia' && l.conta_id === conta.id && !l.conta_destino_id) return '→ saque (fora do app)';
  if (l.tipo === 'transferencia') return l.conta_id === conta.id ? `→ 🏦 ${contaPorId(l.conta_destino_id)?.nome || '?'}` : `← 🏦 ${contaPorId(l.conta_id)?.nome || '?'}`;
  if (l.tipo === 'pagamento_fatura') return `→ 💳 ${cartaoPorId(l.cartao_id)?.nome || 'cartão'}`;
  return nomeCategoria(l.categoria_id) || (l.tipo === 'entrada' ? 'Receita' : 'Despesa');
}

// saldo do gráfico: dia a dia no mês; no ano todo, o fim de cada mês
function serieGrafico(ext) {
  if (S.mes || ext.diario.length <= 62) return { rot: ext.diario.map((d) => d.data.slice(8, 10) + '/' + d.data.slice(5, 7)), val: ext.diario.map((d) => d.saldo) };
  const porMes = new Map();
  for (const d of ext.diario) porMes.set(d.data.slice(5, 7), d.saldo);
  return { rot: [...porMes.keys()].map((m) => MESES[Number(m) - 1].slice(0, 3)), val: [...porMes.values()] };
}

function blocoConta(c) {
  const per = intervalo(S.ano, S.mes);
  const f = filtro[c.id] || {};
  const ini = f.de || per.ini, fim = f.ate || per.fim;
  const ext = extratoConta(c, S.lancs, ini, fim);
  const saldoHoje = saldoConta(c, S.lancs, hoje());
  const m = (v) => moedaFmt(v, c.moeda);
  const conf = c.conferido_em ? (() => {
    const app = saldoConta(c, S.lancs, c.conferido_em), d = arred(Number(c.conferido_saldo) - app);
    return Math.abs(d) < 0.01 ? `<span class="sit sit-ok" title="Saldo do banco igual ao do app nessa data">✅ Conferido em ${fmtData(c.conferido_em)}</span>`
      : `<span class="sit sit-pend" title="Banco ${m(c.conferido_saldo)} × app ${m(app)}">⚠️ Diferença de ${d > 0 ? '+' : ''}${m(d)} em ${fmtData(c.conferido_em)}</span>`;
  })() : '<span class="sit">Ainda não conferida com o banco</span>';
  const g = serieGrafico(ext);
  const semMov = g.val.length < 2 || !ext.linhas.some((x) => !x.previsto);
  const t = (f.texto || '').toLowerCase();
  const linhasFiltradas = ext.linhas.filter((x) => (!f.so || (f.so === 'entradas' ? x.sinal > 0 : x.sinal < 0))
    && (!t || `${x.l.descricao} ${x.l.descricao_original || ''} ${contraparte(c, x.l)} ${x.valor}`.toLowerCase().includes(t)));
  const temFiltro = f.de || f.ate || f.texto || f.so;
  return `
  <section class="cartao-bloco conta-bloco ${c.ativo ? '' : 'inativo'}" data-conta="${c.id}">
    <div class="cc-cabeca">
      <div class="conta-selo">${selo(c, 56)}</div>
      <div class="cc-info">
        <h2>${esc(c.nome)}${c.moeda === 'USD' ? ' <span class="moeda-tag">US$</span>' : ''}${c.fora_patrimonio ? ' <span class="pill" title="Não entra no patrimônio">🍽️ benefício</span>' : ''}${c.ativo ? '' : ' <span class="pill">inativa</span>'}</h2>
        <small class="dica">${conf}</small>
        ${c.tipo === 'corretora' ? `<small class="dica conta-corretora">📈 Corretora${c.numero ? ` · conta ${esc(c.numero)}` : ''}${c.observacao ? ` · ${esc(c.observacao)}` : ''}${c.ativo ? '' : ' · <b>encerrada/migrada</b>'}</small>` : ''}
        ${(() => { const a = c.tipo === 'corretora' && c.ativo ? aguardandoReinvestimento().contas.find((x) => x.conta.id === c.id) : null;
          return a ? `<p class="aguardando" data-aguardando>💤 <b>${m(a.saldo)}</b> aguardando reinvestimento<small>${aguardandoReinvestimento().ultimaCompra ? ` · última compra em ${fmtData(aguardandoReinvestimento().ultimaCompra)}` : ''}</small></p>` : ''; })()}
        <div class="cc-numeros">
          <div><small>Saldo hoje</small><b class="${saldoHoje >= 0 ? '' : 'neg'}">${m(saldoHoje)}</b>${c.moeda === 'USD' ? `<small>≈ ${brl(emReais(saldoHoje, 'USD'))}</small>` : ''}</div>
          <div><small>Entradas</small><b class="pos">+${m(ext.entradas)}</b></div>
          <div><small>Saídas</small><b class="neg">−${m(ext.saidas)}</b></div>
          <div><small>Resultado</small><b class="${ext.entradas - ext.saidas >= 0 ? 'pos' : 'neg'}">${ext.entradas - ext.saidas >= 0 ? '+' : ''}${m(arred(ext.entradas - ext.saidas))}</b></div>
        </div>
        <div class="acoes">
          <button class="btn btn-primario" data-lancar="${c.id}">+ Lançamento</button>
          <button class="btn" data-conferir="${c.id}">⚖️ Conferir com o banco</button>
          <a class="btn" href="#/cadastros" data-editar-conta="${c.id}">🎨 Personalizar</a>
        </div>
      </div>
    </div>

    <div class="conta-meio ${semMov ? 'sem-grafico' : ''}">
    <div class="conta-periodo">
      <div><small>Saldo em ${fmtData(ext.diario[0]?.data || ini)}</small><b>${m(ext.saldoInicial)}</b></div>
      <div><small>Saldo em ${fmtData(fim < hoje() ? fim : hoje())}</small><b>${m(ext.diario.length ? ext.diario[ext.diario.length - 1].saldo : ext.saldoInicial)}</b></div>
      ${ext.previstoEntradas || ext.previstoSaidas ? `<div title="Lançamentos pendentes (ainda não pagos/recebidos) nesta conta"><small>Previsto</small><b>${ext.previstoEntradas ? `<span class="pos">+${m(ext.previstoEntradas)}</span> ` : ''}${ext.previstoSaidas ? `<span class="neg">−${m(ext.previstoSaidas)}</span>` : ''}</b></div>` : ''}
      <div><small>Saldo no fim${fim > hoje() ? ' (com previstos)' : ''}</small><b>${m(arred(ext.saldoFinal + ext.previstoEntradas - ext.previstoSaidas))}</b></div>
    </div>

    ${semMov ? '' : `<div class="conta-grafico"><small class="dica">Saldo no fim de cada ${S.mes || ext.diario.length <= 62 ? 'dia' : 'mês'}</small>${grafLinhas(g.rot, [{ nome: 'Saldo', cor: c.cor || 'var(--acento)', valores: g.val, area: true }], { altura: 170 })}</div>`}
    </div>

    <details class="cc-gastos" data-extrato="${c.id}" ${extratoAberto.has(c.id) ? 'open' : ''}>
      <summary><span class="seta" aria-hidden="true">▸</span> Extrato da conta <small>(${ext.linhas.length} movimentações${temFiltro ? ' · filtrado' : ''})</small></summary>
      <div class="extrato-filtros">
        <label>De <input type="date" data-f="de" value="${f.de || ''}"></label>
        <label>Até <input type="date" data-f="ate" value="${f.ate || ''}"></label>
        <label>Mostrar <select data-f="so"><option value="">Tudo</option><option value="entradas" ${f.so === 'entradas' ? 'selected' : ''}>Só entradas</option><option value="saidas" ${f.so === 'saidas' ? 'selected' : ''}>Só saídas</option></select></label>
        <label>Buscar <input type="search" data-f="texto" value="${esc(f.texto || '')}" placeholder="descrição ou valor"></label>
        ${temFiltro ? '<button class="btn btn-peq" data-limpar>Limpar</button>' : ''}
      </div>
      <p class="dica">${temFiltro && (f.de || f.ate) ? `De ${fmtData(ini)} a ${fmtData(fim)}` : rotuloPeriodo()} · pela data de pagamento. Toque numa linha para editar.</p>
      <div class="tabela-rolar">
      <table class="tabela extrato">
        <thead><tr><th>Data</th><th>Descrição</th><th class="num">Entrada</th><th class="num">Saída</th><th class="num">Saldo</th></tr></thead>
        <tbody>
          <tr class="extrato-ini"><td>${fmtData(ext.diario[0]?.data || ini)}</td><td><i>Saldo anterior</i></td><td></td><td></td><td class="num"><b>${m(ext.saldoInicial)}</b></td></tr>
          ${linhasFiltradas.map((x, i) => {
            const ultimoDoDia = !x.previsto && !ext.linhas.slice(ext.linhas.indexOf(x) + 1).some((y) => !y.previsto && y.l.data_pagamento === x.l.data_pagamento);
            return `<tr class="${x.previsto ? 'previsto' : ''} ${ultimoDoDia ? 'fim-dia' : ''}" data-id="${x.l.id}" tabindex="0" role="button">
            <td>${fmtData(x.l.data_pagamento)}</td>
            <td><div class="item-titulo">${esc(x.l.descricao || contraparte(c, x.l))}${x.previsto ? ' <span class="pill" title="Ainda não pago/recebido: não mexe no saldo">⏳ previsto</span>' : ''}</div><small class="dica">${esc(contraparte(c, x.l))}</small></td>
            <td class="num pos">${x.sinal > 0 ? m(x.valor) : ''}</td>
            <td class="num neg">${x.sinal < 0 ? m(x.valor) : ''}</td>
            <td class="num">${x.previsto ? '—' : ultimoDoDia ? `<b>${m(x.saldo)}</b>` : `<small>${m(x.saldo)}</small>`}</td></tr>`;
          }).join('') || '<tr><td colspan="5" class="dica">Nenhuma movimentação neste período.</td></tr>'}
        </tbody>
        <tfoot><tr><td></td><td>Total ${temFiltro ? 'do filtro' : 'do período'}</td>
          <td class="num pos">${m(arred(linhasFiltradas.filter((x) => x.sinal > 0 && !x.previsto).reduce((s, x) => s + x.valor, 0)))}</td>
          <td class="num neg">${m(arred(linhasFiltradas.filter((x) => x.sinal < 0 && !x.previsto).reduce((s, x) => s + x.valor, 0)))}</td>
          <td class="num">${m(ext.saldoFinal)}</td></tr></tfoot>
      </table></div>
    </details>
  </section>`;
}

export function render(el) {
  const todas = S.contas.slice().sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome));
  const contas = todas.filter((c) => c.ativo || mostrarInativas);
  const inativas = todas.length - todas.filter((c) => c.ativo).length;
  if (!todas.length) {
    el.innerHTML = `<div class="topo-tela"><h1>Contas</h1></div>
      <div class="vazio"><p>Nenhuma conta cadastrada.</p><a class="btn btn-primario" href="#/cadastros">Cadastrar conta</a></div>`;
    return;
  }
  const noPatr = S.contas.filter((c) => c.ativo && !c.fora_patrimonio);
  const total = noPatr.reduce((s, c) => s + emReais(saldoConta(c, S.lancs, hoje()), c.moeda), 0);
  el.innerHTML = `<div class="topo-tela"><h1>Contas</h1>${periodoHTML()}</div>
    <div class="contas-resumo">
      <div><small>Saldo nas contas hoje</small><b class="${total >= 0 ? '' : 'neg'}">${brl(total)}</b><small class="dica">${noPatr.length} conta${noPatr.length === 1 ? '' : 's'} no patrimônio${aguardandoReinvestimento().total ? ` · 💤 ${brl(aguardandoReinvestimento().total)} aguardando reinvestimento` : ''}</small></div>
      ${noPatr.map((c) => { const s = saldoConta(c, S.lancs, hoje()); return `<a href="#conta-${c.id}" data-ir="${c.id}" class="contas-chip">${selo(c, 22)}<span>${esc(c.nome)}</span><b class="${s >= 0 ? '' : 'neg'}">${moedaFmt(s, c.moeda)}</b></a>`; }).join('')}
    </div>
    ${contas.map(blocoConta).join('')}
    ${inativas ? `<p class="dica"><label class="marcar-inline"><input type="checkbox" data-inativas ${mostrarInativas ? 'checked' : ''}> Mostrar ${inativas} conta${inativas === 1 ? '' : 's'} inativa${inativas === 1 ? '' : 's'}</label></p>` : ''}`;

  const rerender = () => render(el);
  ligarPeriodo(el, () => { Object.keys(filtro).forEach((k) => { delete filtro[k].de; delete filtro[k].ate; }); rerender(); });
  el.querySelectorAll('[data-ir]').forEach((a) => a.onclick = (e) => { e.preventDefault(); el.querySelector(`[data-conta="${a.dataset.ir}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  el.querySelector('[data-inativas]')?.addEventListener('change', (e) => { mostrarInativas = e.target.checked; rerender(); });
  el.querySelectorAll('[data-extrato]').forEach((d) => d.ontoggle = () => { if (d.open) extratoAberto.add(d.dataset.extrato); else extratoAberto.delete(d.dataset.extrato); });
  el.querySelectorAll('[data-lancar]').forEach((b) => b.onclick = () => abrirFormLancamento(null, rerender, { tipo: 'saida', origem: `conta:${b.dataset.lancar}` }));
  el.querySelectorAll('[data-conferir]').forEach((b) => b.onclick = () => conferirSaldo(S.contas.find((c) => c.id === b.dataset.conferir), rerender));
  el.querySelectorAll('[data-editar-conta]').forEach((a) => a.onclick = () => { sessionStorage.setItem('abrirConta', a.dataset.editarConta); });
  el.querySelectorAll('.conta-bloco').forEach((sec) => {
    const id = sec.dataset.conta;
    sec.querySelectorAll('[data-f]').forEach((inp) => {
      inp.addEventListener('change', () => { filtro[id] = { ...(filtro[id] || {}), [inp.dataset.f]: inp.value }; extratoAberto.add(id); rerender(); });
    });
    sec.querySelector('[data-limpar]')?.addEventListener('click', () => { delete filtro[id]; rerender(); });
    sec.querySelectorAll('tr[data-id]').forEach((tr) => {
      const abrir = () => abrirFormLancamento(S.lancs.find((l) => l.id === tr.dataset.id), rerender);
      tr.onclick = abrir; tr.onkeydown = (e) => { if (e.key === 'Enter') abrir(); };
    });
  });
}
