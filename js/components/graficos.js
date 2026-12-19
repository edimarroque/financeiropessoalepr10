// Gráficos em SVG puro (sem bibliotecas), com dica ao passar o mouse
import { esc, brl } from '../ui.js';

// cor neutra (cinza) para “Sem categoria” em todos os gráficos (v1.6.3)
export const COR_SEM_CATEGORIA = '#94a3b8';
export const PALETA = ['#2563eb', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#22c55e', '#0ea5e9', '#f97316', '#64748b'];

const kfmt = (v) => globalThis.__privacidade ? '***' : (Math.abs(v) >= 1000 ? (v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1).replace(/\.0$/, '').replace('.', ',') + 'k' : Math.round(v).toString());

/**
 * v1.6.12.8: marcas do eixo Y em números "redondos" (passo 1, 2, 2,5 ou 5 × 10ⁿ) que sempre incluem o zero,
 * para os rótulos não se embolarem quando há valores negativos pequenos (ex.: -320 e -644 perto do 0).
 */
export function marcasEixo(min, max, alvo = 4) {
  min = Math.min(0, min); max = Math.max(0, max);
  if (max === min) max = min + 1;
  const bruto = (max - min) / alvo;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto);
  const ini = Math.floor(min / passo + 1e-9) * passo, fim = Math.ceil(max / passo - 1e-9) * passo;
  const marcas = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) marcas.push(Math.abs(v) < passo / 1e6 ? 0 : Math.round(v * 1e6) / 1e6);
  return { min: ini, max: fim, marcas };
}

