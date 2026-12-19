// v1.6.11.1: bloco "✅ Checklist de importações" (tela Importar) e faixa do Painel.
import { S } from '../state.js';
import { prefs, salvarPrefs } from '../prefs.js';
import { hoje, fmtData, MESES } from '../calc.js';
import { esc, toast, modal } from '../ui.js';
import { checklistDoMes, pendenciasAte, itensDoChecklist, lerDias, TIPO_CK } from '../checklist.js';

let refAberta = null; // mês mostrado (AAAA-MM)

export const cfgChecklist = () => (prefs().checklist && typeof prefs().checklist === 'object' ? prefs().checklist : {});
export const dadosChecklist = () => ({ contas: S.contas, cartoes: S.cartoes, investimentos: S.investimentos || [], lotes: S.lotes, lancs: S.lancs, historico: S.invHist || [] });
export const pendenciasChecklist = () => pendenciasAte(dadosChecklist(), cfgChecklist(), hoje());

const curto = (iso) => (iso ? fmtData(iso).slice(0, 5) : '');
const nomeMes = (ref) => `${MESES[Number(ref.slice(5, 7)) - 1]} de ${ref.slice(0, 4)}`;
const somaMes = (ref, n) => { const d = new Date(Date.UTC(+ref.slice(0, 4), +ref.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

function periodo(l) {
  if (l.item.tipo === 'fatura') return `venc. ${curto(l.venc)}`;
  if (l.item.tipo === 'saldo') return `fim de ${MESES[(Number(l.data.slice(5, 7)) + 10) % 12].toLowerCase()}`;
  return `${curto(l.ini)} a ${curto(l.fim)}`;
}

function linhaHTML(l) {
  const t = TIPO_CK[l.item.tipo];
  const ic = { ok: '✅', hoje: '⏳', atrasado: '🔴', futuro: '⚪', antes: '⚪' }[l.status];
  let fim;
  if (l.status === 'ok') {
    fim = `<span class="selo bom">${l.manual ? 'Marcado' : l.item.tipo === 'saldo' ? 'Conferido' : 'Importado'}${l.quando ? ' ' + curto(l.quando) : ''}</span>`
      + (l.manual ? ` <button class="btn btn-peq" data-ck-desfazer="${esc(l.chave)}">Desfazer</button>` : '');
  } else if (l.status === 'futuro' || l.status === 'antes') {
    fim = `<span class="dica">${l.status === 'antes' ? 'antes do checklist' : 'ainda não'}</span>`;
  } else {
    const acao = l.item.tipo === 'saldo'
      ? `<a class="btn btn-peq" href="#/patrimonio">🔄 Conferir saldo</a>`
      : `<button class="btn btn-peq" data-ck-importar="${esc(l.chave)}">📥 Importar</button>`;
    fim = `${acao} <button class="btn btn-peq" data-ck-trouxe="${esc(l.chave)}">✅ Trouxe</button>`;
  }
  const atraso = l.status === 'atrasado' ? ` · <b class="neg">${l.dias} dia(s) de atraso</b>` : l.status === 'hoje' ? ' · <b class="ck-hoje">é hoje</b>' : '';
  return `<div class="ck-linha ck-${l.status}" data-ck="${esc(l.chave)}">
    <span class="ck-ic" aria-hidden="true">${ic}</span>
    <div class="ck-meio"><a href="#/importacoes" data-ck-hist="${esc(l.item.id)}">${t.icone} ${esc(l.item.nome)}</a>
      <small class="dica">${periodo(l)} · ${esc(t.como)}${atraso}</small></div>
    <div class="ck-fim">${fim}</div></div>`;
}

/** HTML do bloco. aoImportar(linha) abre a escolha do arquivo já com o destino certo. */
export function checklistHTML() {
  const ref = refAberta || hoje().slice(0, 7);
  const r = checklistDoMes(dadosChecklist(), cfgChecklist(), ref, hoje());
  const pend = r.pendentes.length;
  const pct = r.total ? Math.round((r.feitos / r.total) * 100) : 0;
  const porDia = new Map();
  for (const l of r.linhas) { if (!porDia.has(l.data)) porDia.set(l.data, []); porDia.get(l.data).push(l); }
  return `
    <div class="ck-topo">
      <div><h2>✅ Checklist de importações</h2><p class="dica">O que trazer em cada dia. O ✅ é automático quando você importa o arquivo; print de saldo marca ao conferir o saldo da caixinha (ou em “✅ Trouxe”).</p></div>
      <div class="ck-num"><b data-ck-contador>${r.feitos} de ${r.total}</b><small class="${pend ? 'neg' : 'pos'}">${pend ? `${pend} pendente(s)` : 'nada pendente'}</small></div>
    </div>
    <div class="ck-nav">
      <button class="btn btn-peq" data-ck-mes="-1" aria-label="Mês anterior">‹</button><b data-ck-ref>${nomeMes(ref)}</b><button class="btn btn-peq" data-ck-mes="1" aria-label="Próximo mês">›</button>
      <span class="espaco"></span><button class="btn btn-peq" data-ck-ajustar>⚙️ Ajustar dias</button>
    </div>
    <div class="barra ck-barra"><div class="barra-preench" style="width:${pct}%"></div></div>
    ${r.linhas.length ? [...porDia.entries()].map(([d, ls]) => `<div class="ck-dia"><h3>Dia ${Number(d.slice(8, 10))}${d === hoje() ? ' · hoje' : ''}</h3>${ls.map(linhaHTML).join('')}</div>`).join('')
      : '<p class="dica">Nenhum item. Toque em ⚙️ Ajustar dias para escolher o que acompanhar.</p>'}`;
}

export function ligarChecklist(el, aoImportar, rerender) {
  const r = () => checklistDoMes(dadosChecklist(), cfgChecklist(), refAberta || hoje().slice(0, 7), hoje());
  el.querySelectorAll('[data-ck-mes]').forEach((b) => b.onclick = () => { refAberta = somaMes(refAberta || hoje().slice(0, 7), Number(b.dataset.ckMes)); rerender(); });
  el.querySelectorAll('[data-ck-importar]').forEach((b) => b.onclick = () => { const l = r().linhas.find((x) => x.chave === b.dataset.ckImportar); if (l) aoImportar(l); });
  el.querySelectorAll('[data-ck-trouxe]').forEach((b) => b.onclick = async () => {
    const cfg = cfgChecklist();
    await salvarPrefs({ checklist: { ...cfg, marcas: { ...(cfg.marcas || {}), [b.dataset.ckTrouxe]: { em: hoje() } } } });
    toast('Marcado como trazido.'); rerender();
  });
  el.querySelectorAll('[data-ck-desfazer]').forEach((b) => b.onclick = async () => {
    const cfg = cfgChecklist(); const marcas = { ...(cfg.marcas || {}) }; delete marcas[b.dataset.ckDesfazer];
    await salvarPrefs({ checklist: { ...cfg, marcas } }); rerender();
  });
  el.querySelectorAll('[data-ck-hist]').forEach((a) => a.onclick = () => { sessionStorage.setItem('hiDestino', a.dataset.ckHist.replace(/^(corretora|conta):/, 'conta:')); });
  el.querySelector('[data-ck-ajustar]')?.addEventListener('click', () => abrirAjuste(rerender));
}

function abrirAjuste(rerender) {
  const cfg = cfgChecklist();
  const itens = itensDoChecklist(dadosChecklist(), cfg);
  modal('⚙️ Dias do checklist', `
    <p class="dica">Escreva os dias do mês em que cada item deve ser trazido (ex.: 1, 11, 21). Desmarque “mostrar” para tirar o item do checklist.</p>
    <div class="ck-ajuste">${itens.map((i) => `<div class="ck-aj-linha">
      <span>${TIPO_CK[i.tipo].icone} ${esc(i.nome)}</span>
      <input data-aj-dias="${esc(i.id)}" value="${i.dias.join(', ')}" inputmode="numeric" aria-label="Dias de ${esc(i.nome)}">
      <label class="check"><input type="checkbox" data-aj-mostrar="${esc(i.id)}" ${i.oculto ? '' : 'checked'}> mostrar</label></div>`).join('')}</div>
    <div class="acoes"><span class="espaco"></span><button class="btn btn-primario" data-aj-salvar>Salvar</button></div>`, (m, fechar) => {
    m.querySelector('[data-aj-salvar]').onclick = async () => {
      const novos = {};
      for (const i of itens) {
        const dias = lerDias(m.querySelector(`[data-aj-dias="${CSS.escape(i.id)}"]`).value);
        if (!dias.length) return toast(`Informe ao menos um dia para ${i.nome}.`, 'erro');
        novos[i.id] = { dias, oculto: !m.querySelector(`[data-aj-mostrar="${CSS.escape(i.id)}"]`).checked };
      }
      await salvarPrefs({ checklist: { ...cfg, itens: novos } });
      fechar(); toast('Checklist ajustado.'); rerender();
    };
  });
}

/** Faixa do Painel */
export function faixaChecklistHTML() {
  const p = pendenciasChecklist();
  if (!p.length) return '';
  return `<a class="aviso-perdas aviso-checklist" href="#/importar" data-checklist-painel>📋 <span><b>${p.length}</b> item(ns) para trazer ao app: ${p.slice(0, 3).map((l) => esc(l.item.nome)).join(', ')}${p.length > 3 ? '…' : ''}.</span><small>ver checklist →</small></a>`;
}
