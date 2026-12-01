# v1.6.10.2: PIC Itaú — cadastro, tela do PIC, ligar "CAP PIC" já gravados (com confirmação) e importação sem duplicar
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
    cat = page.evaluate("window.__db.categorias.find(c => c.tipo === 'despesa').id")
    # 2 débitos CAP PIC antigos gravados como despesa (out e nov/2026) + 1 lançamento qualquer
    page.evaluate(f"""(() => {{ const u = window.__db.lancamentos; const b = {{ user_id: 'u1', tipo: 'saida', conta_id: '{conta}', categoria_id: '{cat}', valor: 96.9, situacao: 'pago', metodo: 'Débito', origem: 'extrato_pdf' }};
      u.push({{ ...b, id: 'l1', data_movimento: '2026-10-28', data_pagamento: '2026-10-28', descricao: 'CAP PIC', descricao_original: 'CAP PIC' }});
      u.push({{ ...b, id: 'l2', data_movimento: '2026-11-28', data_pagamento: '2026-11-28', descricao: 'CAP PIC 28/60', descricao_original: 'CAP PIC 28/60' }});
      u.push({{ ...b, id: 'l3', data_movimento: '2026-11-10', data_pagamento: '2026-11-10', descricao: 'MERCADO', descricao_original: 'MERCADO', valor: 50 }}); }})()""")
    page.evaluate("import('/js/state.js').then(m => m.recarregarLancamentos())"); page.wait_for_timeout(200)
    ir(page, 'painel'); ir(page, 'patrimonio'); page.click('[data-aba=investimentos]')
    page.click('[data-novo]')
    m = page.locator('.modal')
    m.locator('[name=nome]').fill('PIC Itaú (PIC 90)')
    m.locator('[name=classe]').select_option('outro'); m.locator('[name=subtipo]').select_option('Capitalização (PIC)')
    expect(m.locator('[data-pic-campos]')).to_be_visible()
    m.locator('[name=inst]').fill('Itaú')
    m.locator('[name=picConta]').select_option(conta); m.locator('[name=picTitulo]').fill('00108815')
    m.locator('[name=picParcela]').fill('96,90'); m.locator('[name=picTotal]').fill('60'); m.locator('[name=picInicio]').fill('2024-08-28')
    m.locator('[name=picPagas]').fill('27'); m.locator('[name=picSaldo]').fill('2594,88'); m.locator('[name=venc]').fill('2029-08-06')
    page.screenshot(path=f'/tmp/v16102_form_{larg}.png')
    m.locator('.btn-primario').click(); page.wait_for_timeout(700)
    inv = page.evaluate("window.__db.investimentos.find(i => i.subtipo === 'Capitalização (PIC)')")
    assert inv['conta_id'] == conta and float(inv['pic_parcela']) == 96.9 and inv['pic_total'] == 60, inv
    assert page.evaluate(f"window.__db.investimentos_historico.filter(h => h.investimento_id === '{inv['id']}' && h.tipo === 'aporte').length") == 27
    expect(page.locator(f'[data-inv="{inv["id"]}"]')).to_contain_text('27/60 parcelas')
    page.click(f'[data-pic="{inv["id"]}"]')
    m = page.locator('.modal')
    expect(m.locator('[data-pic-cont]')).to_have_text('27/60')
    expect(m.locator('[data-pic-pend]')).to_contain_text('2 débito(s)')
    expect(m).to_contain_text('Despesa')
    page.screenshot(path=f'/tmp/v16102_pic_antes_{larg}.png', full_page=True)
    # nada foi alterado sem confirmação
    assert page.evaluate("window.__db.lancamentos.find(l => l.id === 'l1').tipo") == 'saida'
    m.locator('[data-pic-ligar]').click()
    expect(page.locator('.modal').last).to_contain_text('1 parcela(s) nova(s)')  # out/26 já estava entre as 27; nov/26 é nova
    page.locator('.modal').last.locator('.btn-primario').click(); page.wait_for_timeout(900)
    t = page.evaluate("window.__db.lancamentos.filter(l => l.id === 'l1' || l.id === 'l2').map(l => [l.tipo, l.investimento_id, l.categoria_id])")
    assert all(x[0] == 'transferencia' and x[1] == inv['id'] and x[2] is None for x in t), t
    assert page.evaluate("window.__db.lancamentos.find(l => l.id === 'l3').tipo") == 'saida'
    m = page.locator('.modal')
    expect(m.locator('[data-pic-cont]')).to_have_text('28/60')
    expect(m).to_contain_text('2.713,20'); expect(m).to_contain_text('3.100,80'); expect(m).to_contain_text('28/07/2029')
    expect(m.locator('[data-pic-dif]')).to_contain_text('118,32')
    expect(m.locator('[data-pic-pend]')).to_have_count(0)
    page.screenshot(path=f'/tmp/v16102_pic_{larg}.png', full_page=True)
    # ligar de novo não duplica (nada pendente) e a lista mostra a transferência para o PIC
    page.keyboard.press('Escape')
    page.evaluate("import('/js/state.js').then(m => { m.S.ano = 2026; m.S.mes = 11; })"); ir(page, 'painel'); ir(page, 'lancamentos')
    expect(page.locator('#tela')).to_contain_text('→ 🎟️ PIC Itaú (PIC 90)')
    page.screenshot(path=f'/tmp/v16102_lanc_{larg}.png')


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}')
        pg.close()
    b.close()
print('ERROS', erros or 'nenhum')
assert not erros
print('E2E V1.6.10.2 OK')
