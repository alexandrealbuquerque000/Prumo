// Simulador de aportes futuros e metas (sem prometer rentabilidade nem
// acompanhamento patrimonial: o ponto de partida é a base do momento —
// total só para visualizar ou soma conferida — ou zero, e a taxa é uma
// hipótese digitada por você, igual para todos os ativos).
import { useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { SectionProps } from './props';
import { Card, NumberField } from './ui';
import { ViewTotalField } from './ViewTotal';
import { LineChart } from './charts';
import { simulate } from '../lib/domain';
import { fmtBRL, fmtPct } from '../lib/format';

export function Simulator(props: SectionProps) {
  const { state, calc, base } = props;
  const startingTotal = base.total ?? 0;
  const [monthly, setMonthly] = useState<number | null>(null);
  const [months, setMonths] = useState<number | null>(null);
  const [returnPct, setReturnPct] = useState<number | null>(null);
  const [goal, setGoal] = useState<number | null>(null);

  const ready = monthly != null && months != null && months >= 1;
  const result = useMemo(
    () =>
      ready
        ? simulate(
            {
              startingTotal,
              monthlyAporte: monthly,
              months: Math.min(Math.round(months), 600),
              monthlyReturnPct: returnPct ?? 0,
              goal,
            },
            state.assets,
          )
        : null,
    [ready, startingTotal, monthly, months, returnPct, goal, state.assets],
  );

  return (
    <div className="space-y-4">
      <Card
        title="Simulador de aportes e metas"
        subtitle={
          base.source === 'visualizacao'
            ? `Partindo do total agora só para visualizar (${fmtBRL(startingTotal)}, não é salvo). A rentabilidade é uma hipótese sua — não é promessa de retorno.`
            : base.source === 'soma-conferida'
              ? `Partindo da soma conferida nesta sessão (${fmtBRL(startingTotal)}). A rentabilidade é uma hipótese sua — não é promessa de retorno.`
              : 'Sem total do momento informado, a simulação parte de R$ 0 (só os aportes). Informe o valor total agora abaixo se quiser partir dele — só para visualizar, não é salvo.'
        }
      >
        <div className="mb-3 max-w-md">
          <ViewTotalField viewTotal={props.viewTotal} setViewTotal={props.setViewTotal} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField label="Aporte mensal (R$)" value={monthly} onCommit={setMonthly} placeholder="Ex.: 2.000" />
          <NumberField label="Por quantos meses" value={months} onCommit={setMonths} placeholder="Ex.: 36" max={600} />
          <NumberField
            label="Rentabilidade hipotética (% a.m.)"
            value={returnPct}
            onCommit={setReturnPct}
            placeholder="Ex.: 0,8"
            hint="Vazio = 0% (só aportes)."
            suffix="%"
          />
          <NumberField label="Meta de total (R$, opcional)" value={goal} onCommit={setGoal} placeholder="Ex.: 200.000" />
        </div>

        {!ready && (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            Informe o aporte mensal e o prazo para ver a projeção.
          </p>
        )}

        {result && (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-500/10">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  Total projetado (hipótese)
                </div>
                <div className="tnum mt-1 text-2xl font-extrabold">{fmtBRL(result.finalBalance)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total aportado</div>
                <div className="tnum mt-1 text-2xl font-bold">{fmtBRL(result.totalAported)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Rendimentos (hipótese)
                </div>
                <div className="tnum mt-1 text-2xl font-bold">{fmtBRL(result.earnings)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Target size={13} aria-hidden /> Meta
                </div>
                <div className="mt-1 text-lg font-bold">
                  {goal == null
                    ? 'Sem meta'
                    : result.goalMonth != null
                      ? result.goalMonth === 0
                        ? 'Já atingida 🎉'
                        : `Mês ${result.goalMonth} 🎉`
                      : 'Não atinge no prazo'}
                </div>
                {goal != null && result.goalMonth == null && (
                  <div className="tnum text-sm text-slate-500">
                    Faltam {fmtBRL(Math.max(goal - result.finalBalance, 0))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5">
              <LineChart
                points={result.series.map((m) => ({
                  x: m.month,
                  y: m.balance,
                  label: m.month === 0 ? 'Hoje' : `Mês ${m.month}`,
                }))}
                formatY={(v) => fmtBRL(v)}
              />
            </div>
          </>
        )}
      </Card>

      {result && state.assets.length > 0 && (
        <Card
          title="Alocação projetada dirigindo os aportes sem vendas"
          subtitle="Se cada aporte mensal for rateado pelos déficits (sem vender nada e sem rentabilidade diferenciada), é assim que a carteira termina o período."
        >
          <div className="overflow-x-auto">
            <table className="tnum w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Ativo</th>
                  <th className="py-2 pr-3 text-right font-semibold">% hoje</th>
                  <th className="py-2 pr-3 text-right font-semibold">% projetado</th>
                  <th className="py-2 text-right font-semibold">% ideal</th>
                </tr>
              </thead>
              <tbody>
                {[...state.assets]
                  .sort(
                    (a, b) =>
                      (result.projectedPctById.get(b.id) ?? 0) - (result.projectedPctById.get(a.id) ?? 0),
                  )
                  .filter((a) => (result.projectedPctById.get(a.id) ?? 0) > 0.005 || a.idealPct > 0.005)
                  .map((a) => {
                    const today = calc.rows.find((r) => r.asset.id === a.id)?.currentPct ?? 0;
                    return (
                      <tr key={a.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                        <td className="py-1.5 pr-3 font-medium">
                          {a.name}
                          {a.ticker && <span className="text-slate-400"> · {a.ticker}</span>}
                        </td>
                        <td className="py-1.5 pr-3 text-right">{fmtPct(today)}</td>
                        <td className="py-1.5 pr-3 text-right font-bold text-emerald-700 dark:text-emerald-300">
                          {fmtPct(result.projectedPctById.get(a.id) ?? 0)}
                        </td>
                        <td className="py-1.5 text-right">{fmtPct(a.idealPct)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
