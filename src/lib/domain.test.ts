// Testes do núcleo de cálculo (node --test via tsx).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlanToAssets,
  byClassification,
  byGroup,
  calcPortfolio,
  checkRatio,
  currentPctOf,
  estimatedValue,
  simulate,
  suggestClassification,
  statusOf,
} from './domain';
import { Asset, Plan, Tolerances } from '../types';

const TOL: Tolerances = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };

let seq = 0;
function asset(partial: Partial<Asset>): Asset {
  seq += 1;
  const merged: Omit<Asset, 'classification'> & Partial<Pick<Asset, 'classification'>> = {
    id: `a${seq}`,
    name: `Ativo ${seq}`,
    ticker: '',
    group: 'ETFs',
    sector: 'Multimercado',
    currency: 'BRL',
    currentPct: 0,
    idealPct: 0,
    ...partial,
  };
  return {
    ...merged,
    classification: partial.classification ?? suggestClassification(merged),
  };
}

const approx = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('sem vendas: rateia o aporte proporcional ao déficit (fórmula J)', () => {
  // Déficits: A=30, B=10, C=0 (sobrealocado) → aporte 400 vira 300/100/0.
  const assets = [
    asset({ currentPct: 10, idealPct: 40 }),
    asset({ currentPct: 20, idealPct: 30 }),
    asset({ currentPct: 70, idealPct: 30 }),
  ];
  const calc = calcPortfolio(assets, 1000, 400, TOL);
  approx(calc.rows[0].buyNoSell, 300);
  approx(calc.rows[1].buyNoSell, 100);
  approx(calc.rows[2].buyNoSell, 0);
  approx(calc.totalBuyNoSell, 400);
});

test('sem vendas: sem déficit, ninguém recebe (não inventa compra)', () => {
  const assets = [asset({ currentPct: 100, idealPct: 100 })];
  const calc = calcPortfolio(assets, 1000, 500, TOL);
  approx(calc.totalBuyNoSell, 0);
});

test('com vendas: K = (P+A)·ideal − P·atual, negativo = vender', () => {
  const assets = [
    asset({ currentPct: 10, idealPct: 40 }),
    asset({ currentPct: 90, idealPct: 60 }),
  ];
  const calc = calcPortfolio(assets, 1000, 200, TOL);
  approx(calc.rows[0].tradeWithSell, 1200 * 0.4 - 1000 * 0.1); // 380
  approx(calc.rows[1].tradeWithSell, 1200 * 0.6 - 1000 * 0.9); // −180
  approx(calc.totalTradeWithSell, 200); // soma = aporte
});

test('com vendas sem aporte: compras e vendas se anulam', () => {
  const assets = [
    asset({ currentPct: 25, idealPct: 50 }),
    asset({ currentPct: 75, idealPct: 50 }),
  ];
  const calc = calcPortfolio(assets, 800, 0, TOL);
  approx(calc.totalTradeWithSell, 0);
  approx(calc.rows[0].tradeWithSell, 200);
});

test('% atual é a fonte única da posição (sem valor em moeda por ativo)', () => {
  const assets = [asset({ currentPct: 80 }), asset({ currentPct: 20 })];
  approx(currentPctOf(assets[0]), 80);
  approx(currentPctOf(assets[1]), 20);
  approx(currentPctOf(asset({ currentPct: null })), 0);
});

test('valor estimado = total opcional × % atual, e como ficaria com aporte', () => {
  approx(estimatedValue(120000, 80), 96000);
  const assets = [
    asset({ currentPct: 80, idealPct: 50 }),
    asset({ currentPct: 20, idealPct: 50 }),
  ];
  const calc = calcPortfolio(assets, 120000, 2000, TOL);
  approx(calc.rows[0].currentValue, 96000);
  approx(calc.rows[1].currentValue, 24000);
  // Sem vendas: só B compra os 2.000 → 26.000 (21,31% de 122.000).
  approx(calc.rows[1].afterNoSellValue, 26000);
  approx(calc.rows[1].afterNoSellPct!, (26000 / 122000) * 100);
  approx(calc.rows[0].afterNoSellValue, 96000);
  // Com vendas: cada um vai ao ideal sobre 122.000.
  approx(calc.rows[0].afterWithSellValue, 61000);
  approx(calc.rows[1].afterWithSellPct!, 50);
  // Sem total: estimado em R$ não é inventado e % após é null.
  const semTotal = calcPortfolio(assets, 0, 2000, TOL);
  assert.equal(semTotal.rows[0].afterNoSellPct, null);
  approx(semTotal.rows[1].buyNoSell, 2000); // distribuição não precisa do total
});

test('checagem: ideal 0 com posição não mascara (∞ e fora do plano)', () => {
  assert.equal(checkRatio(5, 0), Infinity);
  assert.equal(checkRatio(0, 0), 1);
  assert.equal(statusOf(5, 0, 1.5), 'fora-do-plano');
  assert.equal(statusOf(0, 0, 1.5), 'ok');
});

test('tolerância alerta sobre E subalocação, com folga simétrica', () => {
  // Tolerância 1.5: ok entre ideal/1.5 e ideal×1.5.
  assert.equal(statusOf(15, 10, 1.5), 'ok'); // exatamente no limite
  assert.equal(statusOf(15.1, 10, 1.5), 'sobre');
  assert.equal(statusOf(10 / 1.5, 10, 1.5), 'ok');
  assert.equal(statusOf(6, 10, 1.5), 'sub');
  assert.equal(statusOf(0, 10, 1.5), 'sub');
  assert.equal(statusOf(10, 10, 1.1), 'ok');
});

