// Testes da classificação inteligente por comportamento (v2.5):
// cada ativo tem RF/RV próprio, independente do grupo — SGOV (ETF de
// Treasuries curtíssimos) conta como Renda Fixa. Sugestão automática
// por grupo/setor/nome/ticker, escolha do usuário prevalece, migração
// v5 → v6 infere sem quebrar carteira/planos/tolerâncias/tema, e a
// redistribuição do nível classificação usa o comportamento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byClassification, calcPortfolio, suggestClassification } from './domain';
import { deriveGoalsFromAssets, goalRows, redistributeLevelGoal } from './goals';
import { validateState } from './validation';
import { exampleState } from './storage';
import { Asset, Tolerances } from '../types';

const TOL: Tolerances = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };
const approx = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

let seq = 0;
function asset(partial: Partial<Asset>): Asset {
  seq += 1;
  const merged: Omit<Asset, 'classification'> & Partial<Pick<Asset, 'classification'>> = {
    id: `c${seq}`,
    name: `Ativo ${seq}`,
    ticker: '',
    group: 'ETFs',
    sector: 'Multimercado',
    currency: 'USD',
    currentPct: 0,
    idealPct: 0,
    ...partial,
  };
  return { ...merged, classification: partial.classification ?? suggestClassification(merged) };
}

test('sugestão: ETF de Treasuries/bonds → RF; ETF de ações/ouro → RV', () => {
  const etf = (name: string, ticker: string, sector = 'Multimercado') =>
    suggestClassification({ name, ticker, group: 'ETFs', sector });
  assert.equal(etf('iShares 0-3 Month Treasury', 'SGOV'), 'Renda Fixa');
  assert.equal(etf('SGOV', 'SGOV', 'Títulos públicos'), 'Renda Fixa');
  assert.equal(etf('iShares 20+ Year Treasury', 'TLT'), 'Renda Fixa');
  assert.equal(etf('Vanguard Total World Bond', 'BNDW'), 'Renda Fixa'); // nome manda no Multimercado
  assert.equal(etf('Fundo de Tesouro Selic', 'XYZ11'), 'Renda Fixa');
  assert.equal(etf('ETF Renda Fixa IPCA', 'B5P211'), 'Renda Fixa');
  assert.equal(etf('Genérico', 'ABCD11', 'Títulos públicos'), 'Renda Fixa'); // setor
  assert.equal(etf('Vanguard Total World Stock', 'VT'), 'Renda Variável');
  assert.equal(etf('Schwab US Dividend Equity', 'SCHD'), 'Renda Variável');
  assert.equal(etf('iShares Gold', 'IAU', 'Commodities'), 'Renda Variável');
  assert.equal(etf('Genérico', 'ABCD11'), 'Renda Variável'); // Multimercado sem sinal de bond
});

test('sugestão: grupos clássicos seguem o comportamento esperado', () => {
  const s = (group: Asset['group'], sector: string, name = 'X') =>
    suggestClassification({ name, ticker: '', group, sector });
  assert.equal(s('Pós-fixada', 'CDB', 'CDB Banco Inter'), 'Renda Fixa');
  assert.equal(s('Inflação', 'Títulos públicos', 'Tesouro IPCA+ 2029'), 'Renda Fixa');
  assert.equal(s('Pré-fixada', 'Títulos públicos', 'Tesouro Prefixado'), 'Renda Fixa');
  assert.equal(s('Ações', 'Bancário', 'Banco do Brasil'), 'Renda Variável');
  assert.equal(s('FIIs', 'CRI', 'Capitania Securities II FII'), 'Renda Variável');
  assert.equal(s('Criptomoedas', 'DeFi', 'Bitcoin'), 'Renda Variável');
});

// Carteira do exemplo dele: SGOV no grupo ETFs, mas comportamento RF.
function carteiraSGOV(): Asset[] {
  return [
    asset({ name: 'iShares 0-3 Month Treasury', ticker: 'SGOV', sector: 'Títulos públicos', currentPct: 10, idealPct: 12 }),
    asset({ name: 'Vanguard Total World Stock', ticker: 'VT', currentPct: 20, idealPct: 18 }),
    asset({ name: 'Tesouro IPCA+ 2029', group: 'Inflação', sector: 'Títulos públicos', currency: 'BRL', currentPct: 70, idealPct: 70 }),
  ];
}

