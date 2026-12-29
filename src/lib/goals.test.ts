// Testes das metas coerentes entre níveis (v2.1) e das migrações
// v1/v2 → v3 (node --test via tsx).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveGoalsFromAssets,
  goalRows,
  normalizeAssetGoals,
  planGroupsFromAssets,
  redistributeLevelGoal,
  sumWarnings,
} from './goals';
import {
  DEFAULT_PLAN,
  alignmentScore,
  applyPlanToAssets,
  aporteToAlignNoSell,
  calcPortfolio,
  patrimonyOf,
  postAportePct,
} from './domain';
import { validateState } from './validation';
import { emptyState, exampleState } from './storage';
import { Asset, Plan, Tolerances } from '../types';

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

test('patrimônio é sempre a soma dos valores dos ativos (sem manual)', () => {
  const assets = [
    asset({ valueBRL: 1000 }),
    asset({ valueBRL: 2500.5 }),
    asset({ valueBRL: null, currentPct: 50 }),
  ];
  approx(patrimonyOf(assets), 3500.5);
  approx(patrimonyOf([]), 0);
  // Carteira só em %: patrimônio 0 até cadastrar valores.
  approx(patrimonyOf([asset({ currentPct: 100 })]), 0);
});

test('meta derivada de cada nível = soma das metas dos ativos', () => {
  const goals = deriveGoalsFromAssets(carteira());
  approx(goals.group['Inflação'], 45);
  approx(goals.group['Pré-fixada'], 0); // sem ativo: 0, não some
  approx(goals.classification['Renda Fixa'], 70);
  approx(goals.classification['Renda Variável'], 30);
  approx(goals.currency.USD, 14); // dolarização derivada
  approx(goals.currency.BRL, 86);
  approx(goals.sector['Títulos públicos'], 45);
  approx(goals.sector['CRI'], 8);
  // Todos os níveis somam o mesmo total (o das metas dos ativos).
  const total = carteira().reduce((s, a) => s + a.idealPct, 0);
  approx(Object.values(goals.group).reduce((s, v) => s + v, 0), total);
  approx(Object.values(goals.classification).reduce((s, v) => s + v, 0), total);
  approx(Object.values(goals.currency).reduce((s, v) => s + v, 0), total);
  approx(Object.values(goals.sector).reduce((s, v) => s + v, 0), total);
});

test('linhas por nível: meta derivada, desvio, checagem, semáforo e aporte', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 10000, 1000, TOL);

  const classes = goalRows('classificacao', calc, TOL);
  const rf = classes.find((r) => r.key === 'Renda Fixa')!;
  approx(rf.currentPct, 70);
  approx(rf.goalPct, 70);
  approx(rf.diffPp, 0);
  approx(rf.check, 1);
  assert.equal(rf.status, 'ok');
  // Aporte sem vendas agregado: só Inflação tem déficit (5 p.p.).
  approx(rf.buyNoSell, 1000);
  approx(rf.tradeWithSell, 11000 * 0.7 - 10000 * 0.7);

  const moedas = goalRows('moeda', calc, TOL);
  const usd = moedas.find((r) => r.key === 'USD')!;
  approx(usd.currentPct, 14);
  approx(usd.goalPct, 14);
  assert.equal(usd.detail, 'Dolarização');

  const setores = goalRows('setor', calc, TOL);
  assert.equal(setores[0].key, 'Títulos públicos'); // ordenado pela meta

  // Grupo sem ativo aparece com meta 0 e contagem 0.
  const grupos = goalRows('grupo', calc, TOL);
  const pre = grupos.find((r) => r.key === 'Pré-fixada')!;
  assert.equal(pre.count, 0);
  approx(pre.goalPct, 0);
});

