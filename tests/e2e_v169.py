# v1.6.9 (etapa 1): cofrinho com rendimento automático (CDI do Banco Central simulado), Ver cálculo,
# saldo real → rendimento real + sugestão de % só com confirmação. Prints em 1280/1440/1920 e zoom 125%.
# Banco simulado (tests/mock-supabase.js), sem dados reais e sem internet.
import json, os, sys, datetime
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:8765/'
PASTA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/prints_v169'
os.makedirs(PASTA, exist_ok=True)
erros, pedidos = [], []

def feriado(d):
    return d.strftime('%m-%d') in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25')
def cdi(ini, fim):
    out, d = [], ini
    while d <= fim:
        if d.weekday() < 5 and not feriado(d): out.append({'data': d.isoformat(), 'valor': 0.055131})
        d += datetime.timedelta(days=1)
    return out
HOJE = datetime.date.today()
def api(route):
    req = route.request
    if '/api/indices' in req.url:
        pedidos.append(json.loads(req.post_data or '{}'))
        fim = HOJE - datetime.timedelta(days=1)
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({
            'CDI': cdi(datetime.date(2026, 9, 1), fim), 'SELIC': cdi(datetime.date(2026, 9, 1), fim), 'IPCA': [{'data': '2026-10-01', 'valor': 0.09}]}))
    route.fulfill(status=200, content_type='application/json', body='{"ok":true}')

