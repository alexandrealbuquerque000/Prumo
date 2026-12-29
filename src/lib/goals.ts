// Metas por nível do Prumo: ativo, grupo/categoria, classificação
// (RF × RV), setor e moeda/dolarização (BRL × USD).
//
// A meta de cada ativo (Asset.idealPct) é a que dirige a distribuição do
// aporte, como na planilha. As metas dos demais níveis são editáveis e
// servem de alvo/checagem própria; quando divergem da soma dos ativos,
// a tela de Metas avisa e oferece os dois sentidos de sincronização:
//  - "sincronizar a partir dos ativos": meta do nível := soma dos ideais;
//  - "aplicar aos ativos": reescala os % ideais dos ativos do recorte,
//    proporcionalmente, até somarem a meta do nível.
// Funções puras e testadas (goals.test.ts), sem React.

import {
  Asset,
  Classification,
  CURRENCIES,
  Currency,
  GROUPS,
  GoalLevel,
  Group,
  LevelGoals,
  Status,
  Tolerances,
} from '../types';
import {
  AssetCalc,
  EPS,
  PortfolioCalc,
  checkRatio,
  classificationOf,
  currentPctOf,
  statusOf,
} from './domain';

export const LEVEL_LABELS: Record<GoalLevel, string> = {
  ativo: 'Ativos',
  grupo: 'Grupos',
  classificacao: 'Classificação (RF × RV)',
  setor: 'Setores',
  moeda: 'Moeda / dolarização',
};

/** Tolerância vigente de cada nível (a do ativo é a da planilha: 1,5). */
export function toleranceOf(level: GoalLevel, t: Tolerances): number {
  switch (level) {
    case 'ativo':
      return t.asset;
    case 'grupo':
      return t.group;
    case 'classificacao':
      return t.classification;
    case 'setor':
      return t.sector;
    case 'moeda':
      return t.currency;
  }
}

/** Chave do recorte de um ativo em cada nível (null no nível ativo). */
export function bucketKeyOf(asset: Asset, level: GoalLevel): string {
  switch (level) {
    case 'ativo':
      return asset.id;
    case 'grupo':
      return asset.group;
    case 'classificacao':
      return classificationOf(asset.group);
    case 'setor':
      return asset.sector;
    case 'moeda':
      return asset.currency;
  }
}

/** Metas vazias (null = não definida; nenhum padrão forçado). */
export function emptyGoals(): LevelGoals {
  return {
    classification: { 'Renda Fixa': null, 'Renda Variável': null },
    group: Object.fromEntries(GROUPS.map((g) => [g, null])) as Record<Group, number | null>,
    sector: {},
    currency: { BRL: null, USD: null },
  };
}

/**
 * Deriva as metas de nível da soma dos % ideais dos ativos. É a migração
 * v1 → v2 (quem já usava o app ganha metas coerentes com a carteira) e o
 * botão "sincronizar a partir dos ativos".
 */
export function deriveGoalsFromAssets(assets: Asset[]): LevelGoals {
  const goals = emptyGoals();
  const add = (rec: Record<string, number | null>, key: string, v: number) => {
    rec[key] = (rec[key] ?? 0) + v;
  };
  for (const g of GROUPS) goals.group[g] = 0;
  goals.classification = { 'Renda Fixa': 0, 'Renda Variável': 0 };
  goals.currency = { BRL: 0, USD: 0 };
  for (const a of assets) {
    add(goals.group, a.group, a.idealPct);
    add(goals.classification, classificationOf(a.group), a.idealPct);
    add(goals.sector, a.sector, a.idealPct);
    add(goals.currency, a.currency, a.idealPct);
  }
  return goals;
}

/** Meta definida de um item de nível (null se não definida/nível ativo). */
export function goalOf(goals: LevelGoals, level: GoalLevel, key: string): number | null {
  switch (level) {
    case 'ativo':
      return null;
    case 'grupo':
      return goals.group[key as Group] ?? null;
    case 'classificacao':
      return goals.classification[key as Classification] ?? null;
    case 'setor':
      return goals.sector[key] ?? null;
    case 'moeda':
      return goals.currency[key as Currency] ?? null;
  }
}

