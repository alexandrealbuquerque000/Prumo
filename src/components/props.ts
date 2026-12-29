import { AppState } from '../types';
import { PortfolioCalc } from '../lib/domain';

/** Props compartilhadas por todas as seções da interface. */
export interface SectionProps {
  state: AppState;
  /** Atualiza o estado (e persiste no localStorage). */
  update: (patch: Partial<AppState> | ((prev: AppState) => AppState)) => void;
  calc: PortfolioCalc;
  patrimony: number;
  aporte: number;
  notify: (message: string) => void;
  goTo: (tab: TabId) => void;
  /**
   * Oferece DESFAZER para uma ação que mexeu nos valores (registrar
   * aporte, colar posição): guarda carteira+aporte de antes, em memória,
   * sem criar histórico/snapshot. O botão fica visível em qualquer tela
   * até ser usado ou dispensado.
   */
  offerUndo: (label: string, before: { assets: AppState['assets']; aporte: number | null }) => void;
}

export type TabId =
  | 'painel'
  | 'metas'
  | 'rebalancear'
  | 'ativos'
  | 'simulador'
  | 'ajustes';
