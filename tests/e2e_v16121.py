# v1.6.12.1: quadradinhos em R$ em cada caixinha (Coloquei · Rendeu · No mês/ano · Tenho hoje) + painel "Onde estou perdendo dinheiro"
from playwright.sync_api import sync_playwright, expect
from datetime import date

BASE = 'http://localhost:8765/'
erros = []
H = date.today()


def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)


SEED = """(() => {
  const I = window.__db.investimentos, Hs = window.__db.investimentos_historico, X = window.__db.indices_bcb;
  for (let d = new Date('2024-09-01T00:00:00Z'); d <= new Date(); d.setUTCDate(d.getUTCDate() + 1)) {
    const w = d.getUTCDay(); if (w && w < 6) X.push({ user_id: 'u1', serie: 'CDI', data: d.toISOString().slice(0, 10), valor: 0.0551 });
  }
  const base = { user_id: 'u1', ativo: true, classe: 'renda_fixa', subtipo: 'Cofrinho/Caixinha', moeda: 'BRL', indexador: 'CDI', dias_uteis: true, cobra_ir: true, cobra_iof: true };
  I.push({ ...base, id: 'b19', nome: 'Caixinha Edifício Márcia B19 - Nubank', instituicao: 'Nubank', percentual: 100, saldo_base: 'bruto', terceiro: true, terceiro_de: 'Predio B19', valor_atual: 0, valor_aplicado: 0, atualizado_em: '2026-12-02' });
  I.push({ ...base, id: 'res', nome: 'Caixinha - Reserva Pessoal - Mercado Pago', instituicao: 'Mercado Pago', percentual: 120, saldo_base: 'liquido', valor_atual: 0, valor_aplicado: 0, atualizado_em: '2026-11-30' });
  I.push({ user_id: 'u1', id: 'cdb', ativo: true, classe: 'renda_fixa', subtipo: 'CDB', moeda: 'BRL', nome: 'CDB Banco X', instituicao: 'XP', valor_atual: 1100, valor_aplicado: 1000, atualizado_em: '2026-11-30' });
  const h = (inv, data, tipo, v) => Hs.push({ id: inv + data + tipo + v, user_id: 'u1', investimento_id: inv, data, tipo, aporte: tipo === 'resgate' ? -v : v, valor_atual: 0, created_at: data });
  [['2024-09-25', 4000], ['2024-09-29', 4000], ['2024-10-01', 1000], ['2024-10-17', 1000], ['2024-11-29', 251.44]].forEach(([d, v]) => h('b19', d, 'aporte', v));
  [['2024-09-30', 1000], ['2024-10-21', 1000], ['2024-10-25', 447.39], ['2025-03-31', 1748.92], ['2025-04-28', 1752.78], ['2026-09-29', 200.52]].forEach(([d, v]) => h('b19', d, 'resgate', v));
  [['2025-01-10', 500], ['2026-12-05', 1800]].forEach(([d, v]) => h('res', d, 'aporte', v));
})()"""


