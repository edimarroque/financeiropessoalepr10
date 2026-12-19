// Tela: Onde estou perdendo dinheiro (v1.6.12.1) — juros, IOF, multas, tarifas, duplicados, assinaturas repetidas
// e gastos acima do padrão; botão "É necessário para mim" para parar de apontar um gasto/estabelecimento.
import { S, nomeCategoria } from '../state.js';
import { fmtData, MESES_CURTOS, nomeMes } from '../calc.js';
import { esc, brl, toast } from '../ui.js';
import { periodoHTML, ligarPeriodo, rotuloPeriodo } from '../components/periodo.js';
import { barras } from '../components/graficos.js';
import { prefs, salvarPrefs } from '../prefs.js';
import { analisarPerdas, TIPOS_PERDA } from '../perdas.js';
import { abrirFormLancamento } from './form-lancamento.js';
import { analisarCasos, aplicarStatus, contestacaoAntiga, GRUPOS_ANALISE } from '../analise.js';

// v1.6.12.6: seção "🔍 Análise" — só acompanhamento; os botões guardam o status nas preferências, nunca mudam lançamentos
export const statusAnalise = () => (prefs().analise && typeof prefs().analise === 'object' ? prefs().analise : {});
let abaAnalise = 'abertos', grupoAnalise = '', soCartao = false;
/** Casos da Análise no período (usado no Painel) */
export function casosNoPeriodo() { return analisarCasos(S.lancs, S.categorias, refsPeriodo(), statusAnalise(), { cartoes: S.cartoes, contas: S.contas }); }
const STATUS_TXT = { contestar: '⚠️ Em contestação', resolvido: '✔️ Resolvido', ok: '✅ É isso mesmo' };

const CORES_GRUPO = { duplicidade: '#e11d48', reajuste: '#f59e0b', nova: '#6366f1', estranho: '#0ea5e9', parcela: '#14b8a6' };
const CURTO = { duplicidade: 'Duplicidade', reajuste: 'Reajuste', nova: 'Nova cobrança', estranho: 'Fora do normal', parcela: 'Parcela' };
let abertoCaso = '';

function casoHTML(c, hoje) {
  const antiga = c.status === 'contestar' && contestacaoAntiga(c.info, hoje);
  const g = GRUPOS_ANALISE[c.grupo];
  const l0 = c.lancs[c.lancs.length - 1];
  const origens = [...new Set(c.lancs.map((l) => l.origem).filter(Boolean))].join(' + ');
  const botoes = c.status === 'aberto'
    ? `<button class="btn btn-peq bt-ok" data-acao="ok" title="Não apontar mais este caso">✅ É isso mesmo</button><button class="btn btn-peq bt-contestar" data-acao="contestar" title="Acompanhar a contestação (não muda o lançamento)">⚠️ Vou contestar</button><button class="btn btn-peq" data-acao="resolvido">✔️ Resolvido</button>`
    : c.status === 'contestar'
      ? `<button class="btn btn-peq bt-ok" data-acao="resolvido">✔️ Resolvido</button><button class="btn btn-peq" data-acao="desfazer">↩️ Desfazer</button>`
      : `<button class="btn btn-peq" data-acao="desfazer">↩️ Desfazer</button>`;
  return `<details class="caso-analise${antiga ? ' caso-antigo' : ''}" data-caso="${esc(c.chave)}" style="--cg:${CORES_GRUPO[c.grupo]}" ${abertoCaso === c.chave ? 'open' : ''}>
    <summary class="caso-linha">
      <span class="caso-ic">${g.icone}</span>
      <span class="caso-txt"><b class="caso-nome">${esc(c.nome)}</b><small class="caso-resumo">${esc(c.motivo)}</small>
        <small class="caso-meta"><span class="caso-tag">${CURTO[c.grupo]}</span>${l0 ? fmtData(l0.data) : ''}${origens ? ` · ${esc(origens)}` : ''}${S.mes ? '' : ` · ${nomeMes(c.ref)}`}${c.status === 'contestar' ? ` · <span class="caso-st">⚠️ contestando${antiga ? ' há +30 dias' : ''}</span>` : ''}</small></span>
      <span class="caso-valor">${brl(c.valor)}<small>${c.grupo === 'reajuste' ? 'a mais/mês' : c.grupo === 'estranho' ? 'conferir' : 'a mais'}</small></span>
      <span class="caso-seta">›</span>
    </summary>
    <div class="caso-corpo">
      <ul class="caso-lancs">${c.lancs.map((l) => `<li><span class="cl-data">${fmtData(l.data)}</span><button class="btn-link cl-nome" data-abrir="${l.id}" title="Abrir o lançamento">${esc(l.texto)}</button><span class="cl-orig">${esc(l.origem || '')}</span><b>${brl(l.valor)}</b></li>`).join('')}</ul>
      ${c.status !== 'aberto' ? `<p class="caso-status">${STATUS_TXT[c.status]} em ${fmtData(c.info?.em)}${c.info?.contestadoEm ? ` · contestado em ${fmtData(c.info.contestadoEm)}` : ''}${antiga ? ' · <b>aberta há mais de 30 dias</b>' : ''}${c.info?.nota ? ` · “${esc(c.info.nota)}”` : ''}</p>` : ''}
      ${c.status === 'ok' ? '' : `<input class="caso-nota" type="text" maxlength="140" placeholder="${c.status === 'contestar' ? 'Como resolveu? (ex.: estornado, era correto)' : 'Nota opcional (ex.: protocolo, liguei dia 19)'}" value="">`}
      <div class="caso-acoes">${botoes}</div>
    </div></details>`;
}

