// Aporte: distribuição sem vendas × com vendas, por ativo e agregada por
// grupo, classificação, setor e moeda. O modo padrão é sem vendas —
// rebalancear com dinheiro novo, sem vender à toa. Depois de executar na
// corretora, "Registrar aporte feito" aplica a distribuição aos valores
// dos ativos de uma vez (prévia + confirmação + desfazer, sem histórico).
import { useMemo, useState } from 'react';
import { CheckCheck, ClipboardCopy, Info } from 'lucide-react';
import { SectionProps } from './props';
import { Card, EmptyState, Modal, StatusBadge } from './ui';
import { AggregateTable } from './AggregateTable';
import { CurrentVsIdealBars, Donut } from './charts';
import { aporteToAlignNoSell, byClassification, byCurrency, byGroup, bySector, postAportePct } from '../lib/domain';
import { fmtBRL, fmtBRLSigned, fmtCheck, fmtPct, fmtPp } from '../lib/format';
import { applyDistribution, checkRegister } from '../lib/operations';

type Mode = 'sem-vendas' | 'com-vendas';
type View = 'grupo' | 'classificacao' | 'setor' | 'moeda';

export function Rebalance({ state, update, calc, patrimony, aporte, notify, offerUndo }: SectionProps) {
  const [mode, setMode] = useState<Mode>('sem-vendas');
  const [view, setView] = useState<View>('grupo');
  const [onlyTrades, setOnlyTrades] = useState(true);
  const [confirmRegister, setConfirmRegister] = useState(false);

  // Registrar o que foi executado: prévia dos valores antes → depois.
  const register = checkRegister(calc.rows, patrimony, aporte, mode);
  const registerLabel =
    mode === 'sem-vendas' ? 'Registrar aporte feito' : 'Registrar rebalanceamento feito';
  const doRegister = () => {
    offerUndo(
      mode === 'sem-vendas'
        ? `Aporte de ${fmtBRL(aporte)} registrado nos ativos.`
        : 'Rebalanceamento registrado nos ativos.',
      { assets: state.assets, aporte: state.aporte },
    );
    // Aplica os valores e zera o aporte (já foi executado — evita registrar
    // o mesmo aporte duas vezes). Desfazer restaura os dois.
    update({ assets: applyDistribution(state.assets, register.entries), aporte: null });
    setConfirmRegister(false);
    notify('Valores atualizados. Se foi engano, use Desfazer.');
  };

  const aggregates = useMemo(() => {
    switch (view) {
      case 'grupo':
        return { rows: byGroup(calc.rows, state.tolerances), tol: state.tolerances.group, label: 'grupo' };
      case 'classificacao':
        return { rows: byClassification(calc.rows, state.tolerances), tol: state.tolerances.classification, label: 'classificação' };
      case 'setor':
        return { rows: bySector(calc.rows, state.tolerances), tol: state.tolerances.sector, label: 'setor' };
      case 'moeda':
        return { rows: byCurrency(calc.rows, state.tolerances), tol: state.tolerances.currency, label: 'moeda' };
    }
  }, [view, calc.rows, state.tolerances]);

  const tradeRows = useMemo(() => {
    const amount = (r: (typeof calc.rows)[number]) => (mode === 'sem-vendas' ? r.buyNoSell : r.tradeWithSell);
    return [...calc.rows]
      .filter((r) => !onlyTrades || Math.abs(amount(r)) > 0.005)
      .sort((a, b) => Math.abs(amount(b)) - Math.abs(amount(a)));
  }, [calc.rows, mode, onlyTrades]);

  const copySummary = async () => {
    const lines = tradeRows.map((r) => {
      const v = mode === 'sem-vendas' ? r.buyNoSell : r.tradeWithSell;
      const verb = v >= 0 ? 'Comprar' : 'Vender';
      return `${verb} ${fmtBRL(Math.abs(v))} — ${r.asset.name}${r.asset.ticker ? ` (${r.asset.ticker})` : ''}`;
    });
    const text = [
      `Prumo — ${mode === 'sem-vendas' ? 'aporte sem vendas' : 'rebalanceamento com vendas'}`,
      `Patrimônio ${fmtBRL(patrimony)} · aporte ${fmtBRL(aporte)}`,
      ...lines,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('Resumo copiado para a área de transferência.');
    } catch {
      notify('Não foi possível copiar automaticamente neste navegador.');
    }
  };

  if (state.assets.length === 0) {
    return (
      <Card title="Aporte">
        <EmptyState>Cadastre ativos (ou carregue o exemplo no Painel) para calcular a distribuição do aporte.</EmptyState>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card
        title="Como distribuir o aporte"
        subtitle={`Patrimônio ${fmtBRL(patrimony)} · aporte ${fmtBRL(aporte)} · total após aporte ${fmtBRL(patrimony + aporte)}`}
        action={
          <button
            type="button"
            onClick={copySummary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ClipboardCopy size={15} aria-hidden /> Copiar resumo
          </button>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Modo de rebalanceamento">
          <button
            type="button"
            onClick={() => setMode('sem-vendas')}
            className={`rounded-xl border-2 p-4 text-left transition ${
              mode === 'sem-vendas'
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
            }`}
          >
            <span className="font-bold">Sem vendas — só compras</span>
            <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">
              Rateia o aporte entre quem está abaixo do ideal, proporcional ao déficit
              (fórmula J da planilha). Nunca vende.
            </span>
            <span className="tnum mt-2 block text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              Total a comprar: {fmtBRL(calc.totalBuyNoSell)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMode('com-vendas')}
            className={`rounded-xl border-2 p-4 text-left transition ${
              mode === 'com-vendas'
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
            }`}
          >
            <span className="font-bold">Com vendas — até o ideal</span>
            <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">
              Leva cada ativo ao % ideal sobre o patrimônio pós-aporte:
              (P+A)·ideal − P·atual (fórmula K). Negativo = vender.
            </span>
            <span className="tnum mt-2 block text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              Compras {fmtBRL(calc.rows.reduce((s, r) => s + Math.max(r.tradeWithSell, 0), 0))} · Vendas{' '}
              {fmtBRL(Math.abs(calc.rows.reduce((s, r) => s + Math.min(r.tradeWithSell, 0), 0)))}
            </span>
          </button>
        </div>

        {mode === 'sem-vendas' && calc.sumDeficits <= 0.005 && (
          <p className="mt-3 flex gap-2 text-sm text-amber-700 dark:text-amber-300">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
            Nenhum ativo está abaixo do ideal, então o aporte não tem destino no modo sem vendas.
          </p>
        )}
        {aporte <= 0 && mode === 'sem-vendas' && (
          <p className="mt-3 flex gap-2 text-sm text-slate-500 dark:text-slate-400">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
            Informe um aporte no Painel para ver a distribuição em R$.
          </p>
        )}

        {(() => {
          const needed = aporteToAlignNoSell(calc.rows, patrimony);
          return (
            <p className="mt-3 flex gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
              {needed == null
                ? 'Alinhar 100% sem vender é impossível enquanto houver ativo fora do plano (meta 0) com posição — ele só sai vendendo.'
                : needed <= 0.005
                  ? 'A carteira já está nas metas: nenhum aporte é necessário para alinhar.'
                  : `Para alinhar sem vender nada seriam ≈ ${fmtBRL(needed)} de aporte (diluindo quem passou da meta). Com menos, o rateio aproxima todo mundo proporcionalmente.`}
            </p>
          );
        })()}

        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={!register.ok}
            onClick={() => setConfirmRegister(true)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCheck size={16} aria-hidden /> {registerLabel}
          </button>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {register.ok
              ? 'Já executou na corretora? Aplica esta distribuição aos valores dos ativos de uma vez, com prévia e desfazer.'
              : register.reason}
          </p>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={onlyTrades}
            onChange={(e) => setOnlyTrades(e.target.checked)}
            className="h-4 w-4 accent-emerald-600"
          />
          Mostrar só ativos com compra/venda
        </label>

        <div className="mt-3 overflow-x-auto">
          <table className="tnum w-full min-w-[520px] text-sm md:min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3 font-semibold">Ativo</th>
                <th className="py-2 pr-3 text-right font-semibold">% atual</th>
                <th className="py-2 pr-3 text-right font-semibold">% ideal</th>
                <th className="py-2 pr-3 text-right font-semibold">Diferença</th>
                <th className="py-2 pr-3 text-right font-semibold">Checagem</th>
                <th className="py-2 pr-3 font-semibold">Situação</th>
                <th className="py-2 pr-3 text-right font-semibold">% após aporte</th>
                <th className="py-2 text-right font-semibold">
                  {mode === 'sem-vendas' ? 'Comprar' : 'Comprar / vender'}
                </th>
              </tr>
            </thead>
            <tbody>
              {tradeRows.map((r) => {
                const v = mode === 'sem-vendas' ? r.buyNoSell : r.tradeWithSell;
                return (
                  <tr key={r.asset.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2 pr-3">
                      <span className="font-medium">{r.asset.name}</span>
                      {r.asset.ticker && <span className="text-slate-400"> · {r.asset.ticker}</span>}
                      <div className="text-xs text-slate-400">
                        {r.asset.group} · {r.asset.sector} · {r.asset.currency}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold">{fmtPct(r.currentPct)}</td>
                    <td className="py-2 pr-3 text-right">{fmtPct(r.idealPct)}</td>
                    <td className={`py-2 pr-3 text-right font-medium ${r.diffPp > 0.005 ? 'text-amber-600 dark:text-amber-400' : r.diffPp < -0.005 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                      {fmtPp(r.diffPp)}
                    </td>
                    <td className="py-2 pr-3 text-right">{fmtCheck(r.check)}</td>
                    <td className="py-2 pr-3"><StatusBadge status={r.status} /></td>
                    <td className="py-2 pr-3 text-right text-slate-500 dark:text-slate-400">
                      {fmtPct(
                        mode === 'sem-vendas'
                          ? postAportePct(r, patrimony, aporte)
                          : r.idealPct,
                      )}
                    </td>
                    <td className={`py-2 text-right font-bold ${v < -0.005 ? 'text-rose-600 dark:text-rose-400' : v > 0.005 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {Math.abs(v) > 0.005 ? fmtBRLSigned(v) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {tradeRows.length === 0 && (
            <p className="py-4 text-center text-sm text-slate-500">Nenhuma compra ou venda neste modo.</p>
          )}
        </div>
      </Card>

      <Card title="Visões agregadas" subtitle="Atual × ideal, checagem, semáforo e distribuições por recorte">
        <div className="mb-4 flex flex-wrap gap-1 rounded-lg border border-slate-200 p-1 dark:border-slate-800" role="tablist" aria-label="Recorte da visão agregada">
          {(
            [
              ['grupo', 'Por grupo'],
              ['classificacao', 'Por classificação'],
              ['setor', 'Por setor'],
              ['moeda', 'Por moeda'],
            ] as [View, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold transition ${
                view === v
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mb-5 grid gap-6 lg:grid-cols-2">
          <Donut
            slices={aggregates.rows.map((r) => ({ label: r.key, value: r.currentPct }))}
            centerLabel="% atual"
            centerValue={fmtPct(calc.sumCurrentPct, 1)}
          />
          <CurrentVsIdealBars
            rows={aggregates.rows.map((r) => ({ label: r.key, current: r.currentPct, ideal: r.idealPct }))}
          />
        </div>

        <AggregateTable
          rows={aggregates.rows}
          toleranceLabel={
            aggregates.tol != null
              ? `Tolerância de ${aggregates.label}: ${aggregates.tol.toLocaleString('pt-BR')}× — sobrealocado acima dela, subalocado abaixo de ${(1 / aggregates.tol).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}×. Editável em Ajustes.`
              : 'Tolerância de moeda editável em Ajustes (a planilha não tinha regra para moeda).'
          }
        />
      </Card>

      {confirmRegister && (
        <Modal title={`${registerLabel}?`} onClose={() => setConfirmRegister(false)} wide>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
            Os valores dos ativos abaixo serão atualizados de uma vez
            {mode === 'sem-vendas'
              ? ` e o aporte de ${fmtBRL(aporte)} será zerado (já executado)`
              : ' e o aporte será zerado'}
            . Dá para desfazer logo depois. Nenhum histórico é criado.
          </p>
          <div className="max-h-[50vh] overflow-y-auto">
            <table className="tnum w-full whitespace-nowrap text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Ativo</th>
                  <th className="hidden py-2 pr-3 text-right font-semibold sm:table-cell">Valor atual</th>
                  <th className="py-2 pr-3 text-right font-semibold">{mode === 'sem-vendas' ? 'Comprar' : 'Comprar / vender'}</th>
                  <th className="py-2 text-right font-semibold">Novo valor</th>
                </tr>
              </thead>
              <tbody>
                {register.entries.map((e) => (
                  <tr key={e.assetId} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2 pr-3 font-medium">
                      {e.name}
                      {e.ticker && <span className="text-slate-400"> · {e.ticker}</span>}
                    </td>
                    <td className="hidden py-2 pr-3 text-right text-slate-500 dark:text-slate-400 sm:table-cell">{fmtBRL(e.oldValue)}</td>
                    <td className={`py-2 pr-3 text-right font-bold ${e.delta < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {fmtBRLSigned(e.delta)}
                    </td>
                    <td className="py-2 text-right font-semibold">{fmtBRL(e.newValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tnum mt-3 text-sm font-semibold">
            Patrimônio: {fmtBRL(patrimony)} →{' '}
            {fmtBRL(patrimony + register.entries.reduce((sum, e) => sum + e.delta, 0))}
          </p>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setConfirmRegister(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={doRegister}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {registerLabel}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
