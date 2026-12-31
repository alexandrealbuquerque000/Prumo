// Núcleo de cálculo do Prumo — funções puras, testáveis, sem React.
//
// Reproduz fielmente as fórmulas da planilha original e corrige as
// fragilidades dela:
//  - Sem vendas (coluna J): rateia o aporte entre os ativos abaixo do
//    ideal, proporcional ao déficit (ideal − atual).
//  - Com vendas (coluna K): K = (P + A)·ideal − P·atual; negativo = vender.
//  - Checagem = atual/ideal, mas ideal 0 com posição > 0 vira alerta
//    "fora do plano" (na planilha aparecia 0 e mascarava a sobrealocação).
//  - Tolerâncias alertam sobre E subalocação (na planilha, só sobre).

import {
  Asset,
  Classification,
  Currency,
  GROUPS,
  GROUP_CLASSIFICATION,
  Group,
  Plan,
  Status,
  Tolerances,
} from '../types';

export const EPS = 1e-9;

/** Único plano embutido do Prumo (exemplo da planilha: RF 70 × RV 30). */
export const DEFAULT_PLAN: Plan = {
  id: 'plano-padrao',
  name: 'Padrão',
  description: 'Plano vigente da planilha: Renda Fixa 70% × Renda Variável 30%.',
  groups: {
    'Ações': 7,
    ETFs: 14,
    FIIs: 8,
    Criptomoedas: 1,
    'Pré-fixada': 0,
    'Inflação': 45,
    'Pós-fixada': 25,
  },
  builtin: true,
};

export function classificationOf(group: Group): Classification {
  return GROUP_CLASSIFICATION[group];
}

/** Comportamento RF/RV que vale para o ativo (campo próprio, v2.5). */
export function classificationOfAsset(asset: Asset): Classification {
  return asset.classification;
}

const RF_TICKERS = new Set([
  // Treasuries / bonds americanos e globais
  'SGOV', 'TFLO', 'BIL', 'SHV', 'SHY', 'IEF', 'TLT', 'GOVT', 'VGSH', 'VGIT',
  'VGLT', 'SCHO', 'SCHR', 'SCHZ', 'BND', 'BNDX', 'BNDW', 'AGG', 'LQD', 'HYG',
  'JNK', 'TIP', 'VTIP', 'SCHP', 'MUB', 'EMB', 'FLOT', 'USFR', 'CLIP',
  // ETFs de renda fixa brasileiros
  'B5P211', 'IMAB11', 'IRFM11', 'LFTS11', 'FIXA11', 'DEBB11', 'IB5M11',
  'NTNS11', 'LFTB11',
]);
const RV_TICKERS = new Set([
  'VT', 'VTI', 'VOO', 'VXUS', 'SCHD', 'VNQ', 'IAU', 'GLD', 'SPY', 'QQQ',
  'IVV', 'VEA', 'VWO', 'SCHF', 'SCHE', 'BOVA11', 'IVVB11', 'SMAL11', 'HASH11',
]);

function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Sugestão inteligente de comportamento RF/RV (v2.5) — só sugestão:
 * quem decide é o usuário no cadastro/edição, e a escolha salva nunca
 * é sobrescrita. Regras, nesta ordem:
 *  - grupos Pré-fixada/Inflação/Pós-fixada → RF; Ações/FIIs/Cripto → RV;
 *  - ETF: ticker conhecido de bond/Treasury (SGOV, TLT, BND…) → RF,
 *    de ações/ouro (VT, VOO, IAU…) → RV; nome com treasury/bond/
 *    tesouro/renda fixa → RF, com stock/equity/dividend/real estate/
 *    gold → RV; setor Títulos públicos/CDB → RF; resto (incl.
 *    Multimercado sem sinal de bond) → RV.
 */
