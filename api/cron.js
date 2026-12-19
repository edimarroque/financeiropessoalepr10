// Tarefas automáticas (todo dia às 08:00 de Brasília, pelo agendador da Vercel):
//  • avisos de vencimento no Telegram (contas, boletos e faturas nos próximos dias + atrasados)
//  • v1.6.12.2: alerta de cheque especial — conta negativa hoje ou nos próximos 7 dias, com sugestão de transferência
//  • v1.6.11.1: checklist de importações — no dia de trazer (e 2 dias depois), lista o que ainda falta
//  • v1.6.12.13: plano de investimentos — nos dias de aporte (5 e 20, e 2 dias depois) lista os passos ainda sem ✅
//  • dia 1: relatório do mês anterior em PDF no Telegram (e salvo no Drive)
//  • domingo (ou 7 dias sem backup): backup completo (JSON + CSV) no Google Drive
import { srv, drive, tg, escHtml, responderErro, ErroHttp } from './_comum.js';
import { enviarRelatorio } from './_envios.js';
import { hoje, mesDe, somarMesRef, fmtData, nomeMes, diasEntre, alertasChequeEspecial } from '../js/calc.js';
import { pendenciasAte, textoPendencia, diaDeAvisar } from '../js/checklist.js';
import { passosNoServidor, textoPassosTelegram } from '../js/planejamento.js';
import { saldoConta } from '../js/calc.js';

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl = (v) => fmt.format(Number(v) || 0);
const somaDias = (iso, n) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

function csvLancamentos(d) {
  const cat = new Map(d.categorias.map((c) => [c.id, c.nome])), conta = new Map(d.contas.map((c) => [c.id, c.nome])), cartao = new Map(d.cartoes.map((c) => [c.id, c.nome]));
  const cel = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const cab = 'Data da Movimentação;Data do Pagamento;Tipo;Categoria;Descrição;Valor;Conta Bancária;Conta Destino;Cartão;Método de Pagamento;Nº da Parcela;Situação';
  const br = (x) => x.split('-').reverse().join('/');
  return '﻿' + [cab, ...d.lancamentos.map((l) => [br(l.data_movimento), br(l.data_pagamento), l.tipo, cat.get(l.categoria_id) || '', l.descricao, String(l.valor).replace('.', ','),
    conta.get(l.conta_id) || '', conta.get(l.conta_destino_id) || '', cartao.get(l.cartao_id) || '', l.metodo, l.parcela_total ? `${l.parcela_num} de ${l.parcela_total}` : '', l.situacao].map(cel).join(';'))].join('\r\n');
}

async function avisos(i, d) {
  const hj = hoje(), lim = somaDias(hj, i.avisos_dias ?? 3), desde = somaDias(hj, -10);
  const pend = d.lancamentos.filter((l) => l.situacao === 'pendente' && l.tipo === 'saida' && l.data_pagamento >= desde && l.data_pagamento <= lim);
  const contas = pend.filter((l) => !l.cartao_id).sort((a, b) => a.data_pagamento.localeCompare(b.data_pagamento));
  const faturas = new Map();
  for (const l of pend.filter((x) => x.cartao_id)) { const k = `${l.cartao_id}|${l.data_pagamento}`; faturas.set(k, (faturas.get(k) || 0) + Number(l.valor)); }
  const nomeCartao = (id) => d.cartoes.find((c) => c.id === id)?.nome || 'Cartão';
  const quando = (dt) => (dt < hj ? `🔴 venceu ${fmtData(dt)}` : dt === hj ? '🟠 vence HOJE' : `🟡 vence ${fmtData(dt)} (${diasEntre(hj, dt) - 1} dia(s))`);
  const linhas = [
    ...[...faturas.entries()].map(([k, v]) => { const [c, dt] = k.split('|'); return `${quando(dt)} · 💳 Fatura ${escHtml(nomeCartao(c))} · <b>${brl(v)}</b>`; }),
    ...contas.map((l) => `${quando(l.data_pagamento)} · ${escHtml(l.descricao)} · <b>${brl(l.valor)}</b>`),
  ];
  if (!linhas.length) return 0;
  await tg(i.telegram_token, 'sendMessage', { chat_id: i.telegram_chat_id, parse_mode: 'HTML',
    text: `⏰ <b>Vencimentos</b>\n${linhas.join('\n')}\n\nJá pagou? Marque como pago no app.`,
    reply_markup: { inline_keyboard: [[{ text: '📱 Abrir lançamentos', url: 'https://financeiropessoalepr10.vercel.app/#/lancamentos' }]] } });
  return linhas.length;
}

