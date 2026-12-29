// Histórico: snapshots da carteira para acompanhar a evolução no tempo.
import { useMemo, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { SectionProps } from './props';
import { Card, ConfirmModal, EmptyState, inputClasses, labelClasses } from './ui';
import { LineChart } from './charts';
import { fmtBRL, fmtDate, fmtPct } from '../lib/format';
import { Snapshot } from '../types';
import { uid } from '../lib/storage';

export function History({ state, update, calc, patrimony, aporte, notify }: SectionProps) {
  const [label, setLabel] = useState('');
  const [deleting, setDeleting] = useState<Snapshot | null>(null);
  const [comparing, setComparing] = useState<string | null>(null);

  const snapshots = useMemo(
    () => [...state.snapshots].sort((a, b) => b.dateISO.localeCompare(a.dateISO)),
    [state.snapshots],
  );
  const compared = snapshots.find((s) => s.id === comparing) ?? null;

  const takeSnapshot = () => {
    const snap: Snapshot = {
      id: uid(),
      dateISO: new Date().toISOString(),
      label: label.trim(),
      patrimony,
      aporte,
      assets: calc.rows.map((r) => ({
        name: r.asset.name,
        group: r.asset.group,
        currentPct: r.currentPct,
        idealPct: r.idealPct,
        valueBRL: r.asset.valueBRL,
      })),
    };
    update((prev) => ({ ...prev, snapshots: [...prev.snapshots, snap] }));
    setLabel('');
    notify('Snapshot salvo no histórico.');
  };

  return (
    <div className="space-y-4">
      <Card
        title="Histórico da carteira"
        subtitle="Guarde retratos da carteira (patrimônio e % de cada ativo) para comparar depois. Fica tudo no seu navegador."
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="block flex-1">
            <span className={labelClasses}>Rótulo do snapshot (opcional)</span>
            <input
              className={inputClasses}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex.: Fechamento de dezembro"
            />
          </label>
          <button
            type="button"
            onClick={takeSnapshot}
            disabled={state.assets.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Camera size={16} aria-hidden /> Salvar snapshot de hoje
          </button>
        </div>
        <p className="tnum mt-2 text-xs text-slate-500 dark:text-slate-400">
          Snapshot atual: patrimônio {fmtBRL(patrimony)} · aporte {fmtBRL(aporte)} · {state.assets.length} ativos
        </p>

        {snapshots.length >= 2 && (
          <div className="mt-5">
            <LineChart
              points={[...snapshots]
                .reverse()
                .map((s, i) => ({ x: i, y: s.patrimony, label: fmtDate(s.dateISO).split(' ')[0] }))}
              formatY={(v) => fmtBRL(v)}
            />
          </div>
        )}

        {snapshots.length === 0 ? (
          <div className="mt-4">
            <EmptyState>Nenhum snapshot ainda. Salve o primeiro para começar o histórico.</EmptyState>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="tnum w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Data</th>
                  <th className="py-2 pr-3 font-semibold">Rótulo</th>
                  <th className="py-2 pr-3 text-right font-semibold">Patrimônio</th>
                  <th className="py-2 pr-3 text-right font-semibold">Δ vs. hoje</th>
                  <th className="py-2 pr-3 text-right font-semibold">Ativos</th>
                  <th className="py-2 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((s) => {
                  const delta = patrimony - s.patrimony;
                  return (
                    <tr key={s.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="py-2 pr-3">{fmtDate(s.dateISO)}</td>
                      <td className="py-2 pr-3 font-medium">{s.label || '—'}</td>
                      <td className="py-2 pr-3 text-right font-semibold">{fmtBRL(s.patrimony)}</td>
                      <td className={`py-2 pr-3 text-right font-medium ${delta > 0.005 ? 'text-emerald-600 dark:text-emerald-400' : delta < -0.005 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                        {Math.abs(delta) > 0.005 ? `${delta > 0 ? '+' : '−'} ${fmtBRL(Math.abs(delta))}` : '—'}
                      </td>
                      <td className="py-2 pr-3 text-right">{s.assets.length}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setComparing(comparing === s.id ? null : s.id)}
                          className="rounded-lg px-2 py-1 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                        >
                          {comparing === s.id ? 'Fechar' : 'Comparar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(s)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                          aria-label={`Excluir snapshot de ${fmtDate(s.dateISO)}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {compared && (
        <Card
          title={`Comparando com ${fmtDate(compared.dateISO)}${compared.label ? ` — ${compared.label}` : ''}`}
          subtitle={`Patrimônio então ${fmtBRL(compared.patrimony)} → hoje ${fmtBRL(patrimony)}`}
        >
          <div className="overflow-x-auto">
            <table className="tnum w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Ativo</th>
                  <th className="py-2 pr-3 text-right font-semibold">% então</th>
                  <th className="py-2 pr-3 text-right font-semibold">% hoje</th>
                  <th className="py-2 text-right font-semibold">% ideal hoje</th>
                </tr>
              </thead>
              <tbody>
                {compared.assets.map((a, i) => {
                  const today = calc.rows.find((r) => r.asset.name === a.name);
                  return (
                    <tr key={`${a.name}-${i}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                      <td className="py-1.5 pr-3 font-medium">
                        {a.name} <span className="text-xs font-normal text-slate-400">· {a.group}</span>
                      </td>
                      <td className="py-1.5 pr-3 text-right">{fmtPct(a.currentPct)}</td>
                      <td className="py-1.5 pr-3 text-right font-semibold">
                        {today ? fmtPct(today.currentPct) : 'saiu da carteira'}
                      </td>
                      <td className="py-1.5 text-right">{today ? fmtPct(today.idealPct) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {deleting && (
        <ConfirmModal
          title="Excluir snapshot?"
          message={`O retrato de ${fmtDate(deleting.dateISO)} sai do histórico. A carteira atual não muda.`}
          confirmLabel="Excluir snapshot"
          danger
          onConfirm={() => {
            update((prev) => ({ ...prev, snapshots: prev.snapshots.filter((s) => s.id !== deleting.id) }));
            setDeleting(null);
            notify('Snapshot excluído.');
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
