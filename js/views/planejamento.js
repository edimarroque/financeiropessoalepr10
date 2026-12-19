// v1.6.12.12: Patrimônio → aba "🧭 Planejamento" — plano de aportes pelos dias de recebimento, reserva, carteira × alvo e renda passiva
import { S } from '../state.js';
import { hoje, fmtData, mesDe, nomeMes, arred, somarDias } from '../calc.js';
import { esc, brl, toast, modal, barra } from '../ui.js';
import { linhas } from '../components/graficos.js';
import { prefs, salvarPrefs } from '../prefs.js';
import { meuInv, valorInvEm, aguardandoReinvestimento } from '../servicos/patrimonio.js';
import { montarPlano, cfgPlano, projetarRenda, PADRAO_PLANO, passosDoMes } from '../planejamento.js';

const ehCofrinho = (i) => /cofrinho|caixinha/i.test(i.subtipo || '');
const classeLP = (i) => (i.subtipo === 'FII' ? 'fii' : /a[cç][oõ]es|ETF|BDR|Stocks|REIT/i.test(i.subtipo || '') ? 'acoes' : i.classe === 'renda_fixa' ? 'rf' : null);
const pctTxt = (v) => `${Math.round(v)}%`;
let simulacao = null; // valores digitados no simulador (não ficam gravados)

function dados() {
  const cfg = cfgPlano(prefs().planejamento);
  const meus = S.investimentos.filter((i) => i.ativo && meuInv(i));
  const reservaInv = meus.find((i) => i.id === cfg.reservaInvId) || meus.find((i) => ehCofrinho(i) && /reserva/i.test(i.nome)) || null;
  const objetivosInv = meus.find((i) => i.id === cfg.objetivosInvId) || null;
  const carteira = { rf: 0, fii: 0, acoes: 0, parado: aguardandoReinvestimento().total };
  for (const i of meus) {
    if (ehCofrinho(i) || i === reservaInv || i === objetivosInv) continue;
    const k = classeLP(i); if (k) carteira[k] += valorInvEm(i);
  }
  const hj = hoje(), ref = mesDe(hj), umAno = somarDias(hj, -365);
  const proventos12m = S.invOps.filter((o) => o.tipo === 'provento' && o.data > umAno).reduce((s, o) => s + Number(o.valor || 0), 0);
  const aporteNoMes = (inv) => (inv ? S.invHist.filter((h) => h.investimento_id === inv.id && mesDe(h.data) === ref && Number(h.aporte) > 0).reduce((s, h) => s + Number(h.aporte), 0) : 0);
  const corretoras = new Set(S.contas.filter((c) => c.tipo === 'corretora' && c.ativo).map((c) => c.id));
  const rico = S.lancs.filter((l) => l.tipo === 'transferencia' && corretoras.has(l.conta_destino_id) && mesDe(l.data_movimento) === ref).reduce((s, l) => s + Number(l.valor), 0)
    + S.invOps.filter((o) => o.tipo === 'compra' && mesDe(o.data) === ref).reduce((s, o) => s + Number(o.valor || 0), 0);
  const origem = S.contas.find((c) => c.id === cfg.contaOrigemId) || S.contas.find((c) => c.ativo && c.tipo === 'banco' && /sal[aá]rio/i.test(c.nome)) || null;
  return {
    cfg, reservaInv, objetivosInv, origem, parado: carteira.parado,
    plano: montarPlano({ lancs: S.lancs, categorias: S.categorias, contas: S.contas, hojeIso: hj, cfg,
      reserva: reservaInv ? { nome: reservaInv.nome, saldo: valorInvEm(reservaInv) } : null,
      objetivos: objetivosInv ? { nome: objetivosInv.nome, saldo: valorInvEm(objetivosInv) } : null,
      carteira, proventos12m, feitoNoMes: { reserva: aporteNoMes(reservaInv), objetivos: aporteNoMes(objetivosInv), rico } }),
  };
}

function statusDia(c, p) {
  const hj = hoje(), dia = Number(hj.slice(8, 10));
  if (p.fase.antes) return '<span class="selo neutro">começa em ' + esc(nomeMes(p.cfg.inicio).toLowerCase()) + '</span>';
  if (c.feito >= c.valor - 0.01) return `<span class="selo bom">✅ feito ${brl(c.feito)}</span>`;
  if (c.feito > 0) return `<span class="selo neutro">parcial ${brl(c.feito)}</span>`;
  if (dia < c.dia) return `<span class="selo neutro">dia ${c.dia}</span>`;
  if (dia === c.dia) return '<span class="selo neutro">⏳ é hoje</span>';
  return `<span class="selo ruim">🔴 ${dia - c.dia} dia(s) de atraso</span>`;
}