function analiseHTML() {
  const a = analisarCasos(S.lancs, S.categorias, refsPeriodo(), statusAnalise(), { cartoes: S.cartoes, contas: S.contas, soCartao });
  const hoje = new Date().toISOString().slice(0, 10);
  const base = abaAnalise === 'contestar' ? a.contestar : abaAnalise === 'fechados' ? a.fechados : a.abertos;
  const lista = base.filter((c) => !grupoAnalise || c.grupo === grupoAnalise);
  const grupos = Object.keys(GRUPOS_ANALISE).map((g) => ({ g, itens: lista.filter((c) => c.grupo === g) })).filter((x) => x.itens.length);
  const tile = (g) => { const n = base.filter((c) => c.grupo === g).length; const x = GRUPOS_ANALISE[g];
    return `<button class="an-tile ${grupoAnalise === g ? 'sel' : ''} ${n ? '' : 'zero'}" data-grupo-analise="${grupoAnalise === g ? '' : g}" style="--cg:${CORES_GRUPO[g]}" title="${esc(x.dica)}"><span class="an-ic">${x.icone}</span><b>${n}</b><small>${esc(x.nome)}</small></button>`; };
  return `<section class="analise" id="analise" data-analise>
    <div class="an-cab">
      <div><h2>🔍 Análise — está tudo certo?</h2><p class="dica">Só acompanhamento: os botões guardam onde está cada caso e nunca alteram lançamentos.</p></div>
      ${a.contestar.length ? `<div class="an-disputa"><small>em disputa</small><b>${brl(a.emDisputa)}</b></div>` : ''}
    </div>
    <div class="an-barra">
      <div class="seg-peq an-seg">
        <button class="${abaAnalise === 'abertos' ? 'sel' : ''}" data-aba-analise="abertos">Para analisar <span class="an-n">${a.abertos.length}</span></button>
        <button class="${abaAnalise === 'contestar' ? 'sel' : ''}" data-aba-analise="contestar"><span class="an-em">Em c</span><span class="an-c">C</span>ontestação <span class="an-n">${a.contestar.length}</span></button>
        <button class="${abaAnalise === 'fechados' ? 'sel' : ''}" data-aba-analise="fechados">Resolvidos <span class="an-n">${a.fechados.length}</span></button>
      </div>
      <label class="chk-analise"><input type="checkbox" data-so-cartao ${soCartao ? 'checked' : ''}> só cartões de crédito</label>
    </div>
    <div class="an-tiles">${Object.keys(GRUPOS_ANALISE).map(tile).join('')}</div>
    ${grupoAnalise ? `<p class="an-filtro">Mostrando só <b>${esc(GRUPOS_ANALISE[grupoAnalise].nome)}</b> · <button class="btn-link" data-grupo-analise="">ver todos</button></p>` : ''}
    ${grupos.length ? grupos.map(({ g, itens }) => `<div class="an-grupo" style="--cg:${CORES_GRUPO[g]}"><h3>${GRUPOS_ANALISE[g].icone} ${esc(GRUPOS_ANALISE[g].nome)} <span>${itens.length}</span></h3><div class="lista-casos">${itens.map((c) => casoHTML(c, hoje)).join('')}</div></div>`).join('')
      : `<div class="an-vazio">${abaAnalise === 'abertos' ? '🎉 Nada fora do normal neste período.' : 'Nenhum caso aqui.'}</div>`}
  </section>`;
}

