// Metas: % ideal editável em cada nível — ativo, grupo/categoria,
// classificação RF × RV, setor e moeda/dolarização — com atual × meta,
// desvio, checagem/semáforo por tolerância e distribuição do aporte.
// Divergência entre níveis é avisada (nunca corrigida em silêncio) e pode
// ser resolvida nos dois sentidos. Planos de alocação vivem aqui dentro:
// são atalhos de meta por grupo, não uma página separada.
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Percent,
  Target,
} from 'lucide-react';
import { SectionProps } from './props';
import { Card, ConfirmModal, DeviationBar, EmptyState, InlinePct, StatusBadge } from './ui';
import { Plans } from './Plans';
import { GoalLevel } from '../types';
import {
  GoalRow,
  LEVEL_LABELS,
  applyAllLevelGoals,
  consistencyIssues,
  deriveGoalsFromAssets,
  goalRows,
  normalizeLevelGoals,
  toleranceOf,
  withGoal,
} from '../lib/goals';
import { fmtBRLSigned, fmtCheck, fmtPct, fmtPp } from '../lib/format';

const LEVELS: { id: GoalLevel; hint: string }[] = [
  { id: 'ativo', hint: 'Meta de cada ativo — é ela que dirige a distribuição do aporte.' },
  { id: 'grupo', hint: 'Ações, ETFs, FIIs, Criptomoedas, Pré-fixada, Inflação e Pós-fixada.' },
  { id: 'classificacao', hint: 'Renda Fixa × Renda Variável, a decisão mais grossa da carteira.' },
  { id: 'setor', hint: 'Concentração por setor (os 18 da planilha + personalizados).' },
  { id: 'moeda', hint: 'Quanto da carteira está dolarizado (USD) e quanto em reais (BRL).' },
];

