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

// Classificação derivada do grupo, como na planilha original:
// Renda Variável = Ações + ETFs + FIIs + Criptomoedas;
// Renda Fixa = Pré-fixada + Inflação + Pós-fixada.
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
  sector: string;
  currency: Currency;
  /** Valor atual em R$ (opcional). Se informado, o % atual é derivado dele. */
  valueBRL: number | null;
  /** % atual digitado à mão (opcional, usado quando não há valor em R$). */
  currentPct: number | null;
  /** % ideal (alvo) do ativo. */
  idealPct: number;
}

export interface Tolerances {
  classification: number; // padrão 1.1
  group: number; // padrão 1.2
  sector: number; // padrão 1.3
  asset: number; // padrão 1.5
  currency: number; // padrão 1.2 (novo na v2: a planilha não tinha regra p/ moeda)
}

/**
 * Metas (% ideal) editáveis por nível, além da meta de cada ativo
 * (Asset.idealPct). null = meta ainda não definida naquele item: a tela de
 * Metas mostra a soma dos % ideais dos ativos como referência, sem forçar
 * valor padrão. As metas de nível NÃO substituem as dos ativos — a
 * distribuição do aporte continua ativo a ativo; divergência entre os
 * níveis gera aviso e pode ser resolvida com "aplicar aos ativos" ou
 * "sincronizar a partir dos ativos".
 */
export interface LevelGoals {
  classification: Record<Classification, number | null>;
  group: Record<Group, number | null>;
  sector: Record<string, number | null>;
  currency: Record<Currency, number | null>;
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

export interface SnapshotAsset {
  name: string;
  group: Group;
  currentPct: number;
  idealPct: number;
  valueBRL: number | null;
}

export interface Snapshot {
  id: string;
  dateISO: string;
  label: string;
  patrimony: number;
  aporte: number;
  assets: SnapshotAsset[];
}

export type Theme = 'claro' | 'escuro' | 'sistema';
export type PatrimonyMode = 'soma' | 'manual';

export interface AppState {
  version: 2;
  assets: Asset[];
  plans: Plan[];
  activePlanId: string | null;
  customSectors: string[];
  patrimonyMode: PatrimonyMode;
  manualPatrimony: number | null;
  aporte: number | null;
  tolerances: Tolerances;
  goals: LevelGoals;
  theme: Theme;
  snapshots: Snapshot[];
}

export type ToleranceLevel = 'classification' | 'group' | 'sector' | 'asset' | 'currency';
export type Status = 'ok' | 'sobre' | 'sub' | 'fora-do-plano' | 'neutro';
