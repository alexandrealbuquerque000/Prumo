// Validação rigorosa do JSON importado/restaurado.
//
// Regra de ouro: arquivo inválido NUNCA substitui os dados atuais. A
// importação só acontece depois que validateState devolve ok=true e o
// usuário confirma o resumo. Qualquer campo fora do formato gera erro
// legível em português, apontando onde está o problema.

import {
  AppState,
  Asset,
  CURRENCIES,
  Currency,
  GROUPS,
  Group,
  LevelGoals,
  Plan,
  Snapshot,
  Tolerances,
} from '../types';
import { deriveGoalsFromAssets, emptyGoals } from './goals';

const MAX_ASSETS = 2000;
const MAX_PLANS = 100;
const MAX_SNAPSHOTS = 500;
const MAX_TEXT = 200;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function text(v: unknown, max = MAX_TEXT): string | null {
  return typeof v === 'string' && v.length <= max ? v : null;
}

function nullableMoney(v: unknown): number | null | undefined {
  if (v === null || v === undefined) return null;
  return isFiniteNumber(v) && v >= 0 && v <= 1e12 ? v : undefined;
}

function pct(v: unknown, max = 100): number | null {
  return isFiniteNumber(v) && v >= 0 && v <= max ? v : null;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  state: AppState | null;
}

function validateAsset(raw: unknown, i: number, errors: string[]): Asset | null {
  const where = `Ativo ${i + 1}`;
  if (!isRecord(raw)) {
    errors.push(`${where}: não é um objeto.`);
    return null;
  }
  const id = text(raw.id, 100);
  const name = text(raw.name);
  const ticker = raw.ticker === undefined ? '' : text(raw.ticker, 30);
  const sector = text(raw.sector, 60);
  if (!id) errors.push(`${where}: id ausente ou inválido.`);
  if (!name || !name.trim()) errors.push(`${where}: nome ausente ou vazio.`);
  if (ticker === null) errors.push(`${where}: ticker inválido.`);
  if (!sector || !sector.trim()) errors.push(`${where}: setor ausente ou vazio.`);
  if (!GROUPS.includes(raw.group as Group)) {
    errors.push(`${where}: grupo "${String(raw.group)}" não é um dos 7 grupos válidos.`);
  }
  if (!CURRENCIES.includes(raw.currency as Currency)) {
    errors.push(`${where}: moeda "${String(raw.currency)}" inválida (use BRL ou USD).`);
  }
  const valueBRL = nullableMoney(raw.valueBRL);
  if (valueBRL === undefined) errors.push(`${where}: valor em R$ inválido ou negativo.`);
  let currentPct: number | null = null;
  if (raw.currentPct !== null && raw.currentPct !== undefined) {
    currentPct = pct(raw.currentPct);
    if (currentPct === null) errors.push(`${where}: % atual fora do intervalo 0–100.`);
  }
  const idealPct = pct(raw.idealPct);
  if (idealPct === null) errors.push(`${where}: % ideal fora do intervalo 0–100.`);
  if (errors.length > 0) return null;
  return {
    id: id!,
    name: name!.trim(),
    ticker: (ticker ?? '').trim(),
    group: raw.group as Group,
    sector: sector!.trim(),
    currency: raw.currency as Currency,
    valueBRL: valueBRL ?? null,
    currentPct,
    idealPct: idealPct!,
  };
}

function validatePlan(raw: unknown, i: number, errors: string[]): Plan | null {
  const where = `Plano ${i + 1}`;
  if (!isRecord(raw)) {
    errors.push(`${where}: não é um objeto.`);
    return null;
  }
  const id = text(raw.id, 100);
  const name = text(raw.name, 80);
  const description = raw.description === undefined ? '' : text(raw.description, 500);
  if (!id) errors.push(`${where}: id ausente ou inválido.`);
  if (!name || !name.trim()) errors.push(`${where}: nome ausente ou vazio.`);
  if (description === null) errors.push(`${where}: descrição inválida.`);
  if (!isRecord(raw.groups)) {
    errors.push(`${where}: campo "groups" ausente.`);
    return null;
  }
  const groups = {} as Record<Group, number>;
  for (const g of GROUPS) {
    const v = pct(raw.groups[g]);
    if (v === null) errors.push(`${where}: % do grupo "${g}" ausente ou fora de 0–100.`);
    else groups[g] = v;
  }
  for (const key of Object.keys(raw.groups)) {
    if (!GROUPS.includes(key as Group)) errors.push(`${where}: grupo desconhecido "${key}".`);
  }
  if (errors.length > 0) return null;
  return {
    id: id!,
    name: name!.trim(),
    description: description ?? '',
    groups,
    builtin: raw.builtin === true,
  };
}

