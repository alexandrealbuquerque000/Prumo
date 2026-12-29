// Testes das metas por nível e da migração v1 → v2 (node --test via tsx).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAllLevelGoals,
  applyLevelGoalToAssets,
  consistencyIssues,
  deriveGoalsFromAssets,
  emptyGoals,
  goalRows,
  normalizeLevelGoals,
  withGoal,
} from './goals';
import { alignmentScore, aporteToAlignNoSell, calcPortfolio, postAportePct } from './domain';
import { validateState } from './validation';
import { emptyState, exampleState } from './storage';
import { Asset, Tolerances } from '../types';

const TOL: Tolerances = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };

let seq = 0;
function asset(partial: Partial<Asset>): Asset {
  seq += 1;
  return {
    id: `g${seq}`,
    name: `Ativo ${seq}`,
    ticker: '',
    group: 'ETFs',
    sector: 'Multimercado',
    currency: 'BRL',
    valueBRL: null,
    currentPct: 0,
    idealPct: 0,
    ...partial,
  };
}
const approx = (a: number, b: number, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// Carteira de referência: RF 70 (Inflação 45 + Pós 25), RV 30
// (Ações 7 BRL, ETFs 14 USD, FIIs 8 BRL, Cripto 1 BRL).
function carteira(): Asset[] {
  return [
    asset({ group: 'Inflação', sector: 'Títulos públicos', currentPct: 40, idealPct: 45 }),
    asset({ group: 'Pós-fixada', sector: 'CDB', currentPct: 30, idealPct: 25 }),
    asset({ group: 'Ações', sector: 'Bancário', currentPct: 7, idealPct: 7 }),
    asset({ group: 'ETFs', sector: 'Multimercado', currency: 'USD', currentPct: 14, idealPct: 14 }),
    asset({ group: 'FIIs', sector: 'CRI', currentPct: 8, idealPct: 8 }),
    asset({ group: 'Criptomoedas', sector: 'DeFi', currentPct: 1, idealPct: 1 }),
  ];
}

test('derivar metas dos ativos: grupo, classificação, setor e moeda somam os ideais', () => {
  const goals = deriveGoalsFromAssets(carteira());
  approx(goals.group['Inflação']!, 45);
  approx(goals.group['Pré-fixada']!, 0);
  approx(goals.classification['Renda Fixa']!, 70);
  approx(goals.classification['Renda Variável']!, 30);
  approx(goals.currency.USD!, 14); // dolarização
  approx(goals.currency.BRL!, 86);
  approx(goals.sector['Títulos públicos']!, 45);
  approx(goals.sector['CRI']!, 8);
});

test('linhas por nível: atual × meta, desvio, checagem, semáforo e aporte', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 10000, 1000, TOL);
  const goals = deriveGoalsFromAssets(assets);

  const classes = goalRows('classificacao', calc, goals, TOL);
  const rf = classes.find((r) => r.key === 'Renda Fixa')!;
  approx(rf.currentPct, 70);
  approx(rf.goalPct!, 70);
  approx(rf.diffPp, 0);
  approx(rf.check, 1);
  assert.equal(rf.status, 'ok');
  // Aporte sem vendas agregado: só Inflação tem déficit (5 p.p.).
  approx(rf.buyNoSell, 1000);
  approx(rf.goalTradeWithSell!, 11000 * 0.7 - 10000 * 0.7);

  const moedas = goalRows('moeda', calc, goals, TOL);
  const usd = moedas.find((r) => r.key === 'USD')!;
  approx(usd.currentPct, 14);
  assert.equal(usd.detail, 'Dolarização');

  const setores = goalRows('setor', calc, goals, TOL);
  assert.equal(setores[0].key, 'Títulos públicos'); // ordenado pela meta
});

test('meta editada diverge: desvio/checagem usam a meta do nível e avisa', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 10000, 0, TOL);
  // Dolarização alvo sobe de 14% para 25% sem mexer nos ativos.
  const goals = withGoal(deriveGoalsFromAssets(assets), 'moeda', 'USD', 25);
  const usd = goalRows('moeda', calc, goals, TOL).find((r) => r.key === 'USD')!;
  approx(usd.effectiveGoalPct, 25);
  approx(usd.diffPp, 11);
  approx(usd.check, 14 / 25);
  assert.equal(usd.status, 'sub'); // 0,56 < 1/1,2
  approx(usd.divergencePp!, 11);
  const issues = consistencyIssues(calc, goals, TOL);
  assert.ok(issues.some((i) => i.message.includes('USD')));
  assert.ok(issues.some((i) => i.message.includes('moeda'))); // soma 111%
});

test('consistência: carteira coerente não gera aviso; soma ≠100 gera', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 10000, 0, TOL);
  assert.deepEqual(consistencyIssues(calc, deriveGoalsFromAssets(assets), TOL), []);

  const goals = withGoal(deriveGoalsFromAssets(assets), 'grupo', 'ETFs', 20);
  const issues = consistencyIssues(calc, goals, TOL);
  assert.ok(issues.some((i) => i.level === 'grupo' && i.message.includes('106')));
  // Classificação RV 30 × soma dos grupos RV (7+20+8+1=36) também diverge.
  assert.ok(issues.some((i) => i.message.includes('Renda Variável')));
});

