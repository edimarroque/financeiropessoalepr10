// Tela: Lançamentos do mês (equivale à aba Movimentações)
import * as db from '../db.js';
import { S, recarregarLancamentos, contaPorId, cartaoPorId, categoriaPorId, nomeCategoria } from '../state.js';
import { fmtData, arred, hoje, aConfirmar, ehEstorno } from '../calc.js';
import { textoInvestimento } from '../components/visual.js';
import { periodoHTML, ligarPeriodo, noPeriodo, rotuloPeriodo } from '../components/periodo.js';
import { esc, brl, toast, confirmar } from '../ui.js';
import { abrirFormLancamento } from './form-lancamento.js';
import { formaDoLancamento, FORMAS_SAIDA, FORMAS_ENTRADA } from '../formas.js';

const filtros = { tipo: '', categoria: '', origem: '', situacao: '', texto: '', tag: '', lote: '', de: '', ate: '', grupo: '', forma: '' };
// v1.6.7: categoria especial “Sem categoria” (receitas e despesas que ainda não foram classificadas)
export const SEM_CATEGORIA = '__sem__';

// vindo de Importar: mostra só os lançamentos daquela importação (em qualquer mês)
window.addEventListener('filtro-lote', (e) => {
  Object.keys(filtros).forEach((k) => filtros[k] = '');
  filtros.lote = e.detail || '';
});

// v1.6.12.8: qualquer número/categoria com data-ir-lanc="tipo=saida&categoria=…&grupo=…&situacao=…" abre a lista já filtrada
export function irParaLancamentos(params) {
  Object.keys(filtros).forEach((k) => filtros[k] = '');
  for (const [k, v] of new URLSearchParams(params)) if (k in filtros) filtros[k] = v;
  if (location.hash === '#/lancamentos') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/lancamentos';
}
function cliqueIr(e) {
  const a = e.target.closest?.('[data-ir-lanc]');
  if (!a || (e.type === 'keydown' && e.key !== 'Enter')) return;
  const dentro = e.target.closest('button, a, select, input');
  if (dentro && dentro !== a && a.contains(dentro)) return; // botão/link dentro do cartão tem ação própria
  e.preventDefault(); irParaLancamentos(a.dataset.irLanc);
}
document.addEventListener('click', cliqueIr);
document.addEventListener('keydown', cliqueIr);

// vindo do Painel: abre a lista já filtrada pela categoria clicada
window.addEventListener('filtro-categoria', (e) => {
  Object.keys(filtros).forEach((k) => filtros[k] = '');
  filtros.categoria = e.detail || '';
});

function origemTexto(l) {
  if (l.tipo === 'transferencia' && l.investimento_id) return textoInvestimento(l, contaPorId, S.investimentos);
  if (l.tipo === 'transferencia') return `🏦 ${contaPorId(l.conta_id)?.nome || (l.conta_id ? '?' : 'fora do app')} → ${contaPorId(l.conta_destino_id)?.nome || (l.conta_destino_id ? '?' : 'saque (fora do app)')}`;
  if (l.tipo === 'pagamento_fatura') return `🏦 ${contaPorId(l.conta_id)?.nome || '?'} → 💳 ${cartaoPorId(l.cartao_id)?.nome || '?'}`;
  if (l.cartao_id) return `💳 ${cartaoPorId(l.cartao_id)?.nome || '?'}`;
  if (l.conta_id) return `🏦 ${contaPorId(l.conta_id)?.nome || '?'}${l.metodo ? ' · ' + l.metodo : ''}`;
  return '';
}

function rotuloTipo(l) {
  return { entrada: 'Receita', saida: 'Despesa', transferencia: 'Transferência', pagamento_fatura: 'Pagamento de fatura' }[l.tipo];
}

