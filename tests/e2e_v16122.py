# v1.6.12.2: atualização ao vivo (Realtime) + manual "Como usar" em 8 passos
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/'
erros = []


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)


def run(page, tag):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    assert page.evaluate('window.__canais()') == 1, 'canal ao vivo não assinado'
    ir(page, 'cadastros'); page.click('[data-seed]'); page.wait_for_timeout(500)
    ir(page, 'lancamentos'); page.wait_for_timeout(5300)  # deixa passar o "eco" das gravações deste aparelho
    # simula um lançamento vindo do Telegram (grava direto no banco, sem passar pelo app) e o aviso do Realtime
    page.evaluate("""(() => { const c = window.__db.categorias.find((x) => x.tipo === 'saida'), conta = window.__db.contas[0];
      window.__db.lancamentos.push({ id: 'tg1', user_id: 'user-1', tipo: 'saida', descricao: 'MERCADO PELO TELEGRAM', valor: 87.5, categoria_id: c?.id,
        conta_id: conta?.id, data_movimento: new Date().toISOString().slice(0, 10), data_pagamento: new Date().toISOString().slice(0, 10), situacao: 'pago', metodo: 'Débito', created_at: new Date().toISOString() });
      window.__rt('lancamentos'); })()""")
    expect(page.locator('#tela')).to_contain_text('MERCADO PELO TELEGRAM', timeout=5000)
    expect(page.locator('.toast').last).to_contain_text('ao vivo')
    page.screenshot(path=f'/tmp/v16122_aovivo_{tag}.png')
    # janela aberta: espera fechar para atualizar
    page.locator('.fab, [data-novo]').first.click() if page.locator('[data-novo]').count() else None
    aberta = page.locator('.modal-fundo').count() > 0
    if aberta:
        page.evaluate("""(() => { window.__db.lancamentos.push({ ...window.__db.lancamentos.find((l) => l.id === 'tg1'), id: 'tg2', descricao: 'SEGUNDO DO TELEGRAM' }); window.__rt('lancamentos'); })()""")
        page.wait_for_timeout(2500)
        expect(page.locator('#tela')).not_to_contain_text('SEGUNDO DO TELEGRAM')
        page.keyboard.press('Escape'); page.wait_for_timeout(200)
        if page.locator('.modal-fundo').count(): page.locator('[data-fechar]').first.click()
        expect(page.locator('#tela')).to_contain_text('SEGUNDO DO TELEGRAM', timeout=6000)
    # manual
    ir(page, 'ajuda')
    expect(page.locator('.passo')).to_have_count(8)
    for t in ['Acompanhe cada conta', 'Histórico de importações', 'a confirmar', 'De terceiros', 'PIC', 'benefício', 'Modo privacidade', 'Atualização ao vivo', 'O bot aprende', 'cheque especial']:
        expect(page.locator('#tela')).to_contain_text(t)
    page.screenshot(path=f'/tmp/v16122_ajuda_{tag}.png', full_page=True)
    ir(page, 'novidades'); expect(page.locator('#tela')).to_contain_text('1.6.12.2')
    page.screenshot(path=f'/tmp/v16122_novidades_{tag}.png')
    page.evaluate("sessionStorage.clear()")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}'); pg.close()
    pg = b.new_page(viewport={'width': 390, 'height': 844}); run(pg, 'celular'); pg.close()
    b.close()
assert not erros, erros
print('e2e_v16122 OK')
