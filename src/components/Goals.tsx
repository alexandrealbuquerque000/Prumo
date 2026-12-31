// Metas coerentes entre níveis (v2.1): a meta de cada ativo é a fonte
// única da verdade. Grupo, classificação, setor e moeda mostram a soma
// derivada das metas dos ativos — nunca um valor independente. Editar
// um nível superior abre prévia da redistribuição proporcional entre os
// ativos do recorte (com opção de compensar nos demais para manter
// 100%) e só aplica com confirmação. Normalizar também tem prévia.
// Planos de alocação vivem aqui dentro, como atalhos de meta por grupo.
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Link2, Percent } from 'lucide-react';
import { SectionProps } from './props';
import { Card, DeviationBar, EmptyState, InlinePct, Modal, StatusBadge } from './ui';
import { Plans } from './Plans';
import { Asset, GoalLevel } from '../types';
import {
  GoalRow,
  LEVEL_LABELS,
  Redistribution,
  goalRows,
  normalizeAssetGoals,
  redistributeLevelGoal,
  sumWarnings,
  toleranceOf,
} from '../lib/goals';
import { fmtBRLSigned, fmtCheck, fmtPct, fmtPp } from '../lib/format';

const LEVELS: { id: GoalLevel; hint: string }[] = [
  { id: 'ativo', hint: 'Meta de cada ativo — a fonte única: todos os outros níveis somam daqui.' },
  {
    id: 'grupo',
    hint: 'Soma das metas dos ativos de cada grupo. Editar redistribui entre os ativos do grupo.',
  },
  {
    id: 'classificacao',
    hint: 'Renda Fixa × Renda Variável pelo comportamento de cada ativo (ex.: SGOV = RF). Editar redistribui entre os ativos daquele comportamento.',
  },
  { id: 'setor', hint: 'Concentração por setor: soma das metas dos ativos do setor.' },
  { id: 'moeda', hint: 'Dolarização: soma das metas dos ativos em USD (e o resto em BRL).' },
];

/** Edição de nível superior aguardando confirmação na prévia. */
interface PendingEdit {
  level: GoalLevel;
  row: GoalRow;
  target: number;
  /** Redistribuição só no recorte. */
  plain: Redistribution;
  /** Redistribuição compensando nos demais (soma fecha 100%), se possível. */
  compensated: Redistribution | null;
}

