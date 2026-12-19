# v1.6.11.1: checklist de importações na tela Importar + faixa no Painel (banco simulado)
from playwright.sync_api import sync_playwright, expect
from datetime import date, timedelta

BASE = 'http://localhost:8765/'
erros = []
H = date.today()
ONTEM = (H - timedelta(days=1)).isoformat()
INI = (H - timedelta(days=70)).isoformat()


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(350)


def run(page, tag):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    page.evaluate(f"""(() => {{ const D = window.__db;
      D.contas = [{{ id: 'cs', user_id: 'u1', nome: 'conta itau salario', tipo: 'banco', ativo: true, saldo_inicial: 0, data_saldo: '{INI}', moeda: 'BRL' }},
                  {{ id: 'cp', user_id: 'u1', nome: 'conta itau pessoal', tipo: 'banco', ativo: true, saldo_inicial: 0, data_saldo: '{INI}', moeda: 'BRL' }}];
      D.cartoes = [{{ id: 'cx', user_id: 'u1', nome: 'Cartão XP', ativo: true, dia_fechamento: 8, dia_vencimento: 15, limite: 1000 }}];
      D.investimentos = [{{ id: 'mp', user_id: 'u1', nome: 'Caixinha Reserva', ativo: true, subtipo: 'Cofrinho/Caixinha', valor_atual: 100 }}];
      D.investimentos_historico = [];
      D.lotes_importacao = [{{ id: 'L1', user_id: 'u1', origem: 'extrato_pdf', descricao: 'Extrato salário', quantidade: 1, total: 10, conta_id: 'cs', periodo_ini: '{INI}', periodo_fim: '{ONTEM}', created_at: '{H.isoformat()}T10:00:00Z' }}];
      D.lancamentos = [{{ id: 'x1', user_id: 'u1', lote_id: 'L1', tipo: 'saida', conta_id: 'cs', valor: 10, situacao: 'pago', data_movimento: '{ONTEM}', data_pagamento: '{ONTEM}', descricao: 'PADARIA', descricao_original: 'PADARIA', metodo: '' }}];
    }})()""")
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarCadastros(), m.recarregarLancamentos(), m.recarregarLotes(), m.recarregarExtras()]))"); page.wait_for_timeout(500)
    antes = page.evaluate("JSON.stringify(window.__db.lancamentos)")
    ir(page, 'importar')
    ck = page.locator('[data-checklist]')
    expect(ck).to_contain_text('Checklist de importações')
    expect(ck.locator('[data-ck-contador]')).to_contain_text(' de ')
    # salário coberto até ontem → linha do dia 1 com ✅ Importado
    expect(ck.locator('.ck-ok').filter(has_text='conta itau salario').first).to_contain_text('Importado')
    pessoal = ck.locator('.ck-linha').filter(has_text='conta itau pessoal').first
    expect(pessoal.locator('[data-ck-trouxe]')).to_be_visible()
    page.screenshot(path=f'/tmp/v16111_checklist_{tag}.png', full_page=False)
    # Painel mostra a faixa
    ir(page, 'painel'); expect(page.locator('[data-checklist-painel]')).to_contain_text('para trazer')
    ir(page, 'importar')
    # 📥 Importar prepara a escolha do arquivo
    with page.expect_file_chooser() as fc:
        page.locator('[data-checklist] .ck-linha').filter(has_text='conta itau pessoal').first.locator('[data-ck-importar]').click()
    expect(page.locator('[data-nome]')).to_contain_text('extrato de conta itau pessoal')
    # ✅ Trouxe + Desfazer
    n0 = page.locator('[data-checklist] .ck-ok').count()
    page.locator('[data-checklist] .ck-linha').filter(has_text='conta itau pessoal').first.locator('[data-ck-trouxe]').click(); page.wait_for_timeout(400)
    expect(page.locator('[data-checklist] .ck-ok')).to_have_count(n0 + 1)
    expect(page.locator('[data-checklist] [data-ck-desfazer]')).to_have_count(1)
    page.locator('[data-checklist] [data-ck-desfazer]').click(); page.wait_for_timeout(400)
    expect(page.locator('[data-checklist] .ck-ok')).to_have_count(n0)
    # ⚙️ Ajustar: tira a conta pessoal
    page.click('[data-ck-ajustar]'); page.wait_for_timeout(200)
    page.locator('[data-aj-mostrar="conta:cp"]').uncheck(); page.click('[data-aj-salvar]'); page.wait_for_timeout(400)
    expect(page.locator('[data-checklist] .ck-linha').filter(has_text='conta itau pessoal')).to_have_count(0)
    page.click('[data-ck-ajustar]'); page.wait_for_timeout(200)
    page.locator('[data-aj-mostrar="conta:cp"]').check(); page.click('[data-aj-salvar]'); page.wait_for_timeout(400)
    # mês anterior
    page.click('[data-ck-mes="-1"]'); page.wait_for_timeout(200)
    page.click('[data-ck-mes="1"]'); page.wait_for_timeout(200)
    # nome abre o Histórico filtrado
    page.locator('[data-checklist] [data-ck-hist="conta:cs"]').first.click(); page.wait_for_timeout(400)
    expect(page.locator('[data-f=destino]')).to_have_value('conta:cs')
    assert page.evaluate("JSON.stringify(window.__db.lancamentos)") == antes, 'lançamentos alterados'
    page.evaluate("import('/js/prefs.js').then(m => m.salvarPrefs({ checklist: {} }))"); page.wait_for_timeout(200)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}'); pg.close()
    pg = b.new_page(viewport={'width': 390, 'height': 844}); run(pg, 'celular'); pg.close()
    b.close()
assert not erros, erros
print('e2e v1.6.11.1 OK')
