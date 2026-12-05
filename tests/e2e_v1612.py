# v1.6.12: tela Contas (saldo, entradas/saídas, gráfico, extrato com saldo dia a dia, filtros, conferência) + texto do resgate de investimento
from playwright.sync_api import sync_playwright, expect
from datetime import date, timedelta

BASE = 'http://localhost:8765/'
erros = []
H = date.today()
D = lambda n: (H - timedelta(days=n)).isoformat()


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)


def run(page, tag):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); expect(page.get_by_text('39 categoria(s)').last).to_be_visible()
    conta = page.evaluate("window.__db.contas[0].id"); conta2 = page.evaluate("window.__db.contas[1].id")
    ini = H.replace(day=1).isoformat()
    page.evaluate(f"""(() => {{ const L = window.__db.lancamentos, C = window.__db.contas, I = window.__db.investimentos;
      C.forEach(c => {{ c.saldo_inicial = 0; c.data_saldo = '2026-01-01'; }});
      C[0].saldo_inicial = 1000;
      I.push({{ id: 'pic1', user_id: 'u1', nome: 'PIC Itaú', subtipo: 'Capitalização (PIC)', classe: 'Outros', ativo: false, valor_atual: 0 }});
      const b = {{ user_id: 'u1', metodo: '' }};
      L.push({{ ...b, id: 'x1', conta_id: '{conta}', tipo: 'entrada', valor: 500, situacao: 'recebido', data_movimento: '{ini}', data_pagamento: '{ini}', descricao: 'SALARIO' }});
      L.push({{ ...b, id: 'x2', conta_id: '{conta}', tipo: 'saida', valor: 120.5, situacao: 'pago', data_movimento: '{ini}', data_pagamento: '{ini}', descricao: 'MERCADO' }});
      L.push({{ ...b, id: 'x3', conta_id: null, conta_destino_id: '{conta}', investimento_id: 'pic1', tipo: 'transferencia', valor: 1960.25, situacao: 'pago', data_movimento: '{ini}', data_pagamento: '{ini}', descricao: 'RESGATE PIC' }});
      L.push({{ ...b, id: 'x4', conta_id: '{conta}', conta_destino_id: '{conta2}', tipo: 'transferencia', valor: 200, situacao: 'pago', data_movimento: '{ini}', data_pagamento: '{ini}', descricao: 'PIX ENTRE CONTAS' }});
      L.push({{ ...b, id: 'x5', conta_id: '{conta}', tipo: 'saida', valor: 99, situacao: 'pendente', data_movimento: '2099-01-01', data_pagamento: '{H.replace(day=28).isoformat()}', descricao: 'BOLETO FUTURO' }});
      L.push({{ ...b, id: 'x6', conta_id: '{conta}', investimento_id: 'pic1', tipo: 'transferencia', valor: 96.9, situacao: 'pago', data_movimento: '2026-10-28', data_pagamento: '2026-10-28', descricao: 'CAP PIC' }});
    }})()""")
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarLancamentos(), m.recarregarCadastros(), m.recarregarExtras()]))"); page.wait_for_timeout(400)
    # menu lateral tem Contas entre Lançamentos e Cartões
    if tag != 'celular': expect(page.locator('.lateral a[data-rota=contas]')).to_be_visible()
    ir(page, 'contas')
    expect(page.locator('#tela h1')).to_have_text('Contas')
    bloco = page.locator(f'[data-conta="{conta}"]')
    # saldo hoje = 1000 - 96,90 (out) + 500 - 120,50 + 1960,25 - 200 = 3042,85
    expect(bloco.locator('.cc-numeros')).to_contain_text('3.042,85')
    expect(bloco.locator('.cc-numeros')).to_contain_text('2.460,25')   # entradas do mês
    expect(bloco.locator('.cc-numeros')).to_contain_text('320,50')     # saídas do mês
    expect(bloco.locator('.conta-grafico svg')).to_have_count(1 if H.day > 1 else 0)
    bloco.locator('[data-extrato] summary').click()
    ext = bloco.locator('table.extrato')
    expect(ext).to_contain_text('Saldo anterior'); expect(ext).to_contain_text('903,10')
    expect(ext).to_contain_text('🎟️ PIC Itaú → 🏦'); expect(ext).to_contain_text('→ 🏦')
    expect(ext.locator('tr.previsto')).to_contain_text('⏳ previsto')
    page.screenshot(path=f'/tmp/v1612_contas_{tag}.png', full_page=True)
    # filtros: só saídas, busca
    bloco.locator('[data-f=so]').select_option('saidas'); page.wait_for_timeout(200)
    bloco = page.locator(f'[data-conta="{conta}"]')
    expect(bloco.locator('table.extrato tbody tr[data-id]')).to_have_count(3)
    bloco.locator('[data-f=texto]').fill('mercado'); bloco.locator('[data-f=texto]').press('Enter'); page.wait_for_timeout(200)
    bloco = page.locator(f'[data-conta="{conta}"]')
    expect(bloco.locator('table.extrato tbody tr[data-id]')).to_have_count(1)
    bloco.locator('[data-limpar]').click(); page.wait_for_timeout(200)
    # clicar na linha abre a edição
    page.locator(f'[data-conta="{conta}"] tr[data-id=x2]').click()
    expect(page.locator('.modal')).to_be_visible(); page.keyboard.press('Escape'); page.wait_for_timeout(200)
    # conferência com o banco (só registra; nada de lançamento novo)
    n = page.evaluate("window.__db.lancamentos.length")
    page.locator(f'[data-conta="{conta}"] [data-conferir]').click()
    page.fill('.modal [name=real]', '3042,85'); expect(page.locator('.modal [data-dif]')).to_contain_text('bate')
    page.click('.modal [data-so]'); page.wait_for_timeout(400)
    assert page.evaluate("window.__db.lancamentos.length") == n
    expect(page.locator(f'[data-conta="{conta}"]')).to_contain_text('✅ Conferido')
    # Lançamentos: texto do resgate
    ir(page, 'lancamentos')
    expect(page.locator('#tela')).to_contain_text('🎟️ PIC Itaú → 🏦')
    assert '🏦 ? →' not in page.inner_text('#tela')
    page.screenshot(path=f'/tmp/v1612_lanc_{tag}.png')


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}'); pg.close()
    pg = b.new_page(viewport={'width': 390, 'height': 844}); run(pg, 'celular'); pg.close()
    b.close()
assert not erros, erros
print('e2e v1.6.12 OK')
