// Função da Vercel: lê fatura de cartão ou extrato bancário (PDF ou imagens das páginas) com o Gemini
// e devolve os lançamentos em JSON. A chave do Gemini fica SÓ aqui, na variável GEMINI_API_KEY da Vercel.
//
// POST /api/ler-pdf   Authorization: Bearer <token do login Supabase>
// corpo: { tipo: 'cartao' | 'extrato', arquivos: [{ mimeType, data(base64) }], bloco?: { de, ate, total } }
//   bloco (v1.6.3): o app divide PDFs grandes em partes de poucas páginas (imagens) e manda uma por vez;
//   cada lançamento volta com "pagina" (1 = primeira imagem enviada) para o app emendar as partes.
// resposta: { modelo, vencimento, totalFatura, periodoInicio, periodoFim, saldoInicial, saldoFinal, lancamentos: [...] }
//
// Substitui os Apps Scripts de conversão (Itaú salário, Itaú pessoal, XP OFX e XP CSV).

const SUPABASE_URL = 'https://sqkvmpuhtsjeabmjdvgc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxa3ZtcHVodHNqZWFibWpkdmdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUyMjI1NDAsImV4cCI6MjExMDc5ODU0MH0.8ASaYhS-lFDWVrvcAnqndClmiJV45tvCeW1S4YvyHCQ';
// v1.6.12.4: o Google desligou o gemini-2.5-flash (404) e o 3.6-flash/flash-latest estão lentos ou lotados (503);
// o 3.5-flash-lite (indicado pelo próprio Google no erro) entra logo em seguida.
const MODELOS_PADRAO = 'gemini-3.6-flash,gemini-3.5-flash-lite,gemini-flash-latest';
const TIPOS_ACEITOS = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

const REGRAS_COMUNS =
  'Datas sempre no formato AAAA-MM-DD, com o ano completo e correto. Valores como número com ponto decimal (ex.: -129.2), sem R$. ' +
  'Copie a descrição como está no documento, sem o indicador de parcela. ' +
  'Não invente lançamentos; se um campo não existir no documento, use null.';

const PROMPT_CARTAO =
  'Você recebe uma FATURA DE CARTÃO DE CRÉDITO. Leia TODAS as páginas, incluindo cartões titulares e adicionais. ' +
  'Extraia cada lançamento: compras à vista e parceladas, anuidade, tarifas, IOF (inclusive de compras internacionais e IOF rotativo), ' +
  'juros (mora, rotativo, refinanciamento/parcelamento de fatura), multas contratuais e demais encargos, inclusive os que aparecem no final do documento. ' +
  'IGNORE: subtotais, totais por cartão, pagamento(s) da fatura anterior, saldo anterior, limites, resumos e simulações de parcelamento. ' +
  'SINAL (importante): na fatura as compras aparecem impressas como valores positivos, mas aqui devolva compras, IOF, juros, tarifas e encargos com valor NEGATIVO ' +
  '(ex.: compra de 129,20 → -129.2); só estornos e créditos lançados nesta fatura (os que aparecem com sinal de menos ou como crédito) vão com valor POSITIVO. ' +
  "Parcelas: se houver 'X/Y' ou 'X de Y', preencha parcelaAtual=X e parcelaTotal=Y; senão null. " +
  'Use o ano correto de cada data considerando o vencimento (compra de dezembro numa fatura que vence em janeiro é do ano anterior). ' +
  'portador = nome impresso do cartão (titular ou adicional) de cada bloco. ' +
  'Informe vencimento e totalFatura (valor total a pagar desta fatura, positivo). ' +
  'Confira: a soma dos lançamentos com sinal invertido deve bater com totalFatura. ' + REGRAS_COMUNS;

const PROMPT_EXTRATO =
  'Você recebe um EXTRATO DE CONTA BANCÁRIA (conta corrente ou conta salário). Leia TODAS as páginas. ' +
  'Extraia cada movimentação: ENTRADAS (salário, PIX/TED/DOC recebidos, depósitos, rendimentos, estornos, resgates) com valor POSITIVO e ' +
  'SAÍDAS (PIX/TED enviados, pagamentos, boletos, pagamento de fatura de cartão, débitos automáticos, tarifas, saques, compras no débito, aplicações) com valor NEGATIVO. ' +
  'IGNORE linhas de saldo (SALDO DO DIA, SALDO ANTERIOR, SALDO FINAL, saldo disponível), limites e resumos. ' +
  'Informe periodoInicio, periodoFim, saldoInicial (saldo antes da primeira movimentação) e saldoFinal (saldo depois da última) quando aparecerem. portador = null. ' +
  REGRAS_COMUNS;

