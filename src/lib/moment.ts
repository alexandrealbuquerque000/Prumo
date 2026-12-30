// Base do momento (v2.4): o Prumo NÃO guarda patrimônio nem valor em
// moeda por ativo. A posição guardada é só o % atual de cada ativo —
// é isso que o usuário edita e o que persiste.
//
// Para enxergar a carteira em dinheiro, existe UM campo opcional:
// "valor total agora". Ele é foto do momento, efêmero: vive só na
// memória da sessão, nunca entra no estado salvo, no export nem no
// backup, e some ao fechar. Com ele, cada ativo mostra na hora o
// valor estimado = total × % atual (e, com o aporte, como ficaria).
// Sem ele, tudo em % e a distribuição sem vendas continuam exatos;
// só o que depende do total em R$ pede o total em vez de chutar.

import { EPS } from './domain';

export type BaseSource = 'visualizacao' | 'nenhuma';

export interface MomentBase {
  /** Total opcional usado nas estimativas em R$; null = não informado. */
  total: number | null;
  source: BaseSource;
  /** Total digitado só para visualizar nesta sessão (nunca salvo). */
  viewTotal: number | null;
}

/** Total de visualização válido: número finito e positivo; senão null. */
export function sanitizeViewTotal(v: number | null | undefined): number | null {
  return v != null && Number.isFinite(v) && v > EPS ? v : null;
}

export function momentBase(viewTotal: number | null): MomentBase {
  const view = sanitizeViewTotal(viewTotal);
  if (view != null) return { total: view, source: 'visualizacao', viewTotal: view };
  return { total: null, source: 'nenhuma', viewTotal: null };
}

/**
 * Base numérica para o cálculo puro: 0 quando não informada. Quem exibe
 * estimativa em R$ deve olhar `base.total` e pedir o total opcional em
 * vez de mostrar número calculado sobre 0.
 */
export function baseForCalc(base: MomentBase): number {
  return base.total ?? 0;
}

/**
 * Aviso leve ao reabrir (sem travar nada): os % atuais salvos podem ter
 * envelhecido com o mercado. Some quando o usuário dispensa, edita a
 * posição nesta sessão ou informa o total agora.
 */
export function needsFreshnessCheck(
  base: MomentBase,
  assetCount: number,
  dismissed: boolean,
): boolean {
  return assetCount > 0 && !dismissed && base.source === 'nenhuma';
}