test('SGOV-ETF conta como RF no % atual e na meta derivada', () => {
  const assets = carteiraSGOV();
  assert.equal(assets[0].group, 'ETFs');
  assert.equal(assets[0].classification, 'Renda Fixa');
  const calc = calcPortfolio(assets, 0, 0, TOL);
  const classes = byClassification(calc.rows, TOL);
  const rf = classes.find((c) => c.key === 'Renda Fixa')!;
  const rv = classes.find((c) => c.key === 'Renda Variável')!;
  approx(rf.currentPct, 80); // SGOV 10 + Tesouro 70
  approx(rf.idealPct, 82); // meta derivada: SGOV 12 + Tesouro 70
  approx(rv.currentPct, 20);
  approx(rv.idealPct, 18);
  const goals = deriveGoalsFromAssets(assets);
  approx(goals.classification['Renda Fixa'], 82);
  approx(goals.group.ETFs, 30); // grupo não muda: SGOV+VT seguem ETFs
  const rows = goalRows('classificacao', calc, TOL);
  approx(rows.find((r) => r.key === 'Renda Fixa')!.goalPct, 82);
});

test('redistribuir a meta RF usa o comportamento (SGOV entra no recorte)', () => {
  const assets = carteiraSGOV();
  const r = redistributeLevelGoal('classificacao', 'Renda Fixa', 90, assets, true);
  const novo = (a: Asset) => r.newIdealById.get(a.id)!;
  // RF 82 → 90 proporcional: SGOV 12×90/82, Tesouro 70×90/82; VT compensa p/ 10.
  approx(novo(assets[0]), (12 * 90) / 82);
  approx(novo(assets[2]), (70 * 90) / 82);
  approx(novo(assets[1]), 10);
  approx(r.sumAfter, 100);
  // Sem compensar: só o recorte RF muda, VT fica nos 18.
  const r2 = redistributeLevelGoal('classificacao', 'Renda Fixa', 90, assets, false);
  assert.equal(r2.newIdealById.has(assets[1].id), false);
  approx(r2.sumAfter, 108);
});

test('migração v5 → v6: infere comportamento, resto intacto', () => {
  const v5 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  v5.version = 5;
  v5.theme = 'escuro';
  v5.tolerances = { classification: 1.1, group: 1.25, sector: 1.3, asset: 1.6, currency: 1.2 };
  for (const a of v5.assets) delete a.classification; // formato antigo não tinha o campo
  const result = validateState({ app: 'prumo', state: v5 });
  assert.equal(result.ok, true, result.errors.join('; '));
  const migrated = result.state!;
  assert.equal(migrated.version, 6);
  assert.equal(migrated.theme, 'escuro');
  assert.equal(migrated.tolerances.group, 1.25);
  assert.deepEqual(migrated.plans.map((p) => p.name), ['Padrão']);
  const byTicker = new Map(migrated.assets.map((a) => [a.ticker, a]));
  assert.equal(byTicker.get('SGOV')!.classification, 'Renda Fixa');
  assert.equal(byTicker.get('TLT')!.classification, 'Renda Fixa');
  assert.equal(byTicker.get('BNDW')!.classification, 'Renda Fixa');
  assert.equal(byTicker.get('VT')!.classification, 'Renda Variável');
  assert.equal(byTicker.get('IAU')!.classification, 'Renda Variável');
  assert.equal(byTicker.get('CPTS11')!.classification, 'Renda Variável'); // FII de CRI = RV
  // Metas intactas; RF derivada agora inclui os ETFs de bonds (70+4+3).
  approx(deriveGoalsFromAssets(migrated.assets).classification['Renda Fixa'], 77);
});

test('v6: escolha do usuário prevalece sobre a sugestão; inválida é rejeitada', () => {
  const v6 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  const sgov = v6.assets.find((a: any) => a.ticker === 'SGOV');
  sgov.classification = 'Renda Variável'; // ele quis assim: respeita
  const ok = validateState(v6);
  assert.equal(ok.ok, true, ok.errors.join('; '));
  assert.equal(ok.state!.assets.find((a) => a.ticker === 'SGOV')!.classification, 'Renda Variável');

  const ruim = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  ruim.assets[0].classification = 'Renda Mista';
  assert.equal(validateState(ruim).ok, false);
});

test('exemplo nasce com SGOV/TLT/bonds em RF e VT/IAU em RV', () => {
  const byTicker = new Map(exampleState().assets.map((a) => [a.ticker, a]));
  assert.equal(byTicker.get('SGOV')!.classification, 'Renda Fixa');
  assert.equal(byTicker.get('TFLO')!.classification, 'Renda Fixa');
  assert.equal(byTicker.get('VT')!.classification, 'Renda Variável');
  assert.equal(byTicker.get('SCHD')!.classification, 'Renda Variável');
});
