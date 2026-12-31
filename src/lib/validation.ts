// Validação rigorosa do JSON importado/restaurado.
//
// Regra de ouro: arquivo inválido NUNCA substitui os dados atuais. A
// importação só acontece depois que validateState devolve ok=true e o
// usuário confirma o resumo. Qualquer campo fora do formato gera erro
// legível em português, apontando onde está o problema.

import {
  AppState,
  Asset,
  CLASSIFICATIONS,
  Classification,
  CURRENCIES,
  Currency,
  GROUPS,
  Group,
  Plan,
  Tolerances,
} from '../types';
import { DEFAULT_PLAN, suggestClassification } from './domain';

const MAX_ASSETS = 2000;
const MAX_PLANS = 100;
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

interface ValidatedAsset {
  asset: Asset;
  /** Valor em R$ de formatos antigos (v1–v4); vira % na migração. */
  legacyValueBRL: number | null;
}

function validateAsset(raw: unknown, i: number, errors: string[]): ValidatedAsset | null {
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
  // Comportamento RF/RV (v6): presente precisa ser válido; ausente
  // (dados v1–v5) é inferido pela sugestão inteligente logo abaixo.
  let classification: Classification | null = null;
  if (raw.classification !== undefined && raw.classification !== null) {
    if (CLASSIFICATIONS.includes(raw.classification as Classification)) {
      classification = raw.classification as Classification;
    } else {
      errors.push(`${where}: classificação "${String(raw.classification)}" inválida (use Renda Fixa ou Renda Variável).`);
    }
  }
  if (errors.length > 0) return null;
  return {
    asset: {
      id: id!,
      name: name!.trim(),
      ticker: (ticker ?? '').trim(),
      group: raw.group as Group,
      classification:
        classification ??
        suggestClassification({
          name: name!.trim(),
          ticker: (ticker ?? '').trim(),
          group: raw.group as Group,
          sector: sector!.trim(),
        }),
      sector: sector!.trim(),
      currency: raw.currency as Currency,
      currentPct,
      idealPct: idealPct!,
    },
    legacyValueBRL: valueBRL ?? null,
  };
}

/**
 * Migração v1–v4 → v6: sai o valor em moeda por ativo; a posição
 * passa a ser só o % atual. Se havia valores antigos somando > 0, o
 * % atual de cada ativo vira exatamente a proporção que aquele valor
 * representava (valor ÷ soma) — a carteira efetiva não muda, só deixa
 * de existir uma segunda fonte da verdade que anulava a % editada.
 * Sem valores antigos, o % atual salvo fica como está. Planos,
 * tolerâncias, tema e o resto não são tocados aqui.
 */
function migrateLegacyValues(validated: ValidatedAsset[]): Asset[] {
  const soma = validated.reduce((s, v) => s + (v.legacyValueBRL ?? 0), 0);
  if (soma <= 0) return validated.map((v) => v.asset);
  return validated.map((v) => ({
    ...v.asset,
    currentPct: Math.round(((v.legacyValueBRL ?? 0) / soma) * 100 * 1e6) / 1e6,
  }));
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

/**
 * Plano embutido removido na v2.1: só sai do estado salvo se for
 * reconhecível como o de fábrica intacto (mesmo id, builtin e mesmos
 * nome/descrição/% por grupo). Cópia editada pelo usuário — mesmo com o
 * mesmo id ou nome — é preservada (e perde a marca de embutido, porque
 * não é mais o de fábrica). Planos do usuário nunca são apagados aqui.
 */
const REMOVED_BUILTIN_PLAN = {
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
  } as Record<Group, number>,
};

function isRemovedBuiltinPlan(plan: Plan): boolean {
  return (
    plan.id === REMOVED_BUILTIN_PLAN.id &&
    plan.builtin &&
    plan.name === REMOVED_BUILTIN_PLAN.name &&
    plan.description === REMOVED_BUILTIN_PLAN.description &&
    GROUPS.every((g) => plan.groups[g] === REMOVED_BUILTIN_PLAN.groups[g])
  );
}

/**
 * Migração de planos: remove o embutido descontinuado (só o intacto),
 * preserva todos os planos do usuário e garante que nunca sobra lista
 * vazia (se só havia o embutido removido, entra o Padrão).
 */
