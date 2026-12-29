// Componentes de interface reutilizáveis (cartões, semáforo, campos).
import { ReactNode, useEffect, useState } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, MinusCircle } from 'lucide-react';
import { Status } from '../types';
import { inputValue, parseNumberInput } from '../lib/format';

export function Card({
  title,
  subtitle,
  children,
  action,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5 ${className}`}
    >
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && <h2 className="text-base font-bold sm:text-lg">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const STATUS_STYLE: Record<Status, { label: string; classes: string; Icon: typeof CheckCircle2 }> = {
  ok: {
    label: 'No alvo',
    classes: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  sobre: {
    label: 'Sobrealocado',
    classes: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
    Icon: ArrowUpRight,
  },
  sub: {
    label: 'Subalocado',
    classes: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    Icon: ArrowDownRight,
  },
  'fora-do-plano': {
    label: 'Fora do plano',
    classes: 'bg-rose-600 text-white dark:bg-rose-500',
    Icon: AlertTriangle,
  },
  neutro: {
    label: '—',
    classes: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
    Icon: MinusCircle,
  },
};

export function StatusBadge({ status }: { status: Status }) {
  const { label, classes, Icon } = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${classes}`}
    >
      <Icon size={13} aria-hidden />
      {label}
    </span>
  );
}

export const inputClasses =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800';

export const labelClasses = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400';

/**
 * Campo numérico sem valor padrão forçado: vazio significa "não informado"
 * (null). Aceita vírgula decimal e só confirma no blur/Enter, para não
 * brigar com a digitação.
 */
export function NumberField({
  label,
  value,
  onCommit,
  placeholder,
  hint,
  min = 0,
  max,
  suffix,
}: {
  label: string;
  value: number | null;
  onCommit: (v: number | null) => void;
  placeholder?: string;
  hint?: string;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  const [draft, setDraft] = useState(inputValue(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setDraft(inputValue(value)), [value]);

  const commit = () => {
    const parsed = parseNumberInput(draft);
    if (parsed === null) {
      setError(null);
      onCommit(null);
      return;
    }
    if (Number.isNaN(parsed) || parsed < min || (max != null && parsed > max)) {
      setError(
        max != null
          ? `Informe um número entre ${min} e ${max}.`
          : `Informe um número a partir de ${min}.`,
      );
      setDraft(inputValue(value));
      return;
    }
    setError(null);
    onCommit(parsed);
  };

  return (
    <label className="block">
      <span className={labelClasses}>{label}</span>
      <span className="relative block">
        <input
          className={`${inputClasses} ${suffix ? 'pr-10' : ''}`}
          inputMode="decimal"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
            {suffix}
          </span>
        )}
      </span>
      {error ? (
        <span className="mt-1 block text-xs font-medium text-rose-600 dark:text-rose-400">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}

export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`animate-slide-up max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl dark:bg-slate-900 sm:rounded-2xl ${
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-lg font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</div>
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
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
            danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
      {children}
    </div>
  );
}
