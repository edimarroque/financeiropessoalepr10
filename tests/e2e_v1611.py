# v1.6.11: Histórico de importações — lista, filtros, linha do tempo com buracos, detalhe, conferência e importação gravando os campos novos
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/'
erros = []


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)


def run(page, larg):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); expect(page.get_by_text('39 categoria(s)').last).to_be_visible()
    conta = page.evaluate("window.__db.contas[0].id")
    cartao = page.evaluate("window.__db.cartoes[0].id")
    # 3 importações antigas (sem campos novos) + 1 nova (com conferência), uma veio do Telegram
    page.evaluate(f"""(() => {{ const L = window.__db.lancamentos, T = window.__db.lotes_importacao, C = window.__db.caixa_entrada;
      const b = {{ user_id: 'u1', situacao: 'pago', metodo: '' }};
      T.push({{ id: 'e1', user_id: 'u1', origem: 'extrato_pdf', descricao: '📄 Extrato PDF (IA) · Conta · extrato-set.pdf', quantidade: 2, total: 0, created_at: '2026-11-20T10:00:00Z', drive_file_id: 'drv1' }});
      T.push({{ id: 'e2', user_id: 'u1', origem: 'extrato_pdf', descricao: '📄 Extrato PDF (IA) · Conta · extrato-out.pdf', quantidade: 1, total: 0, created_at: '2026-11-21T10:00:00Z',
        conta_id: '{conta}', fonte: 'drive', arquivo: 'extrato-out.pdf', conferencia: 'diferenca', conferencia_info: {{ itens: [{{ rotulo: 'Saldo em 25/10/2026', arquivo: 100, app: 90 }}] }} }});
      T.push({{ id: 'f1', user_id: 'u1', origem: 'fatura_pdf', descricao: '📄 Fatura PDF (IA) · Cartão venc. 15/09/2026 · fatura-set.pdf', quantidade: 2, total: 0, created_at: '2026-11-22T10:00:00Z' }});
      T.push({{ id: 'f2', user_id: 'u1', origem: 'fatura_pdf', descricao: '📄 Fatura PDF (IA) · Cartão venc. 15/11/2026 · fatura-nov.pdf', quantidade: 1, total: 0, created_at: '2026-11-23T10:00:00Z' }});
      C.push({{ id: 'cx1', user_id: 'u1', lote_id: 'f2', status: 'importado', created_at: '2026-11-23T09:00:00Z' }});
      L.push({{ ...b, id: 'a1', lote_id: 'e1', conta_id: '{conta}', tipo: 'saida', valor: 50, data_movimento: '2026-09-01', data_pagamento: '2026-09-01', descricao: 'MERCADO' }});
      L.push({{ ...b, id: 'a2', lote_id: 'e1', conta_id: '{conta}', tipo: 'entrada', valor: 1000, data_movimento: '2026-09-05', data_pagamento: '2026-09-05', descricao: 'SALARIO' }});
      L.push({{ ...b, id: 'a3', lote_id: 'e2', conta_id: '{conta}', tipo: 'saida', valor: 30, data_movimento: '2026-10-20', data_pagamento: '2026-10-20', descricao: 'PADARIA' }});
      L.push({{ ...b, id: 'c1', lote_id: 'f1', cartao_id: '{cartao}', tipo: 'saida', valor: 80, data_movimento: '2026-08-10', data_pagamento: '2026-09-15', descricao: 'LOJA', situacao: 'pendente' }});
      L.push({{ ...b, id: 'c2', lote_id: 'f1', cartao_id: '{cartao}', tipo: 'saida', valor: 40, data_movimento: '2026-08-10', data_pagamento: '2026-10-15', descricao: 'LOJA 2/2', parcela_num: 2, parcela_total: 2, situacao: 'pendente' }});
      L.push({{ ...b, id: 'c3', lote_id: 'f2', cartao_id: '{cartao}', tipo: 'saida', valor: 25, data_movimento: '2026-10-25', data_pagamento: '2026-11-15', descricao: 'APP', situacao: 'pendente' }});
    }})()""")
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarLancamentos(), m.recarregarLotes()]))"); page.wait_for_timeout(300)
    ir(page, 'painel'); ir(page, 'importar')
    page.click('[data-historico]'); page.wait_for_selector('[data-hi-tabela]')
    expect(page.locator('[data-hi-n]')).to_have_text('4')
    expect(page.locator('[data-hi]')).to_have_count(4)
    expect(page.locator('[data-linha-tempo]')).to_be_visible()
    # buracos: conta 06/09 a 19/10 sem extrato; cartão sem a fatura de out/26
    b = page.locator('[data-buracos]')
    expect(b).to_contain_text('06/09/2026 a 19/10/2026'); expect(b).to_contain_text('Out/26')
    t = page.locator('[data-hi-tabela]')
    expect(t).to_contain_text('✈️ Telegram'); expect(t).to_contain_text('📁 Drive'); expect(t).to_contain_text('⚠️ Diferença')
    expect(page.locator('[data-hi="e1"]')).to_contain_text('01/09/2026 a 05/09/2026')
    page.screenshot(path=f'/tmp/v1611_hist_{larg}.png', full_page=True)
    # filtros
    page.locator('details.filtros summary').click()
    page.select_option('[data-f=status]', 'diferenca'); page.wait_for_timeout(200)
    expect(page.locator('[data-hi]')).to_have_count(1)
    page.click('[data-limpar]'); page.wait_for_timeout(200)
    page.locator('details.filtros summary').click()
    page.select_option('[data-f=destino]', f'cartao:{cartao}'); page.wait_for_timeout(200)
    expect(page.locator('[data-hi]')).to_have_count(2)
    page.select_option('[data-f=fonte]', '-'); page.wait_for_timeout(200)
    expect(page.locator('[data-hi]')).to_have_count(1)
    page.click('[data-limpar]'); page.wait_for_timeout(200)
    # detalhe da antiga: sem conferência gravada, ações do Drive, marcar como conferida (só muda o status do lote)
    page.click('[data-hi="e1"]')
    m = page.locator('.modal')
    expect(m).to_contain_text('sem conferência gravada'); expect(m).to_contain_text('SALARIO')
    expect(m.locator('[data-hi-drive]')).to_have_attribute('href', 'https://drive.google.com/file/d/drv1/view')
    m.locator('[data-hi-previa]').click(); expect(m.locator('iframe.hi-previa')).to_have_count(1)
    page.screenshot(path=f'/tmp/v1611_det_{larg}.png')
    antes = page.evaluate("JSON.stringify(window.__db.lancamentos)")
    m.locator('[data-hi-marcar]').click(); page.wait_for_timeout(500)
    assert page.evaluate("window.__db.lotes_importacao.find(l => l.id === 'e1').conferencia") == 'ok'
    assert page.evaluate("JSON.stringify(window.__db.lancamentos)") == antes
    expect(page.locator('[data-hi="e1"]')).to_contain_text('✅ Conferido')
    # detalhe da nova: conferência arquivo × app com diferença
    page.click('[data-hi="e2"]')
    m = page.locator('.modal')
    expect(m).to_contain_text('Saldo em 25/10/2026'); expect(m).to_contain_text('10,00')
    page.screenshot(path=f'/tmp/v1611_det2_{larg}.png')
    page.keyboard.press('Escape')


