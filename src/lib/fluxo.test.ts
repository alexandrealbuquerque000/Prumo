// Regressão do bug reportado em 29/12/2026 (v2.3.0): "informa o valor
// total agora, salva — fala que salvou mas na prática não salvou — e o
// programa NÃO redistribui nos ativos o valor estimado de cada um".
//
// Causa raiz: havia DUAS fontes da verdade por ativo (valor em R$ salvo
// × % atual editado). Com valor salvo presente, o % editado era ignorado
// no cálculo e a tabela mostrava o valor velho em vez do estimado sobre
// o total informado. Correção (v2.4): posição é só % atual; total é
// opcional/efêmero e estimado = total × % atual, recalculado na hora.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Asset } from '../types';
import { calcPortfolio, suggestClassification } from './domain';
import { baseForCalc, momentBase } from './moment';
import { applyDistribution, checkRegister } from './operations';
import { emptyState, loadState, saveState, STATE_KEY } from './storage';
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

test('BUG: editar % salva de verdade e total redistribui o estimado', () => {
  // Ele edita % atual A=80, B=20 (metas 50/50) e salva.
  const assets = [
    asset({ id: 'a', name: 'A', currentPct: 80, idealPct: 50 }),
    asset({ id: 'b', name: 'B', currentPct: 20, idealPct: 50 }),
  ];
  // Informa o valor total agora: 120.000 (opcional, só visualizar).
  const base = momentBase(120000);
  const calc = calcPortfolio(assets, baseForCalc(base), 2000, TOL);
  // % editado é o % usado (antes: valor velho mandava e vinha 60/40).
  assert.deepEqual(calc.rows.map((r) => r.currentPct), [80, 20]);
  // Estimado redistribuído na hora: total × % atual de cada ativo.
  assert.deepEqual(calc.rows.map((r) => r.currentValue), [96000, 24000]);
  // Com aporte de 2.000 sem vendas, B compra tudo: como ficaria.
  assert.equal(calc.rows[1].buyNoSell, 2000);
  assert.equal(calc.rows[1].afterNoSellValue, 26000);
  assert.ok(Math.abs(calc.rows[1].afterNoSellPct! - (26000 / 122000) * 100) < 1e-9);
  assert.equal(calc.rows[0].afterNoSellValue, 96000);
  // Distribuição coerente: compras somam o aporte; com vendas soma o aporte.
  assert.equal(calc.totalBuyNoSell, 2000);
  assert.ok(Math.abs(calc.totalTradeWithSell - 2000) < 1e-9);
});

test('editar % persiste: salvar e recarregar mantém % atual e meta', () => {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  try {
    const state = {
      ...emptyState(),
      assets: [
        asset({ id: 'a', name: 'A', currentPct: 80, idealPct: 50 }),
        asset({ id: 'b', name: 'B', currentPct: 20, idealPct: 50 }),
      ],
      aporte: 2000,
    };
    saveState(state);
    // O que foi gravado não tem valor em moeda por ativo nem total.
    const raw = store.get(STATE_KEY)!;
    assert.equal(raw.includes('valueBRL'), false);
    assert.equal(raw.includes('viewTotal'), false);
    const loaded = loadState();
    assert.deepEqual(
      loaded.assets.map((a) => [a.currentPct, a.idealPct]),
      [
        [80, 50],
        [20, 50],
      ],
    );
    assert.equal(loaded.aporte, 2000);
    // E o estimado recalcula igual depois de recarregar + informar total.
    const calc = calcPortfolio(loaded.assets, 120000, 2000, TOL);
    assert.deepEqual(calc.rows.map((r) => r.currentValue), [96000, 24000]);
  } finally {
    delete (globalThis as Record<string, unknown>).localStorage;
  }
});

test('compatibilidade: dados antigos com valor por ativo viram % na mesma proporção', () => {
  // Estado v4 como o da v2.3: valores salvos 6.000/4.000 e % editados
  // 80/20 que eram ignorados. Migração preserva a proporção efetiva
  // (60/40) sem quebrar; a partir daí, editar % passa a valer.
  const v4 = {
    ...emptyState(),
    version: 4,
    theme: 'escuro',
    tolerances: { classification: 1.1, group: 1.25, sector: 1.3, asset: 1.6, currency: 1.2 },
    assets: [
      { ...asset({ id: 'a', name: 'A', currentPct: 80, idealPct: 50 }), valueBRL: 6000 },
      { ...asset({ id: 'b', name: 'B', currentPct: 20, idealPct: 50 }), valueBRL: 4000 },
    ],
  };
  const result = validateState(v4);
  assert.equal(result.ok, true, result.errors.join('; '));
  const migrated = result.state!;
  assert.equal(migrated.version, 6);
  assert.deepEqual(migrated.assets.map((a) => a.currentPct), [60, 40]);
  assert.deepEqual(migrated.assets.map((a) => a.idealPct), [50, 50]);
  assert.equal('valueBRL' in migrated.assets[0], false);
  assert.deepEqual(migrated.plans, emptyState().plans);
  assert.equal(migrated.tolerances.group, 1.25);
  assert.equal(migrated.theme, 'escuro');
  // Agora ele edita para 80/20, salva, informa total: redistribui.
  const editados = migrated.assets.map((a, i) => ({ ...a, currentPct: i === 0 ? 80 : 20 }));
  const calc = calcPortfolio(editados, 120000, 0, TOL);
  assert.deepEqual(calc.rows.map((r) => r.currentValue), [96000, 24000]);
});

test('compatibilidade: ativo antigo sem valor contava 0% e continua 0%', () => {
  const v4 = {
    ...emptyState(),
    version: 4,
    assets: [
      { ...asset({ id: 'a', name: 'A', currentPct: 50, idealPct: 50 }), valueBRL: null },
      { ...asset({ id: 'b', name: 'B', currentPct: 50, idealPct: 50 }), valueBRL: 10000 },
    ],
  };
  const migrated = validateState(v4).state!;
  assert.deepEqual(migrated.assets.map((a) => a.currentPct), [0, 100]);
});

test('fluxo completo: % → total opcional → aporte → registrar → % novos coerentes', () => {
  const assets = [
    asset({ id: 'a', name: 'A', currentPct: 80, idealPct: 50 }),
    asset({ id: 'b', name: 'B', currentPct: 20, idealPct: 50 }),
  ];
  const total = 120000;
  const aporte = 2000;
  const calc = calcPortfolio(assets, total, aporte, TOL);
  const check = checkRegister(calc.rows, aporte, 'sem-vendas', total);
  assert.equal(check.ok, true);
  const depois = applyDistribution(assets, check.entries);
  // % novos = estimado depois ÷ (total+aporte), somando 100.
  const soma = depois.reduce((s, a) => s + (a.currentPct ?? 0), 0);
  assert.ok(Math.abs(soma - 100) < 1e-6, `soma ${soma}`);
  assert.ok(Math.abs(depois[0].currentPct! - (96000 / 122000) * 100) < 1e-6);
  assert.ok(Math.abs(depois[1].currentPct! - (26000 / 122000) * 100) < 1e-6);
  // Sem total, o mesmo fluxo em % continua exato (só não registra).
  const semTotal = calcPortfolio(assets, 0, aporte, TOL);
  assert.equal(semTotal.rows[1].buyNoSell, 2000);
  assert.equal(checkRegister(semTotal.rows, aporte, 'sem-vendas', null).ok, false);
});
