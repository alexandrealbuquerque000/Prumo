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
}

export type TabId =
  | 'painel'
  | 'ativos'
  | 'rebalancear'
  | 'planos'
  | 'simulador'
  | 'historico'
  | 'ajustes';