/** Devolve cópia das metas com um item alterado (null limpa a meta). */
export function withGoal(
  goals: LevelGoals,
  level: GoalLevel,
  key: string,
  value: number | null,
): LevelGoals {
  const next: LevelGoals = {
    classification: { ...goals.classification },
    group: { ...goals.group },
    sector: { ...goals.sector },
    currency: { ...goals.currency },
  };
  switch (level) {
    case 'grupo':
      next.group[key as Group] = value;
      break;
    case 'classificacao':
      next.classification[key as Classification] = value;
      break;
    case 'setor':
      next.sector[key] = value;
      break;
    case 'moeda':
      next.currency[key as Currency] = value;
      break;
    case 'ativo':
      break;
  }
  return next;
}

export interface GoalRow {
  level: GoalLevel;
  key: string;
  label: string;
  /** Detalhe do recorte (ex.: ticker do ativo, RF/RV do grupo). */
  detail: string;
  count: number;
  currentPct: number;
  /** Meta editável do nível; no nível ativo é o próprio % ideal. */
  goalPct: number | null;
  /** Soma dos % ideais dos ativos do recorte (referência de consistência). */
  derivedIdealPct: number;
  /** Meta vigente p/ desvio/checagem: a definida, senão a derivada. */
  effectiveGoalPct: number;
  /** effectiveGoal − atual, em p.p. (positivo = falta comprar). */
  diffPp: number;
  check: number;
  status: Status;
  /** Distribuição do aporte dos ativos do recorte (soma das linhas). */
  buyNoSell: number;
  tradeWithSell: number;
  /** Com vendas calculado direto contra a meta do nível: (P+A)·meta − P·atual. */
  goalTradeWithSell: number | null;
  /** goal − derivedIdeal; ≠0 indica níveis divergindo. */
  divergencePp: number | null;
  assetId?: string;
}

const ORDER: Partial<Record<GoalLevel, string[]>> = {
  grupo: [...GROUPS],
  classificacao: ['Renda Fixa', 'Renda Variável'],
  moeda: [...CURRENCIES],
};

