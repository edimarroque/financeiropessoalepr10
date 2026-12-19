// Tela: Histórico de importações (v1.6.11) — lista, filtros, linha do tempo com buracos, gráficos e detalhe
import * as db from '../db.js';
import { S, cartaoPorId, contaPorId, recarregarLotes } from '../state.js';
import { hoje, fmtData, somarMeses, MESES_CURTOS, partes } from '../calc.js';
import { esc, brl, toast, modal, comCarregando } from '../ui.js';
import { barras, rosca } from '../components/graficos.js';
import { infosLotes, coberturas, filtrarInfos, repetidosDoLote, TIPO_ROT, FONTE_ROT, STATUS_ROT, BURACO_DIAS } from '../importacoes.js';
import { desfazer, reimportarDoDrive } from './importar.js';

const filtros = { destino: '', tipo: '', status: '', fonte: '', de: '', ate: '' };
let telegramIds = null; // lotes que vieram da caixa do Telegram (importações antigas, sem a coluna "fonte")

const nomeDestino = (ch) => {
  const [t, id] = String(ch).split(':');
  return t === 'cartao' ? `💳 ${cartaoPorId(id)?.nome || 'cartão excluído'}` : `🏦 ${contaPorId(id)?.nome || 'conta excluída'}`;
};
const mesCurto = (ref) => { const { y, m } = partes(ref + '-01'); return `${MESES_CURTOS[m - 1]}/${String(y).slice(2)}`; };
const urlDrive = (id) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
const fmtPeriodo = (i) => (i.ini ? (i.ini === i.fim ? fmtData(i.ini) : `${fmtData(i.ini)} a ${fmtData(i.fim)}`) : '—');
const seloStatus = (s) => `<span class="selo ${s === 'ok' ? 'bom' : s === 'diferenca' ? 'ruim' : 'neutro'}">${STATUS_ROT[s] || s}</span>`;

