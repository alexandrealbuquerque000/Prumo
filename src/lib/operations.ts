// Operações que mexem na posição (% atuais): registrar o aporte feito
// (atalho: os % atuais viram os % de "como ficaria" depois de executar
// a distribuição) e o cartão "aporte que resolve" do Painel. Funções
// puras, sem React e sem rede — a tela só confirma a prévia e oferece
// DESFAZER (nenhum histórico/snapshot é criado; o desfazer vive só na
// memória). Não há valor em moeda por ativo guardado (v2.4): registrar
// atualiza % atuais, nunca grava dinheiro por ativo nem patrimônio.

import { Asset } from '../types';
import { AssetCalc, EPS, aporteToAlignNoSell } from './domain';

export type DistributionMode = 'sem-vendas' | 'com-vendas';

/** Arredonda para centavos (estimativas em R$ exibidas/registradas). */
export function roundCents(v: number): number {
  return Math.round(v * 100) / 100;
}

/** % guardado com precisão de sobra, sem ruído de ponto flutuante. */
export function roundPct(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

export interface DistributionEntry {
  assetId: string;
  name: string;
  ticker: string;
  /** Quanto entra (+) ou sai (−) do ativo, em R$, já em centavos. */
  delta: number;
  /** % atual antes de registrar. */
  oldPct: number;
  /** % atual depois de registrar (o que é guardado). */
  newPct: number;
  /** Valor estimado antes: total opcional × % atual. */
  estimatedOld: number;
  /** Valor estimado depois: estimado antes + delta. */
  estimatedNew: number;
}

/**
 * Monta a distribuição a registrar a partir do cálculo da tela de
 * Aporte, sobre o total opcional informado: sem vendas usa as compras
 * do rateio (quem não compra é diluído: o % cai); com vendas usa
 * compras/vendas até o ideal (o % novo é o próprio % ideal). Entram
 * todos os ativos cujo % muda — registrar mexe na carteira inteira,
 * não só em quem comprou. Deltas em centavos fecham exatos com a soma
 * calculada (ajuste de arredondamento no maior item).
 */
export function planDistribution(
  rows: AssetCalc[],
  mode: DistributionMode,
  baseTotal: number,
  aporte: number,
): DistributionEntry[] {
  const raw = rows.map((r) => ({
    row: r,
    value: mode === 'sem-vendas' ? r.buyNoSell : r.tradeWithSell,
    newPct:
      mode === 'sem-vendas' ? (r.afterNoSellPct ?? r.currentPct) : r.idealPct,
  }));
  const target = roundCents(raw.reduce((s, x) => s + x.value, 0));
  const entries: DistributionEntry[] = raw
    .map(({ row, value, newPct }) => ({
      assetId: row.asset.id,
      name: row.asset.name,
      ticker: row.asset.ticker,
      delta: roundCents(value),
      oldPct: row.currentPct,
      newPct: roundPct(Math.max(0, newPct)),
      estimatedOld: roundCents(row.currentValue),
      estimatedNew: roundCents(row.currentValue + value),
    }))
    .filter((e) => e.delta !== 0 || Math.abs(e.newPct - e.oldPct) > 1e-6);
  const withDelta = entries.filter((e) => e.delta !== 0);
  if (withDelta.length > 0) {
    const diff = roundCents(target - withDelta.reduce((s, e) => s + e.delta, 0));
    if (diff !== 0) {
      const biggest = withDelta.reduce((a, b) =>
        Math.abs(b.delta) > Math.abs(a.delta) ? b : a,
      );
      biggest.delta = roundCents(biggest.delta + diff);
      biggest.estimatedNew = roundCents(biggest.estimatedOld + biggest.delta);
      // O % novo acompanha o delta ajustado sobre o total após o aporte.
      if (baseTotal + aporte > EPS) {
        biggest.newPct = roundPct(
          Math.max(0, (biggest.estimatedNew / (baseTotal + aporte)) * 100),
        );
      }
    }
  }
  return entries.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/**
 * Aplica a distribuição aos ativos de uma vez: o % atual de cada ativo
 * da lista vira o % de "como ficaria". Não cria histórico — quem chama
 * guarda a carteira anterior para o DESFAZER.
 */
export function applyDistribution(assets: Asset[], entries: DistributionEntry[]): Asset[] {
  const byId = new Map(entries.map((e) => [e.assetId, e]));
  return assets.map((asset) => {
    const entry = byId.get(asset.id);
    if (!entry) return asset;
    return { ...asset, currentPct: entry.newPct };
  });
}

export interface RegisterCheck {
  ok: boolean;
  /** Motivo legível quando não dá para registrar (para mostrar na tela). */
  reason: string | null;
  entries: DistributionEntry[];
}

/**
 * Dá para registrar? Registrar transforma os % atuais nos % de depois
 * da distribuição — e % depois depende do total (diluição): sem o
 * valor total agora (opcional), não há % novo honesto para guardar,
 * então pede o total em vez de chutar. Com o total, registra nos dois
 * modos; o total em si continua efêmero e não é guardado.
 */
export function checkRegister(
  rows: AssetCalc[],
  aporte: number,
  mode: DistributionMode,
  baseTotal: number | null,
): RegisterCheck {
  if (baseTotal == null || baseTotal <= EPS) {
    return {
      ok: false,
      reason:
        'Para registrar, informe o valor total agora (opcional, só para visualizar): é ele que diz como os % atuais ficam depois do aporte. Sem total, a distribuição acima continua válida para executar na corretora — depois é só atualizar os % atuais em Ativos.',
      entries: [],
    };
  }
  const entries = planDistribution(rows, mode, baseTotal, aporte);
  if (entries.length === 0) {
    return {
      ok: false,
      reason:
        mode === 'sem-vendas' && aporte <= EPS
          ? 'Informe um aporte para registrar a distribuição.'
          : 'Nenhuma compra ou venda para registrar neste modo.',
      entries,
    };
  }
  return { ok: true, reason: null, entries };
}

export type ResolveCard =
  | { kind: 'none' }
  | { kind: 'aporte'; amount: number; offenders: string[] }
  | { kind: 'impossivel'; offenders: string[] }
  // Passou da tolerância, mas sem base do momento não há valor em R$
  // honesto para mostrar: o cartão pede o total agora / conferir a
  // posição em vez de calcular sobre a total velho.
  | { kind: 'sem-base'; offenders: string[] };

/**
 * Cartão "aporte que resolve" do Painel: só aparece quando algum ativo
 * passou da tolerância para cima (sobrealocado ou fora do plano). O valor
 * é o aporte que dilui quem mais passou da meta de volta ao alvo, sem
 * vender (aporteToAlignNoSell), arredondado para cima em centavos.
 * Ativo fora do plano com posição nunca dilui até a meta 0: o cartão
 * avisa que só vendendo resolve. Subalocação sozinha não gera cartão
 * (quem está abaixo recebe o rateio de qualquer aporte). Sem base do
 * momento (baseTotal null), o cartão vira pedido do total agora.
 */
export function resolveAporteCard(rows: AssetCalc[], baseTotal: number | null): ResolveCard {
  const sobre = rows.filter((r) => r.status === 'sobre');
  const fora = rows.filter((r) => r.status === 'fora-do-plano');
  if (sobre.length === 0 && fora.length === 0) return { kind: 'none' };
  if (fora.length > 0) {
    return { kind: 'impossivel', offenders: fora.map((r) => r.asset.name) };
  }
  if (baseTotal == null || baseTotal <= EPS) {
    return { kind: 'sem-base', offenders: sobre.map((r) => r.asset.name) };
  }
  const needed = aporteToAlignNoSell(rows, baseTotal);
  if (needed == null) {
    return { kind: 'impossivel', offenders: sobre.map((r) => r.asset.name) };
  }
  if (needed <= 0.005) return { kind: 'none' };
  return {
    kind: 'aporte',
    amount: Math.ceil(needed * 100 - 1e-6) / 100, // −ε: float não cria centavo fantasma
    offenders: sobre.map((r) => r.asset.name),
  };
}
