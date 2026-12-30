// Campo "valor total agora (opcional)" + aviso leve de conferir os %
// atuais (v2.4). O total digitado vive só na memória da sessão: não é
// salvo, não vira patrimônio guardado e some ao fechar. Com ele, cada
// ativo mostra na hora o valor estimado = total × % atual.
import { Eye, RefreshCw } from 'lucide-react';
import { SectionProps } from './props';
import { NumberField } from './ui';
import { needsFreshnessCheck } from '../lib/moment';

type ViewTotalProps = Pick<SectionProps, 'viewTotal' | 'setViewTotal'>;

export function ViewTotalField({ viewTotal, setViewTotal }: ViewTotalProps) {
  return (
    <div>
      <NumberField
        label="Valor total agora (R$, opcional — só para visualizar)"
        value={viewTotal}
        onCommit={setViewTotal}
        placeholder="Ex.: 120.000"
        hint="Opcional: só para ver em dinheiro como ficaria — cada ativo mostra o estimado (total × % atual) na hora. Não é salvo e some ao fechar."
      />
      {viewTotal != null && (
        <button
          type="button"
          onClick={() => setViewTotal(null)}
          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
        >
          <Eye size={13} aria-hidden /> Limpar total de visualização
        </button>
      )}
    </div>
  );
}

type FreshnessProps = Pick<
  SectionProps,
  'state' | 'base' | 'freshnessDismissed' | 'dismissFreshness' | 'goTo'
>;

/**
 * Lembrete ao reabrir (sem travar nada): os % atuais salvos podem ter
 * envelhecido com o mercado. A distribuição sem vendas já funciona só
 * com % atuais × metas + aporte; o total opcional só traduz para R$.
 */
export function FreshnessNotice({
  state,
  base,
  freshnessDismissed,
  dismissFreshness,
  goTo,
}: FreshnessProps) {
  if (!needsFreshnessCheck(base, state.assets.length, freshnessDismissed)) return null;
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-sky-300 bg-sky-50 p-4 dark:border-sky-500/40 dark:bg-sky-500/10 sm:flex-row sm:items-center sm:p-5">
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 font-bold text-sky-900 dark:text-sky-100">
          <RefreshCw size={16} aria-hidden /> Confira os % atuais antes de calcular
        </h2>
        <p className="mt-0.5 text-sm leading-relaxed text-sky-800 dark:text-sky-200">
          A posição guardada é só o % atual de cada ativo — confira se eles ainda são os de hoje,
          porque o mercado varia. Sem travar nada: a distribuição sem vendas já sai dos % × metas +
          aporte. Se quiser ver em dinheiro, informe o valor total agora (opcional, não é salvo) e
          cada ativo mostra o valor estimado na hora.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={() => goTo('ativos')}
          className="rounded-lg bg-sky-700 px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:bg-sky-800"
        >
          Atualizar % atuais
        </button>
        <button
          type="button"
          onClick={dismissFreshness}
          className="rounded-lg px-3 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-500/20"
        >
          Agora não
        </button>
      </div>
    </div>
  );
}