// v1.6.10: prints/fotos de tela do app ou site do banco (um ou vários, podem se sobrepor)
const TEXTO_PRINTS =
  ' ATENÇÃO: as imagens são PRINTS ou FOTOS da tela do aplicativo/site do banco, não o PDF oficial. Podem estar recortadas e uma pode repetir ' +
  'parte da outra (rolagem): liste cada lançamento UMA vez só. Ignore lançamentos cortados pela metade, botões, menus e anúncios. ' +
  'Se a tela não mostrar o ano, use o ano mais provável (o atual ou, para meses depois do atual, o anterior). ' +
  'Informe saldoInicial/saldoFinal/totalFatura/vencimento SÓ se aparecerem escritos na imagem; senão null.';

const nul = (type) => ({ type, nullable: true });
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    vencimento: nul('STRING'), periodoInicio: nul('STRING'), periodoFim: nul('STRING'),
    totalFatura: nul('NUMBER'), saldoInicial: nul('NUMBER'), saldoFinal: nul('NUMBER'),
    lancamentos: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          data: { type: 'STRING' }, descricao: { type: 'STRING' }, valor: { type: 'NUMBER' },
          portador: nul('STRING'), parcelaAtual: nul('INTEGER'), parcelaTotal: nul('INTEGER'), pagina: nul('INTEGER'),
        },
        required: ['data', 'descricao', 'valor'],
      },
    },
  },
  required: ['lancamentos'],
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
// a Vercel corta em 60 s (erro 504); paramos antes e devolvemos um erro claro (LER_PDF_TEMPO_MAX só para testes)
const tempoMax = () => Number(process.env.LER_PDF_TEMPO_MAX) || 50_000;

function textoBloco(bloco) {
  if (!bloco) return '';
  const de = Number(bloco.de), ate = Number(bloco.ate), total = Number(bloco.total);
  if (!(de >= 1 && ate >= de && total >= ate)) return '';
  return ` ATENÇÃO: as imagens são SÓ as páginas ${de} a ${ate} de um documento de ${total} páginas (cada imagem é uma página, na ordem). ` +
    'Extraia todos os lançamentos visíveis nessas páginas, inclusive os da primeira e da última imagem, mesmo que pareçam continuação. ' +
    'Em cada lançamento informe pagina = número da imagem onde ele aparece (1 = primeira imagem enviada). ' +
    'Campos de cabeçalho (vencimento, totalFatura, período, saldos) só se aparecerem nestas páginas; senão null.';
}

async function usuarioLogado(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  return r.ok;
}

// v1.6.12.3: o Gemini passou a "pensar" demais e a leitura estourava o tempo sem tentar os modelos reserva.
// Agora: raciocínio baixo (como o bot desde a v1.6.9.1), prazo próprio para cada modelo (se um travar, o próximo
// ainda tem tempo), cota esgotada (429) pula direto para o próximo e o Flash-Lite fica sempre no fim como reserva.
const RESERVA = 'gemini-flash-lite-latest';
const PRAZO_POR_MODELO = Number(process.env.LER_PDF_PRAZO_MODELO) || 25_000; // cada modelo que não é o último (env só para testes)
const SOBRA_RESERVA = 10_000;      // tempo guardado para os modelos seguintes
const pausa = new Map();           // modelo → até quando vai para o fim da fila (travou ou cota acabou)

/** Ajuste de raciocínio por família: 2.5 e Lite aceitam thinkingBudget 0; os 3.x aceitam thinkingLevel 'low'. */
export function ajustePensar(modelo) {
  return /(^|-)2\.5-/.test(modelo) ? { thinkingBudget: 0 } : { thinkingLevel: 'low' };
}