export function textoChequeEspecial(alertas, hj = hoje()) {
  if (!alertas.length) return '';
  const blocos = alertas.map((a) => {
    const nome = `<b>${escHtml(a.conta.nome)}</b>`;
    const cab = a.jaNegativa
      ? `🔴 ${nome} está negativa: <b>${brl(a.saldoHoje)}</b> (cheque especial cobrando juros)` + (a.menor < a.saldoHoje ? `\n   e pode chegar a ${brl(a.menor)} com o que vence até 7 dias` : '')
      : `🟠 ${nome} vai ficar negativa ${a.quando === hj ? 'HOJE' : 'em ' + fmtData(a.quando)}: saldo hoje ${brl(a.saldoHoje)}, menor saldo previsto <b>${brl(a.menor)}</b>`;
    const sug = a.doadora
      ? `\n   👉 Transfira <b>${brl(a.doadora.transferir)}</b> da ${escHtml(a.doadora.conta.nome)} (sobra prevista ${brl(a.doadora.sobra)})` + (a.doadora.transferir < a.falta ? ` — ainda faltam ${brl(a.falta - a.doadora.transferir)}` : '') + '.'
      : `\n   👉 Faltam ${brl(a.falta)} e nenhuma outra conta tem sobra para cobrir.`;
    return cab + sug;
  });
  return `⚠️ <b>Cheque especial</b>\n${blocos.join('\n\n')}\n\nDepois de transferir, lance a transferência no app para o aviso parar.`;
}

async function chequeEspecial(i, d) {
  const alertas = alertasChequeEspecial(d.contas, d.lancamentos, d.cartoes, { ref: hoje(), dias: 7 });
  if (!alertas.length) return 0;
  await tg(i.telegram_token, 'sendMessage', { chat_id: i.telegram_chat_id, parse_mode: 'HTML', text: textoChequeEspecial(alertas),
    reply_markup: { inline_keyboard: [[{ text: '🏦 Abrir Contas', url: 'https://financeiropessoalepr10.vercel.app/#/contas' }]] } });
  return alertas.length;
}

export function textoChecklist(pend) {
  if (!pend.length) return '';
  return `📋 <b>Trazer para o app</b>\n${pend.map((l) => '• ' + escHtml(textoPendencia(l))).join('\n')}\n\nAo importar o arquivo, o item fica ✅ sozinho.`;
}

async function checklist(i, forcar) {
  const d = await srv('srv_checklist', { p_user: i.user_id });
  const cfg = d.preferencias?.checklist || {};
  const hj = hoje();
  if (!forcar && !diaDeAvisar(d, cfg, hj)) return 0;
  const pend = pendenciasAte(d, cfg, hj);
  if (!pend.length) return 0;
  await tg(i.telegram_token, 'sendMessage', { chat_id: i.telegram_chat_id, parse_mode: 'HTML', text: textoChecklist(pend),
    reply_markup: { inline_keyboard: [[{ text: '📥 Abrir o checklist', url: 'https://financeiropessoalepr10.vercel.app/#/importar' }]] } });
  return pend.length;
}

