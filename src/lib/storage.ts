// Persistência 100% local: localStorage do navegador, nenhuma rede.
//
// As chaves mantêm o nome antigo (rebalanceia.*) de propósito: renomear a
// chave apagaria a carteira de quem já usava o app. O conteúdo migrou de
// v1 para v2 dentro da mesma chave (ver validation.ts).
//  - rebalanceia.state.v1   → estado atual (conteúdo v2)
//  - rebalanceia.backup.v1  → cópia automática antes de importação,
//                             restauração de exemplo ou "apagar tudo"

import { AppState, Asset, Group, Plan } from '../types';
import { deriveGoalsFromAssets, emptyGoals } from './goals';
import { validateState } from './validation';

export const STATE_KEY = 'rebalanceia.state.v1';
export const BACKUP_KEY = 'rebalanceia.backup.v1';

export function uid(): string {
  // Id local suficiente (não é segredo nem identificador de conta).
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  );
}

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

export const USMLE_PLAN: Plan = {
  id: 'plano-usmle',
  name: 'USMLE',
  description:
    'Plano defensivo/liquidez para a fase do USMLE: Renda Fixa 95% × Renda Variável 5% (só criptomoedas).',
  groups: {
    'Ações': 0,
    ETFs: 0,
    FIIs: 0,
    Criptomoedas: 5,
    'Pré-fixada': 0,
    'Inflação': 65,
    'Pós-fixada': 30,
  },
  builtin: true,
};

export function emptyState(): AppState {
  return {
    version: 2,
    assets: [],
    plans: [structuredClone(DEFAULT_PLAN), structuredClone(USMLE_PLAN)],
    activePlanId: DEFAULT_PLAN.id,
    customSectors: [],
    patrimonyMode: 'soma',
    manualPatrimony: null,
    aporte: null,
    tolerances: { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 },
    goals: emptyGoals(),
    theme: 'sistema',
    snapshots: [],
  };
}

