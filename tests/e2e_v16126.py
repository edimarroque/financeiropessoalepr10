# v1.6.12.6: seção "🔍 Análise" em Onde perco dinheiro (só acompanhamento)
from playwright.sync_api import sync_playwright, expect
from datetime import date

BASE = 'http://localhost:8765/'
erros = []
H = date.today()


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)


def mref(n):
    y, m = H.year, H.month + n
    while m < 1: m += 12; y -= 1
    while m > 12: m -= 12; y += 1
    return f'{y}-{m:02d}'


def run(page, tag):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); expect(page.get_by_text('39 categoria(s)').last).to_be_visible()
    meses = [mref(-4), mref(-3), mref(-2), mref(-1), mref(0)]
    page.evaluate(f"""(() => {{ const L = window.__db.lancamentos, C = window.__db.categorias, conta = window.__db.contas[0].id;
      const cat = (n) => C.find(c => c.nome === n).id; let i = 0;
      const b = (desc, v, d, c, x = {{}}) => L.push({{ id: 'a' + (++i), user_id: 'u1', tipo: 'saida', conta_id: conta, valor: v, situacao: 'pago', data_movimento: d, data_pagamento: d, descricao: desc, descricao_original: desc, categoria_id: cat(c), metodo: '', ...x }});
      const ms = {meses};
      ms.forEach((m, k) => {{ b('NETFLIX.COM', 59.9, m + '-11', 'Assinaturas'); b('NETFLIX ENTRETENIMENTO', k === 4 ? 25.9 : 20.9, m + '-21', 'Assinaturas'); }});
      b('HOTEL DESCONHECIDO', 900, ms[4] + '-05', 'Padaria');
      b('PADARIA DO ZE', 12, ms[4] + '-06', 'Padaria'); b('PADARIA DO ZE', 12, ms[4] + '-06', 'Padaria');
    }})()""")
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarLancamentos(), m.recarregarCadastros()]))"); page.wait_for_timeout(400)
    page.evaluate(f"import('/js/state.js').then(m => {{ m.S.ano = {H.year}; m.S.mes = {H.month}; }})")
    antes = page.evaluate("JSON.stringify(window.__db.lancamentos)")
    ir(page, 'painel')
    expect(page.locator('[data-analise-painel]')).to_contain_text('para conferir')
    ir(page, 'perdas')
    sec = page.locator('[data-analise]')
    expect(sec).to_contain_text('Só acompanhamento')
    expect(sec.locator('.caso-analise').filter(has_text='Assinatura cobrada 2×')).to_have_count(1)
    expect(sec.locator('.caso-analise').filter(has_text='20,90').filter(has_text='25,90')).to_have_count(1)
    expect(sec.locator('.caso-analise').filter(has_text='HOTEL DESCONHECIDO')).to_have_count(1)
    expect(sec.locator('.caso-analise').filter(has_text='PADARIA DO ZE')).to_have_count(1)
    page.locator('[data-analise]').scroll_into_view_if_needed()
    sec.locator('.caso-analise').filter(has_text='Era 20,90').locator('summary').click(); page.wait_for_timeout(200)
    page.screenshot(path=f'/tmp/v16126_analise_{tag}.png', full_page=True)
    sec.locator('.caso-analise').filter(has_text='Era 20,90').locator('summary').click(); page.wait_for_timeout(200)
    # filtro por grupo
    sec.locator('[data-grupo-analise=reajuste]').click(); page.wait_for_timeout(200)
    expect(page.locator('[data-analise] .caso-analise')).to_have_count(1)
    page.locator('.an-filtro [data-grupo-analise=""]').click(); page.wait_for_timeout(200)
    # Vou contestar com nota → aba Em contestação
    caso = page.locator('[data-analise] .caso-analise').filter(has_text='Era 20,90')
    caso.locator('summary').click(); caso.locator('.caso-nota').fill('protocolo 123'); caso.locator('[data-acao=contestar]').click(); page.wait_for_timeout(400)
    expect(page.locator('[data-aba-analise=contestar]')).to_contain_text('1')
    page.locator('[data-aba-analise=contestar]').click(); page.wait_for_timeout(200)
    expect(page.locator('[data-analise] .caso-analise')).to_contain_text('protocolo 123')
    expect(page.locator('[data-analise]')).to_contain_text('em disputa')
    page.screenshot(path=f'/tmp/v16126_contestar_{tag}.png', full_page=True)
    # Resolvido
    page.locator('[data-analise] .caso-analise').first.evaluate('d => d.open = true'); page.locator('[data-analise] .caso-analise [data-acao=resolvido]').click(); page.wait_for_timeout(400)
    page.locator('[data-aba-analise=fechados]').click(); page.wait_for_timeout(200)
    expect(page.locator('[data-analise] .caso-analise')).to_contain_text('Resolvido')
    # É isso mesmo + desfazer
    page.locator('[data-aba-analise=abertos]').click(); page.wait_for_timeout(200)
    n = page.locator('[data-analise] .caso-analise').count()
    c2 = page.locator('[data-analise] .caso-analise').filter(has_text='Assinatura cobrada 2×'); c2.evaluate('d => d.open = true'); c2.locator('[data-acao=ok]').click(); page.wait_for_timeout(400)
    expect(page.locator('[data-analise] .caso-analise')).to_have_count(n - 1)
    page.locator('[data-aba-analise=fechados]').click(); page.wait_for_timeout(200)
    c3 = page.locator('[data-analise] .caso-analise').filter(has_text='É isso mesmo'); c3.evaluate('d => d.open = true'); c3.locator('[data-acao=desfazer]').click(); page.wait_for_timeout(400)
    page.locator('[data-aba-analise=abertos]').click(); page.wait_for_timeout(200)
    expect(page.locator('[data-analise] .caso-analise')).to_have_count(n)
    # nada foi alterado nos lançamentos
    assert page.evaluate("JSON.stringify(window.__db.lancamentos)") == antes, 'lançamentos alterados'
    page.evaluate("import('/js/prefs.js').then(m => m.salvarPrefs({ analise: {} }))"); page.wait_for_timeout(200)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}'); pg.close()
    pg = b.new_page(viewport={'width': 390, 'height': 844}); run(pg, 'celular'); pg.close()
    b.close()
assert not erros, erros
print('e2e v1.6.12.6 OK')
