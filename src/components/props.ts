import { AppState } from '../types';
import { PortfolioCalc } from '../lib/domain';
import { MomentBase } from '../lib/moment';

/** Props compartilhadas por todas as seções da interface. */
export interface SectionProps {
  state: AppState;
  /** Atualiza o estado salvo (e persiste no localStorage). */
  update: (patch: Partial<AppState> | ((prev: AppState) => AppState)) => void;
  calc: PortfolioCalc;
  /**
   * Base do momento (v2.4): valor total agora opcional, digitado nesta
   * sessão só para estimar em R$ (total × % atual); null = não
   * informado. Nunca é guardado (lib/moment.ts).
   */
  base: MomentBase;
  /** Valor total agora, só para visualizar — memória da sessão, nunca salvo. */
  viewTotal: number | null;
  setViewTotal: (v: number | null) => void;
  /** Aviso de conferir a posição dispensado nesta sessão? */
  freshnessDismissed: boolean;
  dismissFreshness: () => void;
  aporte: number;
  notify: (message: string) => void;
  goTo: (tab: TabId) => void;
  /**
   * Oferece DESFAZER para uma ação que mexeu nos % atuais (registrar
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
