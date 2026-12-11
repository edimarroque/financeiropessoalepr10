// v1.6.12.2: alerta de cheque especial (puro, sem internet)
import assert from 'node:assert/strict';
import { alertasChequeEspecial } from '../js/calc.js';
import { textoChequeEspecial } from '../api/cron.js';

const contas = [
  { id: 'sal', nome: 'conta itau salario', tipo: 'banco', saldo_inicial: 1000, data_saldo: '2026-12-01', ativo: true },
  { id: 'pes', nome: 'conta itau pessoal', tipo: 'banco', saldo_inicial: 100, data_saldo: '2026-12-01', ativo: true },
  { id: 'din', nome: 'Dinheiro', tipo: 'banco', saldo_inicial: -50, data_saldo: '2026-12-01', ativo: true },
  { id: 'tic', nome: 'Ticket', tipo: 'banco', saldo_inicial: -10, data_saldo: '2026-12-01', ativo: true, fora_patrimonio: true },
  { id: 'rico', nome: 'Rico', tipo: 'corretora', saldo_inicial: -1, data_saldo: '2026-12-01', ativo: true },
];
const cartoes = [{ id: 'xp', nome: 'XP', conta_pagamento_id: 'pes' }];
const L = (o) => ({ situacao: 'pendente', cartao_id: null, conta_destino_id: null, ...o });
const ref = '2026-12-11';

// 1) tudo positivo → nenhum alerta
assert.deepEqual(alertasChequeEspecial(contas, [], cartoes, { ref }), []);

// 2) pessoal vai ficar negativa em 15/12 por um boleto e uma fatura do cartão pago por ela
let lancs = [
  L({ tipo: 'saida', conta_id: 'pes', valor: 80, data_pagamento: '2026-12-13' }),
  L({ tipo: 'saida', cartao_id: 'xp', conta_id: null, valor: 70, data_pagamento: '2026-12-15' }),
  L({ tipo: 'saida', conta_id: 'pes', valor: 999, data_pagamento: '2026-12-30' }),         // fora dos 7 dias
  L({ tipo: 'saida', conta_id: 'pes', valor: 999, data_pagamento: '2026-11-01' }),         // pendente muito antigo: ignora
];
let a = alertasChequeEspecial(contas, lancs, cartoes, { ref });
assert.equal(a.length, 1);
assert.equal(a[0].conta.id, 'pes');
assert.equal(a[0].saldoHoje, 100);
assert.equal(a[0].menor, -50);
assert.equal(a[0].quando, '2026-12-15');
assert.equal(a[0].jaNegativa, false);
assert.equal(a[0].doadora.conta.id, 'sal');
assert.equal(a[0].doadora.transferir, 50);

// 3) já negativa hoje (pago) e salário com pouca sobra
lancs = [
  L({ tipo: 'saida', conta_id: 'pes', valor: 300, data_pagamento: '2026-12-05', situacao: 'pago' }),
  L({ tipo: 'saida', conta_id: 'sal', valor: 950, data_pagamento: '2026-12-12' }),
];
a = alertasChequeEspecial(contas, lancs, cartoes, { ref });
assert.equal(a.length, 1);
assert.equal(a[0].saldoHoje, -200);
assert.equal(a[0].jaNegativa, true);
assert.equal(a[0].doadora.sobra, 50);
assert.equal(a[0].doadora.transferir, 50);
const txt = textoChequeEspecial(a, ref);
assert.match(txt, /conta itau pessoal<\/b> está negativa/);
assert.match(txt, /Transfira <b>R\$\s50,00<\/b> da conta itau salario/);
assert.match(txt, /ainda faltam R\$\s150,00/);
assert.doesNotMatch(txt, /Dinheiro|Ticket|Rico/);

// 4) transferência pendente que cobre o buraco antes → sem alerta
lancs = [
  L({ tipo: 'saida', conta_id: 'pes', valor: 150, data_pagamento: '2026-12-14' }),
  L({ tipo: 'transferencia', conta_id: 'sal', conta_destino_id: 'pes', valor: 100, data_pagamento: '2026-12-12' }),
];
assert.deepEqual(alertasChequeEspecial(contas, lancs, cartoes, { ref }), []);
console.log('cheque.test ok');
