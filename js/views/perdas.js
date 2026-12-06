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
    <div class="topo-tela"><div><h1>Onde estou perdendo dinheiro</h1><p class="dica">${esc(rotuloPeriodo())} · juros, IOF, multas, tarifas, duplicados e assinaturas repetidas</p></div>${periodoHTML()}</div>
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
    ${!porTipo.length && !a.acima.length && !a.assinaturas.length ? '<div class="vazio"><p>🎉 Nada apontado neste período.</p></div>' : ''}
    <details class="cartao-bloco" data-marcados ${marc.length ? '' : 'hidden'}><summary><b>✅ Marcados como necessários (${marc.length})</b> <small>— não são mais apontados; desfaça quando quiser</small></summary>
      <ul class="lista-perdas">${marc.map((n) => `<li><span class="perda-nome">${esc(n.nome || n.chave)}</span><small>${esc(TIPOS_PERDA[n.tipo]?.nome || (n.tipo === 'padrao' ? 'Acima do padrão' : 'Assinatura'))} · marcado em ${fmtData(n.em)}</small><button class="btn btn-peq" data-desfazer="${esc(n.chave)}">↩️ Desfazer</button></li>`).join('')}</ul></details>`;
  const rerender = () => render(el);
  ligarPeriodo(el, rerender);
  el.querySelectorAll('[data-nec]').forEach((b) => b.onclick = async () => { b.disabled = true; await marcar(b.dataset.nec, b.dataset.necTipo, b.dataset.necNome); toast('Marcado como necessário: não será mais apontado.'); rerender(); });
  el.querySelectorAll('[data-desfazer]').forEach((b) => b.onclick = async () => { b.disabled = true; await desmarcar(b.dataset.desfazer); toast('Voltou a ser apontado.'); rerender(); });
  el.querySelectorAll('[data-abrir]').forEach((b) => b.onclick = () => abrirFormLancamento(S.lancs.find((l) => l.id === b.dataset.abrir), rerender));
}