function validateSnapshot(raw: unknown, i: number, errors: string[]): Snapshot | null {
  const where = `Snapshot ${i + 1}`;
  if (!isRecord(raw)) {
    errors.push(`${where}: não é um objeto.`);
    return null;
  }
  const id = text(raw.id, 100);
  const dateISO = text(raw.dateISO, 40);
  const label = raw.label === undefined ? '' : text(raw.label, 120);
  if (!id) errors.push(`${where}: id ausente ou inválido.`);
  if (!dateISO || Number.isNaN(Date.parse(dateISO))) errors.push(`${where}: data inválida.`);
  if (label === null) errors.push(`${where}: rótulo inválido.`);
  const patrimony = nullableMoney(raw.patrimony);
  const aporte = nullableMoney(raw.aporte);
  if (patrimony === undefined || patrimony === null) errors.push(`${where}: patrimônio inválido.`);
  if (aporte === undefined) errors.push(`${where}: aporte inválido.`);
  if (!Array.isArray(raw.assets) || raw.assets.length > MAX_ASSETS) {
    errors.push(`${where}: lista de ativos inválida.`);
    return null;
  }
  const assets: Snapshot['assets'] = [];
  raw.assets.forEach((a, j) => {
    if (!isRecord(a)) {
      errors.push(`${where}, item ${j + 1}: não é um objeto.`);
      return;
    }
    const name = text(a.name);
    const currentPct = pct(a.currentPct);
    const idealPct = pct(a.idealPct);
    const valueBRL = nullableMoney(a.valueBRL);
    if (!name || !GROUPS.includes(a.group as Group) || currentPct === null || idealPct === null || valueBRL === undefined) {
      errors.push(`${where}, item ${j + 1}: campos inválidos.`);
      return;
    }
    assets.push({ name, group: a.group as Group, currentPct, idealPct, valueBRL: valueBRL ?? null });
  });
  if (errors.length > 0) return null;
  return {
    id: id!,
    dateISO: dateISO!,
    label: label ?? '',
    patrimony: patrimony!,
    aporte: aporte ?? 0,
    assets,
  };
}

/**
 * Valida as metas por nível (v2). Na v1 elas não existiam: são derivadas
 * da soma dos % ideais dos ativos (migração automática, sem perder nada).
 */
function validateGoals(
  raw: unknown,
  assets: Asset[],
  version: number,
  errors: string[],
): LevelGoals {
  if (raw === undefined) {
    return version === 1 ? deriveGoalsFromAssets(assets) : emptyGoals();
  }
  if (!isRecord(raw)) {
    errors.push('Metas por nível inválidas.');
    return emptyGoals();
  }
  const goals = emptyGoals();
  const read = (
    rec: unknown,
    keys: string[] | null,
    label: string,
    target: Record<string, number | null>,
  ) => {
    if (rec === undefined) return;
    if (!isRecord(rec)) {
      errors.push(`Metas de ${label} inválidas.`);
      return;
    }
    for (const [k, v] of Object.entries(rec)) {
      if (keys && !keys.includes(k)) {
        errors.push(`Meta de ${label} desconhecida: "${k}".`);
        continue;
      }
      if (k.length > 60) {
        errors.push(`Meta de ${label} com nome longo demais.`);
        continue;
      }
      if (v === null) {
        target[k] = null;
        continue;
      }
      const n = pct(v);
      if (n === null) errors.push(`Meta de ${label} "${k}" fora do intervalo 0–100.`);
      else target[k] = n;
    }
  };
  read(raw.classification, ['Renda Fixa', 'Renda Variável'], 'classificação',
    goals.classification as Record<string, number | null>);
  read(raw.group, [...GROUPS], 'grupo', goals.group as Record<string, number | null>);
  read(raw.sector, null, 'setor', goals.sector);
  read(raw.currency, [...CURRENCIES], 'moeda', goals.currency as Record<string, number | null>);
  return goals;
}

/**
 * Valida um objeto desconhecido como estado completo do Prumo.
 * Aceita a v2 (atual) e a v1 (nome antigo, sem metas por nível nem
 * tolerância de moeda), migrando a v1 automaticamente.
 */