/** Barras agrupadas: series = [{nome, cor, valores[]}], rotulos[] */
export function barras(rotulos, series, { altura = 220, destaque = -1, linha = null, maxRotulos = 0 } = {}) {
  const cadaR = maxRotulos ? Math.max(1, Math.ceil(rotulos.length / maxRotulos)) : 1;
  const W = 640, H = altura, pe = 44, pb = 26, pt = 10;
  const todos = series.flatMap((s) => s.valores).concat(linha ? linha.valores : []);
  const eixo = marcasEixo(Math.min(0, ...todos), Math.max(1, ...todos));
  const { max, min } = eixo;
  const passo = (W - pe - 6) / rotulos.length;
  const bw = Math.min(42, Math.max(3, (passo - 8) / series.length));
  const folga = Math.max(0, (passo - 8) - bw * series.length) / 2; // centraliza quando há poucas barras
  const y = (v) => pt + (H - pt - pb) * ((max - v) / (max - min || 1));
  const marcas = eixo.marcas;
  const grade = marcas.map((v) => `<line x1="${pe}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="g-grade ${v === 0 ? 'g-zero' : ''}"/>
    <text x="${pe - 6}" y="${y(v) + 4}" text-anchor="end" class="g-rot">${kfmt(v)}</text>`).join('');
  const grupos = rotulos.map((r, i) => {
    const x0 = pe + i * passo + 4;
    const dica = [r, ...series.map((s) => `${s.nome}: ${brl(s.valores[i])}`), ...(linha ? [`${linha.nome}: ${brl(linha.valores[i])}`] : [])].join('\n');
    return `<g class="g-grupo ${i === destaque ? 'g-destaque' : ''}" data-dica="${esc(dica)}">
      <rect x="${x0 - 2}" y="${pt}" width="${passo - 4}" height="${H - pt - pb}" class="g-hover"/>
      ${series.map((s, k) => { const v = s.valores[i]; const y1 = Math.min(y(v), y(0)); return `<rect x="${x0 + folga + k * bw}" y="${y1}" width="${bw - 1}" height="${Math.abs(y(v) - y(0))}" rx="3" fill="${s.cor}"/>`; }).join('')}
      ${i % cadaR === 0 || i === rotulos.length - 1 ? `<text x="${x0 + (passo - 8) / 2}" y="${H - 8}" text-anchor="middle" class="g-rot ${i === destaque ? 'g-rot-forte' : ''}">${esc(r)}</text>` : ''}</g>`;
  }).join('');
  let poli = '';
  if (linha) {
    const pts = linha.valores.map((v, i) => `${pe + i * passo + passo / 2},${y(v)}`).join(' ');
    poli = `<polyline points="${pts}" fill="none" stroke="${linha.cor}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` +
      linha.valores.map((v, i) => `<circle cx="${pe + i * passo + passo / 2}" cy="${y(v)}" r="3.5" fill="${linha.cor}" data-dica="${esc(rotulos[i] + '\n' + linha.nome + ': ' + brl(v))}"/>`).join('');
  }
  const leg = [...series, ...(linha ? [linha] : [])].map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.nome)}</span>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="grafico" role="img">${grade}${grupos}${poli}</svg><div class="legenda">${leg}</div>`;
}

/**
 * Linhas/área (v1.6.9): series = [{nome, cor, valores[], area?}], valores nulos não desenham.
 * A partir do índice `corte` as linhas ficam tracejadas (projeção do futuro).
 */
export function linhas(rotulos, series, { altura = 240, corte = null } = {}) {
  const W = 640, H = altura, pe = 46, pb = 26, pt = 10, n = rotulos.length;
  const todos = series.flatMap((s) => s.valores).filter((v) => v != null);
  const eixo = marcasEixo(Math.min(0, ...todos), Math.max(1, ...todos));
  const { max, min } = eixo;
  const x = (i) => pe + (n <= 1 ? 0 : (W - pe - 8) * (i / (n - 1)));
  const y = (v) => pt + (H - pt - pb) * ((max - v) / (max - min || 1));
  const marcas = eixo.marcas;
  const grade = marcas.map((v) => `<line x1="${pe}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="g-grade ${v === 0 ? 'g-zero' : ''}"/><text x="${pe - 6}" y="${y(v) + 4}" text-anchor="end" class="g-rot">${kfmt(v)}</text>`).join('');
  const cada = Math.max(1, Math.ceil(n / 10));
  const rots = rotulos.map((r, i) => (i % cada === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === n - 1 && n > 1 ? 'end' : 'middle'}" class="g-rot">${esc(r)}</text>` : '')).join('');
  const caminho = (s, de, ate) => { const pts = []; for (let i = de; i <= ate; i++) if (s.valores[i] != null) pts.push(`${x(i)},${y(s.valores[i])}`); return pts.join(' '); };
  const c = corte == null ? n - 1 : Math.min(n - 1, corte);
  const desenho = series.map((s) => {
    const idx = s.valores.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return '';
    const p1 = caminho(s, idx[0], Math.min(c, idx[idx.length - 1])), p2 = c < idx[idx.length - 1] ? caminho(s, c, idx[idx.length - 1]) : '';
    const area = s.area && p1 ? `<polygon points="${x(idx[0])},${y(0)} ${p1} ${x(Math.min(c, idx[idx.length - 1]))},${y(0)}" fill="${s.cor}" opacity=".12"/>` : '';
    return `${area}${p1 ? `<polyline points="${p1}" fill="none" stroke="${s.cor}" stroke-width="2.5" stroke-linejoin="round"/>` : ''}${p2 ? `<polyline points="${p2}" fill="none" stroke="${s.cor}" stroke-width="2.5" stroke-dasharray="6 5"/>` : ''}`;
  }).join('');
  const passo = n <= 1 ? W : (W - pe - 8) / (n - 1);
  const alvos = rotulos.map((r, i) => `<rect x="${x(i) - passo / 2}" y="${pt}" width="${passo}" height="${H - pt - pb}" class="g-hover" data-dica="${esc([r + (corte != null && i > corte ? ' (projeção)' : ''), ...series.filter((s) => s.valores[i] != null).map((s) => `${s.nome}: ${brl(s.valores[i])}`)].join('\n'))}"/>`).join('');
  const marcaHoje = corte != null && corte < n - 1 ? `<line x1="${x(corte)}" x2="${x(corte)}" y1="${pt}" y2="${H - pb}" stroke="var(--suave)" stroke-dasharray="2 4"/><text x="${x(corte) + 4}" y="${pt + 10}" class="g-rot">hoje</text>` : '';
  const leg = series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.nome)}</span>`).join('') + (marcaHoje ? '<span><i style="background:repeating-linear-gradient(90deg,var(--suave) 0 4px,transparent 4px 7px)"></i>projeção</span>' : '');
  return `<svg viewBox="0 0 ${W} ${H}" class="grafico" role="img">${grade}${marcaHoje}${desenho}${alvos}${rots}</svg><div class="legenda">${leg}</div>`;
}

/** Rosca: itens = [{nome, valor, cor?}] */
export function rosca(itens, { centro = '', sub = '' } = {}) {
  const total = itens.reduce((s, i) => s + i.valor, 0);
  if (!total) return '<p class="dica">Sem dados no período.</p>';
  const R = 70, r = 46, C = 90;
  let ang = -Math.PI / 2;
  const fatias = itens.map((it, i) => {
    const frac = it.valor / total;
    const a2 = ang + frac * Math.PI * 2;
    const grande = frac > 0.5 ? 1 : 0;
    const p = (a, rad) => `${C + rad * Math.cos(a)},${C + rad * Math.sin(a)}`;
    const d = frac >= 0.9999
      ? `M ${C - R},${C} a ${R},${R} 0 1,0 ${2 * R},0 a ${R},${R} 0 1,0 ${-2 * R},0 M ${C - r},${C} a ${r},${r} 0 1,1 ${2 * r},0 a ${r},${r} 0 1,1 ${-2 * r},0`
      : `M ${p(ang, R)} A ${R},${R} 0 ${grande},1 ${p(a2, R)} L ${p(a2, r)} A ${r},${r} 0 ${grande},0 ${p(ang, r)} Z`;
    ang = a2;
    const cor = it.cor || PALETA[i % PALETA.length];
    return `<path d="${d}" fill="${cor}" fill-rule="evenodd" ${it.ir ? `data-ir-lanc="${esc(it.ir)}" class="clicavel"` : it.acao ? `data-acao="${esc(it.acao)}" class="clicavel"` : ''} data-dica="${esc(`${it.nome}\n${brl(it.valor)} (${(frac * 100).toFixed(1)}%)${it.acao || it.ir ? '\nToque para ver a lista' : ''}`)}"/>`;
  }).join('');
  const leg = itens.map((it, i) => `<li ${it.ir ? `data-ir-lanc="${esc(it.ir)}" class="clicavel" role="link" tabindex="0"` : it.acao ? `data-acao="${esc(it.acao)}" class="clicavel" role="button" tabindex="0"` : ''}><i style="background:${it.cor || PALETA[i % PALETA.length]}"></i><span>${esc(it.nome)}</span><b>${(it.valor / total * 100).toFixed(0)}%</b></li>`).join('');
  return `<div class="rosca"><svg viewBox="0 0 180 180" role="img">${fatias}
      <text x="90" y="88" text-anchor="middle" class="rosca-centro">${esc(centro)}</text>
      <text x="90" y="106" text-anchor="middle" class="rosca-sub">${esc(sub)}</text></svg>
    <ul class="rosca-leg">${leg}</ul></div>`;
}

/** Lista de barras horizontais: itens = [{rotulo, valor, extra?, cor?}] */
export function barrasH(itens, { max = null, cor = 'var(--acento)' } = {}) {
  if (!itens.length) return '<p class="dica">Sem dados no período.</p>';
  const m = max || Math.max(...itens.map((i) => i.valor), 1);
  return `<div class="barras-h">${itens.map((it) => `
    <div class="bh-linha ${it.acao || it.ir ? 'clicavel' : ''}" ${it.ir ? `data-ir-lanc="${esc(it.ir)}" role="link" tabindex="0"` : it.acao ? `data-acao="${esc(it.acao)}" role="button" tabindex="0"` : ''} data-dica="${esc(`${it.rotulo}\n${brl(it.valor)}${it.acao || it.ir ? '\nToque para ver a lista' : ''}`)}">
      <div class="bh-topo"><span>${esc(it.rotulo)}${it.extra ? ` <small>${esc(it.extra)}</small>` : ''}</span><b>${brl(it.valor)}</b></div>
      <div class="bh-trilho"><div class="bh-barra" style="width:${Math.max(1.5, it.valor / m * 100).toFixed(1)}%;background:${it.cor || cor}"></div></div>
    </div>`).join('')}</div>`;
}

/** Indicador de variação ▲ ▼ (para despesas, subir é ruim) */
export function selo(v, { inverso = false } = {}) {
  if (v === null || !Number.isFinite(v)) return '<span class="selo neutro">—</span>';
  const sobe = v > 0;
  const bom = inverso ? !sobe : sobe;
  return `<span class="selo ${Math.abs(v) < 0.005 ? 'neutro' : bom ? 'bom' : 'ruim'}">${sobe ? '▲' : '▼'} ${Math.abs(v * 100).toFixed(0)}%</span>`;
}

// ---------------------------------------------------------------------
// Dica flutuante: aparece ao passar o mouse ou tocar numa barra/fatia (celular e computador)
// ---------------------------------------------------------------------
let dicaEl = null;
function mostrarDica(alvo, x, y) {
  if (!dicaEl) { dicaEl = document.createElement('div'); dicaEl.className = 'dica-flutuante'; dicaEl.setAttribute('role', 'tooltip'); document.body.appendChild(dicaEl); }
  const linhas = alvo.dataset.dica.split('\n');
  dicaEl.innerHTML = `<b>${esc(linhas[0])}</b>${linhas.slice(1).map((l) => `<span>${esc(l)}</span>`).join('')}`;
  dicaEl.classList.add('vis');
  const w = dicaEl.offsetWidth, h = dicaEl.offsetHeight;
  dicaEl.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2))}px`;
  dicaEl.style.top = `${y - h - 14 < 8 ? y + 18 : y - h - 14}px`;
  document.querySelectorAll('.dica-ativa').forEach((e) => e.classList.remove('dica-ativa'));
  alvo.classList.add('dica-ativa');
}
function esconderDica() { dicaEl?.classList.remove('vis'); document.querySelectorAll('.dica-ativa').forEach((e) => e.classList.remove('dica-ativa')); }
if (typeof document !== 'undefined' && !window.__dicas) {
  window.__dicas = true;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = e.target.closest?.('[data-dica]');
    if (a) mostrarDica(a, e.clientX, e.clientY); else esconderDica();
  });
  document.addEventListener('pointerdown', (e) => {
    const a = e.target.closest?.('[data-dica]');
    if (a) mostrarDica(a, e.clientX, e.clientY); else esconderDica();
  });
  window.addEventListener('scroll', esconderDica, { passive: true });
  window.addEventListener('hashchange', esconderDica);
}

