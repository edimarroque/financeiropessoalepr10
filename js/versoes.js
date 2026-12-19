// Histórico de versões (aparece na tela Novidades). A mais nova fica no topo.
export const VERSOES = [
  {
    versao: '1.6.12.14', data: '2026-12-19', titulo: '✅ Passo a passo do mês',
    novidades: [
      '✅ O topo da aba Planejamento virou um “Passo a passo do mês” em frases simples: dia, de qual conta sai, para onde vai, quanto e o que comprar na Rico (renda fixa, FIIs ou ações, pela divisão alvo).',
      'Cada passo tem o botão “✅ Fiz” (com Desfazer). Se o app encontrar o aporte sozinho (± da caixinha ou transferência/compra na Rico), ele marca “✅ encontrado no app”. Esquecido fica 🔴 com os dias de atraso.',
      'Antes de o plano começar (dezembro/2026) aparecem os passos de uma vez só: reinvestir o dinheiro parado na Rico e criar a Caixinha de Objetivos.',
      '✈️ Telegram: às 08:00 dos dias de aporte (5 e 20) e 2 dias depois, o bot lista só os passos que ainda estão sem ✅.',
      '⚙️ Ajustar plano: escolha de qual conta sai o dinheiro (padrão: conta salário).',
    ],
    correcoes: ['Nenhum dado gravado foi alterado: as marcas ficam no seu perfil.'],
  },
  {
    versao: '1.6.12.13', data: '2026-12-19', titulo: '🎨 Títulos em faixa degradê',
    novidades: [
      '🎨 Todos os blocos do app ganharam o título numa faixa colorida em degradê (de cima para baixo), separando bem o título do conteúdo. A cor segue o tema escolhido em Personalizar.',
      '🟪🟧 No Painel, “Distribuição dos gastos” ficou em roxo/rosa e “Cartões — faturas do período” em laranja, para achar cada bloco de relance.',
      '🧱 Blocos com um pouco mais de espaço e sombra entre si, para ficarem mais destacados do fundo.',
    ],
    correcoes: ['Só visual: nenhum dado foi alterado.'],
  },
  {
    versao: '1.6.12.12', data: '2026-12-19', titulo: '🧭 Planejamento',
    novidades: [
      '🧭 Patrimônio ganhou a aba “Planejamento”, montada com os dados do app: base do plano (salário médio), quanto investir no mês, reserva de emergência e renda passiva de hoje (proventos dos últimos 12 meses).',
      '📅 O que fazer em cada dia: dia 5 → reserva de emergência; dia 20 → caixinha de objetivos e longo prazo na Rico (+ proventos do mês). Cada item fica ✅ sozinho quando o aporte aparece no app, ou 🔴 com os dias de atraso.',
      '🪜 Subida aos poucos: 15% → 20% → 25% → 30% da base, um degrau a cada 3 meses (começa em janeiro/2027). Quando a reserva completar (3 meses de gastos), a parte dela vai para a Rico.',
      '📈 Carteira de longo prazo × alvo (renda fixa 40% · FIIs 40% · ações 20%) e sugestão de onde colocar o próximo aporte, incluindo o dinheiro parado na Rico.',
      '🌱 Simulador de renda passiva: mude o aporte, o rendimento e a meta e veja o gráfico e o ano em que chega lá. ⚙️ “Ajustar plano” muda base, fases, divisão, alvo, caixinhas, dias e meta.',
    ],
    correcoes: ['Nenhum dado gravado foi alterado: o plano fica no seu perfil. Estimativas sem garantia — não é recomendação de investimento.'],
  },
  {
    versao: '1.6.12.11', data: '2026-12-19', titulo: 'Por forma de pagamento',
    novidades: [
      '💳 Painel e Dashboards (Visão geral) ganharam o bloco “Por forma de pagamento”: de um lado os Gastos (Crédito dos cartões, Pix, Débito na conta, Boleto e Ticket), do outro as Entradas (Salário/férias/13º, Pix/transferência, Rendimentos e Ticket).',
      'Cada lado mostra o total, uma barra com a proporção e uma linha por forma com quantidade, valor e %. Tocar numa linha abre Lançamentos só com aquela forma (filtro novo). Os estornos já descontam da forma da compra, então os totais batem com os cartões do Painel.',
    ],
    correcoes: ['Nenhum dado gravado foi alterado: a forma é descoberta pelo cartão/conta e pelo texto original do banco.'],
  },
  {
    versao: '1.6.12.10', data: '2026-12-19', titulo: 'Estornos descontam dos gastos',
    novidades: [
      '↩️ Receitas na categoria “Estornos” (compra cancelada, reembolso, parte que outra pessoa pagou) não contam mais como ganho: elas descontam dos Gastos do mês. O saldo não muda. Ex.: dezembro/2026 — o Airbnb cancelado (R$ 2.672,20) aparecia nos Gastos e o estorno nos Ganhos; agora os dois se anulam.',
      'Vale em todo o app: Painel, Dashboards (inclusive Painel anual e tabelas de categoria, onde “Estornos” aparece com valor negativo), Calendário, relatório do mês e análise da IA. O cartão Gastos mostra quanto de estorno já foi descontado.',
      'Em Lançamentos, o filtro “Despesas” mostra também os estornos (em verde) e o total já vem líquido; o filtro “Receitas” não mostra estornos. Assim o total da lista bate com os cartões do Painel.',
    ],
    correcoes: ['Nenhum lançamento foi alterado — só a forma de somar.'],
  },
  {
    versao: '1.6.12.9', data: '2026-12-19', titulo: 'Fatura do Itaú sem o pagamento da fatura anterior',
    novidades: [],
    correcoes: [
      '💳 Na fatura do cartão Itaú, a linha “Pagamento via conta” (pagamento da fatura anterior) vinha como receita dentro da fatura, baixando o total e somando nos Ganhos. Agora ela vem desmarcada na prévia, como já acontecia com “Pagamentos Validos Normais” da XP — o pagamento já entra pelo extrato da conta.',
    ],
  },
  {
    versao: '1.6.12.8', data: '2026-12-19', titulo: 'Números que abrem a lista, gráfico arrumado e efeito ao passar o mouse',
    novidades: [
      '👆 Toque num número para ver de onde ele vem: no Painel e nos Dashboards, os cartões Ganhos, Gastos, Saldo do período, Taxa de economia, Gasto médio, Recebido e A receber abrem Lançamentos já filtrado no período (o total da lista bate com o cartão). “Saldo nas contas hoje” abre a tela Contas.',
      'Também abrem a lista: as linhas do Resumo do período (Ganhos, Gastos, Investido, A receber, A pagar), os grupos da Distribuição dos gastos e dos Ganhos por tipo, as categorias do Orçamento, o Top 6 categorias, as fatias e a legenda de “Gastos por grupo” e as tabelas de categorias das abas Gastos e Ganhos.',
      '📂 Lançamentos ganhou o filtro por grupo (ex.: Despesas Essenciais), com o aviso “Mostrar todos” para voltar.',
      '✨ Ao passar o mouse, cartões, botões, listas e blocos sobem um pouco com sombra (efeito de elevação); nos cartões que abrem a lista aparece “ver lista →”. No celular nada muda, e quem usa “reduzir movimento” no sistema fica sem a animação.',
    ],
    correcoes: [
      '📊 Gráfico “Ganhos × gastos” (e os demais de barras e linhas): o eixo agora usa números redondos que sempre passam pelo zero, então os rótulos não se embolam mais quando o saldo acumulado fica um pouco negativo (antes apareciam “-320”, “-644” e “0” um em cima do outro). Rótulos como “4,0k” viraram “4k”.',
      'Nenhum dado já gravado foi alterado.',
    ],
  },
  {
    versao: '1.6.11.1', data: '2026-12-19', titulo: '✅ Checklist do que trazer para o app',
    novidades: [
      '✅ A tela Importar abre com o “Checklist de importações” do mês: o que trazer em cada dia. Padrão: dia 1 extratos (21 ao fim do mês), saldo das caixinhas e corretora; dia 10 faturas dos cartões; dia 11 extratos (1 a 10); dia 21 extratos (11 a 20).',
      'O ✅ é automático: ao importar o extrato, a fatura ou a B3/Rico, o app vê no Histórico de importações o período coberto e marca o item com a data. A caixinha fica ✅ quando você confere o saldo dela (🔄). Para o resto, há o botão “✅ Trouxe” (com Desfazer).',
      'Pendentes ficam em ⏳ (é hoje) ou 🔴 (com os dias de atraso). O botão “📥 Importar” já abre a escolha do arquivo com a conta/cartão (e o vencimento) certos; tocar no nome abre o Histórico filtrado naquela conta.',
      '⚙️ “Ajustar dias”: mude os dias de cada item ou tire um item do checklist. Setas ‹ › mostram outros meses.',
      '📋 No Painel, uma faixa mostra quantos itens faltam trazer. No Telegram, o bot avisa às 08:00 no dia de trazer (e 2 dias depois, se ainda faltar), só com o que está pendente.',
    ],
    correcoes: ['Nenhum lançamento é criado, alterado ou apagado pelo checklist — os ajustes e marcas ficam no seu perfil.'],
  },
  {
    versao: '1.6.12.7', data: '2026-12-19', titulo: 'Análise mais fácil de ler',
    novidades: [
      '🎨 A seção 🔍 Análise ganhou visual de app: fundo colorido suave, blocos de resumo por tipo (cada um com sua cor e o número de casos — toque para filtrar) e abas em formato de botão.',
      '📋 Cada caso virou uma linha compacta: ícone, nome, motivo em uma linha, data e cartão/conta, e o valor à direita. Toque na linha para abrir os lançamentos, a nota e os botões (só um aberto por vez).',
      'Os casos ficam agrupados por tipo (Duplicidades, Reajustes, Cobranças novas, Fora do normal, Parcelas).',
    ],
    correcoes: ['Nenhum dado já gravado foi alterado.'],
  },
  {
    versao: '1.6.12.6', data: '2026-12-19', titulo: '🔍 Análise: confira se está tudo certo',
    novidades: [
      '🔍 Onde perco dinheiro ganhou a seção “Análise”: uma lista de casos para você conferir. Ela mostra duplicidades (mesma cobrança 2× ou a mesma assinatura mais de uma vez no mês, como a Netflix), reajustes (ex.: Netflix de 20,90 para 25,90), cobranças novas que começaram a se repetir, lugares nunca vistos com valor alto, valores muito acima do costume, cobranças-teste de ~R$ 1 no cartão e parcelas repetidas ou depois do fim.',
      'Cada caso mostra os lançamentos lado a lado (data, nome original do banco, cartão/conta e valor) e o motivo do alerta. Filtros por grupo e “só cartões de crédito”.',
      'Botões só de acompanhamento: ✅ É isso mesmo (não aponta mais, nem nos meses seguintes), ⚠️ Vou contestar (vai para “Em contestação”, com nota e valor em disputa; destaca se passar de 30 dias) e ✔️ Resolvido (com nota). Tudo tem ↩️ Desfazer.',
      'No Painel, uma faixa avisa quantos pontos há para conferir.',
    ],
    correcoes: [
      'A seção nunca bloqueia importação e os botões nunca alteram, apagam ou criam lançamentos — só guardam o status de cada caso no seu perfil.',
      'Nenhum dado já gravado foi alterado.',
    ],
  },
  {
    versao: '1.6.12.5', data: '2026-12-19', titulo: 'Fatura de cartão lida com o sinal certo',
    novidades: [
      '💳 Ao escolher um PDF, o app sugere o cartão pelo nome do arquivo (ex.: “fatura-dezembro-xp-….pdf” → Cartão XP), em vez de sempre o primeiro da lista.',
    ],
    correcoes: [
      '📄 Desde a v1.6.12.4 a fatura podia vir com tudo invertido: compras como “Estorno/crédito” e o pagamento da fatura anterior como despesa. O modelo reserva (gemini-3.5-flash-lite) copiava os valores com o sinal impresso na fatura. Agora o app confere: se os créditos passam das despesas, ele desvira os sinais sozinho e avisa na prévia.',
      'A linha “Pagamentos Validos Normais” da XP passa a vir desmarcada, como os outros pagamentos de fatura.',
      'Nenhum dado já gravado foi alterado.',
    ],
  },
  {
    versao: '1.6.12.4', data: '2026-12-18', titulo: 'Leitura de PDF: modelos do Google atualizados',
    novidades: [],
    correcoes: [
      '📄 O Google desligou o modelo gemini-2.5-flash (era a 2ª opção da leitura) e os modelos principais estão lentos ou lotados. A leitura agora usa o gemini-3.5-flash-lite como 2ª opção (indicado pelo próprio Google) e o Flash-Lite como reserva final.',
      'Corrigido um erro da v1.6.12.3: a reserva Flash-Lite recusava o pedido (“invalid argument”). Agora, se um modelo recusar o ajuste de raciocínio, o app repete o pedido sem ele. O mesmo vale para o Assistente e o bot do Telegram.',
      'Nenhum dado já gravado foi alterado.',
    ],
  },
  {
    versao: '1.6.12.3', data: '2026-12-18', titulo: 'Leitura de faturas em PDF volta a funcionar de primeira',
    novidades: [],
    correcoes: [
      '📄 A leitura de fatura/extrato pela IA estava parando em “A leitura demorou demais”: o modelo principal do Google passou a “pensar” demais e gastava todo o tempo, sem chance para os modelos reserva. Agora a IA lê com raciocínio baixo (como o bot já fazia), cada modelo tem um prazo próprio — se um travar, o seguinte lê o arquivo — e o Flash-Lite fica sempre como última reserva.',
      'Na nova tentativa, o app começa pelo modelo que está respondendo, em vez de repetir o que travou. Se a cota grátis de um modelo acabar, ele pula direto para o próximo.',
      'Nenhum dado já gravado foi alterado.',
    ],
  },
  {
    versao: '1.6.12.2', data: '2026-12-11', titulo: 'Tela ao vivo, alerta de cheque especial e manual novo',
    novidades: [
      '🔄 Atualização ao vivo: lançou pelo Telegram, pelo Drive ou em outro aparelho? A tela se atualiza sozinha em poucos segundos, sem apertar ⟳. Ela espera você fechar a janela aberta ou terminar de digitar, e não se atualiza à toa com as mudanças feitas neste próprio aparelho.',
      '⚠️ Alerta de cheque especial no Telegram (todo dia de manhã, junto dos avisos de vencimento): avisa quando uma conta está negativa ou vai ficar nos próximos 7 dias — contando os pendentes da conta e as faturas de cartão pagas por ela — e sugere quanto transferir da outra conta que tem sobra (ex.: da salário para a pessoal). Contas de benefício, corretoras e “Dinheiro” ficam de fora.',
      '❓ Manual “Como usar” refeito, agora em 8 passos: tela Contas (extrato, filtros e conferência com o banco), Histórico de importações, lançamentos “a confirmar”, caixinhas (rendimento automático, de terceiros, prints e saldo real), PIC, contas de benefício, Carteira B3, “Onde perco dinheiro”, modo privacidade, bot que aprende e Drive v2.',
    ],
    correcoes: [
      'Nenhum dado já gravado foi alterado. No banco, só foi ligada a transmissão ao vivo das tabelas (lançamentos, contas, cartões, categorias, investimentos, metas, dívidas, importações e Caixa de entrada).',
    ],
  },
  {
    versao: '1.7.8', data: '2026-12-10', titulo: 'Telegram: gastos por tag (#)',
    novidades: [
      '🏷️ No bot do Telegram, “gastos por tag” mostra o total de cada tag (#miguel, #sorento…) nos últimos 12 meses, sem usar IA. Também dá para pedir uma tag só (“#miguel” ou “tag boss”) ou outro período (“tags em novembro”, “tags esse mês”).',
    ],
    correcoes: [
      'Antes, a pergunta por tag ia para o Gemini, que às vezes demorava e respondia por categoria — e o bot “aprendia” essa resposta errada. Os 2 aprendizados errados foram apagados e perguntas com “tag” ou “#” nunca mais vão para a IA.',
    ],
  },
  {
    versao: '1.7.7', data: '2026-12-07', titulo: 'Carteira B3 mais clara: lucro, prejuízo e proventos por ativo',
    novidades: [
      '📊 Patrimônio → nova aba “Carteira B3”: Tenho hoje, Investido (preço médio dos ativos que tenho), Resultado total e Proventos, com a conta explicada — valorização + lucro nas vendas + proventos = resultado (hoje: +R$ 4.248,62, +26% sobre tudo que foi comprado).',
      '📉📈 Gráfico “Ganho ou perda por ativo” (verde = lucro, vermelho = prejuízo) e tabela com quantidade, preço médio, preço hoje, valorização, proventos e resultado de cada FII, ação e Tesouro. Filtros Tudo / FIIs / Ações / Tesouro.',
      '💰 Proventos por ano em gráfico, ativos já vendidos com o resultado de cada um e todas as operações com busca por ativo.',
      '🗂️ Cartões de investimento podem ser minimizados (▾ no nome) e há o botão “Minimizar todos” — fica lembrado neste aparelho.',
      '🧮 Cartões Rico · FIIs/Ações/Tesouro: “Coloquei” = preço médio dos ativos de hoje e “Rendeu” já soma os proventos (os FIIs saem de −R$ 2.058,72 para +R$ 1.190,43).',
    ],
    correcoes: [
      'Posição da B3 por ativo (preço e valor de cada ativo de 2022 a 2026) gravada numa tabela nova; a importação da carteira passa a gravá-la também. Nenhum dado já gravado foi alterado.',
    ],
  },
  {
    versao: '1.7.6', data: '2026-12-07', titulo: 'Carteira da B3 e conta Rico',
    novidades: [
      '📈 Importar → “Carteira B3 + Rico”: escolha de uma vez os Excel da Área do Investidor B3 (Movimentação, Negociação, Posição) e os extratos da Rico. O app confere tudo (quantidade de cada ativo = posição da B3, proventos Rico × B3 por data e ativo, saldo após cada movimento, períodos sem buraco) antes de liberar o botão “✅ Aprovar e gravar”. Nada é gravado sem a sua aprovação, e a tela mostra antes o que será criado.',
      '🏦 Conta Rico (16694345) criada como corretora ativa, com extrato e saldo após cada movimento igual ao da Rico (R$ 2.978,96 em 04/12/2026). Nu Invest (892398), XP (3625499) e Modal ficam como contas encerradas/migradas: a TED de R$ 353,62 da XP zera a XP, e a sobra de R$ 24,00 da Nu Invest (proventos de 14/02/2025) vira saque, zerando a conta.',
      '📒 Cada operação da B3 desde 2020 gravada uma por uma (compras, vendas, proventos, bonificações, frações, grupamentos, mudanças de código, Tesouro, portabilidade de 11 e 13/02/2025 como transferência entre corretoras). Compras na Nu Invest e na XP = “aporte na corretora”. Day trade da Modal fica só como histórico, fora do patrimônio.',
      '💰 Proventos: os antigos ficam só em Patrimônio → Investimentos (nova seção “📈 Carteira B3” com quantidade por ativo, proventos por ano e todas as operações). Como receita (Rendimento de Investimentos) entram só a partir de agosto/2026, mês em que o app já tem os outros lançamentos.',
      '💤 Dinheiro parado na Rico aparece como “aguardando reinvestimento” em Contas, em Patrimônio (Visão geral) e na Carteira B3.',
      '🗂️ A importação entra no Histórico de importações (📈 B3) e pode ser desfeita por lá. Importar os mesmos arquivos de novo não duplica nada.',
    ],
    correcoes: [
      'Tela Carteira B3 + Rico: lista de arquivos mais compacta no celular (uma linha curta por arquivo).',
      'Lançamentos e Contas: saque para fora do app aparece como “saque (fora do app)” em vez de “?”.',
      'Nenhum dado já gravado foi alterado: só contas, investimentos e lançamentos novos depois da sua aprovação.',
    ],
  },
  {
    versao: '1.6.12.1', data: '2026-12-06', titulo: 'Caixinhas em R$ e “Onde estou perdendo dinheiro”',
    novidades: [
      '🐷 Patrimônio → Investimentos: cada caixinha/investimento virou um cartão com 4 quadradinhos em R$ — “Coloquei” (depositado − retirado, com os dois valores embaixo), “Rendeu” desde o início (% pequeno ao lado), “No mês · no ano” e “Tenho hoje”. Em RDB/CDB aparece também “se resgatar hoje recebo R$ …”, já com o IR. Vale também para “🤝 De terceiros”.',
      '📊 O resumo do topo continua com os totais juntos; “Aplicado” virou “Coloquei” e usa o mesmo cálculo (ex.: Nubank B19 = R$ 10.251,44 − R$ 6.149,61 = R$ 4.101,83, e não mais o principal proporcional).',
      '🕳️ Nova tela “Onde perco dinheiro” no menu lateral (no celular, em Mais): juros (limite da conta, rotativo, refinanciamento, mora), IOF, multas, tarifas, gastos duplicados (mesmo dia, valor e estabelecimento) e assinaturas cobradas 2× no mês — total do mês, do ano e gráfico mês a mês. Também mostra gastos acima do padrão (categoria 50% acima da média dos 3 meses anteriores) e a lista de assinaturas para revisar (esses dois não somam no “perdido”).',
      '✅ Botão “É necessário para mim” em cada gasto apontado: para de alertar aquele gasto/estabelecimento. Lista “Marcados como necessários” no fim da tela, com “Desfazer”.',
      '🏠 Painel: faixa “Você perdeu R$ … neste período com juros, IOF…” que abre a tela nova.',
    ],
    correcoes: [
      'Investimentos: a coluna “Rend.” mostrava só %; agora o rendimento aparece em R$ com o % como detalhe.',
      'Nenhum dado já gravado foi alterado (os “necessários” ficam nas suas preferências).',
    ],
  },
  {
    versao: '1.6.12', data: '2026-12-05', titulo: 'Tela de Contas com extrato por conta',
    novidades: [
      '🏦 Nova tela Contas no menu lateral (entre Lançamentos e Cartões; no celular fica em Mais): uma caixa por conta bancária, no estilo de Cartões, com saldo de hoje, entradas, saídas e resultado do período escolhido no topo.',
      '📈 Gráfico do saldo no fim de cada dia (no “Ano todo”, no fim de cada mês) e quadro com saldo no início, hoje, previsto e no fim do período.',
      '📒 Extrato da conta: todas as movimentações (receitas, despesas, transferências, pagamentos de fatura e resgates/aportes de investimento) com o saldo logo após cada uma — o saldo do fim do dia em negrito. Lançamentos pendentes aparecem como “⏳ previsto”, sem mexer no saldo. Filtros por data (de/até), só entradas ou só saídas e busca por descrição ou valor. Toque numa linha para editar.',
      '⚖️ Conferência com o banco direto na caixa da conta, com o selo ✅ conferido ou ⚠️ diferença da última conferência. Botões “+ Lançamento” (já com a conta escolhida) e “🎨 Personalizar” (abre o cadastro da conta).',
    ],
    correcoes: [
      'Lançamentos e Importar: o resgate de um investimento para a conta (ex.: resgate do PIC em 04/12/2026) aparecia como “🏦 ? → 🎟️ PIC Itaú”; agora mostra “🎟️ PIC Itaú → 🏦 conta itau pessoal”. Aportes continuam “🏦 conta → investimento”.',
      'Gráficos de linha: a última data do eixo não fica mais cortada na borda.',
      'Nenhum dado já gravado foi alterado (só telas novas e textos).',
    ],
  },
  {
    versao: '1.6.11', data: '2026-12-03', titulo: 'Histórico de importações e Drive sem cópias “(2)”',
    novidades: [
      '📜 Nova tela Histórico de importações (Importar → “📜 Histórico completo”): todas as importações com data, conta/cartão, arquivo, período coberto, quantidade, entradas, saídas, origem (Página, Telegram ou Drive) e status (✅ conferido, ⚠️ diferença, ⏳ a revisar).',
      '🔎 Filtros por conta/cartão, tipo, status, origem e data. Gráficos: linha do tempo por conta/cartão com os períodos importados e os buracos em vermelho (conta: mais de 7 dias sem extrato; cartão: fatura do mês que falta), valores importados por mês e rosca por origem.',
      '🧾 Detalhe da importação (toque na linha): lançamentos, conferência arquivo × app (total da fatura, saldo final do extrato), repetidos, faltantes e ações — Ver arquivo no Drive, prévia do PDF na própria tela, Reimportar (abre o original do Drive no Importar; o que já existe vem como já importado), marcar como conferida e desfazer.',
      '♻️ Drive: importar de novo o mesmo arquivo substitui o anterior (o antigo vai para a lixeira do Drive, recuperável por 30 dias) em vez de criar “… (2).pdf”. Precisa atualizar o script do Drive uma vez (Integrações → Google Drive → copiar o código novo → Implantar → Gerenciar implantações → ✎ → Nova versão).',
    ],
    correcoes: [
      'Nenhum dado já gravado foi alterado: a tabela de importações só ganhou campos novos (conta/cartão, origem, arquivo, período e conferência). As importações antigas aparecem montadas a partir dos lançamentos delas, com status “⏳ a revisar” até você marcar.',
      'O arquivo “… (2).pdf” que já existe no Drive continua lá; apague à mão se não quiser.',
    ],
  },
  {
    versao: '1.6.10.2', data: '2026-12-01', titulo: 'PIC Itaú completo',
    novidades: [
      '🎟️ Novo tipo “Capitalização (PIC)” em Investimentos (classe Outros): conta que paga, nº do título, valor da parcela, total de parcelas, data da 1ª e o texto do extrato (padrão “CAP PIC”). No cadastro novo dá para informar quantas parcelas já foram pagas — elas entram como aportes mensais.',
      '🎟️ Tela do PIC (botão 🎟️ na linha): contador de parcelas (ex.: 28/60) com barra, total pago, quanto falta (valor e nº de parcelas), data da última parcela, saldo do título (🔄 saldo real), diferença pago × saldo (desconto) e evolução mês a mês em gráfico e tabela.',
      '🔗 Todo “CAP PIC” da conta ligada vira transferência/aporte no PIC (não despesa) — nas próximas importações isso é automático, uma parcela por mês, sem duplicar.',
    ],
    correcoes: [
      'Os “CAP PIC” que já estavam gravados como despesa não foram alterados sozinhos: a tela do PIC lista cada um com antes/depois e só converte com a sua confirmação.',
    ],
  },
  {
    versao: '1.6.10.1', data: '2026-12-01', titulo: 'Conta de benefício fora do patrimônio',
    novidades: [
      '🍽️ Conta de benefício (ex.: Ticket Alimentação): em Cadastros → Contas → ✎, marque “Conta de benefício”. Ela continua recebendo o crédito e pagando as compras normalmente, mas o saldo dela não entra no patrimônio líquido, no “Saldo nas contas hoje” do Painel nem na projeção de saldo. O valor aparece à parte, como “🍽️ em benefícios”.',
    ],
    correcoes: [
      'Ao marcar (ou desmarcar) uma conta como benefício, o app mostra antes/depois dos meses já gravados do histórico do patrimônio e só ajusta com a sua confirmação. O mês atual se ajusta sozinho.',
    ],
  },
  {
    versao: '1.6.10', data: '2026-12-01', titulo: 'Cofrinho de terceiros, prints e lançamentos “a confirmar”',
    novidades: [
      '🤝 Cofrinho de terceiros: no ✎ do cofrinho ou investimento, marque “Dinheiro de outra pessoa (não entra no meu patrimônio)” e diga de quem é. Ele calcula igual aos outros (CDI, IR, limite, épocas, dia a dia, 🔄 saldo real, ± Lançados) e aparece numa seção própria “🤝 De terceiros”, com o total dela.',
      '🤝 O dinheiro de terceiros fica fora do Valor atual, Aplicado e Rendimento do topo de Investimentos e do patrimônio líquido (Visão geral, histórico mensal, IR e IA). No aporte/resgate dele, “Registrar também na conta” vem desmarcado — não é despesa nem receita sua.',
      '📸 Importar prints ou fotos do extrato/fatura pelo app (PNG/JPG, um ou vários de uma vez): a IA lê e mostra a mesma prévia de sempre — o que já existe fica como “já importado/parecido” e só entra o que falta. Prints que se repetem (rolagem) entram uma vez só. A conferência por saldo só acontece se o saldo aparecer no print. Os prints vão para o Drive junto com os outros arquivos.',
      '⏳ Lançamentos feitos à mão ou pelo Telegram numa conta/cartão ficam “a confirmar” até aparecerem no extrato/fatura. Ao importar, o app junta os dois (até 5 dias de diferença na data): fica a sua descrição e categoria, com a data do banco — sem duplicar. O que não apareceu no arquivo é listado na prévia. Em Lançamentos há o filtro “A confirmar” e o selo ⏳ (toque para confirmar à mão).',
      '📒 Data de corte da planilha migrada (30/09/2026): linhas de extrato/fatura até essa data são comparadas com a planilha (até 3 dias de diferença). O que já está nela vem marcado “na planilha”; o que não achei vem desmarcado como “antes do corte”, para você marcar só o que faltar.',
    ],
    correcoes: [
      'Nenhum dado já gravado foi alterado: a tabela de investimentos só ganhou 2 campos (terceiro e de quem). Se você marcar um cofrinho que já existe como de terceiros, o app mostra antes/depois dos meses já gravados do histórico do patrimônio e só ajusta com a sua confirmação.',
    ],
  },
  {
    versao: '1.6.9.3', data: '2026-11-30', titulo: 'Cofrinho: resgate pelo valor líquido',
    novidades: [
      '📅 Mês a mês do 🧮 em valores líquidos quando a instituição mostra o saldo líquido — fica igual ao extrato (ex.: “Rendimentos” do Mercado Pago).',
    ],
    correcoes: [
      'Cofrinho com saldo líquido: o resgate agora sai do valor líquido (o que caiu na conta). Resgatar tudo zera o cofrinho, como na instituição — antes sobrava um resto falso (o IR que o app ainda contava) que continuava rendendo.',
      'Dica: se a instituição credita o rendimento do dia sem descontar IOF (caso do Mercado Pago), desmarque “Cobra IOF nos 30 primeiros dias” no ✎.',
    ],
  },
  {
    versao: '1.6.9.2', data: '2026-11-30', titulo: 'Cofrinho igual ao da instituição: imposto, limite e edição',
    novidades: [
      '📜 Editar e excluir aportes, resgates e saldos reais: no botão ±, abra “Lançados” e use ✎ ou 🗑 em cada linha. O rendimento é recalculado desde o começo. Se o movimento tiver um lançamento na conta com o mesmo valor e data, o app pergunta se ajusta/exclui também.',
      '🧾 Imposto à vista: na linha do cofrinho aparece “bruto − imposto (IR x%)” (saldo líquido) ou “imposto se resgatar” (saldo bruto). No 🧮, “Como o imposto foi calculado” mostra cada aporte com dias guardado, alíquota de IR (22,5% → 15%), IOF, imposto e líquido.',
      '🏦 Limite do %: “O % vale até R$ …” e “Acima do limite rende …%” (ex.: Mercado Pago com Meli+: 120% até R$ 10 mil, 100% acima).',
      '📅 Taxa por época: “até 31/12/2024 100” (uma linha por época) — o histórico antigo é calculado com o % que valia na época e, depois da última data, vale o % do cadastro.',
    ],
    correcoes: [
      'Cofrinho com saldo líquido: o “+R$ hoje” e o rendimento do mês agora saem já sem IR/IOF, igual ao que a instituição credita (antes mostravam o bruto). No 🧮, “Últimos 12 meses” mostra também o líquido.',
      'Nenhum dado já gravado foi alterado: a tabela de investimentos só ganhou 3 campos novos (limite, % acima do limite e épocas).',
    ],
  },
  {
    versao: '1.6.9.1', data: '2026-11-30', titulo: 'Correção: IA do bot respondendo de novo',
    novidades: [],
    correcoes: [
      'Bot do Telegram: o Gemini estava demorando mais de 25 s para pensar e nenhuma resposta voltava (o aviso dizia “sobrecarregada”, mas não era). Agora a IA pensa pouco antes de responder, cada modelo tem prazo próprio e, se um travar, o Flash-Lite de reserva responde a tempo — assim o bot volta a aprender as perguntas novas.',
      'Mensagem certa para cada caso: “demorou demais”, “limite grátis acabou” ou “sobrecarregada”. O log da Vercel agora mostra o tempo e o motivo de cada tentativa.',
      'Para responder mais rápido, o bot envia à IA os lançamentos dos últimos 45 dias (antes 75). Totais dos 6 meses continuam indo.',
    ],
  },
  {
    versao: '1.6.9', data: '2026-11-30', titulo: 'Investimentos: cofrinhos que rendem sozinhos',
    novidades: [
      '🐷 Cofrinhos e caixinhas de qualquer instituição (Mercado Pago, Nubank, PicPay, Inter…): em Patrimônio → Investimentos, botão “+ Cofrinho” com nome, instituição, meta (barra de progresso) e o primeiro aporte com a data.',
      '🤖 Rendimento automático pela regra da instituição: rende pelo CDI, Selic, IPCA+ ou prefixado, com o % do índice; só em dias úteis (sem feriados nacionais) ou todo dia; IR regressivo (22,5% → 15%) e IOF nos 30 primeiros dias; saldo bruto ou líquido como a instituição mostra. Vale também para CDB e outros de renda fixa (marque “Calcular o rendimento sozinho”).',
      '📅 Cada aporte e resgate tem a própria data: o aporte rende a partir do dia útil seguinte e tem a própria faixa de IR/IOF; o resgate sai dos aportes mais antigos primeiro.',
      '🏦 CDI, Selic e IPCA oficiais do Banco Central (SGS, grátis, sem IA), guardados no banco do app e atualizados sozinhos ao abrir (botão “atualizar índices” para forçar). Dia ainda sem índice publicado usa o último conhecido, marcado como “estimado”.',
      '📈 Rendimento estimado do dia: cada cofrinho mostra o valor aproximado de hoje e “+R$ x hoje”; no topo, quanto os automáticos renderam hoje e no mês. O valor entra no patrimônio.',
      '🧮 “Ver cálculo” (botão 🧮): dia a dia com saldo, índice do dia, rendeu estimado × real e diferença, além de IOF/IR se resgatar hoje e o valor líquido.',
      '📋 Lançar vários aportes de uma vez (botão ±): cole uma linha por depósito, com data e valor (ex.: “15/01/2025 300,00”; resgate com “-” ou a palavra resgate). Cada um entra com a própria data — ideal para caixinhas antigas.',
      '📊 Ver cálculo com 3 abas: “Gráficos e projeção” (quanto você colocou × quanto rendeu, últimos 12 meses, média por mês, gráfico de aportes × rendimento por mês, evolução do saldo × o que você colocou e projeção tracejada para 1 a 10 anos com aporte mensal ajustável, valor líquido e quando bate a meta), “Mês a mês” (aportes, resgates, rendimento, % do mês, colocado e saldo no fim de cada mês) e “Dia a dia”.',
      '✅ Saldo real (botão 🔄): informe o saldo que aparece na instituição. A diferença vira rendimento real, distribuído pelos dias úteis desde a conferência anterior, e o cálculo segue a partir do saldo real. Se o real indicar outro % (ex.: 102% do CDI em vez de 100%), o app pergunta se quer ajustar — só muda com a sua confirmação.',
    ],
    correcoes: [
      'Nenhum dado já gravado foi alterado: as tabelas de investimentos só ganharam campos novos (regra, meta, tipo do movimento).',
      'Validação na conferência: se o saldo real ficar abaixo do total aportado, o rendimento do período der negativo ou passar do dobro do índice, o app avisa (provavelmente falta lançar um aporte/resgate ou há data errada) e não sugere mudar o %.',
    ],
  },
  {
    versao: '1.6.8', data: '2026-11-28', titulo: 'Modo privacidade e bot que aprende',
    novidades: [
      '🙈 Modo privacidade: botão de olho no topo de cada tela oculta todos os valores (aparecem como R$ ***), também nos gráficos e na prévia do Relatório. Toque de novo para mostrar. A escolha fica guardada neste aparelho. O PDF impresso ou salvo no Drive continua com os valores.',
      '🧠 Bot do Telegram que aprende: primeiro ele tenta as respostas sem IA de sempre. Se a pergunta for nova, vai ao Gemini uma vez, que diz qual consulta responde aquilo (gastos, recebidos, parcelas, busca, saldo, faturas, contas, resumo). A resposta sai das contas do próprio app e o modelo fica guardado: da próxima vez (mesmo trocando o mês, ex.: “em outubro” → “em setembro”) responde na hora, sem IA.',
      '📋 Em Integrações → Telegram, “Perguntas que o bot aprendeu” mostra cada modelo, quantas vezes foi usado sem IA e permite apagar.',
    ],
    correcoes: [
      'Perguntas abertas (dicas, análises, comparações) continuam indo ao Gemini a cada vez, porque a resposta depende de interpretação.',
    ],
  },
  {
    versao: '1.6.7', data: '2026-11-27', titulo: 'Importação mais certa e filtros novos',
    novidades: [
      '🔁 PIX/TED entre as suas contas cadastradas no app agora entra como transferência na importação do extrato — não conta como gasto nem receita. A outra conta é achada sozinha (dá para trocar na prévia) e o mesmo PIX no extrato da outra conta é reconhecido como já importado. O nome que identifica você nos extratos pode ser ajustado na prévia (“mudar”).',
      '🏦 Saldo do banco preenchido sozinho: o saldo final do extrato (PDF ou OFX) fica gravado como saldo do banco na conferência da conta. A prévia já mostra se ele bate com o saldo do app depois de importar; diferença só avisa, nada é corrigido sozinho.',
      '💳 Pagamento de fatura com valor diferente do total (parcial, ou fatura ainda não importada): escolha a fatura à mão na prévia ou abrindo o pagamento. Cartões mostra “Paga parcialmente — falta R$ X” e quanto já foi pago. Pagamentos vindos da planilha/CSV do app também ficam ligados à fatura.',
      '❔ Filtro “Sem categoria” em Lançamentos (com a quantidade). Nos Dashboards, tocar em “Sem categoria” no gráfico, na lista ou no botão “classificar →” abre a lista desses lançamentos para editar categoria, descrição e tags.',
      '📅 Filtro por data em Lançamentos: “De” e “Até” (pela data da compra/movimento), podendo passar de um mês para outro.',
      '💡 Sugestões de melhorias: seta no título para recolher/mostrar a seção inteira e botão para abrir ou recolher todos os grupos de uma vez. A escolha fica guardada.',
    ],
    correcoes: [
      'PIX com o seu nome (ex.: “PIX TRANSF EDIMAR”) só vira transferência quando o mesmo valor aparece, em sentido contrário, em outra conta cadastrada no app (até 3 dias de diferença). PIX para conta fora do app (ex.: Sicoob, Caixa usadas só no débito) continua como gasto ou receita.',
      'Total da importação de extrato com sinal invertido (ex.: aparecia −R$ 2.555,77 quando o período teve +R$ 2.555,77). Agora mostra “Entradas − saídas” com o sinal certo, também na lista “Importações feitas” (os dados gravados não mudaram, só a exibição).',
    ],
  },
  {
    versao: '1.6.6', data: '2026-11-27', titulo: 'Layout do computador arrumado',
    novidades: [
      '🖥️ No computador, as telas usam a largura toda ao lado do menu (até ~1440 px). Cartões e Relatório não ficam mais presos numa coluna estreita no meio.',
      '📌 Menu lateral: só a lista de telas rola; o rodapé com seu nome, o selo da versão e o botão Sair fica sempre inteiro, mesmo com zoom de 125% ou tela baixa.',
      '🧪 Teste visual automático antes de publicar: prints de todas as telas em 1280, 1440 e 1920 px e com zoom de 125%, apontando qualquer coisa que saia da tela ou do quadro.',
    ],
    correcoes: [
      'Em Cartões, as caixinhas “Fatura atual / Disponível / No ano” saíam do quadro com zoom ou valores grandes; agora quebram de linha.',
      'Títulos do menu (“Gestão”, “Ajuda”) e selo da versão cortados nas bordas.',
      'Cadastros, Dashboards e Patrimônio passavam da borda direita da tela em janelas de 1280 px (abas e indicadores agora se ajustam).',
    ],
  },
  {
    versao: '1.6.5', data: '2026-11-24', titulo: 'Pagamento de fatura no extrato quita a fatura do cartão',
    novidades: [
      '💳 Pagamento de fatura importado do extrato agora fica ligado à fatura que ele paga (mesmo cartão e valor igual ao total da fatura). A fatura passa a “✓ paga” sozinha na tela Cartões.',
      '👀 Na prévia da importação, o pagamento mostra “Quita a fatura de 15/11/2026 (R$ …)”. Se nenhuma fatura bater, avisa; quando a fatura for importada depois, ela já entra como paga.',
      '↩️ Remover a importação ou excluir o pagamento faz a fatura voltar a ficar pendente.',
      '🔗 Ao abrir um pagamento de fatura, aparece qual fatura ele quita.',
    ],
    correcoes: [
      'Fatura do Cartão Itau de 15/11/2026 aparecia como “vencida” mesmo com o pagamento de 22/11 importado do extrato. Os pagamentos antigos também foram ligados às faturas.',
    ],
  },
  {
    versao: '1.6.4', data: '2026-11-24', titulo: 'Descrição original guardada e conferência de repetidos por ela',
    novidades: [
      '📄 Cada lançamento importado guarda a descrição exatamente como veio no extrato/fatura, num campo separado (“Como veio no extrato/fatura”, aparece ao editar o lançamento). Você pode mudar a descrição à vontade sem atrapalhar a conferência.',
      '🔁 A conferência de repetidos usa sempre a descrição original. Os lançamentos que já existem vêm desmarcados na prévia, com “Já está no app como …” mostrando como foi gravado.',
      '🧠 Mesmo lançamento escrito de outro jeito pelo banco (ex.: “PIX TRANSF EDIMAR” × “PIX ENVIADO EDIMAR PEREIRA ROQUE”, “REMUNERACAO/SALARIO” × “SALÁRIO STEFANINI…”) é reconhecido pela data, valor e nome da pessoa/loja.',
      '📊 Resumo da prévia: quantos estão no arquivo, quantos são novos, já importados e parecidos.',
      '🔎 A busca em Lançamentos também procura na descrição original.',
    ],
    correcoes: [
      'Ao importar o restante de um extrato do Itaú em outro formato de PDF, lançamentos já importados vinham marcados como novos (salário e PIX de 19/11).',
    ],
  },
  {
    versao: '1.6.3', data: '2026-11-23', titulo: 'PDF grande sem erro 504 e telas mais compactas',
    novidades: [
      '📄 PDF grande (mais de 3 páginas) é lido em partes de até 4 páginas, uma de cada vez, com aviso “lendo a parte 2 de 4…”. Você envia o PDF inteiro; não precisa mais dividir o arquivo.',
      '🧩 As partes são emendadas sem perder nem repetir lançamentos: a última página de cada parte é lida de novo na parte seguinte e o app compara data, valor e descrição para não contar duas vezes (e mantém o que só a parte seguinte encontrou). A prévia mostra como foi a emenda.',
      '⟳ Botão de atualizar no topo de cada tela e, no celular, é só puxar a tela para baixo — traz o que você lançou pelo Telegram ou em outro aparelho sem recarregar o navegador.',
      '🗂️ Novidades e Sugestões em modo compacto: versões fechadas (toque para abrir), sugestões agrupadas pela versão planejada e com uma linha só (toque para ver inteira).',
      '💳 Cartões em modo compacto: os gastos da fatura ficam recolhidos; toque na seta para ver.',
    ],
    correcoes: [
      'Erro 504 ao ler extratos e faturas grandes com IA: o servidor agora para antes do limite da Vercel e o app tenta a parte de novo sozinho; se ainda falhar, avisa qual parte e nada é gravado.',
      'Aviso de duplicados na conta: um lançamento que já existe na conta vindo de outra importação (com a descrição escrita um pouco diferente) agora aparece como “parecido” e fica desmarcado; e a prévia avisa quando o período do extrato já foi importado antes.',
      '“Sem categoria” aparecia em rosa claro nos gráficos; agora é cinza (cor neutra).',
      'Celular: a página não dá mais zoom ao tocar nos campos (iPhone) e se ajusta à largura da tela, sem arrastar para os lados.',
    ],
  },
  {
    versao: '1.6.2', data: '2026-11-22', titulo: 'Bot entende melhor perguntas sobre parcelas',
    novidades: ['💬 “Prestações divididas”, “parcelas abertas”, “parcelamentos em andamento” e jeitos parecidos de perguntar agora mostram a lista de todas as compras parceladas, com valor por mês e até quando vão.', '💳 Se a pergunta citar faturas junto, o bot manda também o valor das faturas abertas.'],
    correcoes: ['O bot achava que palavras como “divididas” e “abertas” eram o nome de uma loja e respondia “não achei”.', 'A contagem de parcelas que faltam saía errada quando a fatura importada trazia só algumas parcelas (ex.: ORALDENTS mostrava 1 em vez de 6).'],
  },
  {
    versao: '1.6.1', data: '2026-11-22', titulo: 'Bot do Telegram mais rápido e sem depender da IA',
    novidades: [
      '⚡ Perguntas sobre os seus dados são respondidas na hora, sem gastar a cota grátis da IA: “oral dents até quando?”, “quais parcelas tenho?”, “quanto gastei com mercado mês passado?”, “busca uber”, “qual meu saldo?”.',
      '💳 “Até quando” mostra a última parcela (mês/ano), o valor por mês e quanto ainda falta pagar — mesmo quando a fatura importada trouxe só a parcela atual.',
      '✍️ Lançamentos simples (“mercado 87,50 no débito”) são registrados sem IA quando a categoria é reconhecida pelas suas regras ou pelo nome.',
      '🤖 A IA (Gemini) fica só para perguntas abertas (“onde posso economizar?”), fotos de cupom e leitura de PDF.',
    ],
    correcoes: [
      'Quando a IA do Google está sobrecarregada ou a cota grátis acaba, o bot avisa em segundos, em vez de ficar minutos tentando e responder duas vezes com o erro técnico.',
      'Se a cota de um modelo acabar, o bot passa para o Gemini Flash-Lite (cota separada) antes de desistir.',
      'Com a IA indisponível, um gasto escrito no Telegram é lançado mesmo assim, sem categoria, para você ajustar no app.',
    ],
  },
  {
    versao: '1.6.0', data: '2026-11-21', titulo: 'IA, Telegram e Google Drive',
    novidades: [
      '🤖 Assistente IA (Gemini): botão “Gerar análise” com nota de saúde financeira, maiores gastos, juros/IOF/tarifas, desperdícios, economia possível e ações para o mês. Só roda quando você pede.',
      '💬 Chat com IA sobre os seus dados: pergunte “onde estou gastando mais?”, “que assinaturas cortar?”… (vê os totais de 6 meses e os lançamentos de 90 dias).',
      '✈️ Bot do Telegram (o seu bot): lance gastos escrevendo (“uber 23,90 cartão xp”, “notebook 3000 em 10x”), mande a foto do cupom, envie PDFs de fatura/extrato e faça perguntas. Botão “Desfazer” em cada lançamento.',
      '📥 Caixa de entrada em Importar: PDFs da pasta 00_Caixa_de_Entrada do Drive e os enviados pelo Telegram. Depois de importar, o arquivo vai sozinho para 01_Arquivo_por_Mes/AAAA/AAAA-MM (já usado), com nome padrão.',
      '📁 Google Drive organizado por ano/mês: faturas, extratos, recibos (foto original do comprovante) e relatórios; backups em 02_Backups.',
      '📄 Relatório mensal: ver, imprimir/salvar PDF, salvar no Drive e enviar no Telegram. Todo dia 1º chega sozinho.',
      '⏰ Avisos de vencimento no Telegram (contas, boletos e faturas), com antecedência configurável.',
      '💾 Backup automático semanal no Google Drive (JSON + CSV) e botão “Fazer backup agora”.',
      '🔌 Nova tela Integrações (Mais e ajustes) com o passo a passo do Telegram e do Drive.',
    ],
    correcoes: ['Valores digitados como “12.000” agora são entendidos como doze mil.', 'Formulários: o cursor não pula mais para o primeiro campo enquanto você digita.'],
  },
  {
    versao: '1.5.0', data: '2026-11-21', titulo: 'Planejamento e patrimônio',
    novidades: [
      '💎 Nova tela Patrimônio: patrimônio líquido (contas + investimentos + a receber − dívidas) com gráfico de evolução mês a mês, registrado automaticamente.',
      '🎯 Metas financeiras: objetivo, valor, prazo, quanto guardar por mês, anel de progresso e evolução. “+ Guardar” pode lançar a saída da conta junto.',
      '📈 Investimentos de renda fixa e variável (também cripto e previdência): valor aplicado × atual, rentabilidade, aportes/resgates e histórico.',
      '🤝 Dívidas e empréstimos (eu devo / me devem): saldo, parcelas, juros, simulação de quando quita e registro de pagamentos.',
      '🔮 Projeção de saldo para 3, 6 ou 12 meses com pendências, faturas, parcelas futuras, recorrentes e dívidas — avisa se for ficar negativo.',
      '💵 Contas em dólar (ex.: Nomad): saldo em US$ e convertido para reais pela cotação do dia; ao lançar, informe o valor em US$ e a cotação.',
      '🧾 Despesas dedutíveis do IR: marque no lançamento ou na categoria; relatório anual em Dashboards → Imposto de Renda (imprimível em PDF).',
      '📎 Comprovante no lançamento: foto reduzida automaticamente (ou PDF até 1 MB), guardada com segurança; miniatura no lançamento.',
      '🔐 Verificação em 2 etapas com app autenticador (Mais e ajustes → Segurança). Quando ativada, os dados só abrem depois do código.',
    ],
    correcoes: ['Backup completo (JSON) agora inclui recorrentes, regras, metas, investimentos, dívidas e patrimônio.'],
  },
  {
    versao: '1.4.0', data: '2026-11-21', titulo: 'Usabilidade e controle',
    novidades: [
      '🎨 Temas: claro, escuro ou automático e 7 cores de destaque (Mais e ajustes → Aparência). Vale em todos os aparelhos.',
      '➕ Botão “+” flutuante só onde faz sentido (Painel, Lançamentos e Cartões, no celular); no computador, use “+ Lançar”/“+ Novo”.',
      '👆 Gráficos: toque ou passe o mouse na barra/fatia para ver o valor.',
      '📲 Botão “Instalar app” e passo a passo para Android e iPhone (Como usar → Instalar no celular).',
      '🗑️ Remover importação que deu errado: em Importar → Importações feitas (com “Ver” para conferir antes), ou direto num lançamento importado.',
      '🔐 Sessão encerra sozinha após 15 min sem uso (configurável); 1 min antes aparece aviso para continuar. Enquanto você usa, nunca fecha.',
      '🔁 Lançamentos recorrentes (aluguel, assinaturas, salário, dízimo): gerados como pendentes até o mês que vem. Marque “Repetir todo mês” ao lançar ou use Cadastros → Recorrentes.',
      '🚦 Orçamento por categoria no Painel, com alerta ao chegar em 80% e 100% do limite (também avisa ao lançar).',
      '⚖️ Conferir saldo com o banco: informe o saldo real, veja a diferença e lance o ajuste.',
      '🪄 Regras automáticas de categoria (ex.: PEDAGIO → Pedágio) e o app aprende com seus lançamentos, sugerindo regras novas.',
      '🏷️ Tags livres nos lançamentos (#viagem, #reforma), com filtro.',
      '🔎 Dashboards → Gastos: assinaturas e gastos repetidos, com alerta de cobrança em dobro no mesmo mês.',
    ],
    correcoes: ['Categoria sugerida automaticamente também no lançamento manual, ao digitar a descrição.'],
  },
  {
    versao: '1.3.0', data: '2026-11-21', titulo: 'Leitura de PDF com IA',
    novidades: [
      '🤖 Importar → “Ler com IA (Gemini)”: lê a fatura do cartão XP e os extratos do Itaú (salário e pessoal) direto do PDF, no lugar dos Apps Scripts de conversão.',
      '🏦 Extrato da conta em PDF: escolha a conta como destino; salário e PIX recebidos entram como receita e o restante como despesa.',
      '✅ Conferência automática: total da fatura do PDF × total lido; no extrato, saldo final − saldo inicial × entradas − saídas.',
      '📅 Aviso quando o vencimento lido no PDF é diferente do escolhido.',
      '🔐 PDF com senha também é lido pela IA (as páginas são abertas aqui com a senha e enviadas como imagem).',
      '🔁 Lançamento que já veio por outra importação (ex.: OFX e PDF do mesmo extrato) aparece como “parecido” e fica desmarcado.',
    ],
    correcoes: [],
  },
  {
    versao: '1.2.1', data: '2026-11-21', titulo: 'Sugestões de melhorias',
    novidades: [
      '💡 Campo “Sugestões de melhorias” no topo desta tela: anote correções e ideias, marque como feitas ou apague.',
    ],
    correcoes: [],
  },
  {
    versao: '1.2.0', data: '2026-11-21', titulo: 'Dashboards, calendário e personalização',
    novidades: [
      '📊 Nova tela Dashboards: comparativo com o período anterior, despesas por grupo e categoria, painel anual (categorias × 12 meses com total, média e previsto), maiores gastos por estabelecimento, formas de pagamento, dia da semana e recebimentos.',
      '🗓️ Mini calendário com os gastos de cada dia — toque no dia para ver os lançamentos.',
      '📅 Seleção de mês e ano separadas, com opção “Ano todo”.',
      '🏦 Painel com saldo inicial, saldo final e diferença de cada conta no período, além de “A receber” e “A pagar”.',
      '🎨 Contas e cartões com ícone, cor e imagem/logo próprios; cartões aparecem como cartão de verdade, com os 4 últimos dígitos.',
      '🙂 Escolha de emojis por lista para categorias, contas e cartões.',
      '👤 Meu perfil: nome e foto (aparecem na barra lateral).',
      '🚪 Botão Sair na barra lateral.',
      '❓ Telas Novidades (esta) e Como usar.',
      '✨ Visual renovado, mais limpo e moderno, com tema claro/escuro automático.',
    ],
    correcoes: [
      'Histórico da planilha: vencimentos do dia 16 ajustados para o dia 15 (fatura não fica mais dividida em duas).',
      'Faturas de agosto e setembro marcadas como pagas, conforme os pagamentos registrados.',
      'Saldos iniciais da planilha (31/08 e 18/08) aplicados — saldos de setembro iguais aos da planilha.',
    ],
  },
  {
    versao: '1.1.0', data: '2026-11-21', titulo: 'Importação',
    novidades: [
      '📥 Tela Importar: fatura em PDF, extrato OFX e CSV, com prévia antes de gravar.',
      '🏷️ Sugestão de categoria pelo histórico; o que não for reconhecido fica “A classificar”.',
      '📅 Parcelas futuras criadas automaticamente (ex.: 6/10 cria 7/10 a 10/10).',
      '🔁 Bloqueio de duplicados e botão Desfazer para cada importação.',
      '📊 Migração do histórico da planilha (275 lançamentos, 62 datas corrigidas).',
    ],
    correcoes: [],
  },
  {
    versao: '1.0.0', data: '2026-11-20', titulo: 'Primeira versão',
    novidades: [
      '🔐 Login com e-mail e senha; cada usuário só vê os próprios dados.',
      '📋 Lançamentos de receitas, despesas, transferências e compras parceladas.',
      '💳 Cartões com fatura por ciclo de fechamento, limite usado e pagamento de fatura.',
      '📊 Painel do mês com distribuição 50/30/20 e evolução de 12 meses.',
      '⚙️ Cadastros de contas, cartões e categorias (carregados da planilha).',
      '📱 Instalável no celular como app; exportação para Excel (CSV) e backup.',
    ],
    correcoes: [],
  },
];

export const PROXIMAS = [
  '⏭️ v1.6.11.2: imposto certo em RDB/CDB reaplicado no vencimento e botão “Quanto posso sacar só do rendimento”.',
  '⏭️ v1.7.1: Cartões melhor no desktop.',
  '💡 Continue anotando ideias no campo “Sugestões de melhorias” acima — cada item vira uma versão nova.',
];
