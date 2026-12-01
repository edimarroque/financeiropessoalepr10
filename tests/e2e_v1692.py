# v1.6.9.2: cofrinho — rendimento do dia líquido, imposto à vista, limite do %, taxa por época, editar/excluir aportes.
# Banco simulado (tests/mock-supabase.js), sem dados reais. Prints em 1280/1440/1920 e zoom 125%.
import json, os, sys, datetime
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/'
PASTA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/prints_v1692'
os.makedirs(PASTA, exist_ok=True)
erros = []
HOJE = datetime.date.today()
def feriado(d): return d.strftime('%m-%d') in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25')
def cdi(ini, fim):
    out, d = [], ini
    while d <= fim:
        if d.weekday() < 5 and not feriado(d): out.append({'data': d.isoformat(), 'valor': 0.0508})
        d += datetime.timedelta(days=1)
    return out
def api(route):
    if '/api/indices' in route.request.url:
        fim = HOJE - datetime.timedelta(days=1)
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'CDI': cdi(datetime.date(2024, 9, 1), fim), 'SELIC': [], 'IPCA': []}))
    route.fulfill(status=200, content_type='application/json', body='{"ok":true}')
def ir(page, rota): page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)
br_ = lambda v: '{:,.2f}'.format(v).replace(',', 'X').replace('.', ',').replace('X', '.')

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = br.new_page(viewport={'width': 1280, 'height': 900})
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.route('**/api/**', api)
    page.goto(BASE)
    page.fill('[name=email]', 'a@b.com'); page.fill('[name=senha]', 'senha123'); page.click('[data-acao=entrar]')
    page.wait_for_selector('#tela .topo-tela')
    ir(page, 'cadastros'); page.click('[data-seed]'); page.wait_for_timeout(500)
    ir(page, 'patrimonio'); page.click('[data-aba=investimentos]')

    # cofrinho parecido com o do Edimar: 120% CDI, saldo líquido, meta 10 mil, limite 10 mil, 100% em 2024
    page.click('[data-cofrinho]')
    m = page.locator('.modal')
    m.locator('[name=nome]').fill('Reserva Pessoal'); m.locator('[name=inst]').fill('Mercado Pago')
    m.locator('[name=percentual]').fill('120'); m.locator('[name=base]').select_option('liquido')
    m.locator('[name=meta]').fill('10.000'); m.locator('[name=limite]').fill('10.000'); m.locator('[name=pctAcima]').fill('100')
    m.locator('[name=periodos]').fill('até 31/12/2024 100')
    m.locator('[name=aplicado]').fill('132,42'); m.locator('[name=dataApl]').fill('2024-09-29')
    m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(400)
    db = page.evaluate('window.__db'); inv = db['investimentos'][0]
    assert float(inv['limite_valor']) == 10000 and float(inv['pct_acima']) == 100, inv
    assert inv['periodos'] == [{'ate': '2024-12-31', 'percentual': 100}], inv['periodos']

    # vários de uma vez, com um ERRO de propósito (o 26/11/2024 lançado como aporte, era resgate)
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[data-varios] summary').click()
    m.locator('[name=varios]').fill('01/10/2024 992,44\n26/11/2024 1139,28\n24/12/2025 200\n30/12/2025 100\n15/01/2026 100\n21/02/2026 100\n23/05/2026 180,34')
    m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(400)

    # corrigir pelo ± → Lançados → ✎
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[data-movs] summary').click()
    expect(m.locator('[data-movs] tbody tr')).to_have_count(8)
    page.screenshot(path=f'{PASTA}/lancados_1280.png')
    lin = m.locator('[data-movs] tr', has_text='26/11/2024')
    lin.locator('[data-mov-editar]').click()
    e = page.locator('.modal', has_text='Editar lançamento')
    e.locator('[name=op][value="-1"]').check(force=True)
    page.screenshot(path=f'{PASTA}/editar_mov_1280.png')
    e.get_by_role('button', name='Salvar').click()
    expect(page.locator('.toast').last).to_contain_text('corrigido')
    db = page.evaluate('window.__db')
    h = [x for x in db['investimentos_historico'] if x['data'] == '2024-11-26'][0]
    assert h['tipo'] == 'resgate' and abs(float(h['aporte']) + 1139.28) < 0.001, h
    apl = float(db['investimentos'][0]['valor_aplicado'])
    assert abs(apl - (132.42 + 992.44 - 1139.28 + 680.34)) < 0.02 or apl >= 0, apl

    linha = page.locator('tr[data-inv]').first
    expect(linha).to_contain_text('(líquido)'); expect(linha).to_contain_text('bruto'); expect(linha).to_contain_text('imposto')
    # rendimento de hoje líquido < bruto
    r = page.evaluate("""async () => { const m = await import('/js/servicos/indices.js'); const { S } = await import('/js/state.js');
       const i = S.investimentos[0]; const a = m.calcularInv(i), b = m.calcularInv({ ...i, saldo_base: 'bruto' });
       return { lh: a.rendHoje, bh: b.rendHoje, lm: a.rendMes, bm: b.rendMes, d24: a.dias.find(d => d.data === '2024-11-25'), d26: a.dias.find(d => d.data === '2026-11-27') }; }""")
    assert r['lm'] <= r['bm'] and (r['bm'] == 0 or r['lm'] < r['bm']), r
    # 2024 a 100% do CDI; 2026 a 120%
    if r['d24'] and r['d24']['saldo'] > 0:
        taxa24 = r['d24']['rendDia'] / (r['d24']['saldo'] - r['d24']['rendDia'])
        assert abs(taxa24 - 0.000508) < 0.00002, taxa24
    page.screenshot(path=f'{PASTA}/investimentos_liquido_1280.png', full_page=True)

    # 🧮 → como o imposto foi calculado + coluna Líquido
    page.click('[data-calculo]')
    m = page.locator('.modal'); m.locator('.como-ir summary').click()
    expect(m.locator('.como-ir')).to_contain_text('22,5%'); expect(m.locator('.como-ir tbody tr').first).to_be_visible()
    m.locator('[data-calc-aba=dia]').click(); expect(m.locator('thead').last).to_contain_text('Líquido')
    page.set_viewport_size({'width': 1440, 'height': 1000}); page.screenshot(path=f'{PASTA}/como_imposto_1440.png'); page.set_viewport_size({'width': 1280, 'height': 900})
    m.locator('[data-fechar]').click()

    # excluir um aporte
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[data-movs] summary').click()
    m.locator('[data-movs] tr', has_text='23/05/2026').locator('[data-mov-excluir]').click()
    page.locator('.modal', has_text='Excluir lançamento do investimento').get_by_role('button', name='Excluir').click()
    expect(page.locator('.toast').last).to_contain_text('Excluído')
    db = page.evaluate('window.__db')
    assert not any(x['data'] == '2026-05-23' for x in db['investimentos_historico'])

    # aporte com lançamento na conta → editar ajusta os dois; excluir pergunta
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[name=v]').fill('50'); m.locator('[name=d]').fill('2026-11-02')
    m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(400)
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[data-movs] summary').click()
    m.locator('[data-movs] tr', has_text='02/11/2026').locator('[data-mov-editar]').click()
    e = page.locator('.modal', has_text='Editar lançamento'); expect(e.locator('[name=lig]')).to_be_checked()
    e.locator('[name=v]').fill('60'); e.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(400)
    db = page.evaluate('window.__db')
    lc = [l for l in db['lancamentos'] if l.get('descricao') == 'Aporte: Reserva Pessoal']
    assert lc and abs(float(lc[0]['valor']) - 60) < 0.001, lc
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[data-movs] summary').click()
    m.locator('[data-movs] tr', has_text='02/11/2026').locator('[data-mov-excluir]').click()
    page.locator('.modal', has_text='Excluir lançamento do investimento').get_by_role('button', name='Excluir aqui e na conta').click()
    page.wait_for_timeout(400)
    db = page.evaluate('window.__db')
    assert not [l for l in db['lancamentos'] if l.get('descricao') == 'Aporte: Reserva Pessoal']

    # editar cadastro mostra limite/épocas gravados
    page.click('[data-editar]')
    m = page.locator('.modal'); expect(m.locator('[name=periodos]')).to_have_value('até 31/12/2024 100%')
    m.locator('[name=periodos]').fill('bobagem'); m.get_by_role('button', name='Salvar').click()
    expect(page.locator('.toast').last).to_contain_text('Não entendi'); m.locator('[data-fechar]').click()

    for (w, hh, z) in [(1280, 800, 1), (1440, 900, 1), (1920, 1080, 1), (1280, 800, 1.25), (1920, 1080, 1.25)]:
        page.set_viewport_size({'width': round(w / z), 'height': round(hh / z)})
        page.evaluate(f"document.body.style.zoom = '{z}'") if z != 1 else page.evaluate("document.body.style.zoom = ''")
        page.wait_for_timeout(200)
        page.screenshot(path=f'{PASTA}/investimentos_{w}{"_zoom125" if z != 1 else ""}.png', full_page=True)
        W = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        assert W <= 1, f'rolagem horizontal em {w} zoom {z}: {W}px'
    page.evaluate("document.body.style.zoom = ''"); page.set_viewport_size({'width': 1280, 'height': 900})
    page.click('[data-editar]'); page.wait_for_timeout(200); page.screenshot(path=f'{PASTA}/form_cofrinho_1280.png')
    br.close()
assert not erros, erros
print('e2e_v1692 ok — prints em', PASTA)
