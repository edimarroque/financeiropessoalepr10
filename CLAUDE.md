# Financeiro Pessoal EPR10 — guia para o Claude

App web pessoal do Edimar (substitui a "Super Planilha Tríade Financeira 3.0"). Responder sempre em **português**,
com passos simples e conferência dos valores com a fonte.

## Onde está tudo
- **Site:** https://financeiropessoalepr10.vercel.app — Vercel, time `team_xIIEAQG3GwnRUrkwlPeCBs6F` (slug simulados2),
  projeto `prj_r51gv07St3kxZ10j7Oq0lH3c1HOM`. Deploy automático a cada push na `main`.
- **Banco/login:** Supabase, projeto `sqkvmpuhtsjeabmjdvgc`. Mudanças de banco via `apply_migration`
  **e** copiar o SQL no fim de `supabase/schema.sql`. Toda tabela nova precisa de: RLS por `user_id = auth.uid()`,
  `grant ... to authenticated` (projeto novo não libera sozinho) e `revoke all ... from anon`. Depois rodar `get_advisors`.
- Cadastro de novos usuários está **desligado**; um único usuário.

## Funções do servidor (/api na Vercel, ESM — package.json "type": "module")
- `api/_comum.js` helpers (Gemini, Telegram, Drive, RPC). Arquivos com `_` não viram rota.
- `api/ler-pdf.js` PDF→lançamentos (Gemini) · `api/ia.js` análise/chat · `api/telegram.js` bot (webhook + ações do app)
- `js/pic.js` (puro) PIC/capitalização: `investimentos.subtipo = 'Capitalização (PIC)'` + `conta_id`/`pic_*`; "CAP PIC" da conta vira `transferencia` com `lancamentos.investimento_id` (sem conta destino) e 1 aporte por mês em `investimentos_historico`
- `js/views/contas.js` (v1.6.12) tela Contas: caixa por conta, gráfico de saldo e extrato com saldo após cada movimento (`extratoConta`/`sinalNaConta` em calc.js, mesma regra do `saldoConta`)
- `js/importacoes.js` (puro, v1.6.11) Histórico de importações: `infosLotes`/`coberturas` (períodos e buracos por conta/cartão); lote novo grava `conta_id`/`cartao_id`/`fonte`/`arquivo`/`periodo_*`/`conferencia(_info)`; lotes antigos são montados pelos lançamentos. Tela `#/importacoes`. Apps Script v2: `salvar`/`arquivar` com `substituir: true` mandam o arquivo de mesmo nome para a lixeira (sem “(2)”)
- `js/import/xlsx.js` (v1.7.6) leitor de .xlsx sem biblioteca (ZIP + DecompressionStream) · `js/b3.js` (puro) Movimentação/Negociação/Posição da B3 e extrato da Rico → operações uma a uma (compra, venda, provento, evento, portabilidade, daytrade), quantidades por ativo e `conferir()`; tela `#/b3` (`js/views/investb3.js`, aberta pelo Importar). Conta 16694345 = Rico (na B3 aparece como XP CCTVM): linha XP antes de 11/02/2025 = XP 3625499. **v1.7.6 (07/12/2026, publicada):** “Aprovar e gravar” só libera com a conferência toda ok e mostra antes o que será criado; `B.planoGravacao` (puro) monta tudo e a tela resolve os ids. Grava: contas `tipo='corretora'` (+ `numero`, `observacao`) Rico ativa (saldo inicial 10 em 01/02/2025) e XP/Nu Invest/Modal inativas; cada linha do extrato Rico = 1 lançamento `origem='b3'` com `chave_dedup` `rico:…` (antes do mês de início do app = transferência investimento→Rico, sem receita; a partir dele provento = entrada “Rendimento de Investimentos”; IR = transferência Rico→Tesouro); TED da XP zera a XP; sobra Nu Invest R$ 24,00 = provento + saque (conta zerada); operações da B3 uma a uma em `investimentos_operacoes` (chave `b3op:…#n`, `qtd_depois`, `no_patrimonio=false` no day trade); 3 investimentos “Rico · Ações/FIIs/Tesouro Direto” com a posição B3 mais recente + fotos anuais em `investimentos_historico`; 1 lote `origem='b3'` (desfazer apaga lançamentos e operações). Reimportar não duplica. “💤 aguardando reinvestimento” = saldo de conta corretora ativa (`aguardandoReinvestimento` em servicos/patrimonio.js) em Contas, Patrimônio e na seção “📈 Carteira B3” de Investimentos. Decisões do Edimar (07/12): sobra da Nu Invest = saque de R$ 24,00 (proventos de 14/02/2025); compras nas contas antigas = “aporte na corretora”; proventos antigos só na página Investimentos e como receita só a partir do mês em que o app já tem os outros lançamentos; day trade Modal só histórico; portabilidade 11 e 13/02/2025 = transferência entre corretoras. Painel geral juntando tudo fica para depois
- `js/carteira.js` (puro, v1.7.7) `resultadoCarteira(ops, posicao)`: preço médio (bonificação baixa o PM; fração retirada/leilão e vendas realizam lucro), valorização = valor − custo (Tesouro usa `aplicado` da B3), resultado = valorização + realizado + proventos. Posição por ativo em `investimentos_posicoes` (data+ticker únicos, linhas repetidas da B3 somadas; `planoGravacao.posicoesAtivos`). Tela: Patrimônio → aba “📊 Carteira B3” (`js/views/carteira-b3.js`); cartões Rico · Ações/FIIs/Tesouro usam esse resultado (“Rendeu” com proventos). Cartões de investimento minimizáveis (localStorage `invMin`)
- v1.6.12.2: `js/servicos/aovivo.js` Realtime (canal por usuário nas tabelas da publicação `supabase_realtime`; ignora o eco de 5 s após gravação local via `db.ultimaEscrita`; espera modal/digitação). Mock: `window.__rt(tabela)`. Cheque especial: `alertasChequeEspecial` (calc.js, 7 dias, pendentes + faturas pela `conta_pagamento_id`) e `textoChequeEspecial` em api/cron.js (roda junto dos avisos; `?tarefa=cheque` força). Testes: `node tests/cheque.test.mjs`, `python3 tests/e2e_v16122.py`
- v1.6.12.3: `api/ler-pdf.js` com raciocínio baixo (`ajustePensar`), prazo por modelo (25 s, guarda 10 s para os seguintes), Flash-Lite como reserva final, modelo que travou/sem cota vai para o fim por 5/15 min. `GEMINI_MODELS_PDF` (opcional) muda só a lista do PDF. v1.6.12.4 (18/12): gemini-2.5-flash desligado pelo Google (404) → lista do PDF `gemini-3.6-flash,gemini-3.5-flash-lite,gemini-flash-latest` + reserva `gemini-flash-lite-latest`; thinkingBudget só para modelos 2.5, demais `thinkingLevel: 'low'`; qualquer 400 com raciocínio repete sem ele (ler-pdf e _comum). v1.6.12.5 (19/12): `sinaisInvertidos` em parsers.js desvira a fatura de cartão quando a IA devolve o sinal impresso (créditos > despesas, sem contar linhas a ignorar); `cartaoNoNomeArquivo` sugere o cartão pelo nome do PDF.
- v1.6.12.6: `js/analise.js` (puro) seção “🔍 Análise” em Onde perco dinheiro (`analisarCasos`: duplicidade, reajuste, nova, estranho, parcela; `estabelecimento()` junta NETFLIX.COM/NETFLIX ENTRETENIMENTO). Só acompanhamento: botões gravam `prefs().analise` (`aplicarStatus`; “É isso mesmo” usa a chave do padrão `aprender`, contestar/resolvido a chave do caso com o mês) e nunca mexem em lançamentos. Faixa no Painel (`casosNoPeriodo`). v1.6.12.7: visual de app (blocos por tipo com cor `CORES_GRUPO`, linhas `<details>` que abrem com os lançamentos/nota/botões, um aberto por vez). Testes: `node tests/analise.test.mjs`, `python3 tests/e2e_v16126.py`
- v1.6.11.1: `js/checklist.js` (puro) checklist de importações — itens padrão (extrato das contas banco dias 1/11/21, fatura de cada cartão dia 10, corretora e caixinhas dia 1), ✅ automático pelo período coberto dos lotes (tolerância 3 dias; janela ainda aberta só com cobertura total), fatura pelo vencimento, caixinha pelo `investimentos_historico` tipo 'saldo'; marcas manuais e ajustes em `prefs().checklist` (`marcas`, `itens`, `inicio`=2026-12-01). UI em `js/components/checklist.js` (topo do Importar + faixa do Painel). Telegram: `srv_checklist` + `checklist()` em api/cron.js (dia de trazer e +2 dias; `?tarefa=checklist` força). Testes: `node tests/checklist.test.mjs`, `python3 tests/e2e_v16111.py`
- v1.6.12.8: atalho global `data-ir-lanc="tipo=…&categoria=…&grupo=…&situacao=…"` (clique/Enter) → `irParaLancamentos` em js/views/lancamentos.js (filtro novo `grupo`); usado nos KPIs do Painel/Dashboards, Resumo do período, grupos, orçamento, Top 6 (`barrasH`/`rosca` aceitam `ir`) e tabelas de categoria. Eixo dos gráficos por `marcasEixo` (graficos.js, passos 1/2/2,5/5×10ⁿ com zero). Elevação ao passar o mouse no fim do style.css (`@media (hover: hover)`, respeita reduced-motion). Testes: `node tests/eixo.test.mjs`, `python3 tests/e2e_v16128.py`
- v1.6.12.10: receita na categoria “Estornos” (`ehEstorno`/`ehCategoriaEstorno` em calc.js) desconta dos gastos em `resumoMes` (porCategoria tipo 'saida' com total negativo, `r.estornos`), `matrizAnual`, `porDia`; Lançamentos: filtro Despesas inclui estornos e Receitas exclui. Teste: `node tests/estornos.test.mjs`
- v1.6.12.11: `js/formas.js` (puro) `formaDoLancamento` (saídas: credito/pix/debito/boleto/ticket/outros; entradas: salario/pix/rendimento/ticket/outros — pelo cartão, conta `fora_patrimonio`/corretora e texto original) e `resumoFormas` (estorno desconta da forma da compra). Bloco `formasHTML` (graficos.js) no Painel e Dashboards; filtro `forma` em Lançamentos via `data-ir-lanc`. Teste: `node tests/formas.test.mjs`
- v1.6.12.12: `js/planejamento.js` (puro) `montarPlano` (médias de 4 meses completos, fase 15/20/25/30% por trimestre a partir de `inicio`, valores por destino 60/20/20, meta da reserva = meses × gastos médios, `divisaoCarteira` × alvo 40/40/20 com sugestão do próximo aporte, `projetarRenda`). Tela `js/views/planejamento.js` = aba “🧭 Planejamento” em Patrimônio; config em `prefs().planejamento`. Teste: `node tests/planejamento.test.mjs`
- v1.6.12.14: `passosDoMes` (planejamento.js, puro) monta o passo a passo (antes do início: reinvestir parado + criar caixinha de objetivos; depois: reserva/objetivos/Rico com compras sugeridas), ✅ automático ou marca manual em `prefs().planejamento.marcas['AAAA-MM|destino']`. Telegram: `srv_plano` + `passosNoServidor` + `textoPassosTelegram`, `plano()` em api/cron.js (dias 5/20 e +2; `?tarefa=plano` força)
- `api/indices.js` CDI/Selic/IPCA do Banco Central (SGS) → o app grava em `indices_bcb`; `js/rendimento.js` (puro) calcula cofrinhos dia a dia (lotes por aporte, IR/IOF, feriados, saldo real)
- `api/drive.js` ponte com o Apps Script do usuário (`apps-script/Codigo.gs`) · `api/cron.js` diário 11:00 UTC (avisos, relatório dia 1, backup semanal)
- Variáveis da Vercel: `GEMINI_API_KEY`, `APP_SECRET` (= valor em `privado.config` chave `app_secret`), `CRON_SECRET` (= APP_SECRET).
- Bot e cron não têm login: usam funções `public.srv_*` (security definer, executáveis por anon) que exigem `p_segredo` = APP_SECRET.
- `js/relatorio.js` (HTML do relatório) e `js/contexto-ia.js` (resumo para a IA) são puros e rodam no navegador e no servidor.
- Testes sem internet das rotas: `node tests/api.test.mjs`.

