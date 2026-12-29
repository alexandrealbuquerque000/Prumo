// Operações que mexem nos valores dos ativos: registrar o aporte feito
// (atalho para aplicar a distribuição do momento, sem prometer
// acompanhamento patrimonial — v2.3) e o cartão "aporte que resolve" do
// Painel. Funções puras, sem React e sem rede — a tela só confirma a
// prévia e oferece DESFAZER (nenhum histórico/snapshot é criado; o
// desfazer vive só na memória).

import { Asset } from '../types';
import { AssetCalc, EPS, aporteToAlignNoSell } from './domain';

export type DistributionMode = 'sem-vendas' | 'com-vendas';

/** Arredonda para centavos (valores em R$ nunca guardam fração de centavo). */
export function roundCents(v: number): number {
  return Math.round(v * 100) / 100;
}

export interface DistributionEntry {
  assetId: string;
  name: string;
  ticker: string;
  /** Quanto entra (+) ou sai (−) do ativo, em R$, já em centavos. */
  delta: number;
  /** Valor atual em R$ (0 quando o ativo ainda não tinha valor). */
  oldValue: number;
  /** Valor depois de registrar: oldValue + delta (nunca negativo). */
  newValue: number;
}

/**
 * Monta a distribuição a registrar a partir do cálculo da tela de Aporte:
 * sem vendas usa as compras do rateio; com vendas usa compras/vendas até
 * o ideal. Cada valor é arredondado para centavos e a diferença de
 * arredondamento (no máximo alguns centavos) é ajustada no maior item,
 * para a soma registrada fechar exatamente com a soma calculada.
 */
export function planDistribution(
  rows: AssetCalc[],
  mode: DistributionMode,
): DistributionEntry[] {
  const raw = rows.map((r) => ({
    row: r,
    value: mode === 'sem-vendas' ? r.buyNoSell : r.tradeWithSell,
  }));
  const target = roundCents(raw.reduce((s, x) => s + x.value, 0));
  const entries: DistributionEntry[] = raw
    .map(({ row, value }) => ({ row, delta: roundCents(value) }))
    .filter((x) => x.delta !== 0)
    .map(({ row, delta }) => {
      const oldValue = row.asset.valueBRL ?? 0;
      return {
        assetId: row.asset.id,
        name: row.asset.name,
        ticker: row.asset.ticker,
        delta,
        oldValue,
        newValue: Math.max(0, roundCents(oldValue + delta)),
      };
    });
  if (entries.length > 0) {
    const diff = roundCents(target - entries.reduce((s, e) => s + e.delta, 0));
    if (diff !== 0) {
      const biggest = entries.reduce((a, b) => (Math.abs(b.delta) > Math.abs(a.delta) ? b : a));
      biggest.delta = roundCents(biggest.delta + diff);
      biggest.newValue = Math.max(0, roundCents(biggest.oldValue + biggest.delta));
    }
  }
  return entries.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/**
 * Aplica a distribuição aos ativos de uma vez: soma o delta no valor em
 * R$ de cada ativo da lista (quem não está na lista não muda). Não cria
 * histórico — quem chama guarda a carteira anterior para o DESFAZER.
 */
export function applyDistribution(assets: Asset[], entries: DistributionEntry[]): Asset[] {
  const byId = new Map(entries.map((e) => [e.assetId, e]));
  return assets.map((asset) => {
    const entry = byId.get(asset.id);
    if (!entry) return asset;
    return { ...asset, valueBRL: entry.newValue };
  });
}

export interface RegisterCheck {
  ok: boolean;
  /** Motivo legível quando não dá para registrar (para mostrar na tela). */
  reason: string | null;
  entries: DistributionEntry[];
}

export interface RegisterBase {
  /** Base do momento (lib/moment.ts); null = total desconhecido agora. */
  baseTotal: number | null;
  /** Total só para visualizar digitado nesta sessão (nunca salvo). */
  viewTotal: number | null;
}

/**
 * Dá para registrar? Registrar é só um atalho para aplicar a
 * distribuição do momento nos valores salvos — não transforma a soma
 * salva em patrimônio oficial nem promete acompanhamento: no mês
 * seguinte, confira a posição de novo antes de calcular.
 *
 * - Sem nenhum valor em R$ (carteira só em %), somar o aporte só nos
 *   compradores inventaria valores — o registro pede os valores antes
 *   (digitar em Ativos ou colar a posição). O total só para visualizar
 *   NÃO substitui os valores: ele é efêmero e não vira valor de ativo.
 * - Sem vendas, o delta é o rateio do aporte e não depende do total:
 *   registra mesmo sem base do momento.
 * - Com vendas, o delta foi calculado sobre a base do momento: sem base
 *   (total não informado nem soma conferida) não registra chute; e se o
 *   total de visualização difere da soma salva, somar deltas de outra
 *   escala nos valores salvos desalinharia tudo — pede atualizar a
 *   posição ou limpar o campo de visualização.
 */
export function checkRegister(
  rows: AssetCalc[],
  savedSum: number,
  aporte: number,
  mode: DistributionMode,
  base: RegisterBase = { baseTotal: savedSum, viewTotal: null },
): RegisterCheck {
  const entries = planDistribution(rows, mode);
  if (savedSum <= EPS) {
    return {
      ok: false,
      reason:
        'Informe o valor em R$ dos ativos antes de registrar (em Ativos, dá para colar a posição da corretora). O total só para visualizar não vira valor dos ativos — sem valores, não dá para somar o aporte em cada um.',
      entries,
    };
  }
  if (mode === 'com-vendas') {
    if (base.baseTotal == null || base.baseTotal <= EPS) {
      return {
        ok: false,
        reason:
          'Para registrar com vendas, informe o valor total agora (só para visualizar) ou confira a posição salva nesta sessão — sem uma base do momento, a conta usaria um total velho.',
        entries,
      };
    }
    if (base.viewTotal != null && Math.abs(base.viewTotal - savedSum) > 0.01) {
      return {
        ok: false,
        reason:
          'O total só para visualizar difere da soma dos valores salvos: registrar com vendas somaria valores de outra escala nos ativos. Atualize a posição em Ativos (colar da corretora) ou limpe o campo de visualização para registrar.',
        entries,
      };
    }
  }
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
  // posição em vez de calcular sobre a soma salva velha.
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