test('semáforo de cada nível usa a tolerância do nível sobre a meta derivada', () => {
  // RF atual 84 × meta derivada 70 → checagem 1,2 > tolerância 1,1: sobre.
  const assets = [
    asset({ group: 'Inflação', sector: 'Títulos públicos', currentPct: 84, idealPct: 70 }),
    asset({ group: 'Ações', sector: 'Bancário', currentPct: 16, idealPct: 30 }),
  ];
  const calc = calcPortfolio(assets, 10000, 0, TOL);
  const rf = goalRows('classificacao', calc, TOL).find((r) => r.key === 'Renda Fixa')!;
  assert.equal(rf.status, 'sobre');
  const rv = goalRows('classificacao', calc, TOL).find((r) => r.key === 'Renda Variável')!;
  assert.equal(rv.status, 'sub'); // 16/30 < 1/1,1
});

test('editar nível superior redistribui proporcionalmente e soma bate com o alvo', () => {
  const assets = [
    asset({ group: 'ETFs', currency: 'USD', idealPct: 10, currentPct: 5 }),
    asset({ group: 'ETFs', currency: 'USD', idealPct: 30, currentPct: 5 }),
    asset({ group: 'Inflação', sector: 'Títulos públicos', idealPct: 60, currentPct: 90 }),
  ];
  // Dolarização 40% → 20%: os dois USD (10+30) viram 5+15 (proporção 1:3).
  const r = redistributeLevelGoal('moeda', 'USD', 20, assets, false);
  approx(r.newIdealById.get(assets[0].id)!, 5);
  approx(r.newIdealById.get(assets[1].id)!, 15);
  assert.equal(r.newIdealById.has(assets[2].id), false); // fora do recorte intacto
  approx(r.sumBefore, 100);
  approx(r.sumAfter, 80); // sem compensar, a soma sai de 100% (prévia mostra)
  assert.equal(r.compensated, false);
});

test('editar com compensação mantém 100% e preserva proporções dos dois lados', () => {
  const assets = carteira(); // RF 70 (45+25), RV 30 (7+14+8+1)
  const r = redistributeLevelGoal('classificacao', 'Renda Fixa', 80, assets, true);
  assert.equal(r.compensated, true);
  approx(r.sumAfter, 100);
  const novo = (a: Asset) => r.newIdealById.get(a.id)!;
  // RF: 45:25 dentro de 80; RV: 7:14:8:1 dentro de 20.
  approx(novo(assets[0]), (45 / 70) * 80);
  approx(novo(assets[1]), (25 / 70) * 80);
  approx(novo(assets[2]), (7 / 30) * 20);
  approx(novo(assets[3]), (14 / 30) * 20);
  // Depois de aplicar, os níveis derivados batem com o alvo.
  const aplicados = assets.map((a) => ({ ...a, idealPct: novo(a) }));
  const goals = deriveGoalsFromAssets(aplicados);
  approx(goals.classification['Renda Fixa'], 80);
  approx(goals.classification['Renda Variável'], 20);
  approx(goals.group['Inflação'] + goals.group['Pós-fixada'], 80);
});

test('redistribuir com metas zeradas usa % atual; tudo zero, partes iguais', () => {
  const assets = [
    asset({ group: 'FIIs', sector: 'CRI', idealPct: 0, currentPct: 10 }),
    asset({ group: 'FIIs', sector: 'CRI', idealPct: 0, currentPct: 30 }),
    asset({ group: 'Inflação', sector: 'Títulos públicos', idealPct: 100, currentPct: 60 }),
  ];
  const r = redistributeLevelGoal('grupo', 'FIIs', 8, assets, false);
  approx(r.newIdealById.get(assets[0].id)!, 2); // 10:30
  approx(r.newIdealById.get(assets[1].id)!, 6);

  const zerados = [
    asset({ group: 'FIIs', sector: 'CRI', idealPct: 0, currentPct: 0 }),
    asset({ group: 'FIIs', sector: 'CRI', idealPct: 0, currentPct: 0 }),
  ];
  const r2 = redistributeLevelGoal('grupo', 'FIIs', 10, zerados, false);
  approx(r2.newIdealById.get(zerados[0].id)!, 5);
  approx(r2.newIdealById.get(zerados[1].id)!, 5);
});

