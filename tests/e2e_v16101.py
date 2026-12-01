# v1.6.10.1: conta de benefício (ex.: Ticket Alimentação) fora do patrimônio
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
    ids = page.evaluate("window.__db.contas.map(c => c.id)")
    # duas contas com saldo: uma normal (1000) e uma benefício (500)
    page.evaluate(f"Object.assign(window.__db.contas.find(c => c.id === '{ids[0]}'), {{saldo_inicial: 1000}}); Object.assign(window.__db.contas.find(c => c.id === '{ids[1]}'), {{saldo_inicial: 500}})")
    ir(page, 'painel'); ir(page, 'cadastros')
    page.locator(f'[data-linha="{ids[1]}"]').click()
    page.fill('.modal [name=saldo]', '500,00'); page.check('.modal [name=fora]')
    page.screenshot(path=f'/tmp/v16101_form_{larg}.png')
    page.click('.modal .btn-primario')
    page.wait_for_timeout(600)
    assert page.evaluate(f"window.__db.contas.find(c => c.id === '{ids[1]}').fora_patrimonio") is True
    expect(page.locator('.selo-benef')).to_have_count(1)
    ir(page, 'painel')
    kpi = page.locator('.kpi-contas').first
    expect(kpi).to_contain_text('1.000,00'); expect(kpi).to_contain_text('500,00 em benefícios')
    page.screenshot(path=f'/tmp/v16101_painel_{larg}.png')
    ir(page, 'patrimonio')
    expect(page.locator('.kpi-saldo')).to_contain_text('1.000,00')
    expect(page.locator('.kpi-contas')).to_contain_text('em benefícios (fora)')
    page.screenshot(path=f'/tmp/v16101_patrimonio_{larg}.png')


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}')
        pg.close()
    b.close()
print('ERROS', erros or 'nenhum')
assert not erros
print('E2E V1.6.10.1 OK')