def importacao_grava_campos(page):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); expect(page.get_by_text('39 categoria(s)').last).to_be_visible()
    conta = page.evaluate("window.__db.contas[0].id")
    ir(page, 'importar')
    ofx = """OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261102<TRNAMT>-12.50<FITID>1<MEMO>PADARIA</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261105<TRNAMT>100.00<FITID>2<MEMO>PIX RECEBIDO</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>"""
    page.set_input_files('[data-arquivo]', files=[{'name': 'extrato.ofx', 'mimeType': 'application/x-ofx', 'buffer': ofx.encode()}])
    page.select_option('[name=destino]', f'conta:{conta}')
    page.click('[data-ler]'); page.wait_for_timeout(600)
    page.click('[data-importar]'); page.wait_for_timeout(900)
    lt = page.evaluate("window.__db.lotes_importacao[window.__db.lotes_importacao.length - 1]")
    assert lt['conta_id'] == conta and lt['fonte'] == 'pagina' and lt['arquivo'] == 'extrato.ofx', lt
    assert lt['periodo_ini'] == '2026-11-02' and lt['periodo_fim'] == '2026-11-05', lt
    assert lt['conferencia'] == 'revisar', lt


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}')
        pg.close()
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); importacao_grava_campos(pg); pg.close()
    b.close()
print('ERROS', erros or 'nenhum')
assert not erros
print('E2E V1.6.11 OK')
