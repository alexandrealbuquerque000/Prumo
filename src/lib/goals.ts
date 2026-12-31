// Metas coerentes entre níveis do Prumo (v2.1) — fonte única da verdade.
//
// A meta de cada ATIVO (Asset.idealPct) é a única meta guardada. As metas
// de grupo, classificação (RF × RV), setor e moeda/dolarização são sempre
// DERIVADAS: a soma das metas dos ativos daquele recorte, calculada na
// hora. Não existe meta independente por nível, então nenhum nível pode
// contradizer outro — por construção, não por aviso.
//
// Editar um nível superior (ex.: "Renda Fixa = 80%") redistribui o novo
// total entre os ativos do recorte, preservando a proporção interna
// deles; opcionalmente compensa nos ativos de fora para a soma geral
// continuar 100%. A tela mostra a prévia antes → depois por ativo e só
// aplica com confirmação. Normalizar reescala as metas dos ativos para
// somarem 100%, também com prévia. Nada é corrigido em silêncio.
//
// Funções puras e testadas (goals.test.ts), sem React.

import {
  Asset,
  CURRENCIES,
  DerivedGoals,
  GROUPS,
  GoalLevel,
  Group,
  Status,
  Tolerances,
} from '../types';
import {
  AssetCalc,
  EPS,
  PortfolioCalc,
  checkRatio,
  classificationOfAsset,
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

/** Chave do recorte de um ativo em cada nível (no nível ativo, o próprio id). */
export function bucketKeyOf(asset: Asset, level: GoalLevel): string {
  switch (level) {
    case 'ativo':
      return asset.id;
    case 'grupo':
      return asset.group;
    case 'classificacao':
      // Comportamento do ativo (v2.5), não o padrão do grupo: SGOV no
      // grupo ETFs com comportamento RF entra no recorte Renda Fixa.
      return classificationOfAsset(asset);
    case 'setor':
      return asset.sector;
    case 'moeda':
      return asset.currency;
  }
}

/**
 * Metas derivadas de todos os níveis: soma das metas dos ativos de cada
 * recorte. Grupos/classificações/moedas sem ativo aparecem com 0 (a
 * ausência é informação); setores só os presentes na carteira.
 */
export function deriveGoalsFromAssets(assets: Asset[]): DerivedGoals {
  const goals: DerivedGoals = {
    classification: { 'Renda Fixa': 0, 'Renda Variável': 0 },
    group: Object.fromEntries(GROUPS.map((g) => [g, 0])) as Record<Group, number>,
    sector: {},
    currency: { BRL: 0, USD: 0 },
  };
  for (const a of assets) {
    goals.group[a.group] += a.idealPct;
    goals.classification[classificationOfAsset(a)] += a.idealPct;
    goals.sector[a.sector] = (goals.sector[a.sector] ?? 0) + a.idealPct;
    goals.currency[a.currency] += a.idealPct;
  }
  return goals;
}

/** % por grupo derivado das metas dos ativos (salvar carteira como plano). */
export function planGroupsFromAssets(assets: Asset[]): Record<Group, number> {
  return deriveGoalsFromAssets(assets).group;
}

export interface GoalRow {
  level: GoalLevel;
  key: string;
  label: string;
  /** Detalhe do recorte (ex.: ticker do ativo, RF/RV do grupo). */
  detail: string;
  count: number;
  currentPct: number;
  /** Meta do recorte = soma das metas dos ativos dele (derivada). */
  goalPct: number;
  /** Meta − atual, em p.p. (positivo = falta comprar). */
  diffPp: number;
  check: number;
  status: Status;
  /** Distribuição do aporte dos ativos do recorte (soma das linhas). */
  buyNoSell: number;
  tradeWithSell: number;
  assetId?: string;
}

const ORDER: Partial<Record<GoalLevel, string[]>> = {
  grupo: [...GROUPS],
  classificacao: ['Renda Fixa', 'Renda Variável'],
  moeda: [...CURRENCIES],
};

/**
 * Linhas de um nível: atual × meta derivada, desvio, checagem/semáforo
 * (tolerância do nível) e distribuição do aporte. Recortes conhecidos
 * sem ativo (grupo/classificação/moeda) aparecem com meta 0 e contagem
 * 0 — editar a meta deles exige cadastrar um ativo antes.
 */
export function goalRows(
  level: GoalLevel,
  calc: PortfolioCalc,
  tolerances: Tolerances,
): GoalRow[] {
  const tol = toleranceOf(level, tolerances);

  if (level === 'ativo') {
    return [...calc.rows]
      .sort((a, b) => b.idealPct - a.idealPct || a.asset.name.localeCompare(b.asset.name, 'pt-BR'))
      .map((r) => ({
        level,
        key: r.asset.id,
        label: r.asset.name,
        detail: [r.asset.ticker, r.asset.group, r.asset.classification, r.asset.sector, r.asset.currency]
          .filter(Boolean)
          .join(' · '),
        count: 1,
        currentPct: r.currentPct,
        goalPct: r.idealPct,
        diffPp: r.diffPp,
        check: r.check,
        status: r.status,
        buyNoSell: r.buyNoSell,
        tradeWithSell: r.tradeWithSell,
        assetId: r.asset.id,
      }));
  }

  const buckets = new Map<string, AssetCalc[]>();
  for (const row of calc.rows) {
    const key = bucketKeyOf(row.asset, level);
    buckets.set(key, [...(buckets.get(key) ?? []), row]);
  }
  // Recortes fixos aparecem mesmo sem ativo; setor só os presentes.
  const knownKeys = ORDER[level] ?? [];
  for (const key of knownKeys) {
    if (!buckets.has(key)) buckets.set(key, []);
  }

  const rows: GoalRow[] = [...buckets.entries()].map(([key, members]) => {
    const currentPct = members.reduce((s, r) => s + r.currentPct, 0);
    const goalPct = members.reduce((s, r) => s + r.idealPct, 0);
    return {
      level,
      key,
      label: key,
      detail:
        level === 'grupo'
          ? // Grupo pode misturar comportamentos (ETFs RF + RV): mostra a mistura.
            [
              members.filter((r) => r.asset.classification === 'Renda Fixa').length
                ? `${members.filter((r) => r.asset.classification === 'Renda Fixa').length} RF`
                : '',
              members.filter((r) => r.asset.classification === 'Renda Variável').length
                ? `${members.filter((r) => r.asset.classification === 'Renda Variável').length} RV`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : level === 'classificacao'
            ? 'pelo comportamento de cada ativo'
            : level === 'moeda'
            ? key === 'USD'
              ? 'Dolarização'
              : 'Em reais'
            : '',
      count: members.length,
      currentPct,
      goalPct,
      diffPp: goalPct - currentPct,
      check: checkRatio(currentPct, goalPct),
      status: statusOf(currentPct, goalPct, tol),
      buyNoSell: members.reduce((s, r) => s + r.buyNoSell, 0),
      tradeWithSell: members.reduce((s, r) => s + r.tradeWithSell, 0),
    };
  });

  const order = ORDER[level];
  rows.sort((a, b) => {
    if (order) return order.indexOf(a.key) - order.indexOf(b.key);
    return b.goalPct - a.goalPct || a.key.localeCompare(b.key, 'pt-BR');
  });
  return rows;
}

const TOL_PP = 0.05; // folga de arredondamento em pontos percentuais

/**
 * Avisos que ainda fazem sentido com metas derivadas: só as somas. Os
 * níveis não divergem mais entre si (são somas dos mesmos ativos), mas a
 * soma das metas pode não fechar 100% e o % atual pode não fechar 100%.
 * Só avisa — normalizar é decisão do usuário, com prévia.
 */
export function sumWarnings(calc: PortfolioCalc): string[] {
  const warnings: string[] = [];
  if (calc.rows.length === 0) return warnings;
  if (Math.abs(calc.sumIdealPct - 100) > TOL_PP) {
    warnings.push(
      `As metas dos ativos somam ${fmt(calc.sumIdealPct)} (esperado 100%). ` +
        'Ajuste as metas ou normalize para 100% com prévia.',
    );
  }
  if (Math.abs(calc.sumCurrentPct - 100) > TOL_PP) {
    warnings.push(
      `O % atual soma ${fmt(calc.sumCurrentPct)} (esperado 100%) — confira valores/% digitados nos ativos.`,
    );
  }
  return warnings;
}

function fmt(v: number): string {
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/**
 * Distribui um total entre ativos preservando a proporção das metas
 * atuais; se todas estão em 0, usa a proporção do % atual; se também 0,
 * partes iguais. Mesmo critério de aplicar um plano.
 */
function distribute(total: number, members: Asset[], allAssets: Asset[]): Map<string, number> {
  const result = new Map<string, number>();
  if (members.length === 0) return result;
  let weights = members.map((m) => Math.max(m.idealPct, 0));
  if (weights.reduce((s, w) => s + w, 0) <= EPS) {
    weights = members.map((m) => Math.max(currentPctOf(m), 0));
  }
  const weightSum = weights.reduce((s, w) => s + w, 0);
  members.forEach((m, i) => {
    const share = weightSum > EPS ? weights[i] / weightSum : 1 / members.length;
    result.set(m.id, total * share);
  });
  return result;
}

export interface Redistribution {
  /** Novo % ideal por id de ativo (só os recortes envolvidos). */
  newIdealById: Map<string, number>;
  /** Soma das metas de todos os ativos antes e depois. */
  sumBefore: number;
  sumAfter: number;
  /** true se a compensação nos demais ativos foi aplicada. */
  compensated: boolean;
}

/**
 * Editar a meta de um nível superior: redistribui `targetPct` entre os
 * ativos do recorte, proporcionalmente às metas atuais deles.
 *
 * Com `compensate`, os ativos de FORA do recorte são reescalados
 * proporcionalmente para a soma geral fechar 100% (ex.: RF 70→80 faz
 * RV 30→20 sozinho). Sem compensar, só o recorte muda e a soma geral
 * pode sair de 100% — a prévia mostra isso e o usuário decide.
 * Compensar é impossível sem ativos fora do recorte (aí só o recorte
 * muda, e `compensated` volta false).
 */
export function redistributeLevelGoal(
  level: GoalLevel,
  key: string,
  targetPct: number,
  assets: Asset[],
  compensate: boolean,
): Redistribution {
  const members = assets.filter((a) => bucketKeyOf(a, level) === key);
  const others = assets.filter((a) => bucketKeyOf(a, level) !== key);
  const sumBefore = assets.reduce((s, a) => s + a.idealPct, 0);
  const newIdealById = distribute(targetPct, members, assets);
  let compensated = false;
  if (compensate && others.length > 0 && targetPct <= 100) {
    for (const [id, v] of distribute(100 - targetPct, others, assets)) {
      newIdealById.set(id, v);
    }
    compensated = true;
  }
  const sumAfter = assets.reduce(
    (s, a) => s + (newIdealById.get(a.id) ?? a.idealPct),
    0,
  );
  return { newIdealById, sumBefore, sumAfter, compensated };
}

/**
 * Normaliza as metas dos ativos para somarem 100%, proporcionalmente.
 * Soma 0 (nenhuma meta definida) devolve mapa vazio: não há proporção
 * para preservar e inventar metas seria forçar padrão.
 */
export function normalizeAssetGoals(assets: Asset[]): Map<string, number> {
  const sum = assets.reduce((s, a) => s + a.idealPct, 0);
  if (sum <= EPS || Math.abs(sum - 100) <= EPS) return new Map();
  return new Map(assets.map((a) => [a.id, (a.idealPct / sum) * 100]));
}
