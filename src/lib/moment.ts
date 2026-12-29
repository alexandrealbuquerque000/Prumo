// Base do momento (v2.3): o Prumo NÃO guarda patrimônio oficial.
//
// O mercado varia e qualquer total salvo envelhece — somar aportes em
// cima de um total velho só fabrica um número errado com cara de verdade.
// O foco do app é o rebalanceamento do momento: % atuais × metas + o
// aporte de agora → distribuição. Para enxergar essa distribuição em R$
// (modo com vendas, % após o aporte, aporte que alinha), basta uma base
// do momento, que só pode vir de duas fontes, ambas efêmeras:
//
//  1. "valor total agora (só para visualizar)": digitado pelo usuário,
//     vive SÓ na memória da sessão — nunca entra no estado salvo, no
//     export nem no backup. Fechou/reabriu, o campo volta vazio.
//  2. A soma dos valores salvos dos ativos, DEPOIS que o usuário confere
//     a posição nesta sessão (botão "conferi", colar posição, editar
//     valores, registrar aporte). Ao reabrir, ela volta a ser só uma
//     referência possivelmente desatualizada — nunca base automática.
//
// Sem nenhuma das duas, a base é desconhecida (total = null): a
// distribuição sem vendas continua exata (só precisa de % × metas +
// aporte) e o que depende do total pede o total agora em vez de chutar
// a partir de um número velho.

import { Asset } from '../types';
import { EPS, sumValues } from './domain';

export type BaseSource = 'visualizacao' | 'soma-conferida' | 'nenhuma';

export interface MomentBase {
  /** Total usado nas contas em R$ do momento; null = desconhecido. */
  total: number | null;
  source: BaseSource;
  /** Soma dos valores em R$ salvos nos ativos (referência, pode envelhecer). */
  savedSum: number;
  /** Total digitado só para visualizar nesta sessão (nunca salvo). */
  viewTotal: number | null;
  /** Usuário conferiu a posição nesta sessão? */
  confirmed: boolean;
}

/** Total de visualização válido: número finito e positivo; senão null. */
export function sanitizeViewTotal(v: number | null | undefined): number | null {
  return v != null && Number.isFinite(v) && v > EPS ? v : null;
}

export function momentBase(
  assets: Asset[],
  viewTotal: number | null,
  confirmed: boolean,
): MomentBase {
  const savedSum = sumValues(assets);
  const view = sanitizeViewTotal(viewTotal);
  if (view != null) {
    return { total: view, source: 'visualizacao', savedSum, viewTotal: view, confirmed };
  }
  if (confirmed && savedSum > EPS) {
    return { total: savedSum, source: 'soma-conferida', savedSum, viewTotal: null, confirmed };
  }
  return { total: null, source: 'nenhuma', savedSum, viewTotal: null, confirmed };
}

/**
 * Base numérica para o cálculo puro: 0 quando desconhecida. Quem exibe
 * resultado que depende da base deve olhar `base.total` e pedir o total
 * agora em vez de mostrar número calculado sobre 0.
 */
export function baseForCalc(base: MomentBase): number {
  return base.total ?? 0;
}

/**
 * Precisa do aviso leve de conferir a posição? Sim quando há ativos, o
 * usuário ainda não dispensou nesta sessão e não há base do momento —
 * ou seja, ao reabrir com posição salva (valores ou só %) sem conferir.
 * Não trava nada: é só um lembrete com atalhos.
 */
export function needsFreshnessCheck(
  base: MomentBase,
  assetCount: number,
  dismissed: boolean,
): boolean {
  return assetCount > 0 && !dismissed && base.source === 'nenhuma';
}

/**
 * O total de visualização difere da soma salva a ponto de registrar o
 * modo com vendas virar conta errada? A distribuição com vendas é
 * calculada na escala do total digitado; somá-la nos valores salvos
 * (outra escala) desalinharia cada ativo. Sem vendas não tem esse
 * problema: o delta é só o rateio do aporte, independente do total.
 */
export function viewTotalDiffersFromSaved(base: MomentBase): boolean {
  return base.viewTotal != null && Math.abs(base.viewTotal - base.savedSum) > 0.01;
}
