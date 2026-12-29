// Leitura de números digitados (pt-BR): ponto de milhar não vira decimal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNumberInput } from './format';

test('parseNumberInput: milhar com ponto, vírgula decimal e ponto decimal', () => {
  assert.equal(parseNumberInput('112.500'), 112500); // total agora, como no placeholder
  assert.equal(parseNumberInput('120.000'), 120000);
  assert.equal(parseNumberInput('1.234.567'), 1234567);
  assert.equal(parseNumberInput('1.234,56'), 1234.56);
  assert.equal(parseNumberInput('1234.56'), 1234.56);
  assert.equal(parseNumberInput('7,5'), 7.5);
  assert.equal(parseNumberInput('2000'), 2000);
  assert.equal(parseNumberInput('R$ 2.000'), 2000);
  assert.equal(parseNumberInput(''), null);
  assert.equal(Number.isNaN(parseNumberInput('abc')!), true);
});