/** Linhas de um nível: atual × meta, desvio, checagem/semáforo e aporte. */
export function goalRows(
  level: GoalLevel,
  calc: PortfolioCalc,
  goals: LevelGoals,
  tolerances: Tolerances,
): GoalRow[] {
  const tol = toleranceOf(level, tolerances);
  const { patrimony, aporte } = calc;

  if (level === 'ativo') {
    return [...calc.rows]
      .sort((a, b) => b.idealPct - a.idealPct || a.asset.name.localeCompare(b.asset.name, 'pt-BR'))
      .map((r) => ({
        level,
        key: r.asset.id,
        label: r.asset.name,
        detail: [r.asset.ticker, r.asset.group, r.asset.sector, r.asset.currency]
          .filter(Boolean)
          .join(' · '),
        count: 1,
        currentPct: r.currentPct,
        goalPct: r.idealPct,
        derivedIdealPct: r.idealPct,
        effectiveGoalPct: r.idealPct,
        diffPp: r.diffPp,
        check: r.check,
        status: r.status,
        buyNoSell: r.buyNoSell,
        tradeWithSell: r.tradeWithSell,
        goalTradeWithSell: r.tradeWithSell,
        divergencePp: 0,
        assetId: r.asset.id,
      }));
  }

  const buckets = new Map<string, AssetCalc[]>();
  for (const row of calc.rows) {
    const key = bucketKeyOf(row.asset, level);
    buckets.set(key, [...(buckets.get(key) ?? []), row]);
  }
  // Itens com meta definida mas sem ativo também aparecem (meta órfã é
  // informação: falta cadastrar ativo naquele recorte).
  const knownKeys =
    level === 'grupo'
      ? [...GROUPS]
      : level === 'classificacao'
        ? ['Renda Fixa', 'Renda Variável']
        : level === 'moeda'
          ? [...CURRENCIES]
          : Object.keys(goals.sector);
  for (const key of knownKeys) {
    if (!buckets.has(key) && goalOf(goals, level, key) != null) buckets.set(key, []);
  }

  const rows: GoalRow[] = [...buckets.entries()].map(([key, members]) => {
    const currentPct = members.reduce((s, r) => s + r.currentPct, 0);
    const derivedIdealPct = members.reduce((s, r) => s + r.idealPct, 0);
    const goalPct = goalOf(goals, level, key);
    const effectiveGoalPct = goalPct ?? derivedIdealPct;
    return {
      level,
      key,
      label: key,
      detail:
        level === 'grupo'
          ? classificationOf(key as Group)
          : level === 'moeda'
            ? key === 'USD'
              ? 'Dolarização'
              : 'Em reais'
            : '',
      count: members.length,
      currentPct,
      goalPct,
      derivedIdealPct,
      effectiveGoalPct,
      diffPp: effectiveGoalPct - currentPct,
      check: checkRatio(currentPct, effectiveGoalPct),
      status: statusOf(currentPct, effectiveGoalPct, tol),
      buyNoSell: members.reduce((s, r) => s + r.buyNoSell, 0),
      tradeWithSell: members.reduce((s, r) => s + r.tradeWithSell, 0),
      goalTradeWithSell:
        goalPct == null ? null : ((patrimony + aporte) * goalPct - patrimony * currentPct) / 100,
      divergencePp: goalPct == null ? null : goalPct - derivedIdealPct,
    };
  });

  const order = ORDER[level];
  rows.sort((a, b) => {
    if (order) return order.indexOf(a.key) - order.indexOf(b.key);
    return b.effectiveGoalPct - a.effectiveGoalPct || a.key.localeCompare(b.key, 'pt-BR');
  });
  return rows;
}

export interface ConsistencyIssue {
  level: GoalLevel;
  message: string;
}

const TOL_PP = 0.05; // folga de arredondamento em pontos percentuais

/**
 * Conferência entre níveis: soma das metas ≠ 100%, meta de nível divergindo
 * da soma dos ativos, classificação divergindo da soma dos grupos dela e
 * meta sem nenhum ativo no recorte. Só avisa — nunca corrige sozinho.
 */
export function consistencyIssues(
  calc: PortfolioCalc,
  goals: LevelGoals,
  tolerances: Tolerances,
): ConsistencyIssue[] {
  const issues: ConsistencyIssue[] = [];
  if (calc.rows.length === 0) return issues;

  if (Math.abs(calc.sumIdealPct - 100) > TOL_PP) {
    issues.push({
      level: 'ativo',
      message: `As metas dos ativos somam ${fmt(calc.sumIdealPct)} (esperado 100%).`,
    });
  }
  if (Math.abs(calc.sumCurrentPct - 100) > TOL_PP) {
    issues.push({
      level: 'ativo',
      message: `O % atual soma ${fmt(calc.sumCurrentPct)} (esperado 100%) — confira valores/% digitados.`,
    });
  }

  for (const level of ['grupo', 'classificacao', 'setor', 'moeda'] as GoalLevel[]) {
    const rows = goalRows(level, calc, goals, tolerances);
    const defined = rows.filter((r) => r.goalPct != null);
    if (defined.length > 0) {
      const sum = defined.reduce((s, r) => s + (r.goalPct ?? 0), 0);
      // Setor pode ser parcial de propósito? Não: setor cobre a carteira
      // inteira, então a soma também deve fechar 100 quando há metas.
      if (Math.abs(sum - 100) > TOL_PP) {
        issues.push({
          level,
          message: `As metas de ${LEVEL_LABELS[level].toLowerCase()} somam ${fmt(sum)} (esperado 100%).`,
        });
      }
    }
    for (const r of rows) {
      if (r.goalPct != null && r.count === 0 && r.goalPct > TOL_PP) {
        issues.push({
          level,
          message: `Meta de ${fmt(r.goalPct)} em ${r.label} sem nenhum ativo no recorte.`,
        });
      } else if (r.divergencePp != null && Math.abs(r.divergencePp) > TOL_PP) {
        issues.push({
          level,
          message: `${r.label}: meta do nível ${fmt(r.goalPct ?? 0)} × soma dos ativos ${fmt(r.derivedIdealPct)} (divergência de ${fmt(Math.abs(r.divergencePp))}).`,
        });
      }
    }
  }

  // Classificação × soma dos grupos de cada classificação.
  for (const cls of ['Renda Fixa', 'Renda Variável'] as Classification[]) {
    const clsGoal = goals.classification[cls];
    if (clsGoal == null) continue;
    const groupGoals = GROUPS.filter((g) => classificationOf(g) === cls)
      .map((g) => goals.group[g])
      .filter((v): v is number => v != null);
    if (groupGoals.length === 0) continue;
    const sum = groupGoals.reduce((s, v) => s + v, 0);
    if (Math.abs(sum - clsGoal) > TOL_PP) {
      issues.push({
        level: 'classificacao',
        message: `${cls}: meta ${fmt(clsGoal)} × soma das metas dos grupos ${fmt(sum)}.`,
      });
    }
  }
  return issues;
}