export function Goals(props: SectionProps) {
  const { state, update, calc, notify } = props;
  const [level, setLevel] = useState<GoalLevel>('grupo');
  const [confirmApply, setConfirmApply] = useState(false);

  const rows = useMemo(
    () => goalRows(level, calc, state.goals, state.tolerances),
    [level, calc, state.goals, state.tolerances],
  );
  const issues = useMemo(
    () => consistencyIssues(calc, state.goals, state.tolerances),
    [calc, state.goals, state.tolerances],
  );
  const tol = toleranceOf(level, state.tolerances);
  const definedSum = rows.reduce((s, r) => s + (r.goalPct ?? 0), 0);
  const hasDefined = rows.some((r) => r.goalPct != null);
  const levelIssues = issues.filter((i) => i.level === level);

  const setGoal = (row: GoalRow, value: number | null) => {
    if (level === 'ativo') {
      // No nível ativo, editar a meta é editar o % ideal do ativo.
      if (value == null) return;
      update((prev) => ({
        ...prev,
        assets: prev.assets.map((a) => (a.id === row.assetId ? { ...a, idealPct: value } : a)),
      }));
      return;
    }
    update((prev) => ({ ...prev, goals: withGoal(prev.goals, level, row.key, value) }));
  };

  const syncFromAssets = () => {
    update((prev) => ({ ...prev, goals: deriveGoalsFromAssets(prev.assets) }));
    notify('Metas de todos os níveis sincronizadas a partir dos % ideais dos ativos.');
  };

  const applyToAssets = () => {
    const newIdeal = applyAllLevelGoals(level, state.goals, state.assets);
    update((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        newIdeal.has(a.id) ? { ...a, idealPct: newIdeal.get(a.id)! } : a,
      ),
    }));
    setConfirmApply(false);
    notify(`Metas de ${LEVEL_LABELS[level].toLowerCase()} aplicadas aos % ideais dos ativos.`);
  };

  const normalize = () => {
    update((prev) => ({ ...prev, goals: normalizeLevelGoals(prev.goals, level) }));
    notify(`Metas de ${LEVEL_LABELS[level].toLowerCase()} normalizadas para somar 100%.`);
  };

  if (state.assets.length === 0) {
    return (
      <div className="space-y-4">
        <Card title="Metas">
          <EmptyState>
            Cadastre ativos (ou carregue o exemplo no Painel) para definir metas por ativo, grupo,
            classificação, setor e moeda.
          </EmptyState>
        </Card>
        <Plans {...props} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Consistência entre níveis */}
      <section
        className={`rounded-3xl border p-4 shadow-sm sm:p-5 ${
          issues.length === 0
            ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10'
            : 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
        }`}
      >
        <h2 className="flex items-center gap-2 text-base font-bold sm:text-lg">
          {issues.length === 0 ? (
            <CheckCircle2 size={19} className="text-emerald-600 dark:text-emerald-300" aria-hidden />
          ) : (
            <AlertTriangle size={19} className="text-amber-600 dark:text-amber-300" aria-hidden />
          )}
          Consistência das metas
        </h2>
        {issues.length === 0 ? (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Todos os níveis fecham 100% e concordam entre si. Carteira no prumo das metas.
          </p>
        ) : (
          <>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900 dark:text-amber-100">
              {issues.slice(0, 8).map((issue, i) => (
                <li key={i}>{issue.message}</li>
              ))}
              {issues.length > 8 && <li>…e mais {issues.length - 8} divergência(s).</li>}
            </ul>
            <p className="mt-2 text-xs text-amber-800/80 dark:text-amber-200/80">
              Nada é corrigido sozinho: ajuste as metas, normalize para 100%, aplique o nível aos
              ativos ou sincronize os níveis a partir dos ativos.
            </p>
          </>
        )}
        <button
          type="button"
          onClick={syncFromAssets}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white/70 px-3 py-2 text-sm font-semibold hover:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:hover:bg-slate-900"
        >
          <ArrowUpFromLine size={15} aria-hidden /> Sincronizar metas a partir dos ativos
        </button>
      </section>

      <Card
        title="Metas por nível"
        subtitle="Edite a meta direto na tabela. Desvio positivo = falta comprar; checagem 1,00 = exatamente na meta."
      >
        <div
          className="mb-1 flex flex-wrap gap-1 rounded-xl border border-slate-200 p-1 dark:border-slate-800"
          role="tablist"
          aria-label="Nível da meta"
        >
          {LEVELS.map(({ id }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={level === id}
              onClick={() => setLevel(id)}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
                level === id
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {LEVEL_LABELS[id]}
            </button>
          ))}
        </div>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          {LEVELS.find((l) => l.id === level)?.hint} Tolerância deste nível:{' '}
          <strong className="tnum">{tol.toLocaleString('pt-BR')}×</strong> (editável em Ajustes) —
          sobrealocado acima dela, subalocado abaixo de{' '}
          {(1 / tol).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}×.
        </p>

        <div className="overflow-x-auto">
          <table className="tnum w-full min-w-[400px] text-sm md:min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3 font-semibold">Item</th>
                <th className="py-2 pr-3 font-semibold">Atual × meta</th>
                <th className="py-2 pr-3 text-right font-semibold">% atual</th>
                <th className="py-2 pr-3 text-right font-semibold">Meta</th>
                <th className="py-2 pr-3 text-right font-semibold">Desvio</th>
                <th className="hidden py-2 pr-3 text-right font-semibold md:table-cell" title="Atual ÷ meta (1,00 = na meta)">
                  Checagem
                </th>
                <th className="hidden py-2 pr-3 font-semibold sm:table-cell">Situação</th>
                <th className="hidden py-2 pr-3 text-right font-semibold lg:table-cell">Aporte s/ vendas</th>
                <th className="hidden py-2 text-right font-semibold lg:table-cell">C/ vendas</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70 dark:border-slate-800/60 dark:hover:bg-slate-800/40"
                >
                  <td className="max-w-32 py-2 pr-2 sm:max-w-56 sm:pr-3">
                    <div className="truncate font-medium" title={row.label}>
                      {row.label}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {row.detail}
                      {level !== 'ativo' &&
                        ` · ${row.count} ${row.count === 1 ? 'ativo' : 'ativos'}`}
                    </div>
                    {row.divergencePp != null && Math.abs(row.divergencePp) > 0.05 && (
                      <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        ativos somam {fmtPct(row.derivedIdealPct)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <DeviationBar
                      current={row.currentPct}
                      goal={row.effectiveGoalPct}
                      status={row.status}
                    />
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold">{fmtPct(row.currentPct)}</td>
                  <td className="py-2 pr-3 text-right">
                    <InlinePct
                      label={`Meta de ${row.label} em %`}
                      value={row.goalPct}
                      placeholder={fmtPct(row.derivedIdealPct, 1).replace('%', '')}
                      onCommit={(v) => setGoal(row, v)}
                    />
                  </td>
                  <td
                    className={`py-2 pr-3 text-right font-medium ${
                      row.diffPp > 0.005
                        ? 'text-amber-600 dark:text-amber-400'
                        : row.diffPp < -0.005
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {fmtPp(row.diffPp)}
                  </td>
                  <td className="hidden py-2 pr-3 text-right md:table-cell">{fmtCheck(row.check)}</td>
                  <td className="hidden py-2 pr-3 sm:table-cell">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="hidden py-2 pr-3 text-right lg:table-cell">
                    {row.buyNoSell > 0.005 ? fmtBRLSigned(row.buyNoSell) : '—'}
                  </td>
                  <td
                    className={`hidden py-2 text-right font-medium lg:table-cell ${
                      (row.goalTradeWithSell ?? row.tradeWithSell) < -0.005
                        ? 'text-rose-600 dark:text-rose-400'
                        : (row.goalTradeWithSell ?? row.tradeWithSell) > 0.005
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : ''
                    }`}
                  >
                    {Math.abs(row.goalTradeWithSell ?? row.tradeWithSell) > 0.005
                      ? fmtBRLSigned(row.goalTradeWithSell ?? row.tradeWithSell)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 font-semibold dark:border-slate-700">
                <td className="py-2 pr-3">Soma</td>
                <td />
                <td className="py-2 pr-3 text-right">{fmtPct(calc.sumCurrentPct)}</td>
                <td
                  className={`py-2 pr-3 text-right ${
                    hasDefined && Math.abs(definedSum - 100) > 0.05
                      ? 'text-amber-600 dark:text-amber-400'
                      : ''
                  }`}
                >
                  {hasDefined ? fmtPct(definedSum) : '—'}
                </td>
                <td colSpan={5} className="py-2 text-right text-xs font-normal text-slate-400">
                  {hasDefined && Math.abs(definedSum - 100) > 0.05
                    ? 'metas não fecham 100%'
                    : 'metas fecham 100%'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {level !== 'ativo' && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setConfirmApply(true)}
              disabled={!hasDefined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowDownToLine size={15} aria-hidden /> Aplicar metas deste nível aos ativos
            </button>
            <button
              type="button"
              onClick={normalize}
              disabled={!hasDefined || Math.abs(definedSum - 100) <= 0.05}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Percent size={15} aria-hidden /> Normalizar para 100%
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Target size={14} aria-hidden />
              Campo vazio = meta não definida; o número apagado é a soma atual dos ativos.
            </span>
          </div>
        )}
        {levelIssues.length > 0 && (
          <p className="mt-3 text-xs font-medium text-amber-600 dark:text-amber-400">
            {levelIssues.length} divergência(s) neste nível — detalhes no quadro de consistência
            acima.
          </p>
        )}
      </Card>

      <Plans {...props} />

      {confirmApply && (
        <ConfirmModal
          title={`Aplicar metas de ${LEVEL_LABELS[level].toLowerCase()} aos ativos?`}
          message="Os % ideais dos ativos de cada recorte serão reescalados proporcionalmente até somarem a meta do nível. É assim que a meta do nível passa a dirigir a distribuição do aporte. As metas dos outros níveis não mudam (divergências serão avisadas)."
          confirmLabel="Aplicar aos ativos"
          onConfirm={applyToAssets}
          onClose={() => setConfirmApply(false)}
        />
      )}
    </div>
  );
}