/** v1.6.12.11: bloco "Por forma de pagamento" — duas colunas alinhadas (gastos e entradas); cada linha abre Lançamentos filtrado */
export function formasHTML(rf) {
  const coluna = (titulo, itens, tipo, classe) => {
    const total = itens.reduce((s, x) => s + x.total, 0);
    if (!itens.length) return `<div class="fp-col"><div class="fp-cab"><span>${titulo}</span><b>${brl(0)}</b></div><p class="dica">Nada no período.</p></div>`;
    const pctx = (v) => (total ? (v / total) * 100 : 0);
    return `<div class="fp-col">
      <div class="fp-cab"><span>${titulo}</span><b class="${classe}">${brl(total)}</b></div>
      <div class="fp-pilha" role="img" aria-label="Proporção por forma">${itens.map((x) => `<i style="width:${pctx(x.total).toFixed(2)}%;background:${x.cor}" data-dica="${esc(`${x.nome}\n${brl(x.total)} · ${pctx(x.total).toFixed(1).replace('.', ',')}%`)}"></i>`).join('')}</div>
      <div class="fp-lista">${itens.map((x) => `
        <div class="fp-linha clicavel" data-ir-lanc="tipo=${tipo}&forma=${x.forma}" role="link" tabindex="0" title="Ver a lista">
          <span class="fp-nome"><i style="background:${x.cor}"></i>${esc(x.nome)}</span>
          <span class="fp-qtd">${x.qtd}x</span>
          <b class="fp-valor">${brl(x.total)}</b>
          <span class="fp-pct">${Math.round(pctx(x.total))}%</span>
          <span class="fp-trilho"><span style="width:${Math.max(1.5, pctx(x.total)).toFixed(1)}%;background:${x.cor}"></span></span>
        </div>`).join('')}</div>
    </div>`;
  };
  return `<div class="formas-grade">${coluna('Gastos', rf.saidas, 'saida', 'neg')}${coluna('Entradas', rf.entradas, 'entrada', 'pos')}</div>`;
}