def run(page, tag):
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    page.evaluate(SEED)
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarCadastros(), m.recarregarExtras()]))"); page.wait_for_timeout(500)
    ir(page, 'patrimonio'); page.click('[data-aba=investimentos]'); page.wait_for_timeout(400)
    b19 = page.locator('.inv-card[data-inv=b19]')
    expect(b19.locator('.inv-quad .q')).to_have_count(4)
    # Coloquei = 10.251,44 depositado − 6.149,61 retirado = 4.101,83 (líquido aplicado)
    expect(b19.locator('.q-col')).to_contain_text('4.101,83')
    expect(b19.locator('.q-col')).to_contain_text('10.251,44')
    expect(b19.locator('.q-col')).to_contain_text('6.149,61')
    expect(b19.locator('.q-hoje')).to_contain_text('se resgatar hoje recebo')   # RDB bruto: valor líquido de IR
    res = page.locator('.inv-card[data-inv=res]')
    expect(res.locator('.q-col')).to_contain_text('2.300,00')
    expect(res.locator('.q-rend')).to_contain_text('líquido')
    cdb = page.locator('.inv-card[data-inv=cdb]')
    expect(cdb.locator('.q-col')).to_contain_text('1.000,00'); expect(cdb.locator('.q-rend')).to_contain_text('100,00')
    expect(cdb.locator('.q-rend')).to_contain_text('+10,00% · desde o início')
    # topo mantém os totais juntos, com "Coloquei"
    expect(page.locator('#tela .resumo-linha').first).to_contain_text('Coloquei')
    expect(page.locator('[data-terceiros] .resumo-linha')).to_contain_text('4.101,83')
    # botões continuam funcionando
    b19.locator('[data-calculo]').click(); expect(page.locator('.modal')).to_be_visible(); page.keyboard.press('Escape'); page.wait_for_timeout(200)
    page.screenshot(path=f'/tmp/v16121_caixinhas_{tag}.png', full_page=True)
    # ---- Onde estou perdendo dinheiro ----
    ir(page, 'cadastros'); page.click('[data-seed]'); expect(page.get_by_text('39 categoria(s)').last).to_be_visible()
    ref = H.strftime('%Y-%m'); d = H.replace(day=1).isoformat()
    page.evaluate(f"""(() => {{ const L = window.__db.lancamentos, C = window.__db.categorias, conta = window.__db.contas[0].id;
      const cat = (n) => C.find(c => c.nome === n).id;
      const b = (id, desc, v, c) => L.push({{ id, user_id: 'u1', tipo: 'saida', conta_id: conta, valor: v, situacao: 'pago', data_movimento: '{d}', data_pagamento: '{d}', descricao: desc, descricao_original: desc, categoria_id: cat(c), metodo: '' }});
      b('p1', 'JUROS LIMITE DA CONTA', 212.66, 'Juros'); b('p2', 'IOF', 5.1, 'Juros'); b('p3', 'Multa por atraso', 3.56, 'Juros');
      b('p4', 'PADARIA DO ZE', 12, 'Padaria'); b('p5', 'PADARIA DO ZE', 12, 'Padaria'); b('p6', 'NETFLIX', 55.9, 'Assinaturas');
    }})()""")
    page.evaluate("import('/js/state.js').then(m => Promise.all([m.recarregarLancamentos(), m.recarregarCadastros()]))"); page.wait_for_timeout(400)
    page.evaluate(f"import('/js/state.js').then(m => {{ m.S.ano = {H.year}; m.S.mes = {H.month}; }})")
    ir(page, 'painel')
    expect(page.locator('[data-perdas]')).to_contain_text('233,32')   # 212,66 + 5,10 + 3,56 + 12 (duplicado)
    ir(page, 'perdas')
    expect(page.locator('#tela h1')).to_have_text('Onde estou perdendo dinheiro')
    expect(page.locator('.kpi').first).to_contain_text('233,32')
    expect(page.locator('[data-tipo=juros]')).to_contain_text('212,66')
    expect(page.locator('[data-tipo=duplicado]')).to_contain_text('PADARIA DO ZE (2×)')
    expect(page.locator('[data-assinaturas]')).to_contain_text('NETFLIX')
    page.screenshot(path=f'/tmp/v16121_perdas_{tag}.png', full_page=True)
    # É necessário para mim: some da lista, total cai, aparece em "Marcados"; desfazer volta
    page.locator('[data-tipo=duplicado] [data-nec]').click(); page.wait_for_timeout(400)
    expect(page.locator('[data-tipo=duplicado]')).to_have_count(0)
    expect(page.locator('.kpi').first).to_contain_text('221,32')
    expect(page.locator('[data-marcados]')).to_contain_text('PADARIA DO ZE')
    page.locator('[data-marcados] summary').click(); page.locator('[data-desfazer]').click(); page.wait_for_timeout(400)
    expect(page.locator('.kpi').first).to_contain_text('233,32')


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for larg, zoom in [(1280, 1), (1440, 1), (1920, 1), (1280, 1.25)]:
        pg = b.new_page(viewport={'width': int(larg / zoom), 'height': 900}, device_scale_factor=zoom)
        run(pg, f'{larg}{"_z125" if zoom != 1 else ""}'); pg.close()
    pg = b.new_page(viewport={'width': 390, 'height': 844}); run(pg, 'celular'); pg.close()
    b.close()
assert not erros, erros
print('e2e v1.6.12.1 OK')