function passaFiltro(l) {
  if (filtros.lote) return l.lote_id === filtros.lote;
  // v1.6.7: com data “de/até” escolhida, vale o intervalo (pela data da compra/movimento) em vez do mês do topo
  if (filtros.de || filtros.ate) {
    if (filtros.de && l.data_movimento < filtros.de) return false;
    if (filtros.ate && l.data_movimento > filtros.ate) return false;
  } else if (!noPeriodo(l.data_pagamento)) return false;
  if (filtros.tag && !(l.tags || []).includes(filtros.tag)) return false;
  if (filtros.forma && formaDoLancamento(l, contaPorId, S.categorias) !== filtros.forma) return false;
  // v1.6.12.10: estorno (receita na categoria Estornos) aparece junto das despesas, não das receitas
  if (filtros.tipo === 'saida') { if (l.tipo !== 'saida' && !ehEstorno(l, S.categorias)) return false; }
  else if (filtros.tipo === 'entrada') { if (l.tipo !== 'entrada' || ehEstorno(l, S.categorias)) return false; }
  else if (filtros.tipo && l.tipo !== filtros.tipo) return false;
  if (filtros.grupo && categoriaPorId(l.categoria_id)?.grupo !== filtros.grupo) return false;
  if (filtros.categoria === SEM_CATEGORIA) { if (l.categoria_id || (l.tipo !== 'entrada' && l.tipo !== 'saida')) return false; }
  else if (filtros.categoria && l.categoria_id !== filtros.categoria) return false;
  if (filtros.origem) {
    const [q, id] = filtros.origem.split(':');
    if (q === 'conta' && l.conta_id !== id && l.conta_destino_id !== id) return false;
    if (q === 'cartao' && l.cartao_id !== id) return false;
  }
  if (filtros.situacao === 'a_confirmar' ? !aConfirmar(l) : filtros.situacao && l.situacao !== filtros.situacao) return false;
  if (filtros.texto) {
    const t = filtros.texto.toLowerCase();
    const alvo = `${l.descricao} ${l.descricao_original || ''} ${nomeCategoria(l.categoria_id)} ${l.valor} ${(l.tags || []).map((t) => '#' + t).join(' ')}`.toLowerCase();
    if (!alvo.includes(t)) return false;
  }
  return true;
}