test('compensar é impossível sem ativos fora do recorte', () => {
  const assets = [asset({ group: 'Inflação', sector: 'Títulos públicos', idealPct: 100 })];
  const r = redistributeLevelGoal('classificacao', 'Renda Fixa', 80, assets, true);
  assert.equal(r.compensated, false);
  approx(r.sumAfter, 80);
});

test('normalização reescala as metas dos ativos para 100% proporcionalmente', () => {
  const assets = [asset({ idealPct: 80 }), asset({ idealPct: 40 })];
  const normalized = normalizeAssetGoals(assets);
  approx(normalized.get(assets[0].id)!, 200 / 3);
  approx(normalized.get(assets[1].id)!, 100 / 3);
  // Já somando 100 ou tudo zero: nada a fazer (sem correção silenciosa).
  assert.equal(normalizeAssetGoals([asset({ idealPct: 100 })]).size, 0);
  assert.equal(normalizeAssetGoals([asset({ idealPct: 0 })]).size, 0);
});

test('avisos restantes são só as somas (níveis não divergem mais)', () => {
  const ok = calcPortfolio(carteira(), 10000, 0, TOL);
  assert.deepEqual(sumWarnings(ok), []);

  const fora = carteira();
  fora[0] = { ...fora[0], idealPct: 55 }; // metas somam 110
  const warnings = sumWarnings(calcPortfolio(fora, 10000, 0, TOL));
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes('110'));
});

test('aplicar plano gera metas de ativo coerentes em todos os níveis', () => {
  const assets = carteira();
  const { newIdealById, unallocated } = applyPlanToAssets(DEFAULT_PLAN, assets);
  assert.equal(unallocated.length, 0);
  const aplicados = assets.map((a) => ({ ...a, idealPct: newIdealById.get(a.id) ?? a.idealPct }));
  const goals = deriveGoalsFromAssets(aplicados);
  // Grupo derivado = % do plano; classificação = soma dos grupos.
  for (const [group, pct] of Object.entries(DEFAULT_PLAN.groups)) {
    approx(goals.group[group as keyof typeof goals.group], pct);
  }
  approx(goals.classification['Renda Fixa'], 70);
  approx(goals.classification['Renda Variável'], 30);
  approx(aplicados.reduce((s, a) => s + a.idealPct, 0), 100);
});

