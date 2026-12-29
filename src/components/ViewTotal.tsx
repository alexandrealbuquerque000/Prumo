// Campo "valor total agora (só para visualizar)" + aviso leve de
// conferir a posição (v2.3). O total digitado vive só na memória da
// sessão: não é salvo, não vira patrimônio oficial, não é somado com o
// aporte como verdade e não serve de base no mês seguinte — ao reabrir,
// o campo volta vazio e a posição salva pede conferência de novo.
import { Eye, RefreshCw } from 'lucide-react';
import { SectionProps } from './props';
import { NumberField } from './ui';
import { needsFreshnessCheck } from '../lib/moment';
import { fmtBRL } from '../lib/format';

type ViewTotalProps = Pick<SectionProps, 'viewTotal' | 'setViewTotal'>;

export function ViewTotalField({ viewTotal, setViewTotal }: ViewTotalProps) {
  return (
    <div>
      <NumberField
        label="Valor total agora (R$, opcional — só para visualizar)"
        value={viewTotal}
        onCommit={setViewTotal}
        placeholder="Ex.: 120.000"
        hint="Só para enxergar a distribuição em R$ agora. Não é salvo, não vira patrimônio oficial e some ao fechar — no mês que vem, confira a posição de novo."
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
  'state' | 'base' | 'confirmSavedSum' | 'freshnessDismissed' | 'dismissFreshness' | 'goTo'
>;

/**
 * Lembrete ao reabrir (sem travar nada): a posição salva — valores ou só
 * % — pode ter envelhecido com o mercado. A distribuição sem vendas já
 * funciona só com % atuais × metas + aporte; o que depende do total em
 * R$ espera o total agora ou a conferência da soma salva.
 */
export function FreshnessNotice({
  state,
  base,
  confirmSavedSum,
  freshnessDismissed,
  dismissFreshness,
  goTo,
}: FreshnessProps) {
  if (!needsFreshnessCheck(base, state.assets.length, freshnessDismissed)) return null;
  const comValores = base.savedSum > 0;
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-sky-300 bg-sky-50 p-4 dark:border-sky-500/40 dark:bg-sky-500/10 sm:flex-row sm:items-center sm:p-5">
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 font-bold text-sky-900 dark:text-sky-100">
          <RefreshCw size={16} aria-hidden /> Confira a posição antes de calcular
        </h2>
        <p className="mt-0.5 text-sm leading-relaxed text-sky-800 dark:text-sky-200">
          {comValores ? (
            <>
              Os valores salvos somam <strong className="tnum">{fmtBRL(base.savedSum)}</strong>, mas
              isso é de quando foram informados — o mercado varia e a base envelhece. Confira se os
              % atuais ainda são os de hoje: atualize a posição ou informe o valor total agora (só
              para visualizar). Sem travar nada: a distribuição sem vendas já sai dos % × metas +
              aporte.
            </>
          ) : (
            <>
              Sua carteira está só em %: confira se os % atuais ainda são os de hoje — o mercado
              varia e a posição salva envelhece. Para enxergar a distribuição em R$, informe o valor
              total agora (só para visualizar, não é salvo). Sem travar nada: a distribuição sem
              vendas já sai dos % × metas + aporte.
            </>
          )}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={() => goTo('ativos')}
          className="rounded-lg bg-sky-700 px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:bg-sky-800"
        >
          Atualizar posição
        </button>
        {comValores && (
          <button
            type="button"
            onClick={confirmSavedSum}
            className="rounded-lg border border-sky-700 px-3.5 py-2 text-sm font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-400 dark:text-sky-200 dark:hover:bg-sky-500/20"
          >
            Conferi — usar soma salva nesta sessão
          </button>
        )}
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
