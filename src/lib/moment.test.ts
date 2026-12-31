// Testes da base do momento (v2.4): valor total agora opcional e
// efêmero (nunca salvo) redistribuindo o estimado de cada ativo
// (total × % atual); sem total, % e distribuição seguem exatos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Asset } from '../types';
import { calcPortfolio, postAportePct, suggestClassification } from './domain';
import {
  baseForCalc,
  momentBase,
  needsFreshnessCheck,
  sanitizeViewTotal,
} from './moment';
import { emptyState, exampleState, exportJSON } from './storage';
import { validateState } from './validation';

const TOL = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };

function asset(partial: Partial<Asset> & { id: string; name: string }): Asset {
  const merged: Omit<Asset, 'classification'> & Partial<Pick<Asset, 'classification'>> = {
    ticker: '',
    group: 'Pós-fixada',
    sector: 'CDB',
    currency: 'BRL',
    currentPct: null,
    idealPct: 0,
    ...partial,
  };
  return {
    ...merged,
    classification: partial.classification ?? suggestClassification(merged),
  };
}

// Carteira só em %: 60/40, metas 50/50.
const soPct = (): Asset[] => [
  asset({ id: 'a', name: 'Ativo A', currentPct: 60, idealPct: 50 }),
  asset({ id: 'b', name: 'Ativo B', currentPct: 40, idealPct: 50 }),
];

test('sem total informado: base desconhecida, aviso leve ao reabrir', () => {
  const base = momentBase(null);
  assert.equal(base.total, null);
  assert.equal(base.source, 'nenhuma');
  assert.equal(baseForCalc(base), 0);
  assert.equal(needsFreshnessCheck(base, 2, false), true);
  assert.equal(needsFreshnessCheck(base, 2, true), false); // dispensado
  assert.equal(needsFreshnessCheck(base, 0, false), false); // sem ativos
});

test('valor total agora é a base e redistribui o estimado por ativo', () => {
  const base = momentBase(120000);
  assert.equal(base.total, 120000);
  assert.equal(base.source, 'visualizacao');
  assert.equal(needsFreshnessCheck(base, 2, false), false);
  const calc = calcPortfolio(soPct(), baseForCalc(base), 0, TOL);
  assert.equal(calc.rows[0].currentValue, 72000); // 120.000 × 60%
  assert.equal(calc.rows[1].currentValue, 48000); // 120.000 × 40%
  // Trocar o total recalcula na hora, na mesma proporção dos %.
  const outro = calcPortfolio(soPct(), 10000, 0, TOL);
  assert.equal(outro.rows[0].currentValue, 6000);
  assert.equal(outro.rows[1].currentValue, 4000);
});

test('total inválido é ignorado, sem quebrar', () => {
  for (const v of [null, undefined, 0, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(sanitizeViewTotal(v), null);
    assert.equal(momentBase(v ?? null).source, 'nenhuma');
  }
});

test('sem vendas não depende do total: % × metas + aporte bastam', () => {
  const semBase = calcPortfolio(soPct(), 0, 2000, TOL);
  const comTotal = calcPortfolio(soPct(), 120000, 2000, TOL);
  assert.equal(semBase.rows[1].buyNoSell, 2000);
  assert.deepEqual(
    semBase.rows.map((r) => r.buyNoSell),
    comTotal.rows.map((r) => r.buyNoSell),
  );
});

test('com aporte, mostra como ficaria: estimado após e % após', () => {
  // Total 10.000, aporte 2.000 sem vendas: B compra tudo, 4.000 → 6.000
  // = 50% de 12.000; A fica 6.000 e é diluído para 50%.
  const calc = calcPortfolio(soPct(), 10000, 2000, TOL);
  assert.equal(calc.rows[1].afterNoSellValue, 6000);
  assert.equal(calc.rows[1].afterNoSellPct, 50);
  assert.equal(calc.rows[0].afterNoSellValue, 6000);
  assert.equal(calc.rows[0].afterNoSellPct, 50);
  assert.equal(postAportePct(calc.rows[1], 10000, 2000), 50);
  // Com vendas sem aporte: vender 1.000 de A, comprar 1.000 de B.
  const comVendas = calcPortfolio(soPct(), 10000, 0, TOL);
  assert.equal(comVendas.rows[0].tradeWithSell, -1000);
  assert.equal(comVendas.rows[1].tradeWithSell, 1000);
  assert.equal(comVendas.rows[0].afterWithSellValue, 5000);
});

test('total opcional nunca entra no estado salvo nem no export', () => {
  for (const state of [emptyState(), exampleState()]) {
    assert.equal('viewTotal' in state, false);
    assert.equal(exportJSON(state).includes('viewTotal'), false);
    assert.equal(exportJSON(state).includes('valueBRL'), false);
  }
  // Arquivo com campo de total: ignorado, resto intacto.
  const state = exampleState();
  const result = validateState({ ...state, viewTotal: 999999, totalAgora: 888888 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.state!.assets, state.assets);
  assert.deepEqual(result.state!.plans, state.plans);
  assert.deepEqual(result.state!.tolerances, state.tolerances);
  assert.equal(result.state!.theme, state.theme);
  assert.equal('viewTotal' in result.state!, false);
});