function ligarAnalise(el, rerender) {
  el.querySelectorAll('[data-aba-analise]').forEach((b) => b.onclick = () => { abaAnalise = b.dataset.abaAnalise; rerender(); });
  el.querySelectorAll('[data-grupo-analise]').forEach((b) => b.onclick = () => { grupoAnalise = b.dataset.grupoAnalise; rerender(); });
  el.querySelectorAll('details.caso-analise').forEach((d) => d.addEventListener('toggle', () => { if (d.open) { abertoCaso = d.dataset.caso; el.querySelectorAll('details.caso-analise[open]').forEach((o) => { if (o !== d) o.open = false; }); } else if (abertoCaso === d.dataset.caso) abertoCaso = ''; }));
  const chk = el.querySelector('[data-so-cartao]'); if (chk) chk.onchange = () => { soCartao = chk.checked; rerender(); };
  const casos = analisarCasos(S.lancs, S.categorias, refsPeriodo(), statusAnalise(), { cartoes: S.cartoes, contas: S.contas }).casos;
  el.querySelectorAll('[data-caso] [data-acao]').forEach((b) => b.onclick = async () => {
    const li = b.closest('[data-caso]'); const caso = casos.find((c) => c.chave === li.dataset.caso); if (!caso) return;
    b.disabled = true;
    const nota = li.querySelector('.caso-nota')?.value.trim() || '';
    await salvarPrefs({ analise: aplicarStatus(statusAnalise(), caso, b.dataset.acao, nota) });
    toast({ ok: 'Conferido: este caso não será mais apontado.', contestar: 'Foi para “Em contestação”. O lançamento não foi alterado.', resolvido: 'Marcado como resolvido.', desfazer: 'Voltou para “Para analisar”.' }[b.dataset.acao]);
    rerender();
  });
}

export const necessarios = () => (Array.isArray(prefs().necessarios) ? prefs().necessarios : []);
const refsDoAno = (ano) => Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
const refsPeriodo = () => (S.mes ? [`${S.ano}-${String(S.mes).padStart(2, '0')}`] : refsDoAno(S.ano));

/** Total perdido no período escolhido (usado no Painel) */
export function perdidoNoPeriodo() { return analisarPerdas(S.lancs, S.categorias, refsPeriodo(), necessarios()); }

async function marcar(item, tipo, nome) {
  const lista = necessarios().filter((n) => n.chave !== item);
  lista.push({ chave: item, tipo, nome, em: new Date().toISOString().slice(0, 10) });
  await salvarPrefs({ necessarios: lista });
}
async function desmarcar(chave) { await salvarPrefs({ necessarios: necessarios().filter((n) => n.chave !== chave) }); }

