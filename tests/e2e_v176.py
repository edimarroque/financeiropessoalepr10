# v1.7.6: tela Carteira B3 + Rico — lê os Excel reais (pasta B3_DIR, fora do Git), confere, só grava após aprovar,
# não duplica ao importar de novo e mostra Rico/aguardando reinvestimento em Contas e Patrimônio.
# Prints em 1280, 1440 e 1920 px, zoom 125% e celular.
import os, sys, glob
from playwright.sync_api import sync_playwright, expect
import re
# mesma checagem de layout do e2e_layout.py (sem rodar aquele teste inteiro)
CHECAR = re.search(r'CHECAR = """(.*?)"""', open(os.path.join(os.path.dirname(__file__), 'e2e_layout.py')).read(), re.S).group(1).replace('\\\\', '\\')

BASE = 'http://localhost:8765/'
DIR = os.environ.get('B3_DIR', 'tests/fixtures/b3')
ARQS = sorted(glob.glob(f'{DIR}/*.xlsx'))
PASTA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/prints_v176'
os.makedirs(PASTA, exist_ok=True)
if not ARQS:
    print('SEM ARQUIVOS em', DIR, '— teste pulado'); sys.exit(0)
TAMANHOS = [(1280, 800, 1), (1440, 900, 1), (1920, 1080, 1), (1280, 800, 1.25), (1920, 1080, 1.25), (390, 844, 1)]
erros, falhas = [], []

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for (w, h, z) in TAMANHOS:
        ctx = br.new_context(viewport={'width': round(w / z), 'height': round(h / z)}, device_scale_factor=z)
        page = ctx.new_page()
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{"ok":true}'))
        page.goto(BASE)
        # um lançamento comum de 03/08/2026 = mês em que o app já tem os outros lançamentos
        page.evaluate("window.__db.lancamentos.push({id:'x1',user_id:'user-1',data_movimento:'2026-08-03',data_pagamento:'2026-08-03',tipo:'saida',valor:10,descricao:'teste',situacao:'pago',origem:'manual',created_at:'2026-08-03T00:00:00Z'}); window.__db.categorias.push({id:'cat-rend',user_id:'user-1',nome:'Rendimento de Investimentos',tipo:'receita',emoji:'📈',ativo:true})")
        page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
        page.wait_for_selector('#tela .topo-tela')
        page.evaluate("location.hash='#/importar'"); page.wait_for_timeout(300)
        page.click('a[href="#/b3"]'); expect(page.locator('#tela h1')).to_contain_text('Carteira B3 + Rico')
        antes = page.evaluate("JSON.stringify(window.__db)")
        page.set_input_files('[data-b3-arq]', ARQS)
        expect(page.locator('[data-b3-conf] .kpi').first).to_be_visible(timeout=15000)
        t = page.locator('#tela')
        expect(t).to_contain_text('2.978,96'); expect(t).to_contain_text('2.980,62')        # aguardando reinvestimento
        expect(t).to_contain_text('7.791,63'); expect(t).to_contain_text('1.672,70'); expect(t).to_contain_text('5.341,69')
        for v in ['287,38', '609,97', '1.012,22', '997,82', '875,55']: expect(t).to_contain_text(v)
        expect(t).to_contain_text('tudo confere'); expect(t).to_contain_text('446,36')
        expect(page.locator('[data-b3-conf] .pill-vermelha')).to_have_count(0)
        expect(t).to_contain_text('a partir de agosto 2026')
        bt = page.locator('[data-b3-gravar]'); expect(bt).to_be_enabled()
        assert page.evaluate("JSON.stringify(window.__db)") == antes, 'gravou algo no banco antes de aprovar!'
        tag = f'{w}px' + ('_zoom125' if z != 1 else '')
        page.screenshot(path=f'{PASTA}/{tag}_b3.png', full_page=True)
        if w > 600:
            for pr in page.evaluate(CHECAR): falhas.append(f'{tag} b3: {pr}')
        # cancelar não grava
        bt.click(); expect(page.locator('.modal')).to_contain_text('Confira o que vai ser gravado')
        if w == 1280 and z == 1: page.screenshot(path=f'{PASTA}/{tag}_b3_confirmar.png')
        page.click('.modal [data-v=""]'); page.wait_for_timeout(200)
        assert page.evaluate("JSON.stringify(window.__db)") == antes, 'cancelar gravou algo!'
        bt.click(); page.click('.modal [data-v="sim"]')
        expect(page.locator('[data-b3-gravado]')).to_be_visible(timeout=20000)
        db = page.evaluate('''(() => { const d = window.__db; return { contas: d.contas.map(c => [c.nome, c.ativo, c.tipo, c.numero, +c.saldo_inicial]),
          lanc: d.lancamentos.filter(l => l.origem === 'b3').length, rec: d.lancamentos.filter(l => l.origem === 'b3' && l.tipo === 'entrada').map(l => l.data_pagamento).sort()[0],
          semCat: d.lancamentos.filter(l => l.origem === 'b3' && l.tipo === 'entrada' && !l.categoria_id).length,
          ops: d.investimentos_operacoes.length, lotes: d.lotes_importacao.filter(l => l.origem === 'b3').length, inv: d.investimentos.map(i => [i.nome, +i.valor_atual]),
          hist: d.investimentos_historico.length } })()''')
        assert db['lanc'] == 427 and db['ops'] == 1087 and db['lotes'] == 1, db
        assert db['rec'] >= '2026-08-01' and db['semCat'] == 0, db
        assert ['Rico', True, 'corretora', '16694345', 10] in db['contas'] and ['XP', False, 'corretora', '3625499', 353.62] in db['contas'], db['contas']
        assert ['Rico · FIIs', 7791.63] in db['inv'], db['inv']
        # importar de novo: não duplica
        page.click('[data-b3-limpar]'); expect(page.locator('[data-b3-gravar]')).to_have_count(0)
        page.set_input_files('[data-b3-arq]', ARQS); expect(page.locator('[data-b3-gravar]')).to_be_enabled(timeout=15000)
        n0 = page.evaluate("window.__db.lancamentos.length + window.__db.investimentos_operacoes.length")
        page.click('[data-b3-gravar]'); expect(page.locator('.toasts > *').last).to_contain_text('Nada novo')
        assert page.evaluate("window.__db.lancamentos.length + window.__db.investimentos_operacoes.length") == n0, 'duplicou!'
        # Contas: Rico com saldo e aguardando reinvestimento
        page.evaluate("location.hash='#/contas'"); expect(page.locator('#tela h1')).to_contain_text('Contas')
        rico = page.locator('.conta-bloco', has_text='Rico').first
        expect(rico).to_contain_text('2.978,96'); expect(rico.locator('[data-aguardando]')).to_contain_text('aguardando reinvestimento')
        rico.locator('[data-extrato] summary').click()
        page.screenshot(path=f'{PASTA}/{tag}_contas.png', full_page=True)
        if w > 600:
            for pr in page.evaluate(CHECAR): falhas.append(f'{tag} contas: {pr}')
        # Patrimônio: visão geral + Investimentos (Carteira B3)
        page.evaluate("location.hash='#/patrimonio'"); expect(page.locator('#tela h1')).to_contain_text('Patrimônio')
        expect(page.locator('[data-aguardando]').first).to_contain_text('2.978,96')
        page.screenshot(path=f'{PASTA}/{tag}_patrimonio.png', full_page=True)
        page.click('[data-aba=investimentos]'); expect(page.locator('.cart-atalho')).to_contain_text('Carteira B3')
        fii = page.locator('.inv-card', has_text='Rico · FIIs'); expect(fii).to_contain_text('proventos')
        fii.locator('[data-min]').click(); expect(page.locator('.inv-card.inv-min', has_text='Rico · FIIs')).to_be_visible()
        page.screenshot(path=f'{PASTA}/{tag}_investimentos.png', full_page=True)
        if w > 600:
            for pr in page.evaluate(CHECAR): falhas.append(f'{tag} invest: {pr}')
        page.locator('.inv-card.inv-min [data-min]').first.click(); expect(page.locator('.inv-card.inv-min')).to_have_count(0)
        # aba Carteira B3
        page.click('[data-ir-carteira]'); expect(page.locator('.cart-soma')).to_contain_text('4.248,62')   # resultado total
        t = page.locator('#tela'); expect(t).to_contain_text('3.782,94'); expect(t).to_contain_text('14.806,02'); expect(t).to_contain_text('14.754,58')
        expect(page.locator('.cb-linha')).to_have_count(20)
        page.screenshot(path=f'{PASTA}/{tag}_carteira.png', full_page=True)
        if w > 600:
            for pr in page.evaluate(CHECAR): falhas.append(f'{tag} carteira: {pr}')
        page.click('[data-filtro=fii]'); expect(page.locator('.cb-linha')).to_have_count(12)
        page.click('[data-cart-ops] summary'); page.fill('[data-busca]', 'BTLG11'); expect(page.locator('[data-cart-ops-corpo] tr').first).to_be_visible()
        # Histórico de importações
        page.evaluate("location.hash='#/importacoes'"); expect(page.locator('#tela')).to_contain_text('B3')
        ctx.close()
    br.close()
for f in falhas: print('FALHA', f)
assert not erros, erros
assert not falhas, f'{len(falhas)} problema(s) de layout'
print('OK v1.7.6 B3/Rico:', len(TAMANHOS), 'prints em', PASTA)