export function Goals(props: SectionProps) {
  const { state, update, calc, notify } = props;
  const [level, setLevel] = useState<GoalLevel>('grupo');
  const [pending, setPending] = useState<PendingEdit | null>(null);
  const [confirmNormalize, setConfirmNormalize] = useState(false);

  const rows = useMemo(
    () => goalRows(level, calc, state.tolerances),
    [level, calc, state.tolerances],
  );
  const warnings = useMemo(() => sumWarnings(calc), [calc]);
  const tol = toleranceOf(level, state.tolerances);
  const sumOff = Math.abs(calc.sumIdealPct - 100) > 0.05;
  const canNormalize = sumOff && calc.sumIdealPct > 0;

  const applyNewIdeals = (newIdealById: Map<string, number>, message: string) => {
    update((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        newIdealById.has(a.id) ? { ...a, idealPct: newIdealById.get(a.id)! } : a,
      ),
    }));
    notify(message);
  };

  const setGoal = (row: GoalRow, value: number | null) => {
    if (value == null) {
      notify('A meta não pode ficar vazia: informe um % (0 também vale).');
      return;
    }
    if (Math.abs(value - row.goalPct) <= 0.0005) return;
    if (level === 'ativo') {
      // Fonte única: editar a meta do ativo é direto, sem prévia.
      update((prev) => ({
        ...prev,
        assets: prev.assets.map((a) => (a.id === row.assetId ? { ...a, idealPct: value } : a)),
      }));
      return;
    }
    if (row.count === 0) {
      notify(
        `${row.label} não tem nenhum ativo: cadastre um ativo nesse recorte para poder ter meta nele.`,
      );
      return;
    }
    // Nível superior: prévia obrigatória antes de redistribuir.
    const plain = redistributeLevelGoal(level, row.key, value, state.assets, false);
    const compensated = redistributeLevelGoal(level, row.key, value, state.assets, true);
    setPending({
      level,
      row,
      target: value,
      plain,
      compensated: compensated.compensated ? compensated : null,
    });
  };

  if (state.assets.length === 0) {
    return (
      <div className="space-y-4">
        <Card title="Metas">
          <EmptyState>
            Cadastre ativos (ou carregue o exemplo no Painel) para definir metas. A meta de cada
            ativo é a fonte única; grupo, classificação, setor e moeda somam a partir dela.
          </EmptyState>
        </Card>
        <Plans {...props} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Modelo em uma frase + soma das metas (único aviso que resta) */}
      <section
        className={`rounded-3xl border p-4 shadow-sm sm:p-5 ${
          warnings.length === 0
            ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10'
            : 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
        }`}
      >
        <h2 className="flex items-center gap-2 text-base font-bold sm:text-lg">
          {warnings.length === 0 ? (
            <CheckCircle2 size={19} className="text-emerald-600 dark:text-emerald-300" aria-hidden />
          ) : (
            <AlertTriangle size={19} className="text-amber-600 dark:text-amber-300" aria-hidden />
          )}
          Metas sempre coerentes
        </h2>
        <p className="mt-1 flex gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Link2 size={16} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden />
          <span>
            A meta de cada <strong>ativo</strong> é a fonte única. Grupo, classificação, setor e
            moeda são a <strong>soma das metas dos ativos</strong> daquele recorte — por isso nunca
            se contradizem. Editar um nível superior redistribui o novo total entre os ativos dele,
            com prévia antes de aplicar. Soma das metas:{' '}
            <strong className="tnum">{fmtPct(calc.sumIdealPct)}</strong>.
          </span>
        </p>
        {warnings.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900 dark:text-amber-100">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
        {canNormalize && (
          <button
            type="button"
            onClick={() => setConfirmNormalize(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white/70 px-3 py-2 text-sm font-semibold hover:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:hover:bg-slate-900"
          >
            <Percent size={15} aria-hidden /> Normalizar metas para 100% (com prévia)
          </button>
        )}
        {sumOff && calc.sumIdealPct <= 0 && (
          <p className="mt-2 text-xs text-amber-800/80 dark:text-amber-200/80">
            Todas as metas estão em 0: defina a meta de pelo menos um ativo para poder normalizar.
          </p>
        )}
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
                <th
                  className="hidden py-2 pr-3 text-right font-semibold md:table-cell"
                  title="Atual ÷ meta (1,00 = na meta)"
                >
                  Checagem
                </th>
                <th className="hidden py-2 pr-3 font-semibold sm:table-cell">Situação</th>
                <th className="hidden py-2 pr-3 text-right font-semibold lg:table-cell">
                  Aporte s/ vendas
                </th>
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
                        `${row.detail ? ' · ' : ''}${row.count} ${row.count === 1 ? 'ativo' : 'ativos'}`}
                    </div>
                    {level !== 'ativo' && row.count === 0 && (
                      <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        sem ativo — cadastre um para ter meta aqui
                      </div>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <DeviationBar current={row.currentPct} goal={row.goalPct} status={row.status} />
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold">{fmtPct(row.currentPct)}</td>
                  <td className="py-2 pr-3 text-right">
                    <InlinePct
                      label={`Meta de ${row.label} em %`}
                      value={row.goalPct}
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
                  <td className="hidden py-2 pr-3 text-right md:table-cell">
                    {fmtCheck(row.check)}
                  </td>
                  <td className="hidden py-2 pr-3 sm:table-cell">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="hidden py-2 pr-3 text-right lg:table-cell">
                    {row.buyNoSell > 0.005 ? fmtBRLSigned(row.buyNoSell) : '—'}
                  </td>
                  <td
                    className={`hidden py-2 text-right font-medium lg:table-cell ${
                      row.tradeWithSell < -0.005
                        ? 'text-rose-600 dark:text-rose-400'
                        : row.tradeWithSell > 0.005
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : ''
                    }`}
                  >
                    {props.base.total != null && Math.abs(row.tradeWithSell) > 0.005 ? fmtBRLSigned(row.tradeWithSell) : '—'}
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
                    sumOff ? 'text-amber-600 dark:text-amber-400' : ''
                  }`}
                >
                  {fmtPct(calc.sumIdealPct)}
                </td>
                <td colSpan={5} className="py-2 text-right text-xs font-normal text-slate-400">
                  {sumOff ? 'metas não fecham 100%' : 'metas fecham 100% em todos os níveis'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        {level !== 'ativo' && (
          <p className="mt-3 text-xs text-slate-400">
            A meta exibida é a soma das metas dos ativos do recorte. Ao editar, você confirma a
            redistribuição na prévia — os outros níveis se ajustam sozinhos, porque somam dos
            mesmos ativos.
          </p>
        )}
      </Card>

      <Plans {...props} />

      {pending && (
        <RedistributePreview
          pending={pending}
          assets={state.assets}
          onClose={() => setPending(null)}
          onApply={(redistribution, compensated) => {
            applyNewIdeals(
              redistribution.newIdealById,
              compensated
                ? `Meta de ${pending.row.label} = ${fmtPct(pending.target)} aplicada, compensando nos demais ativos (soma 100%).`
                : `Meta de ${pending.row.label} = ${fmtPct(pending.target)} aplicada aos ativos do recorte.`,
            );
            setPending(null);
          }}
        />
      )}

      {confirmNormalize && (
        <NormalizePreview
          assets={state.assets}
          sumBefore={calc.sumIdealPct}
          onClose={() => setConfirmNormalize(false)}
          onConfirm={() => {
            applyNewIdeals(
              normalizeAssetGoals(state.assets),
              'Metas normalizadas para somar 100% (proporções preservadas).',
            );
            setConfirmNormalize(false);
          }}
        />
      )}
    </div>
  );
}

/** Tabela antes → depois das metas que mudam, para as prévias. */
function ChangeTable({
  assets,
  newIdealById,
}: {
  assets: Asset[];
  newIdealById: Map<string, number>;
}) {
  const changed = assets
    .map((a) => ({ asset: a, from: a.idealPct, to: newIdealById.get(a.id) ?? a.idealPct }))
    .filter((r) => Math.abs(r.to - r.from) > 0.0005)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
  if (changed.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma meta de ativo muda.</p>;
  }
  return (
    <div className="max-h-72 overflow-y-auto">
      <table className="tnum w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
            <th className="py-2 pr-3 font-semibold">Ativo</th>
            <th className="hidden py-2 pr-3 font-semibold sm:table-cell">Grupo</th>
            <th className="py-2 pr-3 text-right font-semibold">Meta atual</th>
            <th className="py-2 text-right font-semibold">Nova meta</th>
          </tr>
        </thead>
        <tbody>
          {changed.map(({ asset, from, to }) => (
            <tr
              key={asset.id}
              className="border-b border-slate-100 last:border-0 dark:border-slate-800/60"
            >
              <td className="py-1.5 pr-3 font-medium">
                {asset.name}
                {asset.ticker && <span className="text-slate-400"> · {asset.ticker}</span>}
              </td>
              <td className="hidden py-1.5 pr-3 sm:table-cell">{asset.group}</td>
              <td className="py-1.5 pr-3 text-right">{fmtPct(from)}</td>
              <td className="py-1.5 text-right font-bold text-emerald-700 dark:text-emerald-300">
                {fmtPct(to)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RedistributePreview({
  pending,
  assets,
  onClose,
  onApply,
}: {
  pending: PendingEdit;
  assets: Asset[];
  onClose: () => void;
  onApply: (redistribution: Redistribution, compensated: boolean) => void;
}) {
  const { row, target, plain, compensated } = pending;
  // Prévia inicial: compensada quando ela mantém a soma em 100% e a
  // simples sairia de 100%; o usuário pode trocar antes de aplicar.
  const [useCompensated, setUseCompensated] = useState(
    compensated != null && Math.abs(plain.sumAfter - 100) > 0.05,
  );
  const chosen = useCompensated && compensated ? compensated : plain;

  return (
    <Modal title={`Meta de ${row.label}: ${fmtPct(row.goalPct)} → ${fmtPct(target)}`} onClose={onClose} wide>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        O novo total é redistribuído entre os {row.count}{' '}
        {row.count === 1 ? 'ativo' : 'ativos'} de {row.label}, na proporção das metas atuais
        deles (se todas estiverem em 0, na proporção do % atual; se também 0, em partes iguais).
        Grupo, classificação, setor e moeda recalculam sozinhos a partir dos ativos.
      </p>

      {compensated && (
        <div
          className="mb-3 grid gap-2 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Como tratar a soma geral das metas"
        >
          <button
            type="button"
            role="radio"
            aria-checked={useCompensated}
            onClick={() => setUseCompensated(true)}
            className={`rounded-xl border-2 p-3 text-left text-sm transition ${
              useCompensated
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10'
                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
            }`}
          >
            <strong>Compensar nos demais ativos</strong>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
              Quem está fora de {row.label} é reescalado proporcionalmente e a soma geral continua{' '}
              <span className="tnum font-semibold">100%</span>.
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!useCompensated}
            onClick={() => setUseCompensated(false)}
            className={`rounded-xl border-2 p-3 text-left text-sm transition ${
              !useCompensated
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10'
                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
            }`}
          >
            <strong>Só neste recorte</strong>
            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
              Os demais ativos não mudam e a soma geral vai de{' '}
              <span className="tnum font-semibold">{fmtPct(plain.sumBefore)}</span> para{' '}
              <span className="tnum font-semibold">{fmtPct(plain.sumAfter)}</span>
              {Math.abs(plain.sumAfter - 100) > 0.05 ? ' (fora de 100%)' : ''}.
            </span>
          </button>
        </div>
      )}

      <ChangeTable assets={assets} newIdealById={chosen.newIdealById} />
      <p className="tnum mt-3 text-sm font-semibold">
        Soma das metas: {fmtPct(chosen.sumBefore)} → {fmtPct(chosen.sumAfter)}
        {Math.abs(chosen.sumAfter - 100) > 0.05 && (
          <span className="font-medium text-amber-600 dark:text-amber-400">
            {' '}
            — não fecha 100%; dá para normalizar depois, com prévia.
          </span>
        )}
      </p>

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => onApply(chosen, useCompensated && compensated != null)}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Aplicar redistribuição
        </button>
      </div>
    </Modal>
  );
}

function NormalizePreview({
  assets,
  sumBefore,
  onClose,
  onConfirm,
}: {
  assets: Asset[];
  sumBefore: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const newIdealById = useMemo(() => normalizeAssetGoals(assets), [assets]);
  return (
    <Modal title="Normalizar metas para 100%" onClose={onClose} wide>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        As metas dos ativos somam <strong className="tnum">{fmtPct(sumBefore)}</strong>. Normalizar
        reescala todas proporcionalmente até somarem 100%, preservando a proporção entre elas —
        todos os níveis acompanham, porque derivam dos ativos.
      </p>
      <ChangeTable assets={assets} newIdealById={newIdealById} />
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Normalizar para 100%
        </button>
      </div>
    </Modal>
  );
}