const botaoNec = (chave, tipo, nome) => `<button class="btn btn-peq btn-nec" data-nec="${esc(chave)}" data-nec-tipo="${esc(tipo)}" data-nec-nome="${esc(nome)}" title="Parar de apontar este gasto/estabelecimento">✅ É necessário para mim</button>`;

export function render(el) {
  const refs = refsPeriodo();
  const a = analisarPerdas(S.lancs, S.categorias, refs, necessarios());
  const ano = S.mes ? analisarPerdas(S.lancs, S.categorias, refsDoAno(S.ano), necessarios()) : a;
  const mesesAno = refsDoAno(S.ano).filter((r) => r <= new Date().toISOString().slice(0, 7));
  const comPerda = mesesAno.filter((r) => (ano.porMes.get(r) || 0) > 0);
  const media = comPerda.length ? ano.total / mesesAno.length : 0;
  const porTipo = Object.keys(TIPOS_PERDA).map((t) => ({ t, itens: a.itens.filter((i) => i.tipo === t) })).filter((x) => x.itens.length)
    .map((x) => ({ ...x, total: x.itens.reduce((s, i) => s + i.valor, 0) })).sort((x, y) => y.total - x.total);
  const vilao = porTipo[0];
  const marc = necessarios();
  el.innerHTML = `
    <div class="topo-tela"><div><h1>Onde estou perdendo dinheiro</h1><p class="dica">${esc(rotuloPeriodo())} · juros, IOF, multas, tarifas, duplicados e assinaturas repetidas · <a href="#/perdas" data-ir-analise>🔍 Análise: ${casosNoPeriodo().abertos.length} para conferir</a></p></div>${periodoHTML()}</div>
    <section class="kpis">
      <div class="kpi kpi-desp"><small>Perdido ${S.mes ? 'no mês' : 'no ano'}</small><b>${brl(a.total)}</b><span>${a.itens.length} gasto(s) apontado(s)</span></div>
      <div class="kpi kpi-desp"><small>Perdido em ${S.ano}</small><b>${brl(ano.total)}</b><span>média ${brl(media)} por mês</span></div>
      <div class="kpi kpi-saldo"><small>Maior vilão</small><b>${vilao ? `${TIPOS_PERDA[vilao.t].icone} ${TIPOS_PERDA[vilao.t].nome}` : '—'}</b><span>${vilao ? brl(vilao.total) : 'nada apontado 🎉'}</span></div>
      <div class="kpi kpi-contas"><small>Acima do padrão</small><b>${brl(a.acima.reduce((s, x) => s + x.aMais, 0))}</b><span>${a.acima.length} categoria(s) · a mais que a média</span></div>
    </section>
    <section class="cartao-bloco perdas-graf"><h2>Perdido por mês em ${S.ano}</h2>
      ${ano.total ? barras(mesesAno.map((r) => MESES_CURTOS[Number(r.slice(5)) - 1]), [{ nome: 'Perdido', cor: '#e11d48', valores: mesesAno.map((r) => ano.porMes.get(r) || 0) }], { altura: 180, destaque: S.mes ? S.mes - 1 : -1 }) : '<p class="dica">Nenhuma perda encontrada no ano. 🎉</p>'}
    </section>
    <div class="grade-perdas">
    ${porTipo.map(({ t, itens, total }) => `<section class="cartao-bloco perda-bloco" data-tipo="${t}"><div class="cab-lista"><h2>${TIPOS_PERDA[t].icone} ${TIPOS_PERDA[t].nome}</h2><span class="pill pill-vermelha">${brl(total)}</span></div>
      <p class="dica">${TIPOS_PERDA[t].dica}</p>
      <ul class="lista-perdas">${itens.map((i) => `<li><button class="btn-link perda-nome" data-abrir="${i.ids[0]}" title="Abrir o lançamento">${esc(i.nome)}</button><small>${fmtData(i.data)}${S.mes ? '' : ` · ${nomeMes(i.ref)}`}</small><b class="neg">${brl(i.valor)}</b>${botaoNec(i.chave, t, i.nome)}</li>`).join('')}</ul></section>`).join('')}
    ${a.acima.length ? `<section class="cartao-bloco perda-bloco" data-acima><div class="cab-lista"><h2>📈 Gastos acima do padrão</h2></div>
      <p class="dica">Categoria que passou 50% (e pelo menos R$ 50) da média dos 3 meses anteriores. Não soma no “perdido” — é para você conferir.</p>
      <ul class="lista-perdas">${a.acima.map((x) => `<li><span class="perda-nome">${esc(nomeCategoria(x.categoria.id))}</span><small>${S.mes ? '' : nomeMes(x.ref) + ' · '}${brl(x.valor)} × média ${brl(x.media)}</small><b class="neg">+${brl(x.aMais)}</b>${botaoNec(x.chave, 'padrao', nomeCategoria(x.categoria.id))}</li>`).join('')}</ul></section>` : ''}
    ${a.assinaturas.length ? `<section class="cartao-bloco perda-bloco" data-assinaturas><div class="cab-lista"><h2>📺 Assinaturas — ainda usa todas?</h2><span class="pill">${brl(a.assinaturas.reduce((s, x) => s + x.valor, 0))}</span></div>
      <p class="dica">Não soma no “perdido”. Marque as que você usa para sumirem desta lista.</p>
      <ul class="lista-perdas">${a.assinaturas.map((x) => `<li><span class="perda-nome">${esc(x.nome)}</span><small>${S.mes ? '' : nomeMes(x.ref) + ' · '}${x.qtd}×</small><b>${brl(x.valor)}</b>${botaoNec(x.chave, 'revisar', x.nome)}</li>`).join('')}</ul></section>` : ''}
    </div>
    ${!porTipo.length && !a.acima.length && !a.assinaturas.length ? '<div class="vazio"><p>🎉 Nenhuma perda neste período.</p></div>' : ''}
    ${analiseHTML()}
    <details class="cartao-bloco" data-marcados ${marc.length ? '' : 'hidden'}><summary><b>✅ Marcados como necessários (${marc.length})</b> <small>— não são mais apontados; desfaça quando quiser</small></summary>
      <ul class="lista-perdas">${marc.map((n) => `<li><span class="perda-nome">${esc(n.nome || n.chave)}</span><small>${esc(TIPOS_PERDA[n.tipo]?.nome || (n.tipo === 'padrao' ? 'Acima do padrão' : 'Assinatura'))} · marcado em ${fmtData(n.em)}</small><button class="btn btn-peq" data-desfazer="${esc(n.chave)}">↩️ Desfazer</button></li>`).join('')}</ul></details>`;
  const rerender = () => render(el);
  ligarPeriodo(el, rerender);
  ligarAnalise(el, rerender);
  const ir = el.querySelector('[data-ir-analise]'); if (ir) ir.onclick = (e) => { e.preventDefault(); el.querySelector('#analise')?.scrollIntoView({ behavior: 'smooth' }); };
  el.querySelectorAll('[data-nec]').forEach((b) => b.onclick = async () => { b.disabled = true; await marcar(b.dataset.nec, b.dataset.necTipo, b.dataset.necNome); toast('Marcado como necessário: não será mais apontado.'); rerender(); });
  el.querySelectorAll('[data-desfazer]').forEach((b) => b.onclick = async () => { b.disabled = true; await desmarcar(b.dataset.desfazer); toast('Voltou a ser apontado.'); rerender(); });
  el.querySelectorAll('[data-abrir]').forEach((b) => b.onclick = () => abrirFormLancamento(S.lancs.find((l) => l.id === b.dataset.abrir), rerender));
}