test('meta sem ativo no recorte aparece e é avisada', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 10000, 0, TOL);
  const goals = withGoal(deriveGoalsFromAssets(assets), 'grupo', 'Pré-fixada', 10);
  const row = goalRows('grupo', calc, goals, TOL).find((r) => r.key === 'Pré-fixada')!;
  assert.equal(row.count, 0);
  approx(row.goalPct!, 10);
  assert.ok(
    consistencyIssues(calc, goals, TOL).some((i) => i.message.includes('sem nenhum ativo')),
  );
});

test('aplicar meta do nível aos ativos reescala proporcionalmente', () => {
  const assets = [
    asset({ group: 'ETFs', currency: 'USD', idealPct: 10, currentPct: 5 }),
    asset({ group: 'ETFs', currency: 'USD', idealPct: 30, currentPct: 5 }),
    asset({ group: 'Inflação', sector: 'Títulos públicos', idealPct: 60, currentPct: 90 }),
  ];
  // Meta de dolarização 20%: os dois USD (10+30) viram 5+15.
  const byId = applyLevelGoalToAssets('moeda', 'USD', 20, assets);
  approx(byId.get(assets[0].id)!, 5);
  approx(byId.get(assets[1].id)!, 15);
  assert.equal(byId.has(assets[2].id), false);

  // Todas as metas de grupo de uma vez.
  const goals = deriveGoalsFromAssets(assets);
  const all = applyAllLevelGoals('grupo', withGoal(goals, 'grupo', 'ETFs', 50), assets);
  approx(all.get(assets[0].id)! + all.get(assets[1].id)!, 50);
  approx(all.get(assets[2].id)!, 60);
});

test('normalizar metas do nível para 100% proporcionalmente', () => {
  let goals = emptyGoals();
  goals = withGoal(goals, 'moeda', 'BRL', 80);
  goals = withGoal(goals, 'moeda', 'USD', 40);
  const normalized = normalizeLevelGoals(goals, 'moeda');
  approx(normalized.currency.BRL!, 200 / 3);
  approx(normalized.currency.USD!, 100 / 3);
  // Nível sem meta definida fica como está.
  assert.deepEqual(normalizeLevelGoals(emptyGoals(), 'grupo'), emptyGoals());
});

test('índice de alinhamento e aporte para alinhar sem vender', () => {
  const assets = [
    asset({ currentPct: 70, idealPct: 50 }),
    asset({ currentPct: 30, idealPct: 50 }),
  ];
  const calc = calcPortfolio(assets, 1000, 0, TOL);
  approx(alignmentScore(calc.rows), 80); // desvio total 40 → 100−20
  // Diluir 70→50 exige (1000+A)·0,5 = 700 → A = 400.
  approx(aporteToAlignNoSell(calc.rows, 1000)!, 400);

  const fora = calcPortfolio(
    [asset({ currentPct: 10, idealPct: 0 }), asset({ currentPct: 90, idealPct: 100 })],
    1000,
    0,
    TOL,
  );
  assert.equal(aporteToAlignNoSell(fora.rows, 1000), null); // impossível sem vender

  const alinhada = calcPortfolio([asset({ currentPct: 100, idealPct: 100 })], 1000, 0, TOL);
  approx(alignmentScore(alinhada.rows), 100);
  approx(aporteToAlignNoSell(alinhada.rows, 1000)!, 0);
});

test('% após aporte sem vendas projeta a aproximação da meta', () => {
  const assets = [
    asset({ currentPct: 70, idealPct: 50 }),
    asset({ currentPct: 30, idealPct: 50 }),
  ];
  const calc = calcPortfolio(assets, 1000, 400, TOL);
  // Todo o aporte vai p/ subalocado: 700/1400 = 50% e 700/1400 = 50%.
  approx(postAportePct(calc.rows[0], 1000, 400), 50);
  approx(postAportePct(calc.rows[1], 1000, 400), 50);
});

test('migração v1 → v2: metas derivadas, tolerância de moeda e dados intactos', () => {
  const v2 = exampleState();
  // Reconstrói um estado v1 como o app antigo gravava (sem goals/currency).
  const v1 = JSON.parse(JSON.stringify(v2)) as Record<string, any>;
  v1.version = 1;
  delete v1.goals;
  delete v1.tolerances.currency;

  const result = validateState({ app: 'rebalanceia', exportedAt: 'x', state: v1 });
  assert.equal(result.ok, true, result.errors.join('; '));
  const migrated = result.state!;
  assert.equal(migrated.version, 2);
  assert.equal(migrated.assets.length, 36);
  approx(migrated.tolerances.currency, 1.2);
  approx(migrated.goals.classification['Renda Fixa']!, 70);
  approx(migrated.goals.classification['Renda Variável']!, 30);
  approx(migrated.goals.group['ETFs']!, 14);
  approx(migrated.goals.currency.USD!, 14);
  // Nenhum % ideal de ativo muda na migração.
  assert.deepEqual(
    migrated.assets.map((a) => a.idealPct),
    v2.assets.map((a) => a.idealPct),
  );
});

test('validação v2: meta inválida é rejeitada; envelope prumo aceito', () => {
  const base = JSON.parse(JSON.stringify(emptyState())) as Record<string, any>;
  const ruim = JSON.parse(JSON.stringify(base));
  ruim.goals.currency.USD = 150;
  assert.equal(validateState(ruim).ok, false);
  const desconhecida = JSON.parse(JSON.stringify(base));
  desconhecida.goals.group['Ouro'] = 5;
  assert.equal(validateState(desconhecida).ok, false);
  assert.equal(validateState({ app: 'prumo', state: base }).ok, true);
});
