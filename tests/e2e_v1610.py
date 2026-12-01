# v1.6.10: cofrinho de terceiros, prints de extrato/fatura pela IA, lançamentos "a confirmar" e data de corte da planilha.
# Banco simulado (tests/mock-supabase.js), sem dados reais. Prints em 1280/1440/1920 e zoom 125%.
import json, os, sys, datetime
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/'
FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures') + '/'
PASTA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/prints_v1610'
os.makedirs(PASTA, exist_ok=True)
erros, pedidos = [], []
HOJE = datetime.date.today()

def cdi(ini, fim):
    out, d = [], ini
    while d <= fim:
        if d.weekday() < 5: out.append({'data': d.isoformat(), 'valor': 0.0508})
        d += datetime.timedelta(days=1)
    return out

# dois envios de prints? Não: 2 imagens = 1 envio. A IA devolve um lançamento repetido de propósito só se vier de envios diferentes,
# então aqui testamos o caminho normal e o juntarLeiturasPrints vai no teste de unidade (node).
LEITURA_PRINT = {'modelo': 'gemini-teste', 'saldoFinal': None, 'lancamentos': [
    {'data': '2026-11-20', 'descricao': 'PIX QRS PADARIA NOVA', 'valor': -32.40},
    {'data': '2026-11-21', 'descricao': 'PIX RECEBIDO MARIA', 'valor': 150.00},
]}

def api(route):
    url = route.request.url
    if '/api/indices' in url:
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'CDI': cdi(datetime.date(2026, 7, 1), HOJE - datetime.timedelta(days=1)), 'SELIC': [], 'IPCA': []}))
    if '/api/ler-pdf' in url:
        b = json.loads(route.request.post_data or '{}')
        pedidos.append({'tipo': b.get('tipo'), 'prints': b.get('prints'), 'n': len(b.get('arquivos') or []), 'mime': (b.get('arquivos') or [{}])[0].get('mimeType')})
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(LEITURA_PRINT))
    route.fulfill(status=200, content_type='application/json', body='{"ok":true}')

def ir(page, rota): page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)