function fmt(v: number): string {
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/**
 * "Aplicar meta aos ativos": reescala os % ideais dos ativos do recorte
 * para somarem a meta do nível, proporcional ao ideal atual de cada um
 * (se todos 0, proporcional ao % atual; se também 0, partes iguais) —
 * mesmo critério de aplicar um plano. Devolve novo % ideal por id.
 */
export function applyLevelGoalToAssets(
  level: GoalLevel,
  key: string,
  goalPct: number,
  assets: Asset[],
): Map<string, number> {
  const members = assets.filter((a) => bucketKeyOf(a, level) === key);
  const result = new Map<string, number>();
  if (members.length === 0) return result;
  let weights = members.map((m) => Math.max(m.idealPct, 0));
  if (weights.reduce((s, w) => s + w, 0) <= EPS) {
    weights = members.map((m) => Math.max(currentPctOf(m, assets), 0));
  }
  const total = weights.reduce((s, w) => s + w, 0);
  members.forEach((m, i) => {
    const share = total > EPS ? weights[i] / total : 1 / members.length;
    result.set(m.id, goalPct * share);
  });
  return result;
}

/** Aplica todas as metas definidas de um nível aos ativos de uma vez. */
export function applyAllLevelGoals(
  level: GoalLevel,
  goals: LevelGoals,
  assets: Asset[],
): Map<string, number> {
  const result = new Map<string, number>();
  const keys = [...new Set(assets.map((a) => bucketKeyOf(a, level)))];
  for (const key of keys) {
    const goal = goalOf(goals, level, key);
    if (goal == null) continue;
    for (const [id, v] of applyLevelGoalToAssets(level, key, goal, assets)) {
      result.set(id, v);
    }
  }
  return result;
}

/**
 * Normaliza as metas definidas de um nível para somarem 100%,
 * proporcionalmente. Sem meta definida ou soma 0, devolve como está.
 */
export function normalizeLevelGoals(goals: LevelGoals, level: GoalLevel): LevelGoals {
  const entries: [string, number][] = [];
  const collect = (rec: Record<string, number | null>) => {
    for (const [k, v] of Object.entries(rec)) if (v != null) entries.push([k, v]);
  };
  if (level === 'grupo') collect(goals.group);
  else if (level === 'classificacao') collect(goals.classification);
  else if (level === 'setor') collect(goals.sector);
  else if (level === 'moeda') collect(goals.currency);
  else return goals;
  const sum = entries.reduce((s, [, v]) => s + v, 0);
  if (sum <= EPS || Math.abs(sum - 100) <= EPS) return goals;
  let next = goals;
  for (const [k, v] of entries) next = withGoal(next, level, k, (v / sum) * 100);
  return next;
}