test('agregados por grupo e classificação somam % e distribuições', () => {
  const assets = [
    asset({ group: 'FIIs', currentPct: 30, idealPct: 8 }),
    asset({ group: 'FIIs', currentPct: 5.74, idealPct: 0 }),
    asset({ group: 'Inflação', currentPct: 0, idealPct: 45 }),
    asset({ group: 'Pós-fixada', currentPct: 36.6, idealPct: 25 }),
    asset({ group: 'ETFs', currentPct: 27.66, idealPct: 22 }),
  ];
  const calc = calcPortfolio(assets, 10000, 1000, TOL);
  const grupos = byGroup(calc.rows, TOL);
  const fiis = grupos.find((g) => g.key === 'FIIs')!;
  approx(fiis.currentPct, 35.74);
  approx(fiis.idealPct, 8);
  assert.equal(fiis.status, 'sobre');
  const classes = byClassification(calc.rows, TOL);
  const rf = classes.find((c) => c.key === 'Renda Fixa')!;
  const rv = classes.find((c) => c.key === 'Renda Variável')!;
  approx(rf.currentPct, 36.6);
  approx(rf.idealPct, 70);
  assert.equal(rf.status, 'sub'); // 36,6/70 < 1/1,1
  approx(rv.currentPct, 63.4);
  assert.equal(rv.status, 'sobre');
  // Distribuição com vendas agregada = soma dos K do grupo.
  approx(
    fiis.tradeWithSell,
    calc.rows.filter((r) => r.asset.group === 'FIIs').reduce((s, r) => s + r.tradeWithSell, 0),
  );
});

const DEFENSIVO: Plan = {
  id: 'defensivo',
  name: 'Defensivo',
  description: '',
  builtin: true,
  groups: {
    'Ações': 0,
    ETFs: 0,
    FIIs: 0,
    Criptomoedas: 5,
    'Pré-fixada': 0,
    'Inflação': 65,
    'Pós-fixada': 30,
  },
};

test('aplicar plano: desdobra por grupo proporcional ao ideal atual', () => {
  const assets = [
    asset({ group: 'Criptomoedas', idealPct: 0.9, currentPct: 2 }),
    asset({ group: 'Criptomoedas', idealPct: 0.1, currentPct: 0.7 }),
    asset({ group: 'Inflação', idealPct: 45, currentPct: 0 }),
    asset({ group: 'Pós-fixada', idealPct: 25, currentPct: 36.6 }),
    asset({ group: 'FIIs', idealPct: 8, currentPct: 35.74 }),
  ];
  const { newIdealById, unallocated } = applyPlanToAssets(DEFENSIVO, assets);
  approx(newIdealById.get(assets[0].id)!, 4.5);
  approx(newIdealById.get(assets[1].id)!, 0.5);
  approx(newIdealById.get(assets[2].id)!, 65);
  approx(newIdealById.get(assets[3].id)!, 30);
  approx(newIdealById.get(assets[4].id)!, 0);
  assert.equal(unallocated.length, 0);
  const soma = [...newIdealById.values()].reduce((s, v) => s + v, 0);
  approx(soma, 100);
});

test('aplicar plano: grupo sem ativo vira não alocado; ideal zerado usa % atual', () => {
  const assets = [
    asset({ group: 'Inflação', idealPct: 0, currentPct: 10 }),
    asset({ group: 'Inflação', idealPct: 0, currentPct: 30 }),
  ];
  const { newIdealById, unallocated } = applyPlanToAssets(DEFENSIVO, assets);
  approx(newIdealById.get(assets[0].id)!, 65 * 0.25);
  approx(newIdealById.get(assets[1].id)!, 65 * 0.75);
  // Criptomoedas 5% e Pós-fixada 30% não têm ativos.
  assert.deepEqual(
    unallocated.map((u) => u.group).sort(),
    ['Criptomoedas', 'Pós-fixada'],
  );
});

test('simulador: aportes + rentabilidade e mês da meta', () => {
  const r = simulate(
    { startingTotal: 1000, monthlyAporte: 100, months: 12, monthlyReturnPct: 0, goal: 2000 },
    [],
  );
  approx(r.finalBalance, 2200);
  approx(r.totalAported, 1200);
  approx(r.earnings, 0);
  assert.equal(r.goalMonth, 10);

  const comJuros = simulate(
    { startingTotal: 0, monthlyAporte: 100, months: 1, monthlyReturnPct: 10, goal: null },
    [],
  );
  approx(comJuros.finalBalance, 110);
  assert.equal(comJuros.goalMonth, null);
});

test('simulador: aportes sem vendas aproximam a alocação do ideal', () => {
  const assets = [
    asset({ currentPct: 100, idealPct: 50 }),
    asset({ currentPct: 0, idealPct: 50 }),
  ];
  const r = simulate(
    { startingTotal: 1000, monthlyAporte: 1000, months: 1, monthlyReturnPct: 0, goal: null },
    assets,
  );
  // Todo o aporte vai para o ativo subalocado: 1000/1000 → 50%/50%.
  approx(r.projectedPctById.get(assets[0].id)!, 50);
  approx(r.projectedPctById.get(assets[1].id)!, 50);
});
