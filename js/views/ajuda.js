// Tela: Como usar — guia simples, passo a passo
import { esc } from '../ui.js';
import { PASSOS_ANDROID, PASSOS_IPHONE, instalar, instalado } from '../servicos/instalar.js';

const PASSOS = [
  { icone: '⚙️', titulo: '1. Deixe os cadastros prontos', link: '#/cadastros', botao: 'Abrir Cadastros', itens: [
    'Contas: coloque o saldo que aparece hoje no app do banco e a data de hoje.',
    'Conta de benefício (ex.: Ticket Alimentação): no ✎ da conta, marque “Conta de benefício” — ela registra os gastos, mas o saldo fica fora do patrimônio e aparece à parte como “🍽️ em benefícios”.',
    'Cartões: confira o dia de fechamento, o dia de vencimento, o limite e a conta que paga a fatura.',
    'Categorias: use as que vieram da planilha ou crie novas. Em despesas, o “limite mensal” vira meta no Painel.',
    'Personalize: escolha ícone, cor e, se quiser, uma imagem/logo para cada conta e cartão.',
  ] },
  { icone: '➕', titulo: '2. Lance o dia a dia', link: '#/lancamentos', botao: 'Abrir Lançamentos', itens: [
    'No computador use “+ Lançar” no Painel ou “+ Novo” em Lançamentos; no celular, o botão + aparece no Painel, Lançamentos, Contas e Cartões.',
    'Escolha Despesa, Receita ou Transferência, digite o valor, a data e a descrição.',
    'Escolha a categoria e por onde pagou: conta (Pix, débito, boleto…) ou cartão.',
    'Compra parcelada no cartão: informe o valor TOTAL e o número de parcelas — o app divide e coloca cada parcela na fatura certa.',
    'Lançamento feito à mão ou pelo Telegram numa conta/cartão fica “⏳ a confirmar” até aparecer no extrato/fatura. Ao importar, o app junta os dois sem duplicar (fica a sua descrição e categoria, com a data do banco). Em Lançamentos há o filtro “A confirmar”.',
    'Conta que se repete todo mês (aluguel, assinatura, salário)? Marque “🔁 Repetir todo mês”: o app cria os próximos meses como pendentes.',
    'Use tags (#viagem, #reforma) para juntar gastos de um mesmo assunto; as partes de um gasto dividido herdam a tag. Filtre por tag em Lançamentos.',
    'Para corrigir ou excluir, toque no lançamento.',
  ] },
  { icone: '🏦', titulo: '3. Acompanhe cada conta', link: '#/contas', botao: 'Abrir Contas', itens: [
    'Contas (no celular, em Mais): uma caixa por conta com saldo de hoje, entradas, saídas e resultado do período.',
    'Gráfico do saldo no fim de cada dia e extrato com o saldo logo após cada movimento; pendentes aparecem como “⏳ previsto”.',
    'Filtre por data, só entradas ou só saídas, ou busque por descrição ou valor. Toque numa linha para editar.',
    '“⚖️ Conferir” compara o saldo do app com o do banco e lança o ajuste se precisar.',
    'Conta ficou ou vai ficar negativa nos próximos 7 dias? O Telegram avisa de manhã e sugere quanto transferir da outra conta (precisa dos avisos ligados em Integrações).',
  ] },
  { icone: '📥', titulo: '4. Importe faturas e extratos', link: '#/importar', botao: 'Abrir Importar', itens: [
    'Fatura do cartão: envie o PDF, escolha o cartão e o vencimento. Use “Ler com IA” para mais precisão.',
    'Extrato da conta: PDF do Itaú (“Ler com IA”) ou arquivo OFX. Confira a linha de conferência dos saldos.',
    'Confira a prévia: marque/desmarque linhas e ajuste categorias. O que já foi importado não entra de novo, e o que estava “a confirmar” e não veio no arquivo é listado.',
    'Carteira B3 + Rico: escolha de uma vez os Excel da B3 e os extratos da Rico; nada é gravado sem a conferência dar certo e você aprovar.',
    'Histórico de importações (Importar → “📜 Histórico completo”): períodos importados por conta/cartão, buracos em vermelho, status de cada importação e “Desfazer” se algo deu errado.',
  ] },
  { icone: '💳', titulo: '5. Pague as faturas', link: '#/cartoes', botao: 'Abrir Cartões', itens: [
    'Em Cartões, escolha a fatura e toque em “Pagar fatura”.',
    'Informe a conta de onde saiu o dinheiro. Os itens ficam pagos e o saldo da conta é atualizado.',
  ] },
  { icone: '💎', titulo: '6. Patrimônio, caixinhas e investimentos', link: '#/patrimonio', botao: 'Abrir Patrimônio', itens: [
    'Investimentos: cada caixinha/investimento é um cartão com “Coloquei”, “Rendeu”, “No mês · no ano” e “Tenho hoje”, em R$.',
    '“+ Cofrinho”: caixinhas de qualquer instituição rendem sozinhas pela regra dela (CDI, Selic, IPCA+ ou prefixado; dias úteis ou todo dia; IR e IOF). O 🧮 mostra o cálculo dia a dia.',
    'Conferir com a instituição: 🔄 informa o saldo real (a diferença vira rendimento real); dá para guardar o print como comprovante. O ± lança aportes e resgates.',
    '🤝 De terceiros: marque “Dinheiro de outra pessoa” no ✎ — calcula igual, mas fica fora do seu patrimônio.',
    '🎟️ PIC/capitalização: parcelas pagas, quanto falta e saldo do título; o “CAP PIC” do extrato vira aporte.',
    'Aba “📊 Carteira B3”: preço médio, lucro ou prejuízo por ativo, proventos e operações. Saldo parado na corretora aparece como “💤 aguardando reinvestimento”.',
  ] },
  { icone: '🤖', titulo: '7. Use a IA, o Telegram e o Drive', link: '#/integracoes', botao: 'Abrir Integrações', itens: [
    'Assistente IA: “Gerar análise” mostra onde estão os maiores gastos, juros e o que cortar; em “Perguntar” você conversa sobre os seus números. A IA só roda quando você pede.',
    'Telegram: crie seu bot no @BotFather, cole o token em Integrações e toque em Iniciar. Depois é só escrever “mercado 87,50 débito” ou mandar a foto do cupom ou o PDF (vai para a Caixa de entrada do Importar).',
    'O bot aprende: pergunta nova vai para a IA uma vez e as parecidas depois são respondidas sem IA. Gastos por tag (#miguel, “tags em novembro”) nunca usam IA.',
    'Google Drive (Apps Script v2): siga os passos em Integrações. PDFs em 00_Caixa_de_Entrada aparecem em Importar e, depois de importados, vão para 01_Arquivo_por_Mes/AAAA/AAAA-MM sem criar cópias “(2)”.',
    'Avisos de vencimento, alerta de cheque especial, relatório no dia 1 e backup semanal chegam sozinhos (liga e desliga em Integrações).',
  ] },
  { icone: '📊', titulo: '8. Acompanhe', link: '#/dashboards', botao: 'Abrir Dashboards', itens: [
    'Painel: resumo do mês, saldo das contas, calendário de gastos e faturas e a faixa “Você perdeu R$ …” com juros e tarifas.',
    'Dashboards: monte o seu, escolha o tipo de gráfico e filtre por contas e cartões.',
    'Onde perco dinheiro: juros, IOF, multas, tarifas, duplicados e assinaturas cobradas 2×. Use “É necessário para mim” para parar de alertar um gasto.',
    'Escolha o mês e o ano no topo das telas (ou “Ano todo”). Toque (ou passe o mouse) num gráfico para ver o valor.',
    'Defina limites nas categorias: o app avisa ao chegar em 80% e 100%.',
  ] },
];