## Arquitetura (sem build)
HTML + CSS + JS (módulos ES) estáticos. Supabase JS via esm.sh; pdf.js servido de `vendor/pdfjs`.
- `js/calc.js` regras puras (datas 'AAAA-MM-DD', fatura por fechamento/vencimento, parcelas, saldos, resumos)
- `js/state.js` dados em memória (`S`), período `S.ano`/`S.mes` (0 = ano todo)
- `js/views/*.js` telas; `js/components/*` período, calendário, gráficos SVG, personalização
- `js/import/parsers.js` CSV/OFX/PDF; chave `chave_dedup` evita duplicados; `lote_id` permite desfazer.
  `descricao_original` = texto exato do banco (a `descricao` é editável); a conferência de repetidos usa SEMPRE a original (`mesmaDescricao`)
- `pagamento_fatura.fatura_venc` = fatura que o pagamento quita (`faturaDoPagamento` em calc.js: total = valor); ao gravar, os itens dessa fatura viram `pago`; desfazer/excluir volta para `pendente`
- Mês de um lançamento = **data de pagamento** (no cartão = vencimento da fatura)
- Tipos: entrada, saida, transferencia, pagamento_fatura (os dois últimos não contam como receita/despesa)

## A cada versão (obrigatório)
1. Subir `VERSAO` em `js/config.js`
2. Adicionar a versão no topo de `js/versoes.js` (novidades e correções) e ajustar `PROXIMAS`
3. Subir `CACHE` em `sw.js` (e incluir arquivos novos na lista)
4. Rodar os testes (abaixo), commit, push, conferir deploy READY na Vercel
5. Marcar como feitas as sugestões atendidas: `update public.sugestoes set feito = true where id in (...)`