def ir(page, rota):
    page.evaluate(f"location.hash='#/{rota}'"); page.wait_for_timeout(300)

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
    page.click('[data-cofrinho]')
    m = page.locator('.modal')
    expect(m.get_by_role('heading')).to_have_text('Novo cofrinho / caixinha')
    m.locator('[name=nome]').fill('Caixinha Reserva MP'); m.locator('[name=inst]').fill('Mercado Pago')
    expect(m.locator('[name=auto]')).to_be_checked()
    m.locator('[name=meta]').fill('5.000,00')
    m.locator('[name=aplicado]').fill('1.000,00'); m.locator('[name=dataApl]').fill('2026-10-01')
    m.get_by_role('button', name='Salvar').click()
    expect(page.locator('.toast').last).to_contain_text('Cofrinho salvo')
    assert pedidos and pedidos[-1]['desde'] <= '2026-10-01', pedidos
    db = page.evaluate('window.__db')
    inv = db['investimentos'][0]
    assert inv['indexador'] == 'CDI' and float(inv['percentual']) == 100 and inv['cofrinho'] is True and inv['dias_uteis'] is True, inv
    h = db['investimentos_historico'][0]; assert h['tipo'] == 'aporte' and h['data'] == '2026-10-01', h
    assert len(db['indices_bcb']) > 40, len(db['indices_bcb'])
    linha = page.locator('tr[data-inv]').first
    expect(linha).to_contain_text('🤖 automático'); expect(linha).to_contain_text('100% do CDI')
    expect(linha).to_contain_text('sem conferência'); expect(linha).to_contain_text('meta')
    expect(page.locator('[data-indices]')).to_contain_text('CDI 0,0551% ao dia')
    # valor calculado = 1000 × (1 + 0,00055131)^(dias úteis após 01/10 até hoje)
    esperado = page.evaluate("""async () => { const r = await import('/js/rendimento.js'); let n = 0;
      for (let d = r.somaDia('2026-10-01', 1); d <= new Date().toISOString().slice(0,10); d = r.somaDia(d, 1)) if (r.diaUtil(d)) n++;
      return Math.round(1000 * Math.pow(1.00055131, n) * 100) / 100; }""")
    txt = '{:,.2f}'.format(esperado).replace(',', 'X').replace('.', ',').replace('X', '.')
    expect(linha).to_contain_text(txt)
    page.screenshot(path=f'{PASTA}/investimentos_1280.png', full_page=True)

    # Ver cálculo
    page.click('[data-calculo]')
    m = page.locator('.modal'); m.locator('[data-calc-aba=dia]').click()
    expect(m).to_contain_text('Dia a dia'); expect(m).to_contain_text('Ainda sem saldo real')
    expect(m.locator('[data-linhas] tr').first).to_contain_text('CDI 0,0551%')
    expect(m).to_contain_text('aporte +')
    page.screenshot(path=f'{PASTA}/ver_calculo_1280.png')
    m.locator('[data-fechar]').click()

    # Saldo real maior → diferença vira rendimento real e app sugere ajustar o % (só com confirmação)
    page.click('[data-atualizar]')
    m = page.locator('.modal')
    real = round(1000 + (esperado - 1000) * 1.03, 2)
    m.locator('[name=v]').fill('5000'); expect(m.locator('[data-aviso-saldo]')).to_contain_text('Diferença grande')
    m.locator('[name=v]').fill('500'); expect(m.locator('[data-aviso-saldo]')).to_contain_text('Menor que o total aportado')
    m.locator('[name=v]').fill(str(real).replace('.', ','))
    expect(m.locator('[data-dif]')).to_contain_text('+'); expect(m.locator('[data-aviso-saldo]')).to_have_text('')
    m.get_by_role('button', name='Salvar').click()
    conf = page.locator('.modal', has_text='Ajustar a regra?')
    expect(conf).to_be_visible()
    expect(conf).to_contain_text('103')
    conf.get_by_role('button', name='Manter 100,00%').click()
    db = page.evaluate('window.__db')
    assert float(db['investimentos'][0]['percentual']) == 100, 'não pode mudar sem confirmar'
    assert any(x['tipo'] == 'saldo' and abs(float(x['valor_atual']) - real) < 0.001 for x in db['investimentos_historico'])
    expect(page.locator('tr[data-inv]').first).to_contain_text('conferido')
    expect(page.locator('tr[data-inv]').first).to_contain_text('{:,.2f}'.format(real).replace(',', 'X').replace('.', ',').replace('X', '.'))
    page.click('[data-calculo]')
    m = page.locator('.modal'); m.locator('[data-calc-aba=dia]').click()
    expect(m).to_contain_text('Conferências (saldo real)'); expect(m.locator('.linha-conferida').first).to_be_visible()
    page.set_viewport_size({'width': 1440, 'height': 900}); page.screenshot(path=f'{PASTA}/ver_calculo_conferido_1440.png'); page.set_viewport_size({'width': 1280, 'height': 900})
    m.locator('[data-sugerir]').click()
    conf = page.locator('.modal', has_text='Ajustar a regra?')
    conf.get_by_role('button', name='Ajustar para').click()
    expect(page.locator('.toast').last).to_contain_text('Regra ajustada')
    p2 = float(page.evaluate('window.__db')['investimentos'][0]['percentual'])
    assert 102.5 < p2 < 103.5, p2

    # aporte com data própria + resgate
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[name=v]').fill('500'); m.locator('[name=lancar]').uncheck()
    m.get_by_role('button', name='Salvar').click(); page.wait_for_timeout(300)
    db = page.evaluate('window.__db')
    assert [x['tipo'] for x in db['investimentos_historico']].count('aporte') == 2
    lin = page.locator('tr[data-inv]').first
    expect(lin).to_contain_text('{:,.2f}'.format(real + 500).replace(',', 'X').replace('.', ',').replace('X', '.'))
    expect(lin).not_to_contain_text('+-'); expect(lin.locator('td').nth(3)).not_to_contain_text('-')

    # vários aportes antigos de uma vez (com as datas)
    page.click('[data-aporte]')
    m = page.locator('.modal'); m.locator('[data-varios] summary').click()
    m.locator('[name=varios]').fill('15/10/2026 200,00\n03/11/2026 R$ 1.000,00\n10/11/2026 resgate 100\nlinha ruim')
    expect(m.locator('[data-varios-prev]')).to_contain_text('2 aporte(s)')
    expect(m.locator('[data-varios-prev]')).to_contain_text('1 linha(s) não entendida(s)')
    m.get_by_role('button', name='Salvar').click()
    page.locator('.modal', has_text='Linhas não entendidas').get_by_role('button', name='Continuar').click()
    expect(page.locator('.toast').last).to_contain_text('3 movimento(s)')
    db = page.evaluate('window.__db')
    assert sorted(x['data'] for x in db['investimentos_historico'] if x['tipo'] in ('aporte', 'resgate'))[:4] == ['2026-10-01', '2026-10-15', '2026-11-03', '2026-11-10']

    # Ver cálculo: gráficos (aporte × rendimento, evolução + projeção), mês a mês
    page.click('[data-calculo]')
    m = page.locator('.modal')
    # saldo real de hoje ficou abaixo do total aportado (aportes antigos lançados depois): o app avisa
    expect(m.locator('[data-suspeita]')).to_contain_text('menor que o total aportado')
    m.locator('[data-calc-aba=grafico]').click()
    expect(m).to_contain_text('Aportes × rendimento por mês'); expect(m).to_contain_text('Evolução e projeção')
    expect(m.locator('svg.grafico')).to_have_count(2)
    m.locator('[data-proj-anos]').select_option('5'); expect(m).to_contain_text('Em 5 anos')
    m.locator('[data-proj-aporte]').fill('300'); m.locator('[data-proj-aporte]').press('Tab'); expect(m).to_contain_text('R$ 300,00 por mês')
    expect(m).to_contain_text('Meta R$ 5.000,00')
    page.set_viewport_size({'width': 1440, 'height': 1000}); page.wait_for_timeout(200)
    page.screenshot(path=f'{PASTA}/ver_calculo_graficos_1440.png')
    m.locator('[data-calc-aba=mes]').click()
    expect(m.locator('tbody tr')).to_have_count(2)
    expect(m.locator('tfoot')).to_contain_text('Total')
    page.screenshot(path=f'{PASTA}/ver_calculo_mes_1440.png')
    m.locator('[data-calc-aba=dia]').click(); expect(m).to_contain_text('Dia a dia')
    page.set_viewport_size({'width': 1280, 'height': 900})
    m.locator('[data-fechar]').click()

    # patrimônio inclui o cofrinho
    page.click('[data-aba=visao]'); expect(page.locator('#tela')).to_contain_text('Investido')

    # prints da aba nos tamanhos pedidos
    page.click('[data-aba=investimentos]')
    for (w, hh, z) in [(1280, 800, 1), (1440, 900, 1), (1920, 1080, 1), (1280, 800, 1.25), (1920, 1080, 1.25)]:
        page.set_viewport_size({'width': round(w / z), 'height': round(hh / z)})
        page.evaluate(f"document.body.style.zoom = '{z}'") if z != 1 else page.evaluate("document.body.style.zoom = ''")
        page.wait_for_timeout(200)
        page.screenshot(path=f'{PASTA}/investimentos_{w}{"_zoom125" if z != 1 else ""}.png', full_page=True)
        W = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        assert W <= 1, f'rolagem horizontal em {w} zoom {z}: {W}px'
    page.evaluate("document.body.style.zoom = ''")
    page.set_viewport_size({'width': 1280, 'height': 900})
    page.click('[data-cofrinho]'); page.wait_for_timeout(200)
    page.screenshot(path=f'{PASTA}/form_cofrinho_1280.png')
    br.close()

assert not erros, erros
print('e2e_v169 ok — prints em', PASTA)