// Estrutura da planilha original (36 ativos, grupos, setores, moedas e
// % ideais), SEM valores pessoais: o % atual de exemplo é igual ao ideal
// (carteira no alvo) e nenhum valor em R$ é preenchido.
const EXAMPLE_ROWS: [string, string, Group, string, 'BRL' | 'USD', number][] = [
  ['BB Seguridade', 'BBSE3', 'Ações', 'Seguros', 'BRL', 0],
  ['Banco do Brasil', 'BBAS3', 'Ações', 'Bancário', 'BRL', 7],
  ['Copasa', 'CSMG3', 'Ações', 'Saneamento', 'BRL', 0],
  ['Sanepar', 'SAPR4', 'Ações', 'Saneamento', 'BRL', 0],
  ['Cosan', 'CSAN3', 'Ações', 'Energia', 'BRL', 0],
  ['Fleury', 'FLRY3', 'Ações', 'Saúde', 'BRL', 0],
  ['Klabin', 'KLBN4', 'Ações', 'Papel', 'BRL', 0],
  ['Itaúsa', 'ITSA4', 'Ações', 'Bancário', 'BRL', 0],
  ['Taesa', 'TAEE4', 'Ações', 'Energia', 'BRL', 0],
  ['WEG', 'WEGE3', 'Ações', 'Infraestrutura', 'BRL', 0],
  ['Ethereum', 'ETH/BRL', 'Criptomoedas', 'DeFi', 'BRL', 0.1],
  ['Bitcoin', 'BTC/BRL', 'Criptomoedas', 'DeFi', 'BRL', 0.9],
  ['iShares 20+ Year Treasury', 'TLT', 'ETFs', 'Títulos públicos', 'USD', 4],
  ['Vanguard Total World Bond', 'BNDW', 'ETFs', 'Multimercado', 'USD', 3],
  ['Vanguard Total Bond Market', 'BND', 'ETFs', 'Multimercado', 'USD', 0],
  ['Vanguard Total Intl Bond', 'BNDX', 'ETFs', 'Multimercado', 'USD', 0],
  ['iShares 0-3 Month Treasury', 'SGOV', 'ETFs', 'Títulos públicos', 'USD', 0],
  ['iShares Treasury Floating Rate', 'TFLO', 'ETFs', 'Títulos públicos', 'USD', 0],
  ['Schwab US Dividend Equity', 'SCHD', 'ETFs', 'Multimercado', 'USD', 0],
  ['Vanguard Total World Stock', 'VT', 'ETFs', 'Multimercado', 'USD', 5],
  ['Vanguard Total Intl Stock', 'VXUS', 'ETFs', 'Multimercado', 'USD', 0],
  ['Vanguard Total Stock Market', 'VTI', 'ETFs', 'Multimercado', 'USD', 0],
  ['Vanguard S&P 500', 'VOO', 'ETFs', 'Multimercado', 'USD', 0],
  ['Vanguard Real Estate', 'VNQ', 'ETFs', 'Multimercado', 'USD', 0],
  ['iShares Gold', 'IAU', 'ETFs', 'Commodities', 'USD', 2],
  ['Capitania Securities II FII', 'CPTS11', 'FIIs', 'CRI', 'BRL', 6],
  ['Pátria Log', 'HGLG11', 'FIIs', 'Logística', 'BRL', 0],
  ['Kinea Renda Imobiliária', 'KNRI11', 'FIIs', 'Híbrido', 'BRL', 0],
  ['Itaú Asset Rural Fiagro', 'RURA11', 'FIIs', 'CRA', 'BRL', 2],
  ['Kinea Securities FII', 'KNSC11', 'FIIs', 'CRI', 'BRL', 0],
  ['XP Log', 'XPLG11', 'FIIs', 'Logística', 'BRL', 0],
  ['XP Malls', 'XPML11', 'FIIs', 'Shopping', 'BRL', 0],
  ['Tesouro Prefixado', '', 'Pré-fixada', 'Títulos públicos', 'BRL', 0],
  ['Tesouro Selic', '', 'Pós-fixada', 'Títulos públicos', 'BRL', 0],
  ['Tesouro IPCA+ 2029', '', 'Inflação', 'Títulos públicos', 'BRL', 45],
  ['CDB Banco Inter', '', 'Pós-fixada', 'CDB', 'BRL', 25],
];

export function exampleState(): AppState {
  const base = emptyState();
  const assets: Asset[] = EXAMPLE_ROWS.map(([name, ticker, group, sector, currency, ideal]) => ({
    id: uid(),
    name,
    ticker,
    group,
    sector,
    currency,
    valueBRL: null,
    currentPct: ideal,
    idealPct: ideal,
  }));
  // Metas por nível derivadas dos % ideais do exemplo (coerentes desde o início).
  return { ...base, assets, goals: deriveGoalsFromAssets(assets) };
}

function readKey(key: string): AppState | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const result = validateState(JSON.parse(raw));
    return result.ok ? result.state : null;
  } catch {
    return null;
  }
}

/** Carrega o estado salvo; se estiver corrompido, começa vazio (sem travar). */
export function loadState(): AppState {
  return readKey(STATE_KEY) ?? emptyState();
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Armazenamento cheio/indisponível: o app continua em memória.
  }
}

/** Guarda cópia de segurança do estado atual antes de operação destrutiva. */
export function saveBackup(state: AppState): void {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(state));
  } catch {
    // idem
  }
}

export function loadBackup(): AppState | null {
  return readKey(BACKUP_KEY);
}

export function hasBackup(): boolean {
  try {
    return localStorage.getItem(BACKUP_KEY) !== null;
  } catch {
    return false;
  }
}

/** Envelope de exportação com metadados (a validação aceita com ou sem). */
export function exportJSON(state: AppState): string {
  return JSON.stringify(
    { app: 'prumo', exportedAt: new Date().toISOString(), state },
    null,
    2,
  );
}
