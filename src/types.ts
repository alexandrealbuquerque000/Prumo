// Tipos centrais do Prumo. Todos os dados vivem só no navegador
// (localStorage): nenhum tipo aqui representa chamada de rede ou segredo.

export const GROUPS = [
  'Ações',
  'ETFs',
  'FIIs',
  'Criptomoedas',
  'Pré-fixada',
  'Inflação',
  'Pós-fixada',
] as const;
export type Group = (typeof GROUPS)[number];

export type Classification = 'Renda Fixa' | 'Renda Variável';

export const CLASSIFICATIONS: Classification[] = ['Renda Fixa', 'Renda Variável'];

// Classificação PADRÃO de cada grupo (só ponto de partida da sugestão
// automática — v2.5): o comportamento que vale é o campo
// Asset.classification, editável por ativo. É isso que permite um ETF
// de Treasuries curtíssimos (SGOV) contar como Renda Fixa mesmo no
// grupo ETFs, sem mexer no grupo nem nas metas por grupo.
export const GROUP_CLASSIFICATION: Record<Group, Classification> = {
  'Ações': 'Renda Variável',
  ETFs: 'Renda Variável',
  FIIs: 'Renda Variável',
  Criptomoedas: 'Renda Variável',
  'Pré-fixada': 'Renda Fixa',
  'Inflação': 'Renda Fixa',
  'Pós-fixada': 'Renda Fixa',
};

// Os 18 setores da planilha (sem os espaços finais que quebravam o SUMIF).
export const DEFAULT_SECTORS = [
  'CRI',
  'Tijolo',
  'Híbrido',
  'Bancário',
  'Energia',
  'Saneamento',
  'Multimercado',
  'Papel',
  'Infraestrutura',
  'Shopping',
  'Logística',
  'CRA',
  'Seguros',
  'Commodities',
  'DeFi',
  'Saúde',
  'CDB',
  'Títulos públicos',
] as const;

export const CURRENCIES = ['BRL', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface Asset {
  id: string;
  name: string;
  ticker: string;
  group: Group;
  /**
   * Comportamento RF/RV do ativo (v2.5), independente do grupo: é ele
   * que manda na divisão Renda Fixa × Renda Variável (% atual, meta
   * derivada e redistribuição do nível classificação). Nasce da
   * sugestão inteligente (lib/domain.ts: suggestClassification) e o
   * usuário pode trocar no cadastro/edição — a escolha dele prevalece
   * e nunca é sobrescrita pela sugestão.
   */
  classification: Classification;
  sector: string;
  currency: Currency;
  /**
   * % atual do ativo — a FONTE ÚNICA da posição (v2.4). Não há campo de
   * valor em moeda por ativo: dinheiro por ativo é só estimativa do
   * momento (total opcional × % atual), calculada na hora e nunca
   * guardada. null = ainda não informado (conta 0%).
   */
  currentPct: number | null;
  /** % ideal (alvo) do ativo. */
  idealPct: number;
}

export interface Tolerances {
  classification: number; // padrão 1.1
  group: number; // padrão 1.2
  sector: number; // padrão 1.3
  asset: number; // padrão 1.5
  currency: number; // padrão 1.2 (a planilha não tinha regra p/ moeda)
}

/**
 * Metas derivadas por nível (v2.1 — fonte única da verdade): a meta de
 * cada ATIVO (Asset.idealPct) é a única meta guardada. Grupo,
 * classificação, setor e moeda são sempre a SOMA das metas dos ativos
 * do recorte, calculada na hora — nunca um valor independente que possa
 * contradizer os ativos. Editar um nível superior redistribui o novo
 * total entre os ativos dele (ver lib/goals.ts).
 */
export interface DerivedGoals {
  classification: Record<Classification, number>;
  group: Record<Group, number>;
  sector: Record<string, number>;
  currency: Record<Currency, number>;
}

export type GoalLevel = 'ativo' | 'grupo' | 'classificacao' | 'setor' | 'moeda';

export interface Plan {
  id: string;
  name: string;
  description: string;
  /** % ideal por grupo; a soma esperada é 100. */
  groups: Record<Group, number>;
  builtin: boolean;
}

export type Theme = 'claro' | 'escuro' | 'sistema';

/**
 * Estado salvo (localStorage/export). Versão 6 = Prumo v2.5+: cada
 * ativo guarda o comportamento RF/RV (Asset.classification). Versão 5
 * = Prumo v2.4+: a posição
 * de cada ativo é SÓ o % atual (sem valor em moeda por ativo guardado),
 * sem patrimônio manual nem oficial, sem metas independentes por nível
 * (só a meta de cada ativo existe; os demais níveis são derivados) e sem
 * histórico/snapshots. O "valor total agora (opcional)" vive só na
 * memória da sessão (lib/moment.ts) e nunca entra aqui. Estados v1–v5
 * são migrados na leitura (lib/validation.ts): valores em R$ antigos
 * por ativo viram % atual na mesma proporção que valiam, o
 * comportamento RF/RV é inferido por grupo/setor/nome/ticker (ex.:
 * SGOV/ETF de Treasuries → Renda Fixa) e carteira, planos,
 * tolerâncias e tema seguem intactos.
 */
export interface AppState {
  version: 6;
  assets: Asset[];
  plans: Plan[];
  activePlanId: string | null;
  customSectors: string[];
  aporte: number | null;
  tolerances: Tolerances;
  theme: Theme;
}

export type ToleranceLevel = 'classification' | 'group' | 'sector' | 'asset' | 'currency';
export type Status = 'ok' | 'sobre' | 'sub' | 'fora-do-plano' | 'neutro';
