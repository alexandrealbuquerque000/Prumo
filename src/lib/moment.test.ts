// Testes da v2.3: base do momento — total só para visualizar (efêmero,
// nunca salvo), soma salva só como referência a conferir ao reabrir e
// distribuição sem vendas independente do total.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Asset } from '../types';
import { calcPortfolio, postAportePct } from './domain';
import {
  baseForCalc,
  momentBase,
  needsFreshnessCheck,
  sanitizeViewTotal,
  viewTotalDiffersFromSaved,
} from './moment';
import { emptyState, exampleState, exportJSON } from './storage';
import { validateState } from './validation';

const TOL = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };

function asset(partial: Partial<Asset> & { id: string; name: string }): Asset {
  return {
    ticker: '',
    group: 'Pós-fixada',
    sector: 'CDB',
    currency: 'BRL',
    valueBRL: null,
    currentPct: null,
    idealPct: 0,
    ...partial,
  };
}

// Carteira com valores salvos somando R$ 10.000 (60% × 40%, metas 50/50).
const comValores = (): Asset[] => [
  asset({ id: 'a', name: 'Ativo A', valueBRL: 6000, idealPct: 50 }),
  asset({ id: 'b', name: 'Ativo B', valueBRL: 4000, idealPct: 50 }),
];

// Mesma carteira só em % (nenhum valor salvo).
const soPct = (): Asset[] => [
  asset({ id: 'a', name: 'Ativo A', currentPct: 60, idealPct: 50 }),
  asset({ id: 'b', name: 'Ativo B', currentPct: 40, idealPct: 50 }),
];

test('ao reabrir, soma salva velha NÃO vira base: é só referência a conferir', () => {
  // Sessão nova: sem total digitado e sem conferência.
  const base = momentBase(comValores(), null, false);
  assert.equal(base.total, null);
  assert.equal(base.source, 'nenhuma');
  assert.equal(base.savedSum, 10000); // referência exibível, não base
  assert.equal(baseForCalc(base), 0);
  assert.equal(needsFreshnessCheck(base, 2, false), true);
  // Dispensar o aviso nesta sessão não inventa base.
  assert.equal(needsFreshnessCheck(base, 2, true), false);
  assert.equal(momentBase(comValores(), null, false).total, null);
});

test('conferir a posição usa a soma salva só nesta sessão', () => {
  const base = momentBase(comValores(), null, true);
  assert.equal(base.total, 10000);
  assert.equal(base.source, 'soma-conferida');
  assert.equal(needsFreshnessCheck(base, 2, false), false);
  // Carteira só em %: conferir não cria total do nada.
  const semValores = momentBase(soPct(), null, true);
  assert.equal(semValores.total, null);
  assert.equal(semValores.source, 'nenhuma');
  assert.equal(needsFreshnessCheck(semValores, 2, false), true);
});

test('valor total agora (só para visualizar) é a base e vence a soma salva', () => {
  const base = momentBase(comValores(), 120000, false);
  assert.equal(base.total, 120000);
  assert.equal(base.source, 'visualizacao');
  assert.equal(base.savedSum, 10000);
  assert.equal(needsFreshnessCheck(base, 2, false), false);
  // Também funciona em carteira só em %.
  assert.equal(momentBase(soPct(), 50000, false).total, 50000);
});

test('total de visualização inválido é ignorado, sem quebrar', () => {
  for (const v of [null, undefined, 0, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(sanitizeViewTotal(v), null);
    assert.equal(momentBase(comValores(), v ?? null, false).source, 'nenhuma');
  }
});

test('viewTotalDiffersFromSaved: só quando digitado e longe da soma salva', () => {
  assert.equal(viewTotalDiffersFromSaved(momentBase(comValores(), 120000, false)), true);
  assert.equal(viewTotalDiffersFromSaved(momentBase(comValores(), 10000, false)), false);
  assert.equal(viewTotalDiffersFromSaved(momentBase(comValores(), 10000.005, false)), false);
  assert.equal(viewTotalDiffersFromSaved(momentBase(comValores(), null, true)), false);
  assert.equal(viewTotalDiffersFromSaved(momentBase(soPct(), 50000, false)), true);
});

test('sem vendas não depende do total: % × metas + aporte bastam', () => {
  const semBase = calcPortfolio(soPct(), 0, 2000, TOL);
  const comTotal = calcPortfolio(soPct(), 120000, 2000, TOL);
  // Só B está abaixo da meta: recebe os R$ 2.000 nos dois casos.
  assert.equal(semBase.rows[1].buyNoSell, 2000);
  assert.deepEqual(
    semBase.rows.map((r) => r.buyNoSell),
    comTotal.rows.map((r) => r.buyNoSell),
  );
});

test('com vendas e % após aporte usam o total só para visualizar', () => {
  // Carteira só em % (60/40, metas 50/50), total agora R$ 10.000, aporte 0:
  // vender R$ 1.000 de A e comprar R$ 1.000 de B.
  const base = momentBase(soPct(), 10000, false);
  const calc = calcPortfolio(soPct(), baseForCalc(base), 0, TOL);
  assert.equal(calc.rows[0].tradeWithSell, -1000);
  assert.equal(calc.rows[1].tradeWithSell, 1000);
  assert.equal(calc.rows[0].currentValue, 6000); // estimado sobre o total do momento
  // Com aporte de R$ 2.000 sem vendas, B vai de 40% para 50% do total+aporte.
  const comAporte = calcPortfolio(soPct(), 10000, 2000, TOL);
  assert.equal(postAportePct(comAporte.rows[1], 10000, 2000), 50);
});

test('total de visualização nunca entra no estado salvo nem no export', () => {
  for (const state of [emptyState(), exampleState()]) {
    assert.equal('viewTotal' in state, false);
    assert.equal(exportJSON(state).includes('viewTotal'), false);
  }
  // Arquivo com um campo de total de visualização: ignorado na leitura,
  // carteira/planos/tolerâncias/tema intactos (v2.3 não muda o formato).
  const state = exampleState();
  const comCampoExtra = { ...state, viewTotal: 999999, totalAgora: 888888 };
  const result = validateState(comCampoExtra);
  assert.equal(result.ok, true);
  assert.deepEqual(result.state!.assets, state.assets);
  assert.deepEqual(result.state!.plans, state.plans);
  assert.deepEqual(result.state!.tolerances, state.tolerances);
  assert.equal(result.state!.theme, state.theme);
  assert.equal('viewTotal' in result.state!, false);
});