def prints(page, nome):
    for w in (1280, 1440, 1920):
        page.set_viewport_size({'width': w, 'height': 900}); page.wait_for_timeout(150)
        page.screenshot(path=f'{PASTA}/{nome}_{w}.png', full_page=True)
    page.evaluate("document.body.style.zoom='1.25'"); page.set_viewport_size({'width': 1280, 'height': 900}); page.wait_for_timeout(150)
    page.screenshot(path=f'{PASTA}/{nome}_1280_zoom125.png', full_page=True)
    page.evaluate("document.body.style.zoom=''")

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = br.new_page(viewport={'width': 1280, 'height': 900})
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.route('**/api/**', api)
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); page.wait_for_timeout(500)

    # dados: lançamento da planilha (setembro), um manual "a confirmar" (novembro) e outro manual que não vai aparecer
    page.evaluate("""async () => {
      const db = await import('/js/db.js'); const st = await import('/js/state.js');
      const c = st.S.contas.find((x) => /pessoal/i.test(x.nome));
      const base = { conta_id: c.id, metodo: 'PIX', situacao: 'pago' };
      await db.inserir('lancamentos', [
        { ...base, tipo: 'saida', valor: 89.90, data_movimento: '2026-09-06', data_pagamento: '2026-09-06', descricao: 'Mercado (planilha)', origem: 'planilha' },
        { ...base, tipo: 'entrada', valor: 200, data_movimento: '2026-11-03', data_pagamento: '2026-11-03', descricao: 'Recebi do João', origem: 'manual', situacao: 'recebido' },
        { ...base, tipo: 'saida', valor: 55, data_movimento: '2026-11-10', data_pagamento: '2026-11-10', descricao: 'Feira', origem: 'telegram' },
      ]);
      await st.recarregarLancamentos();
    }""")

    # ---------- 1) Cofrinho de terceiros ----------
    ir(page, 'patrimonio'); page.click('[data-aba=investimentos]')
    def novo_cofrinho(nome, valor, data, terceiro=None):
        page.click('[data-cofrinho]')
        m = page.locator('.modal')
        m.locator('[name=nome]').fill(nome); m.locator('[name=inst]').fill('Mercado Pago')
        if terceiro:
            expect(m.locator('[data-de-quem]')).to_be_hidden()
            m.locator('[name=terceiro]').check(); expect(m.locator('[data-de-quem]')).to_be_visible()
            m.locator('[name=terceiroDe]').fill(terceiro)
        m.locator('[name=aplicado]').fill(valor); m.locator('[name=dataApl]').fill(data)
        m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(500)
    novo_cofrinho('Reserva Pessoal', '1.000,00', '2026-09-01')
    novo_cofrinho('Caixinha da Maria', '2.000,00', '2026-08-01', terceiro='Maria (mãe)')
    db = page.evaluate('window.__db')
    ter = [i for i in db['investimentos'] if i['nome'] == 'Caixinha da Maria'][0]
    assert ter['terceiro'] is True and ter['terceiro_de'] == 'Maria (mãe)', ter
    sec = page.locator('[data-terceiros]')
    expect(sec).to_be_visible(); expect(sec).to_contain_text('De terceiros'); expect(sec).to_contain_text('Maria (mãe)')
    expect(sec.locator('tr[data-inv]')).to_have_count(1)
    # topo: só o meu (≈ 1.000 + rendimento), nunca os 3.000
    topo = page.locator('.resumo-linha').first.inner_text()
    aplicado_topo = page.locator('.resumo-linha').first.locator('div').nth(1).inner_text()
    assert '1.000,00' in aplicado_topo, aplicado_topo
    assert '3.0' not in topo.split('Aplicado')[0], topo
    expect(sec.locator('.resumo-linha')).to_contain_text('2.000,00')
    prints(page, 'investimentos_terceiros')

    # aporte na caixinha de terceiros: "Registrar também na conta" desmarcado
    sec.locator('[data-aporte]').click()
    m = page.locator('.modal')
    expect(m.locator('[name=lancar]')).not_to_be_checked(); expect(m).to_contain_text('não é despesa nem receita sua')
    expect(m.locator('[data-bl]')).to_be_hidden()
    page.screenshot(path=f'{PASTA}/aporte_terceiros_1280.png')
    m.locator('[name=v]').fill('100'); m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(500)
    db = page.evaluate('window.__db')
    assert not any('Caixinha da Maria' in (l.get('descricao') or '') for l in db['lancamentos']), 'aporte de terceiros virou despesa'
    # aporte no meu: continua marcado
    page.locator('tr[data-inv]', has_text='Reserva Pessoal').locator('[data-aporte]').click()
    expect(page.locator('.modal [name=lancar]')).to_be_checked(); page.keyboard.press('Escape'); page.wait_for_timeout(200)

    # patrimônio líquido não soma o dinheiro de terceiros
    comp = page.evaluate("async () => { const m = await import('/js/servicos/patrimonio.js'); return m.composicao(); }")
    assert 900 < comp['investimentos'] < 1100, comp
    page.click('[data-aba=visao]')
    expect(page.locator('.kpi-rec')).to_contain_text('1 aplicação')
    prints(page, 'visao_geral')

    # marcar um cofrinho que JÁ existe como de terceiros: mostra antes/depois do histórico e só grava se confirmar
    hist_antes = {x['mes']: float(x['total']) for x in page.evaluate('window.__db')['patrimonio_mensal']}
    assert '2026-10' in hist_antes, hist_antes
    page.click('[data-aba=investimentos]')
    page.locator('tr[data-inv]', has_text='Reserva Pessoal').locator('[data-editar]').click()
    m = page.locator('.modal').last
    m.locator('[name=terceiro]').check(); m.locator('[name=terceiroDe]').fill('Teste')
    m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(300)
    conf = page.locator('.modal').last
    expect(conf).to_contain_text('Ajustar o histórico do patrimônio?'); expect(conf.locator('table')).to_be_visible()
    expect(conf).to_contain_text('2026-10')
    page.screenshot(path=f'{PASTA}/ajuste_historico_1280.png')
    conf.get_by_role('button', name='Ajustar os meses').click(); page.wait_for_timeout(600)
    hist_dep = {x['mes']: float(x['total']) for x in page.evaluate('window.__db')['patrimonio_mensal']}
    assert hist_dep['2026-10'] < hist_antes['2026-10'] - 999, (hist_antes, hist_dep)
    assert hist_dep.get('2026-08') == hist_antes.get('2026-08'), 'agosto não tinha o cofrinho e não devia mudar'
    expect(page.locator('[data-terceiros] tr[data-inv]')).to_have_count(2)

    # IA: dinheiro de terceiros vai separado e marcado como não sendo do usuário
    ctx = page.evaluate("""async () => { const st = await import('/js/state.js'); const m = await import('/js/contexto-ia.js');
      const f = m.montarContexto || m.contextoIA || Object.values(m).find((x) => typeof x === 'function');
      return f({ lancamentos: st.S.lancs, categorias: st.S.categorias, contas: st.S.contas, cartoes: st.S.cartoes, metas: [], metas_movimentos: [], dividas: [], investimentos: st.S.investimentos }); }""")
    txt = ctx if isinstance(ctx, str) else json.dumps(ctx, ensure_ascii=False)
    assert 'Guardado para terceiros' in txt and 'Caixinha da Maria' in txt.split('Guardado para terceiros')[1], txt[-400:]

    # ---------- 2) Prints do extrato pela IA + 3) a confirmar + corte ----------
    ofx = '/tmp/extrato_v1610.ofx'
    open(ofx, 'w').write('''OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260906<TRNAMT>-89.90<FITID>B0<MEMO>PIX QRS SUPERMERCADO BH</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260920<TRNAMT>-12.00<FITID>B1<MEMO>TARIFA ANTIGA</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261105<TRNAMT>200.00<FITID>B2<MEMO>PIX TRANSF JOAO S</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261118<TRNAMT>-120.50<FITID>B3<MEMO>RSCSS PADARIA CENTRAL</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>''')
    ir(page, 'importar')
    page.set_input_files('[data-arquivo]', ofx)
    sel = page.locator('[name=destino]'); sel.select_option(sel.locator('option', has_text='pessoal').get_attribute('value'))
    page.click('[data-ler]')
    expect(page.get_by_role('heading', name='Prévia da importação')).to_be_visible()
    linha = lambda t: page.locator('.imp-linha', has_text=t)
    expect(linha('PIX TRANSF JOAO')).to_contain_text('junta com o lançado à mão'); expect(linha('PIX TRANSF JOAO').locator('[data-inc]')).to_be_checked()
    expect(linha('SUPERMERCADO')).to_contain_text('na planilha'); expect(linha('SUPERMERCADO').locator('[data-inc]')).not_to_be_checked()
    expect(linha('TARIFA ANTIGA')).to_contain_text('antes do corte'); expect(linha('TARIFA ANTIGA').locator('[data-inc]')).not_to_be_checked()
    expect(page.locator('.lista-simples')).to_contain_text('não apareceram'); expect(page.locator('.lista-simples')).to_contain_text('Feira')
    expect(page.locator('[data-importar]')).to_have_text('Importar 1 lançamento(s) e confirmar 1')
    prints(page, 'previa_a_confirmar')
    n_antes = len(page.evaluate('window.__db')['lancamentos'])
    page.click('[data-importar]'); page.wait_for_timeout(600)
    db = page.evaluate('window.__db')
    assert len(db['lancamentos']) == n_antes + 1, (n_antes, len(db['lancamentos']))
    joao = [l for l in db['lancamentos'] if l['descricao'] == 'Recebi do João'][0]
    assert joao['chave_dedup'] and joao['descricao_original'] == 'PIX TRANSF JOAO S' and joao['data_movimento'] == '2026-11-05', joao

    # Lançamentos: filtro "a confirmar" mostra só a Feira; confirmar à mão
    ir(page, 'lancamentos')
    page.evaluate("document.querySelector('details.filtros') && (document.querySelector('details.filtros').open = true)")
    page.select_option('[data-f=situacao]', 'a_confirmar'); page.wait_for_timeout(300)
    expect(page.locator('.item')).to_have_count(1); expect(page.locator('.item')).to_contain_text('Feira')
    prints(page, 'lancamentos_a_confirmar')
    page.click('[data-confirmar]'); page.locator('.modal').last.get_by_role('button', name='Confirmar').click(); page.wait_for_timeout(400)
    expect(page.locator('.item')).to_have_count(0)
    page.select_option('[data-f=situacao]', '')

    # prints (2 imagens) pela IA
    ir(page, 'importar')
    page.set_input_files('[data-arquivo]', [FIX + 'foto_teste.jpg', FIX + 'logo_teste.png'])
    expect(page.locator('[data-nome]')).to_contain_text('2 prints')
    expect(page.locator('[data-bloco=print]')).to_be_visible(); expect(page.locator('[data-bloco=leitor]')).to_be_hidden()
    sel = page.locator('[name=destino]'); sel.select_option(sel.locator('option', has_text='pessoal').get_attribute('value'))
    page.screenshot(path=f'{PASTA}/escolher_prints_1280.png', full_page=True)
    page.click('[data-ler]')
    expect(page.get_by_role('heading', name='Prévia da importação')).to_be_visible()
    assert pedidos[-1] == {'tipo': 'extrato', 'prints': True, 'n': 2, 'mime': 'image/jpeg'}, pedidos[-1]
    expect(page.locator('.imp-linha')).to_have_count(2)
    prints(page, 'previa_prints')
    page.click('[data-importar]'); page.wait_for_timeout(600)
    db = page.evaluate('window.__db')
    lote = db['lotes_importacao'][-1] if db['lotes_importacao'][-1]['origem'] == 'print' else db['lotes_importacao'][0]
    assert lote['origem'] == 'print' and '2 prints' in lote['descricao'], lote
    # importar os mesmos prints de novo: tudo "já importado"
    page.set_input_files('[data-arquivo]', [FIX + 'foto_teste.jpg', FIX + 'logo_teste.png'])
    sel = page.locator('[name=destino]'); sel.select_option(sel.locator('option', has_text='pessoal').get_attribute('value'))
    page.click('[data-ler]'); expect(page.get_by_role('heading', name='Prévia da importação')).to_be_visible()
    expect(page.locator('.imp-linha .pill-cinza')).to_have_count(2)

    # Novidades
    ir(page, 'novidades')
    expect(page.locator('.versao.atual .versao-tag')).to_have_text('v1.6.10')
    prints(page, 'novidades')

    erros = [e for e in erros if 'senha incorretos' not in e]
    assert not erros, erros
    print('E2E V1.6.10 OK — prints em', PASTA)