export function suggestClassification(input: {
  name: string;
  ticker: string;
  group: Group;
  sector: string;
}): Classification {
  const { group } = input;
  if (group === 'Pré-fixada' || group === 'Inflação' || group === 'Pós-fixada') {
    return 'Renda Fixa';
  }
  if (group === 'Ações' || group === 'FIIs' || group === 'Criptomoedas') {
    return 'Renda Variável';
  }
  // ETFs: o comportamento depende do que o fundo carrega.
  const ticker = input.ticker.trim().toUpperCase().split(/[/\s]/)[0];
  if (RF_TICKERS.has(ticker)) return 'Renda Fixa';
  if (RV_TICKERS.has(ticker)) return 'Renda Variável';
  const name = normalizeText(input.name);
  const sector = normalizeText(input.sector);
  if (
    /treasur|\bbond|tesouro|renda fixa|fixed income|aggregate|t-bill|money market|floating rate|inflation.protected|\btips\b|debenture|\bcdb\b|\blci\b|\blca\b/.test(name)
  ) {
    return 'Renda Fixa';
  }
  if (/stock|equity|dividend|real estate|\bgold\b|ouro|s&p|nasdaq|small cap|acoes|ações/.test(name)) {
    return 'Renda Variável';
  }
  if (sector === 'titulos publicos' || sector === 'cdb') return 'Renda Fixa';
  return 'Renda Variável';
}

// Não existe patrimônio guardado nem valor em moeda por ativo (v2.4):
// a posição é o % atual de cada ativo, fonte única. Dinheiro por ativo
// é estimativa do momento: total opcional (lib/moment.ts) × % atual.

/** % atual do ativo (o que o usuário edita e o que persiste). */
export function currentPctOf(asset: Asset): number {
  return asset.currentPct ?? 0;
}

/** Valor estimado de um ativo: total do momento × % atual. */
export function estimatedValue(total: number, currentPct: number): number {
  return (total * currentPct) / 100;
}

export interface AssetCalc {
  asset: Asset;
  currentPct: number;
  idealPct: number;
  /** ideal − atual, em pontos percentuais. */
  diffPp: number;
  /** atual/ideal; Infinity quando ideal é 0 e há posição. */
  check: number;
  status: Status;
  /** R$ a comprar no modo sem vendas (nunca negativo). */
  buyNoSell: number;
  /** R$ no modo com vendas; negativo = vender. */
  tradeWithSell: number;
  /** Valor estimado agora: total opcional × % atual (0 sem total). */
  currentValue: number;
  /** Valor-alvo nesta conta do momento: (total+A) × % ideal. */
  targetValue: number;
  /** Como ficaria sem vendas: estimado + compra do rateio. */
  afterNoSellValue: number;
  /** % após o aporte sem vendas; null sem total (não dá para saber). */
  afterNoSellPct: number | null;
  /** Como ficaria com vendas: o valor-alvo (total+A) × % ideal. */
  afterWithSellValue: number;
  /** % após com vendas = % ideal; null sem total nem aporte. */
  afterWithSellPct: number | null;
}

/** Razão atual/ideal tratando ideal 0 sem mascarar posição existente. */
export function checkRatio(currentPct: number, idealPct: number): number {
  if (idealPct > EPS) return currentPct / idealPct;
  return currentPct > EPS ? Infinity : 1;
}

/**
 * Semáforo por tolerância: sobrealocado se checagem > tolerância;
 * subalocado se checagem < 1/tolerância (folga simétrica em razão).
 */
export function statusOf(currentPct: number, idealPct: number, tolerance: number): Status {
  if (idealPct <= EPS && currentPct > EPS) return 'fora-do-plano';
  if (idealPct <= EPS) return 'ok';
  const ratio = currentPct / idealPct;
  if (ratio > tolerance) return 'sobre';
  if (ratio < 1 / tolerance) return 'sub';
  return 'ok';
}

export interface PortfolioCalc {
  /** Base do momento usada na conta (0 = desconhecida; ver lib/moment.ts). */
  baseTotal: number;
  aporte: number;
  rows: AssetCalc[];
  sumCurrentPct: number;
  sumIdealPct: number;
  /** Soma dos déficits positivos (denominador do rateio sem vendas). */
  sumDeficits: number;
  totalBuyNoSell: number;
  totalTradeWithSell: number;
}