test('salvar carteira como plano captura a alocação derivada por grupo', () => {
  const groups = planGroupsFromAssets(carteira());
  approx(groups['Inflação'], 45);
  approx(groups['Pós-fixada'], 25);
  approx(groups['ETFs'], 14);
  approx(groups['Pré-fixada'], 0);
  approx(Object.values(groups).reduce((s, v) => s + v, 0), 100);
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

// --- Migrações -----------------------------------------------------------

const PLANO_USMLE_FABRICA: Plan = {
  id: 'plano-usmle',
  name: 'USMLE',
  description:
    'Plano defensivo/liquidez para a fase do USMLE: Renda Fixa 95% × Renda Variável 5% (só criptomoedas).',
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

test('estado novo: só o plano Padrão embutido, sem USMLE', () => {
  const state = emptyState();
  assert.equal(state.version, 4);
  assert.deepEqual(
    state.plans.map((p) => p.name),
    ['Padrão'],
  );
  assert.equal(exampleState().plans.length, 1);
});

test('migração v2 → v4: descarta manual/metas independentes, ativos prevalecem', () => {
  const v2 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  v2.version = 2;
  v2.patrimonyMode = 'manual';
  v2.manualPatrimony = 999999;
  // Metas de nível divergentes das dos ativos: devem ser descartadas.
  v2.goals = {
    classification: { 'Renda Fixa': 10, 'Renda Variável': 90 },
    group: { ETFs: 99 },
    sector: { CRI: 50 },
    currency: { BRL: 1, USD: 99 },
  };
  v2.plans = [structuredClone(DEFAULT_PLAN), structuredClone(PLANO_USMLE_FABRICA)];
  v2.activePlanId = 'plano-usmle';

  const result = validateState({ app: 'prumo', state: v2 });
  assert.equal(result.ok, true, result.errors.join('; '));
  const migrated = result.state!;
  assert.equal(migrated.version, 4);
  assert.equal(migrated.assets.length, 36);
  assert.equal('manualPatrimony' in migrated, false);
  assert.equal('patrimonyMode' in migrated, false);
  assert.equal('goals' in migrated, false);
  // Metas dos ativos intactas → níveis derivados coerentes (RF 70).
  const goals = deriveGoalsFromAssets(migrated.assets);
  approx(goals.classification['Renda Fixa'], 70);
  approx(goals.currency.USD, 14);
  // USMLE de fábrica removido; ativo volta para o Padrão.
  assert.deepEqual(
    migrated.plans.map((p) => p.name),
    ['Padrão'],
  );
  assert.equal(migrated.activePlanId, 'plano-padrao');
});

test('migração preserva plano USMLE editado ou criado pelo usuário', () => {
  const base = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  base.version = 2;
  // Mesmo id, mas % editados pelo usuário → preserva, perde o "embutido".
  const editado = structuredClone(PLANO_USMLE_FABRICA);
  editado.groups['Inflação'] = 60;
  editado.groups['Pós-fixada'] = 35;
  // Nome USMLE criado pelo usuário (outro id) → preserva como está.
  const doUsuario: Plan = { ...structuredClone(PLANO_USMLE_FABRICA), id: 'meu-plano', builtin: false };
  base.plans = [structuredClone(DEFAULT_PLAN), editado, doUsuario];

  const result = validateState(base);
  assert.equal(result.ok, true, result.errors.join('; '));
  const plans = result.state!.plans;
  assert.equal(plans.length, 3);
  const preservado = plans.find((p) => p.id === 'plano-usmle')!;
  assert.equal(preservado.builtin, false);
  approx(preservado.groups['Inflação'], 60);
  assert.ok(plans.some((p) => p.id === 'meu-plano'));
});

test('migração: só o USMLE de fábrica no estado → entra o Padrão, sem quebrar', () => {
  const base = JSON.parse(JSON.stringify(emptyState())) as Record<string, any>;
  base.version = 2;
  base.plans = [structuredClone(PLANO_USMLE_FABRICA)];
  base.activePlanId = 'plano-usmle';
  const result = validateState(base);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.deepEqual(
    result.state!.plans.map((p) => p.name),
    ['Padrão'],
  );
  assert.equal(result.state!.activePlanId, 'plano-padrao');
});

test('migração v1 → v4: dados intactos, tolerância de moeda ganha padrão', () => {
  const v1 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  v1.version = 1;
  delete v1.tolerances.currency;
  v1.manualPatrimony = 50000;
  v1.patrimonyMode = 'manual';

  const result = validateState({ app: 'rebalanceia', exportedAt: 'x', state: v1 });
  assert.equal(result.ok, true, result.errors.join('; '));
  const migrated = result.state!;
  assert.equal(migrated.version, 4);
  assert.equal(migrated.assets.length, 36);
  approx(migrated.tolerances.currency, 1.2);
  assert.deepEqual(
    migrated.assets.map((a) => a.idealPct),
    exampleState().assets.map((a) => a.idealPct),
  );
});

test('migração tolera campos descontinuados estranhos sem apagar a carteira', () => {
  const v2 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  v2.version = 2;
  v2.manualPatrimony = 'não é número';
  v2.patrimonyMode = 'inventado';
  v2.goals = { currency: { USD: 150 } }; // inválido na v2, descartado na migração
  const result = validateState(v2);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.state!.assets.length, 36);
});