export function render(el, rerender) {
  const D = dados();
  const { plano: p, reservaInv } = D;
  const passos = passosDoMes({ plano: p, origem: D.origem?.nome || 'sua conta', reservaNome: reservaInv?.nome, objetivosNome: D.objetivosInv?.nome,
    parado: D.parado, marcas: D.cfg.marcas || {}, hojeIso: hoje() });
  const sim = { aporte: simulacao?.aporte ?? Math.round(p.fases[p.fases.length - 1].rico + p.fases[p.fases.length - 1].reserva), taxa: simulacao?.taxa ?? p.cfg.taxaReal, meta: simulacao?.meta ?? p.cfg.metaRenda };
  const pctReserva = p.metaReserva ? Math.min(1, p.saldoReserva / p.metaReserva) : 0;
  el.innerHTML = `
    <div class="plan-topo"><p class="dica">Plano montado com os seus dados: renda e gastos médios dos últimos ${p.med.meses} meses completos, saldo das caixinhas, carteira da Rico e proventos.</p>
      <button class="btn btn-peq" data-plan-ajustar>⚙️ Ajustar plano</button></div>

    <section class="cartao-bloco passo-bloco" data-passos>
      <div class="cab-lista"><h2>✅ ${p.fase.antes ? 'Antes de começar (agora em ' + esc(nomeMes(p.ref).toLowerCase()) + ')' : 'Passo a passo de ' + esc(nomeMes(p.ref).toLowerCase())}</h2>
        <span class="passo-cont">${passos.filter((s) => s.feito).length} de ${passos.length} feitos</span></div>
      ${p.fase.antes ? `<p class="dica">O plano mensal começa em <b>${esc(nomeMes(p.cfg.inicio).toLowerCase())}</b>. Faça estes passos uma vez só:</p>` : '<p class="dica">Faça a transferência no app do banco e depois toque em “✅ Fiz”. Se o app encontrar o aporte sozinho, ele marca para você.</p>'}
      <div class="passos">${passos.map((s, k) => `
        <div class="passo passo-${s.status}">
          <div class="passo-dia">${s.dia ? `<small>dia</small><b>${s.dia}</b>` : `<b>${k + 1}</b>`}</div>
          <div class="passo-meio">
            <b>${s.icone} ${esc(s.titulo)}</b>
            <p>${esc(s.texto)}</p>
            ${s.compras?.length ? `<ul class="passo-compras">${s.compras.map((c) => `<li><span>${esc(c.nome)}</span><b>${brl(c.valor)}</b></li>`).join('')}</ul>` : ''}
          </div>
          <div class="passo-fim">
            ${s.feito ? `<span class="selo bom">✅ ${s.manual ? 'feito ' + fmtData(s.quando).slice(0, 5) : 'encontrado no app'}</span>${s.manual ? ` <button class="btn btn-peq" data-passo-desfazer="${esc(s.chave)}">Desfazer</button>` : ''}`
              : `${s.status === 'atrasado' ? `<span class="selo ruim">🔴 ${s.atraso} dia(s) de atraso</span>` : s.status === 'hoje' ? '<span class="selo neutro">⏳ é hoje</span>' : s.status === 'futuro' ? `<span class="selo neutro">dia ${s.dia}</span>` : ''}
                 <button class="btn btn-primario btn-peq" data-passo-fiz="${esc(s.chave)}">✅ Fiz</button>`}
          </div>
        </div>`).join('')}</div>
    </section>

    <section class="kpis">
      <div class="kpi kpi-rec"><small>Base do plano</small><b>${brl(p.base)}</b><span>${p.cfg.base === 'renda' ? 'salário + pró-labore' : 'salário Stefanini'} · média/mês</span></div>
      <div class="kpi kpi-saldo"><small>Investir este mês</small><b>${brl(p.mes.total)}</b><span>fase ${p.fase.n} · ${pctTxt(p.fase.pct)} da base${p.fase.antes ? ` · começa em ${esc(nomeMes(p.cfg.inicio).toLowerCase())}` : ''}</span></div>
      <div class="kpi kpi-contas"><small>Reserva de emergência</small><b>${brl(p.saldoReserva)}</b><span>meta ${brl(p.metaReserva)} · ${pctTxt(pctReserva * 100)}</span></div>
      <div class="kpi"><small>Renda passiva hoje</small><b>${brl(p.rendaAtual)}<small class="kpi-sub">/mês</small></b><span>proventos dos últimos 12 meses · meta ${brl(p.cfg.metaRenda)}</span></div>
    </section>

    <div class="grade2">
      <section class="cartao-bloco">
        <h2>🪜 Subida aos poucos</h2>
        <div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Fase</th><th>A partir de</th><th class="num">%</th><th class="num">Total/mês</th><th class="num opc">Reserva</th><th class="num opc">Objetivos</th><th class="num opc">Rico</th></tr></thead>
          <tbody>${p.fases.map((f) => `<tr class="${f.n === p.fase.n ? 'plan-atual' : ''}"><td>${f.n}${f.n === p.fase.n ? ' ◀' : ''}</td><td>${esc(nomeMes(f.de))}</td><td class="num">${pctTxt(f.pct)}</td><td class="num"><b>${brl(f.total)}</b></td><td class="num opc">${brl(f.reserva)}</td><td class="num opc">${brl(f.objetivos)}</td><td class="num opc">${brl(f.rico)}</td></tr>`).join('')}</tbody></table></div>
        <p class="dica">A cada ${p.cfg.mesesFase} meses sobe um degrau. Quando a reserva completar, a parte dela vai para a Rico.</p>
      </section>

      <section class="cartao-bloco">
        <h2>🛟 Reserva de emergência</h2>
        <div class="lg-topo"><span>${esc(reservaInv?.nome || 'Escolha a caixinha em ⚙️ Ajustar plano')}</span><span><b>${brl(p.saldoReserva)}</b> <small>de ${brl(p.metaReserva)}</small></span></div>
        ${barra(pctReserva, 1, 'barra-meta')}
        <ul class="lista-simples">
          <li>Meta = ${p.cfg.reservaMeses} meses de gastos (média ${brl(p.med.gastos)}/mês).</li>
          <li>${p.reservaCompleta ? '✅ Reserva completa: o aporte dela agora vai para o longo prazo.' : p.mesesRes != null ? `Seguindo as fases, completa em <b>${p.mesesRes} meses</b> (${esc(nomeMes(p.fimReserva).toLowerCase())}). Colocar parte do 13º/férias adianta.` : 'Defina um aporte para a reserva.'}</li>
          <li>Onde: caixinha com resgate no mesmo dia (ex.: 120% do CDI no Mercado Pago).</li>
        </ul>
      </section>

      <section class="cartao-bloco span2" data-plan-carteira>
        <h2>📈 Carteira de longo prazo × divisão alvo</h2>
        <p class="dica">Rico (Tesouro, FIIs e ações) — sem as caixinhas. Para diversificar, cada aporte vai primeiro para o que está mais abaixo do alvo.</p>
        <div class="plan-cart">${p.carteira.linhas.map((l) => `
          <div class="plan-cl">
            <div class="plan-cl-topo"><b>${esc(l.nome)}</b><span><b>${pctTxt(l.pct)}</b> <small class="dica">alvo ${pctTxt(l.alvo)}</small></span></div>
            <small class="dica">${brl(l.valor)}</small>
            <div class="plan-trilho"><span class="plan-atual-b" style="width:${Math.min(100, l.pct).toFixed(1)}%"></span><i class="plan-alvo" style="left:${l.alvo}%"></i></div>
            <small class="dica">Próximo aporte: <b>${brl(l.sugestao)}</b></small>
          </div>`).join('')}</div>
        <p class="dica">A sugestão do próximo aporte já inclui o dinheiro parado na Rico (${brl(aguardandoReinvestimento().total)})${p.fase.antes ? '' : ` e o aporte do mês (${brl(p.mes.rico)})`}.</p>
      </section>

      <section class="cartao-bloco span2" data-plan-renda>
        <h2>🌱 Renda passiva no longo prazo</h2>
        <div class="plan-sim">
          <label>Aporte no longo prazo/mês (R$) <input type="number" min="0" step="50" data-sim="aporte" value="${sim.aporte}"></label>
          <label>Rendimento acima da inflação (% ao ano) <input type="number" min="0" max="15" step="0.5" data-sim="taxa" value="${sim.taxa}"></label>
          <label>Meta de renda/mês (R$) <input type="number" min="0" step="500" data-sim="meta" value="${sim.meta}"></label>
        </div>
        <div data-sim-res></div>
        <p class="dica">Valores em dinheiro de hoje. Renda = ${String(p.cfg.retirada).replace('.', ',')}% ao mês do patrimônio (retirada que preserva o valor). Estimativa sem garantia — não é recomendação de investimento.</p>
      </section>

      <section class="cartao-bloco span2">
        <h2>📊 Seu mês comum</h2>
        <div class="plan-comum">
          <div><small>Entra (média)</small><b class="pos">${brl(p.med.ganhos)}</b></div>
          <div><small>Sai (média)</small><b class="neg">${brl(p.med.gastos)}</b></div>
          <div><small>Sobra</small><b>${brl(p.med.sobra)}</b><small>${p.med.ganhos ? pctTxt((p.med.sobra / p.med.ganhos) * 100) + ' da renda' : ''}</small></div>
          <div><small>Plano deste mês</small><b>${brl(p.mes.total)}</b><small>${p.med.sobra >= p.mes.total ? '✅ cabe na sobra' : `faltam ${brl(p.mes.total - p.med.sobra)} — veja onde cortar`}</small></div>
        </div>
        <a class="btn btn-peq" href="#/perdas">🕳️ Onde perco dinheiro →</a>
      </section>
    </div>`;

  // simulador
  const desenharSim = () => {
    const pr = projetarRenda({ inicial: p.inicialLP, aporteMes: Number(sim.aporte) || 0, taxaReal: Number(sim.taxa) || 0, retirada: p.cfg.retirada, meta: Number(sim.meta) || 0, anos: 32 });
    const pontos = pr.serie.filter((x) => x.ano % 1 === 0);
    const anoAtual = Number(hoje().slice(0, 4));
    el.querySelector('[data-sim-res]').innerHTML = `
      <div class="plan-comum">
        <div><small>Hoje no longo prazo</small><b>${brl(p.inicialLP)}</b></div>
        <div><small>Patrimônio para a meta</small><b>${brl(pr.necessario)}</b></div>
        <div><small>Renda em 10 anos</small><b>${brl(pr.serie[10]?.renda || 0)}</b></div>
        <div><small>Chega na meta</small><b>${pr.anoMeta != null ? `${pr.anoMeta} anos (${anoAtual + pr.anoMeta})` : 'mais de 32 anos'}</b></div>
      </div>
      ${linhas(pontos.map((x) => String(anoAtual + x.ano)), [
        { nome: 'Renda mensal', cor: 'var(--verde)', valores: pontos.map((x) => x.renda), area: true },
        { nome: 'Meta', cor: 'var(--vermelho)', valores: pontos.map(() => Number(sim.meta) || 0) },
      ], { altura: 220 })}`;
  };
  desenharSim();
  el.querySelectorAll('[data-sim]').forEach((i) => i.oninput = () => { sim[i.dataset.sim] = i.value; simulacao = { ...sim }; desenharSim(); });
  el.querySelector('[data-plan-ajustar]').onclick = () => abrirAjuste(rerender);
  const marcar = async (chave, sim) => {
    const cfg = cfgPlano(prefs().planejamento); const marcas = { ...(cfg.marcas || {}) };
    if (sim) marcas[chave] = { em: hoje() }; else delete marcas[chave];
    await salvarPrefs({ planejamento: { ...(prefs().planejamento || {}), marcas } });
    if (sim) toast('Passo marcado como feito.'); rerender();
  };
  el.querySelectorAll('[data-passo-fiz]').forEach((b) => b.onclick = () => marcar(b.dataset.passoFiz, true));
  el.querySelectorAll('[data-passo-desfazer]').forEach((b) => b.onclick = () => marcar(b.dataset.passoDesfazer, false));
}

