// Tabela de agregados (grupo/classificação/setor/moeda): % atual × ideal,
// diferença, checagem atual/ideal, semáforo e as duas distribuições.
import { Aggregate } from '../lib/domain';
import { fmtBRLSigned, fmtCheck, fmtPct, fmtPp } from '../lib/format';
import { StatusBadge } from './ui';

export function AggregateTable({
  rows,
  showTrades = true,
  toleranceLabel,
  withSellKnown = true,
}: {
  rows: Aggregate[];
  showTrades?: boolean;
  toleranceLabel?: string;
  /**
   * Sem base do momento (total agora / soma conferida), a distribuição
   * com vendas em R$ é desconhecida: a coluna mostra "—" em vez de um
   * número calculado sobre total velho ou zero (v2.3).
   */
  withSellKnown?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="tnum w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="py-2 pr-3 font-semibold">Item</th>
            <th className="py-2 pr-3 text-right font-semibold">% atual</th>
            <th className="py-2 pr-3 text-right font-semibold">% ideal</th>
            <th className="py-2 pr-3 text-right font-semibold">Diferença</th>
            <th className="py-2 pr-3 text-right font-semibold" title="Razão atual ÷ ideal (1,00 = no alvo)">
              Checagem
            </th>
            <th className="py-2 pr-3 font-semibold">Situação</th>
            {showTrades && (
              <>
                <th className="py-2 pr-3 text-right font-semibold">Aporte s/ vendas</th>
                <th className="py-2 text-right font-semibold">C/ vendas</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
              <td className="py-2 pr-3 font-medium">
                {row.key}
                <span className="ml-1.5 text-xs font-normal text-slate-400">
                  ({row.count} {row.count === 1 ? 'ativo' : 'ativos'})
                </span>
              </td>
              <td className="py-2 pr-3 text-right font-semibold">{fmtPct(row.currentPct)}</td>
              <td className="py-2 pr-3 text-right">{fmtPct(row.idealPct)}</td>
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
              <td className="py-2 pr-3 text-right">{fmtCheck(row.check)}</td>
              <td className="py-2 pr-3">
                <StatusBadge status={row.status} />
              </td>
              {showTrades && (
                <>
                  <td className="py-2 pr-3 text-right">
                    {row.buyNoSell > 0.005 ? fmtBRLSigned(row.buyNoSell) : '—'}
                  </td>
                  <td
                    className={`py-2 text-right font-medium ${
                      row.tradeWithSell < -0.005
                        ? 'text-rose-600 dark:text-rose-400'
                        : row.tradeWithSell > 0.005
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : ''
                    }`}
                  >
                    {withSellKnown && Math.abs(row.tradeWithSell) > 0.005
                      ? fmtBRLSigned(row.tradeWithSell)
                      : '—'}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {toleranceLabel && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{toleranceLabel}</p>
      )}
    </div>
  );
}