export function validateState(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return { ok: false, errors: ['O arquivo não contém um objeto JSON válido.'], state: null };
  }
  // Aceita o envelope de exportação { app, exportedAt, state } ou o estado puro.
  const root: Record<string, unknown> =
    (raw.app === 'prumo' || raw.app === 'rebalanceia') && isRecord(raw.state)
      ? raw.state
      : raw;

  const version = root.version === 1 || root.version === 2 ? root.version : 0;
  if (version === 0) {
    errors.push(`Versão de dados não suportada: ${String(root.version)} (esperado 1 ou 2).`);
  }
  if (!Array.isArray(root.assets) || root.assets.length > MAX_ASSETS) {
    errors.push('Lista de ativos ausente ou grande demais.');
  }
  if (!Array.isArray(root.plans) || root.plans.length === 0 || root.plans.length > MAX_PLANS) {
    errors.push('Lista de planos ausente, vazia ou grande demais.');
  }
  // Sem retorno antecipado: acumula todos os erros para o usuário corrigir
  // o arquivo de uma vez. Listas inválidas viram listas vazias na checagem.
  const assetsRaw = Array.isArray(root.assets) ? root.assets : [];
  const plansRaw = Array.isArray(root.plans) ? root.plans : [];

  const assets: Asset[] = [];
  assetsRaw.forEach((a, i) => {
    const before = errors.length;
    const asset = validateAsset(a, i, errors);
    if (asset && errors.length === before) assets.push(asset);
  });
  const seenIds = new Set<string>();
  for (const a of assets) {
    if (seenIds.has(a.id)) errors.push(`Id de ativo duplicado: ${a.id}.`);
    seenIds.add(a.id);
  }

  const plans: Plan[] = [];
  plansRaw.forEach((p, i) => {
    const before = errors.length;
    const plan = validatePlan(p, i, errors);
    if (plan && errors.length === before) plans.push(plan);
  });
  const seenPlanIds = new Set<string>();
  for (const p of plans) {
    if (seenPlanIds.has(p.id)) errors.push(`Id de plano duplicado: ${p.id}.`);
    seenPlanIds.add(p.id);
  }

  const snapshotsRaw = root.snapshots === undefined ? [] : root.snapshots;
  if (!Array.isArray(snapshotsRaw) || snapshotsRaw.length > MAX_SNAPSHOTS) {
    errors.push('Histórico de snapshots inválido.');
  }
  const snapshots: Snapshot[] = [];
  if (Array.isArray(snapshotsRaw)) {
    snapshotsRaw.forEach((s, i) => {
      const before = errors.length;
      const snap = validateSnapshot(s, i, errors);
      if (snap && errors.length === before) snapshots.push(snap);
    });
  }

  const customSectors: string[] = [];
  if (root.customSectors !== undefined) {
    if (!Array.isArray(root.customSectors) || root.customSectors.length > 200) {
      errors.push('Lista de setores personalizados inválida.');
    } else {
      for (const s of root.customSectors) {
        const v = text(s, 60);
        if (!v || !v.trim()) errors.push('Setor personalizado vazio ou inválido.');
        else if (!customSectors.includes(v.trim())) customSectors.push(v.trim());
      }
    }
  }

  const tolerancesRaw = isRecord(root.tolerances) ? root.tolerances : {};
  const tolerances = {} as Tolerances;
  (['classification', 'group', 'sector', 'asset', 'currency'] as const).forEach((k) => {
    const v = tolerancesRaw[k];
    // Tolerância de moeda nasceu na v2: na v1, ausência vira o padrão 1,2.
    if (v === undefined && k === 'currency' && version === 1) {
      tolerances[k] = 1.2;
      return;
    }
    if (!isFiniteNumber(v) || v < 1 || v > 10) {
      errors.push(`Tolerância "${k}" inválida (deve ser um número entre 1 e 10).`);
    } else {
      tolerances[k] = v;
    }
  });

  const goals = validateGoals(root.goals, assets, version, errors);

  const manualPatrimony = nullableMoney(root.manualPatrimony);
  if (manualPatrimony === undefined) errors.push('Patrimônio manual inválido ou negativo.');
  const aporte = nullableMoney(root.aporte);
  if (aporte === undefined) errors.push('Aporte inválido ou negativo.');

  const patrimonyMode = root.patrimonyMode === 'manual' ? 'manual' : 'soma';
  if (root.patrimonyMode !== undefined && root.patrimonyMode !== 'soma' && root.patrimonyMode !== 'manual') {
    errors.push('Modo de patrimônio inválido (use "soma" ou "manual").');
  }
  const theme =
    root.theme === 'claro' || root.theme === 'escuro' || root.theme === 'sistema'
      ? root.theme
      : 'sistema';
  if (root.theme !== undefined && !['claro', 'escuro', 'sistema'].includes(String(root.theme))) {
    errors.push('Tema inválido.');
  }
  const activePlanId =
    typeof root.activePlanId === 'string' && plans.some((p) => p.id === root.activePlanId)
      ? root.activePlanId
      : null;

  if (errors.length > 0) return { ok: false, errors, state: null };

  return {
    ok: true,
    errors: [],
    state: {
      version: 2,
      assets,
      plans,
      activePlanId,
      customSectors,
      patrimonyMode,
      manualPatrimony: manualPatrimony ?? null,
      aporte: aporte ?? null,
      tolerances,
      goals,
      theme,
      snapshots,
    },
  };
}

/** Faz o parse do texto e valida; nunca lança exceção. */
export function parseAndValidate(textContent: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(textContent);
  } catch {
    return { ok: false, errors: ['O arquivo não é um JSON válido.'], state: null };
  }
  return validateState(parsed);
}