/** Calcula o rebalanceamento completo, ativo a ativo. */
export function calcPortfolio(
  assets: Asset[],
  baseTotal: number,
  aporte: number,
  tolerances: Tolerances,
): PortfolioCalc {
  const currents = assets.map((a) => currentPctOf(a));
  const deficits = assets.map((a, i) => Math.max(a.idealPct - currents[i], 0));
  const sumDeficits = deficits.reduce((s, d) => s + d, 0);

  const rows: AssetCalc[] = assets.map((asset, i) => {
    const currentPct = currents[i];
    const idealPct = asset.idealPct;
    // Fórmula J da planilha: A × déficit / Σ déficits positivos.
    const buyNoSell = sumDeficits > EPS ? (aporte * deficits[i]) / sumDeficits : 0;
    // Fórmula K da planilha: (P+A)·ideal − P·atual.
    const tradeWithSell = ((baseTotal + aporte) * idealPct - baseTotal * currentPct) / 100;
    return {
      asset,
      currentPct,
      idealPct,
      diffPp: idealPct - currentPct,
      check: checkRatio(currentPct, idealPct),
      status: statusOf(currentPct, idealPct, tolerances.asset),
      buyNoSell,
      tradeWithSell,
      currentValue: estimatedValue(baseTotal, currentPct),
      targetValue: ((baseTotal + aporte) * idealPct) / 100,
      afterNoSellValue: estimatedValue(baseTotal, currentPct) + buyNoSell,
      afterNoSellPct:
        baseTotal > EPS
          ? ((estimatedValue(baseTotal, currentPct) + buyNoSell) / (baseTotal + aporte)) * 100
          : null,
      afterWithSellValue: ((baseTotal + aporte) * idealPct) / 100,
      afterWithSellPct: baseTotal + aporte > EPS ? idealPct : null,
    };
  });

  return {
    baseTotal,
    aporte,
    rows,
    sumCurrentPct: currents.reduce((s, c) => s + c, 0),
    sumIdealPct: assets.reduce((s, a) => s + a.idealPct, 0),
    sumDeficits,
    totalBuyNoSell: rows.reduce((s, r) => s + r.buyNoSell, 0),
    totalTradeWithSell: rows.reduce((s, r) => s + r.tradeWithSell, 0),
  };
}

export interface Aggregate {
  key: string;
  currentPct: number;
  idealPct: number;
  diffPp: number;
  check: number;
  status: Status;
  buyNoSell: number;
  tradeWithSell: number;
  count: number;
}

/**
 * Agrega as linhas calculadas por uma chave (grupo, classificação, setor
 * ou moeda), somando também as duas distribuições — na planilha a
 * distribuição sem vendas agregada não existia.
 */
export function aggregateBy(
  rows: AssetCalc[],
  keyOf: (row: AssetCalc) => string,
  tolerance: number | null,
  order?: string[],
): Aggregate[] {
  const map = new Map<string, Aggregate>();
  for (const row of rows) {
    const key = keyOf(row);
    const agg =
      map.get(key) ??
      ({
        key,
        currentPct: 0,
        idealPct: 0,
        diffPp: 0,
        check: 1,
        status: 'neutro' as Status,
        buyNoSell: 0,
        tradeWithSell: 0,
        count: 0,
      } satisfies Aggregate);
    agg.currentPct += row.currentPct;
    agg.idealPct += row.idealPct;
    agg.buyNoSell += row.buyNoSell;
    agg.tradeWithSell += row.tradeWithSell;
    agg.count += 1;
    map.set(key, agg);
  }
  const list = [...map.values()];
  for (const agg of list) {
    agg.diffPp = agg.idealPct - agg.currentPct;
    agg.check = checkRatio(agg.currentPct, agg.idealPct);
    agg.status = tolerance == null ? 'neutro' : statusOf(agg.currentPct, agg.idealPct, tolerance);
  }
  if (order) {
    list.sort((a, b) => {
      const ia = order.indexOf(a.key);
      const ib = order.indexOf(b.key);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.key.localeCompare(b.key, 'pt-BR');
    });
  } else {
    list.sort((a, b) => b.currentPct - a.currentPct || a.key.localeCompare(b.key, 'pt-BR'));
  }
  return list;
}

export const byGroup = (rows: AssetCalc[], t: Tolerances) =>
  aggregateBy(rows, (r) => r.asset.group, t.group, [...GROUPS]);
export const byClassification = (rows: AssetCalc[], t: Tolerances) =>
  aggregateBy(rows, (r) => classificationOfAsset(r.asset), t.classification, [
    'Renda Fixa',
    'Renda Variável',
  ]);
