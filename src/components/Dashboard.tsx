// Painel: patrimônio, aporte, alertas e visão geral atual × ideal.
import { AlertTriangle, PiggyBank, Scale, Sparkles, Wallet } from 'lucide-react';
import { SectionProps } from './props';
import { Card, EmptyState, NumberField } from './ui';
import { CurrentVsIdealBars, Donut } from './charts';
import { AggregateTable } from './AggregateTable';
import { byClassification, byGroup, sumValues } from '../lib/domain';
import { fmtBRL, fmtPct } from '../lib/format';
import { exampleState, saveBackup } from '../lib/storage';
import { useState } from 'react';
import { ConfirmModal } from './ui';

export function Dashboard({ state, update, calc, patrimony, aporte, notify, goTo }: SectionProps) {
  const [confirmExample, setConfirmExample] = useState(false);
  const groups = byGroup(calc.rows, state.tolerances);
  const classes = byClassification(calc.rows, state.tolerances);
  const alerts = calc.rows.filter((r) => r.status !== 'ok');
  const somaValores = sumValues(state.assets);
  const sumWarn =
    state.assets.length > 0 &&
    (Math.abs(calc.sumCurrentPct - 100) > 0.05 || Math.abs(calc.sumIdealPct - 100) > 0.05);

  const loadExample = () => {
    saveBackup(state);
    update({ ...exampleState(), theme: state.theme });
    setConfirmExample(false);
    notify('Exemplo carregado (estrutura da planilha, sem valores pessoais).');
  };

  return (
    <div className="space-y-4">
      {/* Entradas principais: patrimônio e aporte */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Patrimônio e aporte" className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Patrimônio atual vem de
              </span>
              <div className="flex rounded-lg border border-slate-300 p-1 dark:border-slate-700" role="group" aria-label="Fonte do patrimônio">
                {(
                  [
                    ['soma', 'Soma dos ativos'],
                    ['manual', 'Valor manual'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => update({ patrimonyMode: mode })}
                    className={`flex-1 rounded-md px-2 py-1.5 text-sm font-semibold transition ${
                      state.patrimonyMode === mode
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {state.patrimonyMode === 'soma'
                  ? somaValores > 0
                    ? `Soma dos valores em R$ dos ativos: ${fmtBRL(somaValores)}.`
                    : 'Nenhum ativo tem valor em R$; usando o valor manual abaixo (carteira só em %, como na planilha).'
                  : 'O patrimônio é o valor manual abaixo, independente dos ativos.'}
              </p>
            </div>
            <div className="grid gap-3">
              <NumberField
                label="Patrimônio manual (R$)"
                value={state.manualPatrimony}
                onCommit={(v) => update({ manualPatrimony: v })}
                placeholder="Ex.: 50.000"
              />
              <NumberField
                label="Aporte (R$)"
                value={state.aporte}
                onCommit={(v) => update({ aporte: v })}
                placeholder="Ex.: 2.000"
                hint="Valor novo a distribuir no rebalanceamento."
              />
            </div>
          </div>
        </Card>

        <div className="grid gap-4">
          <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-sm">
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-100">
              <Wallet size={16} aria-hidden /> Patrimônio atual
            </div>
            <div className="tnum mt-1 text-3xl font-extrabold">{fmtBRL(patrimony)}</div>
            <div className="mt-2 flex items-center gap-2 text-sm text-emerald-100">
              <PiggyBank size={16} aria-hidden />
              Com o aporte: <strong className="tnum text-white">{fmtBRL(patrimony + aporte)}</strong>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
              <Scale size={16} aria-hidden /> Renda Fixa × Renda Variável
            </div>
            <div className="tnum mt-1 text-xl font-bold">
              {classes.map((c) => `${c.key === 'Renda Fixa' ? 'RF' : 'RV'} ${fmtPct(c.currentPct, 1)}`).join('  ·  ') || '—'}
            </div>
            <div className="tnum text-sm text-slate-500 dark:text-slate-400">
              Ideal:{' '}
              {classes.map((c) => `${c.key === 'Renda Fixa' ? 'RF' : 'RV'} ${fmtPct(c.idealPct, 1)}`).join('  ·  ') || '—'}
            </div>
          </div>
        </div>
      </div>

      {sumWarn && (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 shrink-0" size={18} aria-hidden />
          <p>
            Conferência das somas: % atual soma <strong className="tnum">{fmtPct(calc.sumCurrentPct)}</strong> e %
            ideal soma <strong className="tnum">{fmtPct(calc.sumIdealPct)}</strong> (o esperado é 100% em cada).
            Os cálculos continuam, mas confira os ativos.
          </p>
        </div>
      )}

      {state.assets.length === 0 ? (
        <Card title="Comece por aqui">
          <EmptyState>
            <p className="mb-4">
              Nenhum ativo cadastrado ainda. Cadastre os seus ou carregue o exemplo com a estrutura da
              planilha (36 ativos, grupos, setores e % ideais — sem nenhum valor pessoal).
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => goTo('ativos')}
                className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
              >
                Cadastrar ativos
              </button>
              <button
                type="button"
                onClick={() => setConfirmExample(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 px-4 py-2 font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
              >
                <Sparkles size={16} aria-hidden /> Carregar exemplo
              </button>
            </div>
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Carteira atual por grupo" subtitle="% atual de cada grupo">
              <Donut
                slices={groups.map((g) => ({ label: g.key, value: g.currentPct }))}
                centerLabel="Patrimônio"
                centerValue={fmtBRL(patrimony)}
              />
            </Card>
            <Card title="Atual × ideal por grupo" subtitle="Onde você está e onde o plano manda estar">
              <CurrentVsIdealBars
                rows={groups.map((g) => ({ label: g.key, current: g.currentPct, ideal: g.idealPct }))}
              />
            </Card>
          </div>

          <Card
            title="Classificação"
            subtitle={`Tolerância ${state.tolerances.classification.toLocaleString('pt-BR')}× — alerta sobre e subalocação`}
          >
            <AggregateTable rows={classes} />
          </Card>

          <Card
            title="Alertas de tolerância"
            subtitle={
              alerts.length === 0
                ? 'Todos os ativos dentro da tolerância.'
                : `${alerts.length} ${alerts.length === 1 ? 'ativo fora' : 'ativos fora'} da tolerância de ${state.tolerances.asset.toLocaleString('pt-BR')}×`
            }
          >
            {alerts.length === 0 ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                Nenhum alerta. Carteira alinhada ao plano dentro das tolerâncias.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {alerts.slice(0, 12).map((r) => (
                  <li
                    key={r.asset.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60"
                  >
                    <span className="min-w-0 truncate font-medium">
                      {r.asset.name}
                      {r.asset.ticker && <span className="text-slate-400"> · {r.asset.ticker}</span>}
                    </span>
                    <span className="tnum shrink-0 text-xs text-slate-500 dark:text-slate-400">
                      {fmtPct(r.currentPct)} → {fmtPct(r.idealPct)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {alerts.length > 12 && (
              <button
                type="button"
                onClick={() => goTo('rebalancear')}
                className="mt-3 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
              >
                Ver todos no rebalanceamento →
              </button>
            )}
          </Card>
        </>
      )}

      {confirmExample && (
        <ConfirmModal
          title="Carregar dados de exemplo?"
          message="Isso substitui os ativos atuais pela estrutura de exemplo da planilha (sem valores pessoais). Uma cópia de segurança do estado atual é guardada automaticamente e pode ser restaurada em Ajustes."
          confirmLabel="Carregar exemplo"
          onConfirm={loadExample}
          onClose={() => setConfirmExample(false)}
        />
      )}
    </div>
  );
}