export function render(el) {
  const lista = S.lancs.filter(passaFiltro)
    .sort((a, b) => b.data_movimento.localeCompare(a.data_movimento) || (b.created_at || '').localeCompare(a.created_at || ''));

  let ent = 0, sai = 0, est = 0;
  for (const l of lista) {
    if (ehEstorno(l, S.categorias)) { sai -= Number(l.valor); est += Number(l.valor); }
    else if (l.tipo === 'entrada') ent += Number(l.valor);
    else if (l.tipo === 'saida') sai += Number(l.valor);
  }

  // agrupar por data do movimento
  const dias = new Map();
  for (const l of lista) {
    if (!dias.has(l.data_movimento)) dias.set(l.data_movimento, []);
    dias.get(l.data_movimento).push(l);
  }

  const optCat = S.categorias.slice().sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome))
    .map((c) => `<option value="${c.id}" ${filtros.categoria === c.id ? 'selected' : ''}>${esc(c.emoji)} ${esc(c.nome)}</option>`).join('');
  const todasTags = [...new Set(S.lancs.flatMap((l) => l.tags || []))].sort();
  const semCat = S.lancs.filter((l) => (l.tipo === 'entrada' || l.tipo === 'saida') && !l.categoria_id &&
    (filtros.de || filtros.ate ? (!filtros.de || l.data_movimento >= filtros.de) && (!filtros.ate || l.data_movimento <= filtros.ate) : noPeriodo(l.data_pagamento))).length;
  const comDatas = filtros.de || filtros.ate;
  const txtDatas = comDatas ? (filtros.de && filtros.ate ? `de ${fmtData(filtros.de)} a ${fmtData(filtros.ate)}` : filtros.de ? `a partir de ${fmtData(filtros.de)}` : `até ${fmtData(filtros.ate)}`) : '';
  const optOrig = [
    ...S.contas.map((c) => [`conta:${c.id}`, `🏦 ${c.nome}`]),
    ...S.cartoes.map((c) => [`cartao:${c.id}`, `💳 ${c.nome}`]),
  ].map(([v, r]) => `<option value="${v}" ${filtros.origem === v ? 'selected' : ''}>${esc(r)}</option>`).join('');

  el.innerHTML = `
    <div class="topo-tela">
      <h1>Lançamentos <small class="sub-h1">${esc(comDatas ? txtDatas : rotuloPeriodo())}</small></h1>
      <div class="topo-acoes">${periodoHTML()}
      <button class="btn btn-primario" data-novo>+ Novo</button></div>
    </div>

    <details class="filtros" ${Object.values(filtros).some(Boolean) ? 'open' : ''}>
      <summary>Filtros ${Object.values(filtros).some(Boolean) ? '<span class="pill">ativos</span>' : ''}</summary>
      <div class="filtros-grade">
        <input type="search" placeholder="Buscar descrição…" data-f="texto" value="${esc(filtros.texto)}">
        <select data-f="tipo"><option value="">Todos os tipos</option>
          ${[['saida', 'Despesas'], ['entrada', 'Receitas'], ['transferencia', 'Transferências'], ['pagamento_fatura', 'Pagamentos de fatura']]
            .map(([v, r]) => `<option value="${v}" ${filtros.tipo === v ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
        <select data-f="categoria"><option value="">Todas as categorias</option>
          <option value="${SEM_CATEGORIA}" ${filtros.categoria === SEM_CATEGORIA ? 'selected' : ''}>❔ Sem categoria (${semCat})</option>${optCat}</select>
        <label class="filtro-data">De <input type="date" data-f="de" value="${esc(filtros.de)}" ${filtros.ate ? `max="${esc(filtros.ate)}"` : ''}></label>
        <label class="filtro-data">Até <input type="date" data-f="ate" value="${esc(filtros.ate)}" ${filtros.de ? `min="${esc(filtros.de)}"` : ''}></label>
        <select data-f="origem"><option value="">Todas as contas e cartões</option>${optOrig}</select>
        <select data-f="situacao"><option value="">Qualquer situação</option>
          ${[['pago', 'Pago'], ['recebido', 'Recebido'], ['pendente', 'Pendente'], ['a_confirmar', '⏳ A confirmar (à mão/Telegram)']].map(([v, r]) => `<option value="${v}" ${filtros.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
        ${todasTags.length ? `<select data-f="tag"><option value="">Todas as tags</option>${todasTags.map((t) => `<option value="${esc(t)}" ${filtros.tag === t ? 'selected' : ''}>#${esc(t)}</option>`).join('')}</select>` : ''}
        <button class="btn" data-limpar>Limpar filtros</button>
      </div>
    </details>

    ${comDatas && !filtros.lote ? `<div class="aviso">📅 Mostrando ${esc(txtDatas)} (pela data da compra/movimento), sem olhar o mês escolhido no topo. <button class="btn-link" data-limpar-datas>Voltar para o mês</button></div>` : ''}
    ${filtros.categoria === SEM_CATEGORIA ? `<div class="aviso">❔ Receitas e despesas sem categoria. Toque num lançamento para escolher a categoria, mudar a descrição ou pôr tags — ele sai desta lista ao salvar.</div>` : ''}
    ${filtros.forma ? `<div class="aviso">${esc((filtros.tipo === 'entrada' ? FORMAS_ENTRADA : FORMAS_SAIDA)[filtros.forma]?.nome || filtros.forma)}: mostrando só ${filtros.tipo === 'entrada' ? 'as entradas' : 'os gastos'} desta forma. <button class="btn-link" data-limpar>Mostrar todos</button></div>` : ''}
    ${filtros.grupo ? `<div class="aviso">📂 Mostrando só o grupo <b>${esc(filtros.grupo)}</b>. <button class="btn-link" data-limpar>Mostrar todos</button></div>` : ''}
    ${filtros.lote ? `<div class="aviso">📥 Mostrando só os lançamentos de uma importação (todos os meses). <button class="btn-link" data-limpar>Mostrar todos</button></div>` : ''}
    <div class="resumo-linha">
      <div><small>Receitas</small><b class="pos">${brl(ent)}</b></div>
      <div><small>Despesas</small><b class="neg">${brl(arred(sai))}</b>${est ? `<span class="dica">já descontados ${brl(arred(est))} de estornos</span>` : ''}</div>
      <div><small>Saldo</small><b class="${ent - sai >= 0 ? 'pos' : 'neg'}">${brl(arred(ent - sai))}</b></div>
      <div><small>Lançamentos</small><b>${lista.length}</b></div>
    </div>

    ${lista.length === 0 ? `
      <div class="vazio">
        <p>Nenhum lançamento ${comDatas ? esc(txtDatas) : 'em ' + esc(rotuloPeriodo())}${Object.values(filtros).some(Boolean) ? ' com esses filtros' : ''}.</p>
        <button class="btn btn-primario" data-novo>Lançar agora</button>
      </div>` : ''}

    <div class="lista">
      ${[...dias.entries()].map(([dia, ls]) => `
        <div class="dia">${fmtData(dia)}</div>
        ${ls.map((l) => {
          const cat = categoriaPorId(l.categoria_id);
          const sinal = l.tipo === 'entrada' ? 'pos' : (l.tipo === 'saida' ? 'neg' : 'neutro');
          const icone = l.tipo === 'transferencia' ? '🔁' : (l.tipo === 'pagamento_fatura' ? '💳' : (cat?.emoji || '•'));
          const titulo = l.descricao || (cat ? cat.nome : rotuloTipo(l));
          const pend = l.situacao === 'pendente';
          return `
          <div class="item" data-id="${l.id}" tabindex="0" role="button">
            <div class="item-icone">${esc(icone)}</div>
            <div class="item-meio">
              <div class="item-titulo">${esc(titulo)} ${l.parcela_total ? `<span class="pill">${l.parcela_num}/${l.parcela_total}</span>` : ''}${l.recorrente_id ? ' <span class="pill" title="Recorrente">🔁</span>' : ''}${(l.tags || []).map((t) => ` <span class="tag">#${esc(t)}</span>`).join('')}${l.comprovante ? ' <span title="Tem comprovante">📎</span>' : ''}${l.dedutivel ? ' <span class="pill" title="Dedutível no IR">IR</span>' : ''}${l.moeda === 'USD' ? ` <span class="moeda-tag">US$ ${String(l.valor_moeda).replace('.', ',')}</span>` : ''}${aConfirmar(l) ? ` <button class="pill pill-amarela" data-confirmar="${l.id}" title="Lançado à mão/Telegram: confirma sozinho quando aparecer no extrato/fatura. Toque para confirmar agora.">⏳ a confirmar</button>` : ''}</div>
              <div class="item-sub">${esc(cat ? cat.nome : rotuloTipo(l))} · ${esc(origemTexto(l))}${l.data_pagamento !== l.data_movimento ? ` · paga em ${fmtData(l.data_pagamento)}` : ''}</div>
            </div>
            <div class="item-fim">
              <div class="valor ${sinal}">${l.tipo === 'saida' ? '−' : (l.tipo === 'entrada' ? '+' : '')}${brl(l.valor)}</div>
              ${l.cartao_id && l.tipo !== 'pagamento_fatura'
                ? `<span class="sit ${pend ? 'sit-pend' : 'sit-ok'}">${pend ? 'na fatura' : 'fatura paga'}</span>`
                : `<button class="sit ${pend ? 'sit-pend' : 'sit-ok'}" data-sit="${l.id}" title="Clique para alternar">${pend ? 'pendente' : (l.tipo === 'entrada' ? 'recebido' : 'pago')}</button>`}
            </div>
          </div>`;
        }).join('')}
      `).join('')}
    </div>`;

  const rerender = () => render(el);
  ligarPeriodo(el, rerender);
  const mm = String(S.mes || 1).padStart(2, '0');
  const dataPadrao = `${S.ano}-${mm}` === hoje().slice(0, 7) || (!S.mes && String(S.ano) === hoje().slice(0, 4)) ? undefined : `${S.ano}-${mm}-01`;
  el.querySelectorAll('[data-novo]').forEach((b) => b.onclick = () => abrirFormLancamento(null, rerender, { data: dataPadrao }));
  el.querySelectorAll('[data-f]').forEach((i) => {
    const ev = i.tagName === 'INPUT' && i.type !== 'date' ? 'input' : 'change';
    i.addEventListener(ev, () => {
      filtros[i.dataset.f] = i.value;
      if (i.tagName === 'INPUT' && i.type !== 'date') { clearTimeout(i._t); i._t = setTimeout(() => { rerender(); const n = el.querySelector('[data-f=texto]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); }
      else rerender();
    });
  });
  el.querySelector('[data-limpar-datas]')?.addEventListener('click', () => { filtros.de = ''; filtros.ate = ''; rerender(); });
  el.querySelectorAll('[data-limpar]').forEach((lim) => lim.onclick = () => { Object.keys(filtros).forEach((k) => filtros[k] = ''); rerender(); });

  el.querySelectorAll('.item').forEach((it) => {
    const abrir = () => abrirFormLancamento(S.lancs.find((l) => l.id === it.dataset.id), rerender);
    it.onclick = (e) => { if (!e.target.closest('[data-sit]') && !e.target.closest('[data-confirmar]')) abrir(); };
    it.onkeydown = (e) => { if (e.key === 'Enter') abrir(); };
  });
  // v1.6.10: confirmar à mão um lançamento que não vai aparecer em extrato importado
  el.querySelectorAll('[data-confirmar]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    const l = S.lancs.find((x) => x.id === b.dataset.confirmar);
    if (!(await confirmar('Confirmar lançamento', `“${esc(l.descricao)}” (${brl(l.valor)}) já está certo no banco? Ele deixa de ficar “a confirmar” e as próximas importações não vão tentar juntá-lo.`, [{ valor: 'sim', rotulo: 'Confirmar', classe: 'btn-primario' }]))) return;
    try { await db.atualizar('lancamentos', l.id, { chave_dedup: `conf:${l.id}` }); l.chave_dedup = `conf:${l.id}`; rerender(); } catch (err) { toast(err.message, 'erro'); }
  });
  el.querySelectorAll('[data-sit]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    const l = S.lancs.find((x) => x.id === b.dataset.sit);
    const nova = l.situacao === 'pendente' ? (l.tipo === 'entrada' ? 'recebido' : 'pago') : 'pendente';
    b.disabled = true;
    try {
      await db.atualizar('lancamentos', l.id, { situacao: nova });
      l.situacao = nova;
      rerender();
    } catch (err) { toast(err.message, 'erro'); b.disabled = false; }
  });
}