async function plano(i, d, forcar) {
  const x = await srv('srv_plano', { p_user: i.user_id });
  const r = passosNoServidor(d, x, hoje(), saldoConta);
  if (!forcar && !r.diaDeAvisar) return 0;
  const texto = textoPassosTelegram(r.passos);
  if (!texto) return 0;
  await tg(i.telegram_token, 'sendMessage', { chat_id: i.telegram_chat_id, parse_mode: 'HTML', text: texto,
    reply_markup: { inline_keyboard: [[{ text: '🧭 Abrir o plano', url: 'https://financeiropessoalepr10.vercel.app/#/patrimonio' }]] } });
  return r.passos.filter((s) => !s.feito && s.status !== 'futuro').length;
}

async function backup(i, d) {
  const nome = `Backup_${hoje()}`;
  const r = await drive(i.drive_url, i.drive_token, 'salvarBackup', { nome, json: JSON.stringify({ gerado_em: new Date().toISOString(), ...d }), csv: csvLancamentos(d) });
  await srv('srv_marcar_backup', { p_user: i.user_id });
  return r;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const auth = String(req.headers.authorization || '');
    if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) throw new ErroHttp(401, 'Não autorizado.');
    const forcar = String(req.query?.tarefa || '');
    const lista = await srv('srv_integracoes');
    const out = [];
    const hj = hoje(), diaSemana = new Date(hj + 'T12:00:00Z').getUTCDay();
    for (const i of lista) {
      const r = { user: i.user_id.slice(0, 8) };
      try {
        const tgOk = i.telegram_token && i.telegram_chat_id;
        const precisaBackup = i.drive_url && i.backup_semanal && (forcar === 'backup' || diaSemana === 0 || !i.ultimo_backup || Date.now() - new Date(i.ultimo_backup).getTime() > 7.5 * 86400000);
        // saldo das contas (cheque especial) precisa de todos os lançamentos: busca tudo quando os avisos estão ligados
        const tudo = precisaBackup || (tgOk && i.avisos_ativos);
        const d = await srv('srv_dados', { p_user: i.user_id, p_desde: tudo ? null : somarMesRef(mesDe(hj), -3) + '-01' });
        if (tgOk && i.avisos_ativos && (!forcar || forcar === 'avisos')) r.avisos = await avisos(i, d);
        if (tgOk && i.avisos_ativos && (!forcar || forcar === 'avisos' || forcar === 'cheque')) r.cheque = await chequeEspecial(i, d).catch((e) => { console.error('cheque', e); return 'erro: ' + e.message; });
        if (tgOk && i.avisos_ativos && (!forcar || forcar === 'checklist')) r.checklist = await checklist(i, forcar === 'checklist').catch((e) => { console.error('checklist', e); return 'erro: ' + e.message; });
        if (tgOk && i.avisos_ativos && (!forcar || forcar === 'plano')) r.plano = await plano(i, d, forcar === 'plano').catch((e) => { console.error('plano', e); return 'erro: ' + e.message; });
        if (tgOk && i.relatorio_mensal && (hj.endsWith('-01') || forcar === 'relatorio')) {
          const ref = somarMesRef(mesDe(hj), -1);
          await enviarRelatorio({ user_id: i.user_id, token: i.telegram_token, drive_url: i.drive_url, drive_token: i.drive_token }, i.telegram_chat_id, ref);
          r.relatorio = nomeMes(ref);
        }
        if (precisaBackup && (!forcar || forcar === 'backup')) {
          await backup(i, d); r.backup = true;
          if (tgOk) await tg(i.telegram_token, 'sendMessage', { chat_id: i.telegram_chat_id, text: `💾 Backup semanal salvo no Google Drive (02_Backups) — ${d.lancamentos.length} lançamentos.` }).catch(() => {});
        }
      } catch (e) { r.erro = e.message; console.error('cron', i.user_id, e); }
      out.push(r);
    }
    return res.status(200).json({ ok: true, hoje: hj, resultado: out });
  } catch (e) { return responderErro(res, e); }
}
