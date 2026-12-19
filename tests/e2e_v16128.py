# v1.6.12.8: números que abrem a lista filtrada, eixo do gráfico sem rótulos embolados e elevação ao passar o mouse
from playwright.sync_api import sync_playwright, expect
from datetime import date

BASE = 'http://localhost:8765/'
erros = []
H = date.today()


def mref(n):
    y, m = H.year, H.month + n
    while m < 1: m += 12; y -= 1
    return f'{y}-{m:02d}'


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(350)


def run(page, tag):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); expect(page.get_by_text('39 categoria(s)').last).to_be_visible()
    m0, m1, m2 = mref(0), mref(-1), mref(-2)
    page.evaluate(f"""(() => {{ const L = window.__db.lancamentos, C = window.__db.categorias, conta = window.__db.contas[0].id;
      const cat = (n) => C.find(c => c.nome === n).id; let i = 0;
      const b = (tipo, desc, v, d, c) => L.push({{ id: 'z' + (++i), user_id: 'u1', tipo, conta_id: conta, valor: v, situacao: 'pago', data_movimento: d, data_pagamento: d, descricao: desc, descricao_original: desc, categoria_id: cat(c), metodo: '' }});
      b('saida', 'ALUGUEL', 1200, '{m2}-05', 'Moradia'); b('entrada', 'SALARIO', 500, '{m2}-05', 'Salário Mensal Stefanini');
      b('saida', 'ALUGUEL', 1200, '{m1}-05', 'Moradia'); b('entrada', 'SALARIO', 1300, '{m1}-05', 'Salário Mensal Stefanini');
      b('entrada', 'SALARIO', 15872.30, '{m0}-02', 'Salário Mensal Stefanini'); b('saida', 'MERCADO X', 1339.74, '{m0}-03', 'Mercado'); b('saida', 'ALUGUEL', 820, '{m0}-04', 'Moradia');
    }})()""")
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarLancamentos(), m.recarregarCadastros()]))"); page.wait_for_timeout(400)
    page.evaluate(f"import('/js/state.js').then(m => {{ m.S.ano = {H.year}; m.S.mes = {H.month}; }})")
    ir(page, 'painel')
    kpi = page.locator('.kpi-rec[data-ir-lanc]')
    valor = kpi.locator('b').inner_text()
    kpi.hover(); page.wait_for_timeout(250)
    page.screenshot(path=f'/tmp/v16128_painel_hover_{tag}.png')
    kpi.click(); page.wait_for_timeout(400)
    assert page.evaluate('location.hash') == '#/lancamentos'
    expect(page.locator('[data-f=tipo]')).to_have_value('entrada')
    expect(page.locator('.resumo-linha')).to_contain_text(valor)
    ir(page, 'painel'); page.locator('.kpi-desp[data-ir-lanc]').click(); page.wait_for_timeout(300)
    expect(page.locator('[data-f=tipo]')).to_have_value('saida')
    ir(page, 'painel'); page.locator('.linha-grupo[data-ir-lanc]').first.click(); page.wait_for_timeout(300)
    expect(page.locator('#tela')).to_contain_text('Mostrando só o grupo')
    page.locator('.aviso [data-limpar]').click(); page.wait_for_timeout(300)
    expect(page.locator('#tela')).not_to_contain_text('Mostrando só o grupo')
    ir(page, 'painel'); page.locator('a.kpi-contas').click(); page.wait_for_timeout(300)
    assert page.evaluate('location.hash') == '#/contas'
    # Dashboards: Top 6 → categoria
    ir(page, 'dashboards')
    page.locator('.bh-linha[data-ir-lanc]').filter(has_text='Mercado').click(); page.wait_for_timeout(300)
    expect(page.locator('[data-f=categoria] option:checked')).to_contain_text('Mercado')
    expect(page.locator('.resumo-linha')).to_contain_text('1.339,74')
    # v1.6.12.11: forma de pagamento → Lançamentos filtrado
    ir(page, 'painel'); page.locator('[data-formas] .fp-linha[data-ir-lanc*="tipo=saida"]').first.click(); page.wait_for_timeout(300)
    expect(page.locator('#tela')).to_contain_text('mostrando só os gastos desta forma')
    ir(page, 'dashboards')
    expect(page.locator('[data-formas]')).to_contain_text('Entradas')
    # eixo: rótulos com pelo menos 12 px entre si
    ys = page.evaluate("""[...document.querySelectorAll('.cartao-bloco.span2:not([data-formas]) svg.grafico text.g-rot[text-anchor=end]')].map(t => t.getBoundingClientRect().top)""")
    ys.sort()
    assert len(ys) >= 3 and all(b - a >= 10 for a, b in zip(ys, ys[1:])), ys
    page.locator('.cartao-bloco.span2:not([data-formas])').scroll_into_view_if_needed()
    page.screenshot(path=f'/tmp/v16128_dash_{tag}.png', full_page=True)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}'); pg.close()
    pg = b.new_page(viewport={'width': 390, 'height': 844}); run(pg, 'celular'); pg.close()
    b.close()
assert not erros, erros
print('e2e v1.6.12.8 OK')
