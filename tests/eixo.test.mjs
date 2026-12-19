// v1.6.12.8: marcas do eixo Y sem rótulos embolados
import assert from 'node:assert/strict';
globalThis.window = { addEventListener() {} }; globalThis.document = { addEventListener() {}, querySelector() { return null; } };
const { marcasEixo } = await import('../js/components/graficos.js');
const e = marcasEixo(-644, 15872.3);
assert.ok(e.marcas.includes(0)); assert.ok(e.min <= -644 && e.max >= 15872.3);
const passo = e.marcas[1] - e.marcas[0];
assert.ok(e.marcas.every((v, i) => i === 0 || Math.abs(v - e.marcas[i - 1] - passo) < 1e-6), 'passo igual');
assert.ok(passo >= 4000, 'nenhum rótulo perto do outro: ' + e.marcas);
assert.deepEqual(marcasEixo(0, 100).marcas, [0, 25, 50, 75, 100]);
assert.deepEqual(marcasEixo(0, 1).marcas, [0, 0.25, 0.5, 0.75, 1]);
assert.ok(marcasEixo(-5000, 1000).marcas.includes(0));
console.log('eixo OK', e.marcas.join(' '));