async function chamarGemini(prompt, arquivos, apiKey) {
  const inicio = Date.now();
  const TEMPO_MAX = tempoMax();
  const modelos = (process.env.GEMINI_MODELS_PDF || process.env.GEMINI_MODELS || MODELOS_PADRAO).split(',').map((m) => m.trim()).filter(Boolean);
  if (!modelos.includes(RESERVA) && !process.env.LER_PDF_SEM_RESERVA) modelos.push(RESERVA);
  // quem travou há pouco vai para o fim: na nova tentativa do app, começa pelo modelo que está respondendo
  const lista = [...modelos.filter((m) => !(pausa.get(m) > inicio)), ...modelos.filter((m) => pausa.get(m) > inicio)];
  modelos.splice(0, modelos.length, ...lista);
  const contents = [{ parts: [...arquivos.map((a) => ({ inlineData: { mimeType: a.mimeType, data: a.data } })), { text: prompt }] }];
  const gc = { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA };
  const corpoDe = (modelo, pensar) => JSON.stringify({ contents, generationConfig: pensar ? { ...gc, thinkingConfig: ajustePensar(modelo) } : gc });
  let ultimoErro = '', demorou = 0, outros = 0;
  for (let i = 0; i < modelos.length; i++) {
    const modelo = modelos[i];
    const ultimo = i === modelos.length - 1;
    let pensar = true;
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      const resta = TEMPO_MAX - (Date.now() - inicio);
      if (resta < 5000) break;
      const prazo = ultimo ? resta : Math.min(PRAZO_POR_MODELO, resta - SOBRA_RESERVA);
      if (prazo < 5000) break;
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), prazo);
      const t0 = Date.now();
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: corpoDe(modelo, pensar), signal: ctl.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        const tempo = err?.name === 'AbortError' || err?.name === 'TimeoutError';
        ultimoErro = `${modelo}: ${tempo ? `demorou mais de ${Math.round(prazo / 1000)} s` : (err?.message || err)}`;
        console.warn('ler-pdf', ultimoErro);
        if (tempo) { demorou++; pausa.set(modelo, Date.now() + 5 * 60 * 1000); } else outros++;
        break; // próximo modelo
      }
      if (r.ok) {
        let j = {};
        try { j = await r.json(); } catch { /* corpo cortado */ }
        clearTimeout(timer);
        const texto = (j?.candidates?.[0]?.content?.parts || []).filter((p) => !p?.thought).map((p) => p?.text || '').join('').replace(/```[a-z]*\n?/gi, '').trim();
        if (texto) {
          try { const json = JSON.parse(texto); pausa.delete(modelo); console.log('ler-pdf ok', modelo, `${Date.now() - t0} ms`); return { json, modelo }; }
          catch { ultimoErro = `${modelo}: resposta em formato inválido`; outros++; break; }
        }
        ultimoErro = `${modelo}: resposta vazia (${j?.candidates?.[0]?.finishReason || j?.promptFeedback?.blockReason || 'sem motivo'})`;
        outros++;
        break;
      }
      clearTimeout(timer);
      const txt = (await r.text()).slice(0, 300);
      ultimoErro = `${modelo} HTTP ${r.status}: ${txt}`;
      console.warn('ler-pdf', ultimoErro);
      if (r.status === 401 || r.status === 403) { const e = new Error('A chave do Gemini foi recusada. Confira GEMINI_API_KEY na Vercel.'); e.status = 502; throw e; }
      if (r.status === 400 && pensar) { pensar = false; continue; } // v1.6.12.4: 400 genérico ("invalid argument") = ajuste de raciocínio recusado: repete sem ele
      outros++;
      if (r.status === 429) pausa.set(modelo, Date.now() + 15 * 60 * 1000);
      if (r.status >= 500 && tentativa === 1) { await esperar(Math.min(1500, Math.max(0, TEMPO_MAX - (Date.now() - inicio) - 5000))); continue; }
      break; // 404/400 (modelo indisponível) ou 429 (cota): próximo modelo
    }
  }
  if (demorou && !outros) { const e = new Error('A leitura demorou demais. O app vai tentar esta parte de novo.'); e.status = 503; e.tempo = true; throw e; }
  const e = new Error('O Gemini não conseguiu ler o arquivo agora. Tente de novo em alguns minutos. Detalhe: ' + ultimoErro);
  e.status = 502;
  throw e;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  try {
    if (!(await usuarioLogado(req))) return res.status(401).json({ erro: 'Faça login novamente.' });
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ erro: 'Leitura por IA ainda não configurada: falta a variável GEMINI_API_KEY na Vercel.' });

    const { tipo, arquivos, bloco, prints } = req.body || {};
    if (tipo !== 'cartao' && tipo !== 'extrato') return res.status(400).json({ erro: 'Tipo inválido.' });
    if (!Array.isArray(arquivos) || !arquivos.length || arquivos.length > 30 ||
        arquivos.some((a) => !TIPOS_ACEITOS.has(a?.mimeType) || typeof a?.data !== 'string' || !a.data)) {
      return res.status(400).json({ erro: 'Arquivo inválido.' });
    }

    const prompt = (tipo === 'cartao' ? PROMPT_CARTAO : PROMPT_EXTRATO) + textoBloco(bloco) + (prints ? TEXTO_PRINTS : '');
    const { json, modelo } = await chamarGemini(prompt, arquivos, apiKey);
    return res.status(200).json({ ...json, modelo });
  } catch (e) {
    return res.status(e.status || 500).json({ erro: e.message || String(e), tempo: !!e.tempo });
  }
}