function abrirAjuste(rerender) {
  const cfg = cfgPlano(prefs().planejamento);
  const caixinhas = S.investimentos.filter((i) => i.ativo && meuInv(i) && ehCofrinho(i));
  const opt = (sel) => `<option value="">— nenhuma —</option>${caixinhas.map((i) => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.nome)}</option>`).join('')}`;
  const n = (nome, v, extra = '') => `<input type="number" name="${nome}" value="${v}" ${extra}>`;
  modal('⚙️ Ajustar plano', `
    <div class="form">
      <div class="linha2"><label>Base dos %<select name="base"><option value="salario" ${cfg.base === 'salario' ? 'selected' : ''}>Salário Stefanini</option><option value="renda" ${cfg.base === 'renda' ? 'selected' : ''}>Salário + pró-labore</option></select></label>
        <label>Começa em <input type="month" name="inicio" value="${cfg.inicio}"></label></div>
      <label>% em cada fase (${cfg.mesesFase} meses cada)<div class="linha4">${cfg.fases.map((f, i) => n('fase' + i, f, 'min="0" max="100"')).join('')}</div></label>
      <label>Divisão do valor do mês (%) — reserva · objetivos · Rico<div class="linha3">${n('dres', cfg.divisao.reserva)}${n('dobj', cfg.divisao.objetivos)}${n('drico', cfg.divisao.rico)}</div></label>
      <label>Alvo da carteira (%) — renda fixa · FIIs · ações<div class="linha3">${n('arf', cfg.alvo.rf)}${n('afii', cfg.alvo.fii)}${n('aac', cfg.alvo.acoes)}</div></label>
      <div class="linha2"><label>Caixinha da reserva<select name="resInv">${opt(cfg.reservaInvId || caixinhas.find((i) => /reserva/i.test(i.nome))?.id)}</select></label>
        <label>Caixinha de objetivos<select name="objInv">${opt(cfg.objetivosInvId)}</select></label></div>
      <label>Conta de onde sai o dinheiro<select name="origem">${S.contas.filter((c) => c.ativo && c.tipo === 'banco' && !c.fora_patrimonio).map((c) => `<option value="${c.id}" ${(cfg.contaOrigemId ? c.id === cfg.contaOrigemId : /sal[aá]rio/i.test(c.nome)) ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
      <div class="linha3"><label>Reserva (meses de gastos) ${n('resMeses', cfg.reservaMeses, 'min="1" max="12"')}</label>
        <label>Dia da reserva ${n('diaRes', cfg.diaReserva, 'min="1" max="31"')}</label><label>Dia de investir ${n('diaInv', cfg.diaInvestir, 'min="1" max="31"')}</label></div>
      <div class="linha2"><label>Meta de renda passiva/mês ${n('meta', cfg.metaRenda, 'min="0" step="500"')}</label>
        <label>Rendimento acima da inflação (% ao ano) ${n('taxa', cfg.taxaReal, 'min="0" max="15" step="0.5"')}</label></div>
      <p class="dica">A divisão do mês e o alvo da carteira precisam somar 100%.</p>
      <div class="acoes"><button class="btn" data-padrao>Voltar ao padrão</button><span class="espaco"></span><button class="btn btn-primario" data-salvar>Salvar</button></div>
    </div>`, (m, fechar) => {
    const v = (k) => m.querySelector(`[name=${k}]`).value;
    m.querySelector('[data-padrao]').onclick = async () => { await salvarPrefs({ planejamento: { ...PADRAO_PLANO, marcas: cfg.marcas || {} } }); fechar(); toast('Plano voltou ao padrão.'); rerender(); };
    m.querySelector('[data-salvar]').onclick = async () => {
      const divisao = { reserva: +v('dres'), objetivos: +v('dobj'), rico: +v('drico') }, alvo = { rf: +v('arf'), fii: +v('afii'), acoes: +v('aac') };
      if (Math.abs(divisao.reserva + divisao.objetivos + divisao.rico - 100) > 0.01) return toast('A divisão do mês precisa somar 100%.', 'erro');
      if (Math.abs(alvo.rf + alvo.fii + alvo.acoes - 100) > 0.01) return toast('O alvo da carteira precisa somar 100%.', 'erro');
      await salvarPrefs({ planejamento: { ...cfg, base: v('base'), inicio: v('inicio') || cfg.inicio, fases: cfg.fases.map((_, i) => +v('fase' + i)), divisao, alvo,
        reservaInvId: v('resInv') || null, objetivosInvId: v('objInv') || null, contaOrigemId: v('origem') || null, reservaMeses: +v('resMeses') || 3, diaReserva: +v('diaRes') || 5, diaInvestir: +v('diaInv') || 20,
        metaRenda: +v('meta') || 0, taxaReal: +v('taxa') || 0 } });
      simulacao = null; fechar(); toast('Plano salvo.'); rerender();
    };
  });
}