## Lista de sugestões do usuário
Ficam na tabela `public.sugestoes` (tela Novidades). Ler pendentes:
`select id, texto from public.sugestoes where not feito order by created_at;`
Itens prefixados com [v1.3], [v1.4], [v1.5], [depois] indicam a versão planejada.

## Testes (banco simulado, sem tocar no Supabase real)
```
python3 -m http.server 8765   # servir uma cópia do site com importmap apontando supabase-js para tests/mock-supabase.js
node tests/calc.test.mjs
node tests/api.test.mjs
python3 tests/e2e.py && python3 tests/e2e_import.py && python3 tests/e2e_v12.py && python3 tests/e2e_sug.py && python3 tests/e2e_ia.py
python3 tests/e2e_v14.py && python3 tests/e2e_v15.py && python3 tests/e2e_v16.py && python3 tests/e2e_v163.py && python3 tests/e2e_v164.py && python3 tests/e2e_v165.py && python3 tests/e2e_v167.py && python3 tests/e2e_v168.py && python3 tests/e2e_v169.py && python3 tests/e2e_v1692.py && python3 tests/e2e_v1610.py && python3 tests/e2e_v16101.py && python3 tests/e2e_v16102.py && python3 tests/e2e_v1611.py && python3 tests/e2e_v1612.py && python3 tests/e2e_v16121.py && python3 tests/e2e_v16122.py && python3 tests/e2e_v16126.py && python3 tests/e2e_v16111.py && python3 tests/e2e_v16128.py && python3 tests/e2e_layout.py
node tests/checklist.test.mjs && node tests/eixo.test.mjs && node tests/estornos.test.mjs && node tests/formas.test.mjs && node tests/planejamento.test.mjs && node tests/cheque.test.mjs && node tests/perdas.test.mjs && node tests/analise.test.mjs
node tests/pdf-partes.test.mjs && node tests/ler-pdf.test.mjs && node tests/ler-pdf-reserva.test.mjs && node tests/ler-pdf-sinal.test.mjs && node tests/rendimento.test.mjs
B3_DIR=<pasta com os .xlsx da B3/Rico> node tests/b3.test.mjs && B3_DIR=... python3 tests/e2e_v176.py   # arquivos reais ficam fora do Git
# Já falhavam antes da v1.7.6 (presos a datas/telas antigas, revisar): e2e, e2e_sug, e2e_v14, e2e_v15, e2e_v163, e2e_v164, e2e_v167, e2e_v169, e2e_v1610; e2e_import/e2e_v12 precisam do CSV de migração
```
PDF com mais de 3 páginas é lido em partes de 4 páginas (1 repetida na virada) — `dividirPaginas`/`emendarPartes` em `js/import/parsers.js`.
O bot do Telegram não lê PDF: só guarda na Caixa de entrada; a leitura é no app.
Montar a cópia: copiar o repo para /tmp/site, copiar `tests/mock-supabase.js` para /tmp/site/tests/ e inserir em
index.html, antes do CSS: `<script type="importmap">{"imports":{"https://esm.sh/@supabase/supabase-js@2":"/tests/mock-supabase.js"}}</script>`.
Os testes usam Chrome em `/usr/bin/google-chrome` (Playwright). `tests/fixtures/migracao_planilha_2026.csv`
não vai para o Git (dados reais): gerar com `python3 tests/migrar.py planilha.xlsm tests/fixtures/migracao_planilha_2026.csv`
(ou exportar os lançamentos do banco no formato do app).

