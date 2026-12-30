// Painel enxuto (v2.4): sem patrimônio guardado e sem valor em moeda
// por ativo — a posição é o % atual de cada um. Aporte editável, valor
// total agora opcional (efêmero) que redistribui na hora o estimado
// de cada ativo (total × % atual), alinhamento e atual × meta. As
// metas de classificação/moeda são derivadas das metas dos ativos.
import { AlertTriangle, DollarSign, Eye, PiggyBank, Scale, Sparkles, Target } from 'lucide-react';
import { SectionProps } from './props';
import { Card, EmptyState, NumberField } from './ui';
import { CurrentVsIdealBars, Donut } from './charts';
import { AggregateTable } from './AggregateTable';
import { alignmentScore, byClassification, byCurrency, byGroup } from '../lib/domain';
import { resolveAporteCard } from '../lib/operations';
import { fmtBRL, fmtPct } from '../lib/format';
import { exampleState, saveBackup } from '../lib/storage';
import { useState } from 'react';
import { ConfirmModal } from './ui';
import { FreshnessNotice, ViewTotalField } from './ViewTotal';

export function Dashboard(props: SectionProps) {
  const { state, update, calc, base, aporte, notify, goTo } = props;
  const [confirmExample, setConfirmExample] = useState(false);
  const groups = byGroup(calc.rows, state.tolerances);
  const classes = byClassification(calc.rows, state.tolerances);
  const currencies = byCurrency(calc.rows, state.tolerances);
  const usd = currencies.find((c) => c.key === 'USD');
  const score = alignmentScore(calc.rows);
  const resolveCard = resolveAporteCard(calc.rows, base.total);
  const biggest = [...calc.rows].sort((a, b) => b.currentPct - a.currentPct)[0];
  const alerts = calc.rows.filter((r) => r.status !== 'ok');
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
      <FreshnessNotice {...props} />
      {/* Aporte do momento + total só para visualizar (efêmero) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Aporte do momento"
          subtitle="O foco é este aporte: % atuais × metas + aporte → distribuição. Sem patrimônio oficial guardado."
          className="order-2 self-start lg:order-1"
        >
          <div className="space-y-3">
            <NumberField
              label="Aporte (R$)"
              value={state.aporte}
              onCommit={(v) => update({ aporte: v })}
              placeholder="Ex.: 2.000"
              hint="Valor novo a distribuir no rebalanceamento de agora."
            />
            <ViewTotalField viewTotal={props.viewTotal} setViewTotal={props.setViewTotal} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {state.assets.length === 0
              ? 'Cadastre ativos com % atual e metas: a distribuição do aporte sai dos percentuais.'
              : base.total != null
                ? `Estimado de cada ativo = ${fmtBRL(base.total)} × % atual, na lista abaixo e recalculado na hora. O total não é salvo.`
                : 'A posição guardada é só o % atual de cada ativo. Informe o total agora (opcional) se quiser ver o valor estimado de cada um em dinheiro.'}
          </p>
          {state.assets.length > 0 && (
            <button
              type="button"
              onClick={() => goTo('ativos')}
              className="mt-2 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
            >
              Conferir/atualizar % atuais nos ativos →
            </button>
          )}
        </Card>

        <div className="order-1 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 p-5 text-white shadow-md lg:order-2 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-200">
                <PiggyBank size={16} aria-hidden /> Aporte do momento
              </div>
              <div className="tnum mt-1 text-3xl font-extrabold tracking-tight">
                {aporte > 0 ? fmtBRL(aporte) : '—'}
              </div>
              <div className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-emerald-200">
                <Eye size={16} className="mt-0.5 shrink-0" aria-hidden />
                <span>
                  {base.total != null
                    ? <>Total agora, só para visualizar: <strong className="tnum text-white">{fmtBRL(base.total)}</strong> (não é salvo) — estimado de cada ativo abaixo</>
                    : 'Sem total guardado: confira os % atuais e, se quiser, informe o total agora (opcional) para ver o estimado de cada ativo.'}
                </span>
              </div>
            </div>
            {/* Índice de alinhamento: 100 = exatamente nas metas dos ativos */}
            <div className="shrink-0 text-center" title="100 = carteira exatamente nas metas dos ativos">
              <svg width="76" height="76" viewBox="0 0 80 80" role="img" aria-label={`Índice de alinhamento ${score.toFixed(0)} de 100`}>
                <circle cx="40" cy="40" r="33" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="8" />
                <circle
                  cx="40" cy="40" r="33" fill="none"
                  stroke={score >= 90 ? '#34d399' : score >= 70 ? '#fbbf24' : '#fb7185'}
                  strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={`${(score / 100) * 2 * Math.PI * 33} ${2 * Math.PI * 33}`}
                  transform="rotate(-90 40 40)"
                  className="transition-all duration-700"
                />
                <text x="40" y="46" textAnchor="middle" className="fill-white text-[19px] font-extrabold">
                  {score.toFixed(0)}
                </text>
              </svg>
              <div className="text-[11px] font-medium text-emerald-200">alinhamento</div>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/15 pt-4 text-sm">
            <div>
              <dt className="flex items-center gap-1 text-emerald-200"><Scale size={14} aria-hidden /> RF × RV</dt>
              <dd className="tnum mt-0.5 font-bold">
                {classes.map((c) => `${c.key === 'Renda Fixa' ? 'RF' : 'RV'} ${fmtPct(c.currentPct, 1)}`).join(' · ') || '—'}
              </dd>
              <dd className="tnum text-xs text-emerald-200/80">
                meta {classes.map((c) => fmtPct(c.idealPct, 1)).join(' · ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-emerald-200"><DollarSign size={14} aria-hidden /> Dolarização</dt>
              <dd className="tnum mt-0.5 font-bold">{usd ? fmtPct(usd.currentPct, 1) : '0,0%'} em USD</dd>
              <dd className="tnum text-xs text-emerald-200/80">
                meta {usd ? fmtPct(usd.idealPct, 1) : '0,0%'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-emerald-200"><Target size={14} aria-hidden /> Ativos</dt>
              <dd className="tnum mt-0.5 font-bold">
                {state.assets.length === 0 ? '—' : `${state.assets.length} cadastrados`}
              </dd>
              <dd className="tnum text-xs text-emerald-200/80">
                {state.assets.length > 0 ? `metas somam ${fmtPct(calc.sumIdealPct, 1)}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-emerald-200">Maior posição</dt>
              <dd className="mt-0.5 truncate font-bold">{biggest ? biggest.asset.name : '—'}</dd>
              <dd className="tnum text-xs text-emerald-200/80">
                {biggest ? `${fmtPct(biggest.currentPct, 1)} da carteira · meta ${fmtPct(biggest.idealPct, 1)}` : ''}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Cartão direto: algo passou da tolerância → quanto de aporte resolve */}
      {resolveCard.kind !== 'none' && (
        <div className="flex flex-col gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-amber-900 dark:text-amber-100">
              {resolveCard.kind === 'aporte'
                ? `Aporte que resolve: ${fmtBRL(resolveCard.amount)}`
                : resolveCard.kind === 'sem-base'
                  ? 'Algo passou da tolerância'
                  : 'Aporte sozinho não resolve'}
            </h2>
            <p className="mt-0.5 text-sm text-amber-800 dark:text-amber-200">
              {resolveCard.kind === 'aporte'
                ? `${resolveCard.offenders.join(', ')} passou da tolerância. Um aporte de ${fmtBRL(resolveCard.amount)}, distribuído sem vendas sobre o total informado, dilui quem passou de volta à meta — sem vender nada.`
                : resolveCard.kind === 'sem-base'
                  ? `${resolveCard.offenders.join(', ')} passou da tolerância. Para calcular em R$ quanto aporte resolve, informe o valor total agora (opcional) — o Prumo não calcula sobre total velho.`
                  : `${resolveCard.offenders.join(', ')} está fora do plano (meta 0) com posição: nenhum aporte dilui até zero. Só sai vendendo — veja o modo com vendas.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (resolveCard.kind === 'aporte') update({ aporte: resolveCard.amount });
              goTo('rebalancear');
            }}
            className="shrink-0 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-700"
          >
            {resolveCard.kind === 'aporte'
              ? 'Usar esse aporte →'
              : resolveCard.kind === 'sem-base'
                ? 'Informar total agora →'
                : 'Ver na tela de Aporte →'}
          </button>
        </div>
      )}

      {sumWarn && (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 shrink-0" size={18} aria-hidden />
          <p>
            Conferência das somas: % atual soma <strong className="tnum">{fmtPct(calc.sumCurrentPct)}</strong> e as
            metas dos ativos somam <strong className="tnum">{fmtPct(calc.sumIdealPct)}</strong> (o esperado é 100%
            em cada). Os cálculos continuam; ajuste em Metas (dá para normalizar com prévia).
          </p>
        </div>
      )}

      {state.assets.length > 0 && (
        <Card
          title="Valor estimado por ativo"
          subtitle={
            base.total != null
              ? `${fmtBRL(base.total)} × % atual de cada ativo${aporte > 0 ? ` · após aporte sem vendas, sobre ${fmtBRL(base.total + aporte)}` : ''} — recalcula na hora ao editar % ou total`
              : 'Informe o valor total agora (opcional) acima e cada ativo mostra o estimado: total × % atual'
          }
        >
          {base.total == null ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Sem total informado, a carteira segue só em % — que é o que fica salvo. O total é
              só uma foto do momento para enxergar em dinheiro; ele não é guardado.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {[...calc.rows]
                .sort((a, b) => b.currentPct - a.currentPct)
                .map((r) => (
                  <li
                    key={r.asset.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60"
                  >
                    <span className="min-w-0">
                      <span className="block break-words font-medium">{r.asset.name}</span>
                      <span className="tnum block text-xs text-slate-500 dark:text-slate-400">
                        {fmtPct(r.currentPct)} atual · meta {fmtPct(r.idealPct)}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-right">
                      <span className="block font-bold">{fmtBRL(r.currentValue)}</span>
                      {aporte > 0 && (
                        <span className="block text-xs text-emerald-700 dark:text-emerald-300">
                          após aporte {fmtBRL(r.afterNoSellValue)}
                          {r.afterNoSellPct != null ? ` · ${fmtPct(r.afterNoSellPct)}` : ''}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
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
                centerLabel="% atual"
                centerValue={fmtPct(calc.sumCurrentPct, 1)}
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
            <AggregateTable rows={classes} withSellKnown={base.total != null} />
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
                Ver todos na tela de Aporte →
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