export const bySector = (rows: AssetCalc[], t: Tolerances) =>
  aggregateBy(rows, (r) => r.asset.sector, t.sector);
// Moeda/dolarização: sem regra na planilha; na v2 ganhou tolerância
// própria (editável, padrão 1,2) para o semáforo da tela de Metas.
export const byCurrency = (rows: AssetCalc[], t?: Tolerances) =>
  aggregateBy(rows, (r) => r.asset.currency, t ? t.currency : null, ['BRL', 'USD']);

/**
 * Índice de alinhamento 0–100: 100 = carteira exatamente nas metas dos
 * ativos. É 100 menos metade da soma dos desvios absolutos (a metade
 * evita contar o mesmo desvio duas vezes: o que sobra num ativo falta
 * em outro).
 */
export function alignmentScore(rows: AssetCalc[]): number {
  if (rows.length === 0) return 100;
  const deviation = rows.reduce((s, r) => s + Math.abs(r.currentPct - r.idealPct), 0);
  return Math.max(0, Math.min(100, 100 - deviation / 2));
}

/**
 * Aporte estimado para alinhar SEM vender nada: diluir quem está acima da
 * meta só com dinheiro novo exige (P+A) tal que P·atual/(P+A) ≤ ideal,
 * ou seja A ≥ P·(atual/ideal − 1) para o ativo mais sobrealocado em razão.
 * Retorna null quando é impossível sem vender (ativo fora do plano com
 * posição: ideal 0 nunca é atingido só diluindo).
 */
export function aporteToAlignNoSell(rows: AssetCalc[], baseTotal: number): number | null {
  let needed = 0;
  for (const r of rows) {
    if (r.idealPct <= EPS) {
      if (r.currentPct > EPS) return null;
      continue;
    }
    if (r.currentPct > r.idealPct) {
      needed = Math.max(needed, baseTotal * (r.currentPct / r.idealPct - 1));
    }
  }
  return needed;
}

/**
 * % do ativo depois do aporte distribuído sem vendas (projeção
 * imediata). Sem total do momento não há % após honesto: devolve o
 * % atual (quem exibe deve preferir row.afterNoSellPct, que é null).
 */
export function postAportePct(row: AssetCalc, baseTotal: number, aporte: number): number {
  if (baseTotal <= EPS) return row.currentPct;
  return ((row.currentValue + row.buyNoSell) / (baseTotal + aporte)) * 100;
}

/** Totais RF/RV de um plano: plano é % por GRUPO, então aqui vale o
 * padrão de cada grupo (o comportamento por ativo só aparece depois
 * de aplicar o plano, nas metas derivadas dos ativos). */
export function planClassificationTotals(plan: Plan): Record<Classification, number> {
  const totals: Record<Classification, number> = { 'Renda Fixa': 0, 'Renda Variável': 0 };
  for (const g of GROUPS) totals[classificationOf(g)] += plan.groups[g] ?? 0;
  return totals;
}

export function planSum(plan: Plan): number {
  return GROUPS.reduce((s, g) => s + (plan.groups[g] ?? 0), 0);
}

export interface PlanApplication {
  /** Novo % ideal por id de ativo. */
  newIdealById: Map<string, number>;
  /** % do plano sem ativo correspondente no grupo (não alocado). */
  unallocated: { group: Group; pct: number }[];
}

/**
 * Desdobra um plano ( % por grupo) nos % ideais dos ativos: dentro de cada
 * grupo, distribui proporcionalmente ao % ideal atual dos ativos; se todos
 * estão em 0, proporcionalmente ao % atual; se também 0, em partes iguais.
 * Grupo do plano sem nenhum ativo vira "não alocado" (aviso, não some).
 */