## Armazenamento (decidido em 21/11/2026)
- **Supabase banco:** todos os dados e imagens pequenas (avatar, logos de contas/cartões como data URL).
- **Supabase Storage (1 GB grátis):** bucket privado `comprovantes` com RLS por usuário; exibir com URL assinada.
  Compactação no navegador antes do envio: foto → WebP qualidade ~0,8, lado maior 1600 px (~120–200 KB) + miniatura 320 px (~15 KB);
  original vai só para o Drive. PDF ≤ 1 MB vai como está + miniatura da 1ª página (pdf.js); PDF > 1 MB só no Drive (Supabase guarda miniatura).
  HEIC que o navegador não decodificar: avisar e mandar o original só para o Drive. Ao passar de ~800 MB, comprovantes com mais de 2 anos ficam só no Drive (manter miniatura).
- **Google Drive do usuário (2 TB, pago)** — decidido em 21/11/2026 (v1.6), substitui o plano de OAuth `drive.file`
  (que não enxerga pastas criadas fora do app): **Apps Script do próprio usuário** publicado como App da Web
  (`apps-script/Codigo.gs`, token gerado no app em Integrações). Pasta raiz `Financeiro_Pessoal/Aplicativo_Financeiro_WEB`
  (id `1EmJ84bNWOklfiRXiVFnokuR6qnMP2RVC`):
  `00_Caixa_de_Entrada (ainda não usados)` → importou → `01_Arquivo_por_Mes (já usados)/AAAA/AAAA-MM_Mes/{Faturas_Cartao,Extratos_Conta,Recibos_Comprovantes,Relatorios}`,
  `02_Backups/AAAA`, `03_Revisar_ou_Descartados`, `04_Documentos_do_App` (LEIA-ME). Nome padrão: `AAAA-MM_Fatura_<cartão>_venc-AAAA-MM-DD.pdf`,
  `AAAA-MM_Extrato_<conta>_<ini>_a_<fim>.pdf`, `AAAA-MM-DD_<descrição>_<valor>.jpg`, `Relatorio_AAAA-MM.pdf`, `Backup_AAAA-MM-DD.json/.csv`.
- **IA:** Gemini só quando o usuário pede (Assistente, Telegram, ler PDF). O Gemini responde; o Claude constrói o app.

## Cuidados
- Dados reais do usuário: nunca commitar extratos, faturas ou CSV de migração.
- Não desenhar logos de bancos: o usuário envia a imagem do logo; o app só oferece cores.
- Vercel Hobby = uso pessoal, não comercial.
