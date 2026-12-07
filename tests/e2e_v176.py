# v1.7.6 (parte 1): tela Carteira B3 + Rico — lê os Excel reais (pasta B3_DIR, fora do Git), confere e não grava nada.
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
        expect(page.locator('button:has-text("Aprovar e gravar")')).to_be_disabled()
        assert page.evaluate("JSON.stringify(window.__db)") == antes, 'gravou algo no banco!'
        tag = f'{w}px' + ('_zoom125' if z != 1 else '')
        page.screenshot(path=f'{PASTA}/{tag}_b3.png', full_page=True)
        if w > 600:
            for pr in page.evaluate(CHECAR): falhas.append(f'{tag}: {pr}')
        ctx.close()
    br.close()
for f in falhas: print('FALHA', f)
assert not erros, erros
assert not falhas, f'{len(falhas)} problema(s) de layout'
print('OK v1.7.6 B3/Rico:', len(TAMANHOS), 'prints em', PASTA)