const DICAS = [
  ['Atualização ao vivo', 'Lançou pelo Telegram ou em outro aparelho? A tela se atualiza sozinha em poucos segundos (espera você fechar a janela aberta ou terminar de digitar). O ⟳ no topo continua valendo para forçar.'],
  ['Modo privacidade', 'O 👁️ no topo das telas esconde os valores (fica 🙈). Toque de novo para mostrar.'],
  ['Caixa de entrada × Arquivo', 'No Drive, 00_Caixa_de_Entrada guarda o que ainda não foi lançado; 01_Arquivo_por_Mes guarda o que já foi usado, separado por ano e mês (Faturas, Extratos, Recibos e Relatórios).'],
  ['Comandos do bot', '/resumo, /saldo, /faturas, /contas, /relatorio e /ajuda. Pergunta termina com “?”.'],
  ['Regras de categoria', 'Em Cadastros → Regras: “se a descrição contém PEDAGIO, use Pedágio”. O app também sugere regras que aprendeu com seus lançamentos.'],
  ['Situação', 'Pago/Recebido = já saiu ou entrou na conta. Pendente = ainda vai acontecer. ⏳ A confirmar = lançado por você, esperando o extrato/fatura. Toque na etiqueta para trocar.'],
  ['Mês do lançamento', 'Conta pela data de pagamento. No cartão é o vencimento da fatura.'],
  ['Transferência', 'Use para mover dinheiro entre suas contas — não conta como receita nem despesa.'],
  ['Pagamento de fatura', 'Também não conta como despesa: as compras do cartão já foram contadas.'],
  ['Saldo real', 'Valor que aparece hoje no app da instituição. Informar de vez em quando deixa o rendimento das caixinhas igual ao do banco.'],
];

export function render(el) {
  el.innerHTML = `
    <div class="topo-tela"><div><h1>Como usar</h1><p class="dica">Guia rápido em 8 passos</p></div><a class="btn" href="#/novidades">✨ Novidades</a></div>
    <div class="guia">
      ${PASSOS.map((p) => `
        <section class="cartao-bloco passo">
          <div class="passo-topo"><span class="passo-icone">${p.icone}</span><h2>${esc(p.titulo)}</h2></div>
          <ol class="lista-simples">${p.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>
          <a class="btn btn-peq" href="${p.link}">${esc(p.botao)} →</a>
        </section>`).join('')}
    </div>
    <section class="cartao-bloco" id="instalar">
      <div class="cab-lista"><h2>📲 Instalar no celular (Android e iPhone)</h2>${instalado() ? '<span class="pill">✅ instalado</span>' : '<button class="btn btn-primario btn-peq" data-instalar>Instalar agora</button>'}</div>
      <div class="termos">
        <div><b>🤖 Android</b><ol class="lista-simples">${PASSOS_ANDROID.map((i) => `<li>${esc(i)}</li>`).join('')}</ol></div>
        <div><b>📱 iPhone</b><ol class="lista-simples">${PASSOS_IPHONE.map((i) => `<li>${esc(i)}</li>`).join('')}</ol></div>
      </div>
    </section>
    <section class="cartao-bloco">
      <h2>Entendendo os termos</h2>
      <div class="termos">${DICAS.map(([t, d]) => `<div><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div>
    </section>`;
  el.querySelector('[data-instalar]')?.addEventListener('click', instalar);
}