export function applyPlanToAssets(plan: Plan, assets: Asset[]): PlanApplication {
  const newIdealById = new Map<string, number>();
  const unallocated: { group: Group; pct: number }[] = [];

  for (const group of GROUPS) {
    const target = plan.groups[group] ?? 0;
    const members = assets.filter((a) => a.group === group);
    if (members.length === 0) {
      if (target > EPS) unallocated.push({ group, pct: target });
      continue;
    }
    if (target <= EPS) {
      for (const m of members) newIdealById.set(m.id, 0);
      continue;
    }
    let weights = members.map((m) => Math.max(m.idealPct, 0));
    if (weights.reduce((s, w) => s + w, 0) <= EPS) {
      weights = members.map((m) => Math.max(currentPctOf(m), 0));
    }
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    members.forEach((m, i) => {
      const share = totalWeight > EPS ? weights[i] / totalWeight : 1 / members.length;
      newIdealById.set(m.id, target * share);
    });
  }
  return { newIdealById, unallocated };
}

export interface SimulationInput {
  /** Ponto de partida hipotético (base do momento ou 0); não é guardado. */
  startingTotal: number;
  monthlyAporte: number;
  months: number;
  /** Rentabilidade mensal em % (ex.: 0.8 = 0,8% a.m.), igual p/ todos. */
  monthlyReturnPct: number;
  goal: number | null;
}

export interface SimulationMonth {
  month: number;
  balance: number;
  totalAported: number;
  earnings: number;
}

export interface SimulationResult {
  series: SimulationMonth[];
  finalBalance: number;
  totalAported: number;
  earnings: number;
  /** Mês em que a meta é atingida (null se não atinge no período). */
  goalMonth: number | null;
  /**
   * % final projetado por ativo se cada aporte mensal for direcionado
   * sem vendas (rateio por déficit), sem rentabilidade diferenciada.
   */
  projectedPctById: Map<string, number>;
}

/**
 * Simulador de aportes futuros: saldo hipotético mês a mês a partir do
 * ponto de partida informado (aporte no início do mês, rentabilidade
 * sobre o saldo) e projeção da alocação dirigindo os aportes pelo rateio
 * sem vendas. Nada aqui é guardado nem promete acompanhamento patrimonial.
 */
export function simulate(input: SimulationInput, assets: Asset[]): SimulationResult {
  const { startingTotal, monthlyAporte, months, monthlyReturnPct, goal } = input;
  const r = monthlyReturnPct / 100;
  const series: SimulationMonth[] = [
    { month: 0, balance: startingTotal, totalAported: 0, earnings: 0 },
  ];
  let balance = startingTotal;
  let goalMonth: number | null = goal != null && startingTotal >= goal ? 0 : null;
  for (let m = 1; m <= months; m++) {
    balance = (balance + monthlyAporte) * (1 + r);
    const totalAported = monthlyAporte * m;
    series.push({
      month: m,
      balance,
      totalAported,
      earnings: balance - startingTotal - totalAported,
    });
    if (goal != null && goalMonth == null && balance >= goal) goalMonth = m;
  }

  // Projeção da alocação: valores por ativo crescem à mesma taxa e cada
  // aporte é rateado sem vendas pelos déficits do momento.
  const values = new Map<string, number>(
    assets.map((a) => [a.id, estimatedValue(startingTotal, currentPctOf(a))]),
  );
  for (let m = 1; m <= months; m++) {
    const total = [...values.values()].reduce((s, v) => s + v, 0);
    const deficits = assets.map((a) => {
      const pct = total > EPS ? ((values.get(a.id) ?? 0) / total) * 100 : 0;
      return Math.max(a.idealPct - pct, 0);
    });
    const sumDef = deficits.reduce((s, d) => s + d, 0);
    assets.forEach((a, i) => {
      const buy = sumDef > EPS ? (monthlyAporte * deficits[i]) / sumDef : 0;
      values.set(a.id, ((values.get(a.id) ?? 0) + buy) * (1 + r));
    });
  }
  const finalTotal = [...values.values()].reduce((s, v) => s + v, 0);
  const projectedPctById = new Map<string, number>(
    assets.map((a) => [
      a.id,
      finalTotal > EPS ? ((values.get(a.id) ?? 0) / finalTotal) * 100 : 0,
    ]),
  );

  const last = series[series.length - 1];
  return {
    series,
    finalBalance: last.balance,
    totalAported: last.totalAported,
    earnings: last.earnings,
    goalMonth,
    projectedPctById,
  };
}

/** Moedas presentes na carteira (para filtros). */
export function currenciesPresent(assets: Asset[]): Currency[] {
  return [...new Set(assets.map((a) => a.currency))];
}