export function render(el) {
  // v1.6.11.1: vindo do checklist, abre já filtrado na conta/cartão
  try { const d = sessionStorage.getItem('hiDestino'); if (d) { sessionStorage.removeItem('hiDestino'); Object.keys(filtros).forEach((k) => filtros[k] = ''); filtros.destino = d; } } catch { /* */ }
  if (telegramIds === null) {
    telegramIds = new Set();
    db.listar('caixa_entrada', 'created_at', false)
      .then((cx) => { telegramIds = new Set(cx.filter((c) => c.lote_id).map((c) => c.lote_id)); if (el.isConnected && location.hash.includes('importacoes')) render(el); })
      .catch(() => {});
  }
  const todas = infosLotes(S.lotes, S.lancs, telegramIds);
  const infos = filtrarInfos(todas, filtros);
  const cobs = coberturas(todas, hoje()).filter((c) => !filtros.destino || c.chave === filtros.destino)
    .sort((a, b) => a.tipo.localeCompare(b.tipo) * -1 || nomeDestino(a.chave).localeCompare(nomeDestino(b.chave)));
  const destinos = [...new Set(todas.flatMap((i) => i.destinos.map((d) => d.chave)))].sort((a, b) => nomeDestino(a).localeCompare(nomeDestino(b)));
  const tipos = [...new Set(todas.map((i) => i.tipo))];
  const cont = (s) => infos.filter((i) => i.status === s).length;
  const nBuracos = cobs.reduce((t, c) => t + c.buracos.length, 0);
  const opt = (v, rot, atual) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(rot)}</option>`;

  el.innerHTML = `
    <div class="topo-tela"><h1>📜 Histórico de importações</h1><a class="btn btn-peq" href="#/importar">📥 Importar</a></div>
    <section class="kpis">
      <div class="kpi"><small>Importações</small><b data-hi-n>${infos.length}</b><span>${infos.filter((i) => i.lote.drive_file_id).length} com o arquivo no Drive</span></div>
      <div class="kpi"><small>Lançamentos</small><b>${infos.reduce((t, i) => t + i.n, 0)}</b><span>importados nestes arquivos</span></div>
      <div class="kpi kpi-desp"><small>Saídas</small><b>${brl(infos.reduce((t, i) => t + i.saidas, 0))}</b><span>entradas ${brl(infos.reduce((t, i) => t + i.entradas, 0))}</span></div>
      <div class="kpi"><small>Conferência</small><b>✅ ${cont('ok')} · ⚠️ ${cont('diferenca')} · ⏳ ${cont('revisar')}</b><span>${nBuracos ? `🕳️ ${nBuracos} possível(is) buraco(s) de datas` : 'sem buracos de datas'}</span></div>
    </section>

    <details class="filtros" ${Object.values(filtros).some(Boolean) ? 'open' : ''}>
      <summary>🔎 Filtros${Object.values(filtros).some(Boolean) ? ' (ativos)' : ''}</summary>
      <div class="filtros-grade">
        <label>Conta/cartão <select data-f="destino">${opt('', 'Todos')}${destinos.map((d) => opt(d, nomeDestino(d), filtros.destino)).join('')}</select></label>
        <label>Tipo <select data-f="tipo">${opt('', 'Todos')}${tipos.map((t) => opt(t, TIPO_ROT[t] || t, filtros.tipo)).join('')}</select></label>
        <label>Status <select data-f="status">${opt('', 'Todos')}${Object.keys(STATUS_ROT).map((s) => opt(s, STATUS_ROT[s], filtros.status)).join('')}</select></label>
        <label>Origem <select data-f="fonte">${opt('', 'Todas')}${['pagina', 'telegram', 'drive'].map((s) => opt(s, FONTE_ROT[s], filtros.fonte)).join('')}${opt('-', FONTE_ROT[''], filtros.fonte)}</select></label>
        <label>Importado de <input type="date" data-f="de" value="${filtros.de}"></label>
        <label>até <input type="date" data-f="ate" value="${filtros.ate}"></label>
      </div>
      ${Object.values(filtros).some(Boolean) ? '<div class="acoes"><button class="btn btn-peq" data-limpar>Limpar filtros</button></div>' : ''}
    </details>

    <section class="cartao-bloco">
      <div class="cab-lista"><h2>🗓️ Linha do tempo por conta/cartão</h2>
        <p class="dica">Verde = período importado · vermelho = possível buraco (conta: mais de ${BURACO_DIAS} dias sem extrato; cartão: fatura do mês que falta) · amarelo = desde o último extrato até hoje.</p></div>
      ${linhaDoTempo(cobs)}
      ${buracosLista(cobs)}
    </section>

    <div class="grade2">
      <section class="cartao-bloco"><h2>📊 Valores importados por mês</h2><p class="dica">Pela data dos lançamentos · entre parênteses, quantos lançamentos.</p>${graficoMeses(infos)}</section>
      <section class="cartao-bloco"><h2>🍩 Por origem</h2><p class="dica">Valor movimentado (entradas + saídas) por onde o arquivo chegou.</p>${graficoOrigem(infos)}</section>
    </div>

    <section class="cartao-bloco">
      <h2>Importações (${infos.length})</h2>
      ${infos.length ? `<div class="tabela-rolagem"><table class="tabela" data-hi-tabela>
        <thead><tr><th>Importado em</th><th>Conta/cartão</th><th>Arquivo</th><th>Período</th><th class="num">Qtd</th><th class="num">Entradas</th><th class="num">Saídas</th><th>Origem</th><th>Status</th></tr></thead>
        <tbody>${infos.map((i) => `<tr class="clicavel" data-hi="${i.id}">
          <td>${new Date(i.criado).toLocaleDateString('pt-BR')}<br><small class="dica">${TIPO_ROT[i.tipo] || i.tipo}</small></td>
          <td>${i.destinos.length ? i.destinos.slice(0, 2).map((d) => esc(nomeDestino(d.chave))).join('<br>') + (i.destinos.length > 2 ? `<br><small class="dica">+${i.destinos.length - 2}</small>` : '') : '—'}</td>
          <td class="hi-arq">${esc(i.arquivo || '—')}${i.lote.drive_file_id ? ' <span title="Arquivo no Drive">📁</span>' : ''}</td>
          <td>${fmtPeriodo(i)}${i.tipo === 'fatura' && i.destinos[0]?.vencs?.length === 1 ? `<br><small class="dica">fatura de ${mesCurto(i.destinos[0].vencs[0])}</small>` : ''}</td><td class="num">${i.n}</td>
          <td class="num pos">${brl(i.entradas)}</td><td class="num neg">${brl(i.saidas)}</td>
          <td>${FONTE_ROT[i.fonte] || FONTE_ROT['']}</td><td>${seloStatus(i.status)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="dica">Nenhuma importação com estes filtros.</p>'}
    </section>`;

  el.querySelectorAll('[data-f]').forEach((c) => c.onchange = () => { filtros[c.dataset.f] = c.value; render(el); });
  el.querySelector('[data-limpar]')?.addEventListener('click', () => { Object.keys(filtros).forEach((k) => filtros[k] = ''); render(el); });
  el.querySelectorAll('[data-hi]').forEach((tr) => tr.onclick = () => abrirDetalhe(todas.find((i) => i.id === tr.dataset.hi), cobs, el));
  el.querySelectorAll('[data-tl-lote]').forEach((r) => r.onclick = () => { const i = todas.find((x) => x.id === r.dataset.tlLote); if (i) abrirDetalhe(i, cobs, el); });
}

// ---------------- linha do tempo (SVG) ----------------
function linhaDoTempo(cobs) {
  if (!cobs.length) return '<p class="dica">Nenhuma importação ainda.</p>';
  const fimRef = hoje();
  const datas = cobs.map((c) => (c.tipo === 'conta' ? c.ini : c.ini && c.ini + '-01')).filter(Boolean).sort();
  const limite = somarMeses(fimRef.slice(0, 7) + '-01', -11);
  let ini = datas[0] && datas[0] > limite ? datas[0].slice(0, 7) + '-01' : limite;
  const W = 900, rot = 170, topo = 24, alt = 30;
  const t0 = Date.parse(ini), t1 = Date.parse(fimRef) + 86400000;
  const x = (iso) => rot + (W - rot - 8) * Math.min(1, Math.max(0, (Date.parse(iso) - t0) / (t1 - t0)));
  const H = topo + cobs.length * alt + 6;
  let meses = '';
  for (let m = ini.slice(0, 7); m <= fimRef.slice(0, 7); m = somarMeses(m + '-01', 1).slice(0, 7)) {
    const xm = x(m + '-01');
    meses += `<line x1="${xm}" x2="${xm}" y1="${topo - 6}" y2="${H}" class="g-grade"/>${xm < W - 40 ? `<text x="${xm + 3}" y="${topo - 10}" class="g-rot">${mesCurto(m)}</text>` : ''}`;
  }
  const linhas = cobs.map((c, k) => {
    const y = topo + k * alt + 6, h = alt - 12;
    let barrasSvg = '';
    if (c.tipo === 'conta') {
      barrasSvg += c.segs.map((s) => `<rect x="${x(s.ini)}" y="${y}" width="${Math.max(3, x(s.fim) - x(s.ini) + (W - rot) / 365)}" height="${h}" rx="4" class="tl-ok clicavel" data-tl-lote="${s.loteId}"><title>${esc(`${fmtData(s.ini)} a ${fmtData(s.fim)} — toque para ver a importação`)}</title></rect>`).join('');
      barrasSvg += c.buracos.map((b) => `<rect x="${x(b.ini)}" y="${y}" width="${Math.max(3, x(b.fim) - x(b.ini) + (W - rot) / 365)}" height="${h}" rx="4" class="tl-buraco"><title>${esc(`Possível buraco: ${fmtData(b.ini)} a ${fmtData(b.fim)} (${b.dias} dias sem extrato)`)}</title></rect>`).join('');
      if (c.fim && c.fim < fimRef) barrasSvg += `<rect x="${x(c.fim) + 2}" y="${y}" width="${Math.max(3, x(fimRef) - x(c.fim))}" height="${h}" rx="4" class="tl-aberto"><title>${esc(`Sem extrato desde ${fmtData(c.fim)} (${c.semImportarDias} dia(s))`)}</title></rect>`;
    } else {
      const largM = (W - rot) / 13;
      barrasSvg += c.meses.map((m) => `<rect x="${x(m + '-01') + 2}" y="${y}" width="${largM - 4}" height="${h}" rx="4" class="tl-ok clicavel" data-tl-lote="${c.vencs.get(m)}"><title>${esc(`Fatura com vencimento em ${mesCurto(m)} importada — toque para ver`)}</title></rect>`).join('');
      barrasSvg += c.buracos.map((m) => `<rect x="${x(m + '-01') + 2}" y="${y}" width="${largM - 4}" height="${h}" rx="4" class="tl-buraco"><title>${esc(`Fatura de ${mesCurto(m)} não importada`)}</title></rect>`).join('');
    }
    return `<text x="0" y="${y + h - 5}" class="tl-nome">${esc(nomeDestino(c.chave).slice(0, 24))}</text>${barrasSvg}`;
  }).join('');
  return `<div class="tl-rolagem"><svg viewBox="0 0 ${W} ${H}" class="grafico tl" role="img" data-linha-tempo>${meses}${linhas}</svg></div>`;
}

function buracosLista(cobs) {
  const itens = [];
  for (const c of cobs) {
    if (c.tipo === 'conta') {
      for (const b of c.buracos) itens.push(`<li>🕳️ <b>${esc(nomeDestino(c.chave))}</b>: sem extrato de ${fmtData(b.ini)} a ${fmtData(b.fim)} (${b.dias} dias)</li>`);
      if (c.semImportarDias > BURACO_DIAS) itens.push(`<li>⏳ <b>${esc(nomeDestino(c.chave))}</b>: último extrato importado vai até ${fmtData(c.fim)} (${c.semImportarDias} dias atrás)</li>`);
    } else for (const m of c.buracos) itens.push(`<li>🕳️ <b>${esc(nomeDestino(c.chave))}</b>: fatura com vencimento em ${mesCurto(m)} não foi importada</li>`);
  }
  return itens.length ? `<ul class="lista-simples mt" data-buracos>${itens.join('')}</ul>` : '<p class="dica mt">✅ Nenhum buraco de datas entre as importações.</p>';
}

// ---------------- gráficos ----------------
function graficoMeses(infos) {
  const ids = new Set(infos.map((i) => i.id));
  const por = new Map();
  for (const l of S.lancs) {
    if (!l.lote_id || !ids.has(l.lote_id)) continue;
    const m = String(l.data_movimento || l.data_pagamento).slice(0, 7);
    if (!por.has(m)) por.set(m, { n: 0, e: 0, s: 0 });
    const p = por.get(m); p.n++;
    if (l.tipo === 'entrada') p.e += Number(l.valor); else p.s += Number(l.valor);
  }
  const meses = [...por.keys()].sort().slice(-12);
  if (!meses.length) return '<p class="dica">Sem dados.</p>';
  return barras(meses.map((m) => `${mesCurto(m)} (${por.get(m).n})`), [
    { nome: 'Saídas', cor: 'var(--vermelho)', valores: meses.map((m) => Math.round(por.get(m).s)) },
    { nome: 'Entradas', cor: 'var(--verde)', valores: meses.map((m) => Math.round(por.get(m).e)) },
  ], { maxRotulos: 8 });
}

function graficoOrigem(infos) {
  const por = new Map();
  for (const i of infos) { const k = i.fonte || ''; por.set(k, (por.get(k) || 0) + i.entradas + i.saidas); }
  const cores = { pagina: '#2563eb', telegram: '#0ea5e9', drive: '#22c55e', '': '#94a3b8' };
  return rosca([...por.entries()].filter(([, v]) => v > 0).map(([k, v]) => ({ nome: FONTE_ROT[k] || FONTE_ROT[''], valor: v, cor: cores[k] })),
    { centro: String(infos.length), sub: 'importações' });
}

// ---------------- detalhe ----------------
function abrirDetalhe(info, cobs, el) {
  if (!info) return;
  const lt = info.lote;
  const lancs = S.lancs.filter((l) => l.lote_id === info.id).sort((a, b) => String(a.data_movimento).localeCompare(String(b.data_movimento)));
  const conf = lt.conferencia_info?.itens || [];
  const repetidos = repetidosDoLote(info.id, S.lancs);
  // faltantes: buracos das contas/cartões desta importação que encostam no período dela
  const meus = new Set(info.destinos.map((d) => d.chave));
  const faltas = [];
  for (const c of cobs) {
    if (!meus.has(c.chave)) continue;
    if (c.tipo === 'conta') c.buracos.forEach((b) => faltas.push(`${nomeDestino(c.chave)}: ${fmtData(b.ini)} a ${fmtData(b.fim)} sem extrato`));
    else c.buracos.forEach((m) => faltas.push(`${nomeDestino(c.chave)}: fatura de ${mesCurto(m)} não importada`));
  }
  const confHTML = conf.length
    ? `<table class="tabela"><thead><tr><th>Conferência</th><th class="num">No arquivo</th><th class="num">No app</th><th class="num">Diferença</th></tr></thead><tbody>
        ${conf.map((c) => { const d = Number(c.arquivo) - Number(c.app); return `<tr><td>${esc(c.rotulo)}</td><td class="num">${brl(c.arquivo)}</td><td class="num">${brl(c.app)}</td><td class="num ${Math.abs(d) < 0.02 ? 'pos' : 'neg'}">${Math.abs(d) < 0.02 ? '✅' : brl(d)}</td></tr>`; }).join('')}</tbody></table>`
    : '<p class="dica">Importação sem conferência gravada (feita antes da v1.6.11 ou arquivo sem total/saldo). Confira com o arquivo e marque como conferida.</p>';
  const lista = lancs.slice(0, 80).map((l) => `<tr><td>${fmtData(l.data_movimento)}</td><td>${esc(l.descricao)}${l.parcela_total ? ` <small class="dica">${l.parcela_num}/${l.parcela_total}</small>` : ''}</td><td class="num ${l.tipo === 'entrada' ? 'pos' : ''}">${l.tipo === 'entrada' ? '+' : ''}${brl(l.valor)}</td></tr>`).join('');
  const conteudo = `
    <div class="hi-det">
      <p><b>${esc(info.arquivo || lt.descricao)}</b><br><small class="dica">${esc(lt.descricao)}</small></p>
      <div class="hi-info">
        <div><small>Importado em</small><b>${new Date(info.criado).toLocaleString('pt-BR')}</b></div>
        <div><small>Tipo</small><b>${TIPO_ROT[info.tipo] || info.tipo}</b></div>
        <div><small>Origem</small><b>${FONTE_ROT[info.fonte] || FONTE_ROT['']}</b></div>
        <div><small>Período coberto</small><b>${fmtPeriodo(info)}</b></div>
        <div><small>Lançamentos</small><b>${info.n}</b></div>
        <div><small>Entradas · saídas</small><b><span class="pos">${brl(info.entradas)}</span> · <span class="neg">${brl(info.saidas)}</span></b></div>
        <div><small>Status</small><b data-hi-status>${seloStatus(info.status)}</b></div>
        <div><small>Destino</small><b>${info.destinos.map((d) => esc(nomeDestino(d.chave))).join(', ') || '—'}</b></div>
      </div>
      <h3>Conferência</h3>${confHTML}
      <ul class="lista-simples">
        <li>${repetidos.length ? `⚠️ ${repetidos.length} lançamento(s) desta importação têm outro igual no app (mesma data, valor e conta/cartão, de outra importação).` : '✅ Nenhum lançamento repetido com outras importações.'}</li>
        ${lt.conferencia_info?.repetidos ? `<li>♻️ ${lt.conferencia_info.repetidos} linha(s) do arquivo já existiam e não entraram de novo.</li>` : ''}
        ${faltas.length ? faltas.map((f) => `<li>🕳️ ${esc(f)}</li>`).join('') : '<li>✅ Sem buracos de datas nesta conta/cartão.</li>'}
      </ul>
      <div class="acoes hi-acoes">
        ${lt.drive_file_id ? `<a class="btn btn-peq" href="${urlDrive(lt.drive_file_id)}" target="_blank" rel="noopener" data-hi-drive>📁 Ver arquivo</a><button class="btn btn-peq" data-hi-previa>👁️ Prévia aqui</button><button class="btn btn-peq" data-hi-reimportar>🔁 Reimportar</button>` : '<span class="dica">Arquivo original não está no Drive.</span>'}
        <a class="btn btn-peq" href="#/lancamentos" data-hi-ver>📋 Ver em Lançamentos</a>
        <button class="btn btn-peq" data-hi-marcar="${info.status === 'ok' ? 'revisar' : 'ok'}">${info.status === 'ok' ? '⏳ Voltar para a revisar' : '✅ Marcar como conferida'}</button>
        <span class="espaco"></span><button class="btn btn-peq btn-perigo" data-hi-desfazer>🗑️ Desfazer importação</button>
      </div>
      <div data-hi-previa-box></div>
      <h3>Lançamentos${lancs.length > 80 ? ` (80 de ${lancs.length})` : ''}</h3>
      <div class="tabela-rolagem"><table class="tabela"><tbody>${lista || '<tr><td class="dica">Nenhum lançamento (já foram excluídos).</td></tr>'}</tbody></table></div>
    </div>`;
  modal('Detalhe da importação', conteudo, (m, fechar) => {
    m.classList.add('modal-largo');
    m.querySelector('[data-hi-ver]').onclick = () => { window.dispatchEvent(new CustomEvent('filtro-lote', { detail: info.id })); fechar(); };
    m.querySelector('[data-hi-previa]')?.addEventListener('click', (e) => {
      const box = m.querySelector('[data-hi-previa-box]');
      box.innerHTML = box.innerHTML ? '' : `<iframe class="hi-previa" src="https://drive.google.com/file/d/${encodeURIComponent(lt.drive_file_id)}/preview" title="Prévia do arquivo" loading="lazy"></iframe>
        <p class="dica">A prévia aparece se este navegador estiver logado na conta Google do Drive. Se não abrir, use “Ver arquivo”.</p>`;
      e.currentTarget.textContent = box.innerHTML ? '🙈 Esconder prévia' : '👁️ Prévia aqui';
    });
    m.querySelector('[data-hi-reimportar]')?.addEventListener('click', () => { fechar(); reimportarDoDrive(info); });
    m.querySelector('[data-hi-marcar]').onclick = async (e) => {
      const novo = e.currentTarget.dataset.hiMarcar;
      await comCarregando(e.currentTarget, async () => { await db.atualizar('lotes_importacao', info.id, { conferencia: novo }); await recarregarLotes(); });
      toast(novo === 'ok' ? 'Importação marcada como conferida.' : 'Importação volta para “a revisar”.');
      fechar(); render(el);
    };
    m.querySelector('[data-hi-desfazer]').onclick = (e) => desfazer(lt, e.currentTarget, () => { fechar(); render(el); });
  });
}