function migratePlans(plans: Plan[]): Plan[] {
  const kept = plans
    .filter((plan) => !isRemovedBuiltinPlan(plan))
    .map((plan) =>
      plan.id === REMOVED_BUILTIN_PLAN.id && plan.builtin
        ? { ...plan, builtin: false } // cópia editada: vira plano do usuário
        : plan,
    );
  return kept.length > 0 ? kept : [structuredClone(DEFAULT_PLAN)];
}

/**
 * Valida um objeto desconhecido como estado completo do Prumo.
 * Aceita v6 (atual, Prumo v2.5+: comportamento RF/RV por ativo), v5
 * (posição só em %), v4, v3, v2 (metas
 * independentes por nível e patrimônio manual) e v1 (nome antigo),
 * migrando as antigas:
 *  - comportamento RF/RV ausente (v1–v5) é inferido por grupo/setor/
 *    nome/ticker (SGOV/ETF de Treasuries → Renda Fixa); o salvo no v6
 *    é respeitado como está;
 *  - valor em R$ por ativo (v1–v4) vira % atual na mesma proporção
 *    (migrateLegacyValues) e deixa de ser guardado;
 *  - patrimônio manual/modo, metas por nível e o histórico/snapshots
 *    (removidos na v2.2) são DESCARTADOS com segurança — mesmo se o
 *    histórico antigo vier corrompido, ele não trava a migração;
 *  - o plano embutido descontinuado sai só se estiver intacto;
 *  - carteira (na proporção efetiva), planos do usuário, tolerâncias,
 *    tema e demais ajustes ficam intactos.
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

  const version =
    root.version === 1 ||
    root.version === 2 ||
    root.version === 3 ||
    root.version === 4 ||
    root.version === 5 ||
    root.version === 6
      ? root.version
      : 0;
  if (version === 0) {
    errors.push(`Versão de dados não suportada: ${String(root.version)} (esperado 1, 2, 3, 4, 5 ou 6).`);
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

  const validatedAssets: ValidatedAsset[] = [];
  assetsRaw.forEach((a, i) => {
    const before = errors.length;
    const validated = validateAsset(a, i, errors);
    if (validated && errors.length === before) validatedAssets.push(validated);
  });
  const assets = migrateLegacyValues(validatedAssets);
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

  // Histórico/snapshots (v1–v3): campo descontinuado na v2.2, ignorado
  // por completo na migração — não é validado nem copiado para o estado.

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
    // Tolerância de moeda nasceu depois da v1: ausência vira o padrão 1,2.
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

  // Campos descontinuados: goals, manualPatrimony, patrimonyMode e
  // snapshots são simplesmente ignorados na migração — mesmo se
  // vierem estranhos, não quebram nem apagam a carteira. Não há
  // patrimônio guardado (o total opcional nem entra no estado) e as
  // metas dos níveis derivam das metas dos ativos (fonte única). Um
  // eventual campo de total de visualização num arquivo é ignorado
  // como qualquer campo desconhecido.
  const aporte = nullableMoney(root.aporte);
  if (aporte === undefined) errors.push('Aporte inválido ou negativo.');

  const theme =
    root.theme === 'claro' || root.theme === 'escuro' || root.theme === 'sistema'
      ? root.theme
      : 'sistema';
  if (root.theme !== undefined && !['claro', 'escuro', 'sistema'].includes(String(root.theme))) {
    errors.push('Tema inválido.');
  }
  const migratedPlans = migratePlans(plans);
  const activePlanId =
    typeof root.activePlanId === 'string' &&
    migratedPlans.some((p) => p.id === root.activePlanId)
      ? root.activePlanId
      : (migratedPlans.find((p) => p.id === DEFAULT_PLAN.id)?.id ??
        migratedPlans[0]?.id ??
        null);

  if (errors.length > 0) return { ok: false, errors, state: null };

  return {
    ok: true,
    errors: [],
    state: {
      version: 6,
      assets,
      plans: migratedPlans,
      activePlanId,
      customSectors,
      aporte: aporte ?? null,
      tolerances,
      theme,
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
