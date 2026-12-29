// Planos de alocação (seção da tela de Metas): o Padrão (RF70/RV30) como
// exemplo embutido e os personalizados do usuário. Aplicar desdobra o %
// por grupo nos % ideais dos ativos (fonte única) com prévia — grupo,
// classificação, setor e moeda derivam dos ativos e acompanham sozinhos.
// Salvar a carteira atual como plano captura a soma derivada por grupo.
import { useState } from 'react';
import { Camera, Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { SectionProps } from './props';
import { Card, ConfirmModal, Modal, inputClasses, labelClasses } from './ui';
import { CurrentVsIdealBars } from './charts';
import { applyPlanToAssets, byGroup, planClassificationTotals, planSum } from '../lib/domain';
import { fmtPct, inputValue, parseNumberInput } from '../lib/format';
import { GROUPS, Group, Plan } from '../types';
import { uid } from '../lib/storage';
import { planGroupsFromAssets } from '../lib/goals';

export function Plans({ state, update, calc, notify }: SectionProps) {
  const [editing, setEditing] = useState<Plan | 'novo' | 'carteira' | null>(null);
  const [applying, setApplying] = useState<Plan | null>(null);
  const [deleting, setDeleting] = useState<Plan | null>(null);
  const groupsNow = byGroup(calc.rows, state.tolerances);

  const savePlan = (plan: Plan) => {
    update((prev) => ({
      ...prev,
      plans: prev.plans.some((p) => p.id === plan.id)
        ? prev.plans.map((p) => (p.id === plan.id ? plan : p))
        : [...prev.plans, plan],
    }));
    setEditing(null);
    notify(`Plano "${plan.name}" salvo.`);
  };

  const duplicate = (plan: Plan) => {
    const copy: Plan = {
      ...structuredClone(plan),
      id: uid(),
      name: `${plan.name} (cópia)`,
      builtin: false,
    };
    update((prev) => ({ ...prev, plans: [...prev.plans, copy] }));
    notify(`Plano "${copy.name}" criado.`);
  };

  const applyPlan = (plan: Plan) => {
    const { newIdealById } = applyPlanToAssets(plan, state.assets);
    update((prev) => ({
      ...prev,
      activePlanId: plan.id,
      // Só as metas dos ativos mudam (fonte única): os demais níveis
      // são somas derivadas e passam a refletir o plano sozinhos.
      assets: prev.assets.map((a) => ({ ...a, idealPct: newIdealById.get(a.id) ?? a.idealPct })),
    }));
    setApplying(null);
    notify(`Plano "${plan.name}" aplicado aos % ideais dos ativos.`);
  };

  return (
    <div className="space-y-4">
      <Card
        title="Planos de alocação"
        subtitle="Atalhos de meta por grupo. Aplicar desdobra nos ativos (proporcional à meta atual dentro do grupo); os outros níveis derivam dos ativos e acompanham."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditing('carteira')}
              disabled={state.assets.length === 0}
              title="Captura a soma derivada das metas atuais por grupo"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
            >
              <Camera size={16} aria-hidden /> Salvar metas atuais como plano
            </button>
            <button
              type="button"
              onClick={() => setEditing('novo')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus size={16} aria-hidden /> Novo plano
            </button>
          </div>
        }
      >
        <div className="grid gap-4 lg:grid-cols-2">
          {state.plans.map((plan) => {
            const totals = planClassificationTotals(plan);
            const sum = planSum(plan);
            const isActive = state.activePlanId === plan.id;
            return (
              <article
                key={plan.id}
                className={`rounded-2xl border-2 p-4 ${
                  isActive
                    ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <header className="mb-1 flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">{plan.name}</h3>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
                      <Check size={12} aria-hidden /> Ativo
                    </span>
                  )}
                  {plan.builtin && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Da planilha
                    </span>
                  )}
                  <span className="tnum ml-auto text-sm font-semibold">
                    RF {fmtPct(totals['Renda Fixa'], 0)} · RV {fmtPct(totals['Renda Variável'], 0)}
                  </span>
                </header>
                {plan.description && (
                  <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{plan.description}</p>
                )}
                <CurrentVsIdealBars
                  rows={GROUPS.map((g) => ({
                    label: g,
                    current: groupsNow.find((x) => x.key === g)?.currentPct ?? 0,
                    ideal: plan.groups[g],
                  }))}
                />
                <p className={`tnum mt-3 text-xs font-medium ${Math.abs(sum - 100) > 0.05 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                  Soma do plano: {fmtPct(sum)}{Math.abs(sum - 100) > 0.05 ? ' (o esperado é 100%)' : ''}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setApplying(plan)}
                    disabled={state.assets.length === 0}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Aplicar aos ativos
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(plan)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Pencil size={14} aria-hidden /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicate(plan)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Copy size={14} aria-hidden /> Duplicar
                  </button>
                  {state.plans.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDeleting(plan)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 size={14} aria-hidden /> Excluir
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {state.assets.length === 0 && (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Cadastre ativos para poder aplicar um plano.
          </p>
        )}
      </Card>

      {editing && (
        <PlanForm
          initial={editing === 'novo' || editing === 'carteira' ? null : editing}
          // Salvar a partir da carteira: % por grupo = soma derivada das
          // metas dos ativos (coerente com todos os níveis por construção).
          presetGroups={editing === 'carteira' ? planGroupsFromAssets(state.assets) : undefined}
          onSave={savePlan}
          onClose={() => setEditing(null)}
        />
      )}

      {applying && (
        <ApplyPreview
          plan={applying}
          assets={state.assets}
          onConfirm={() => applyPlan(applying)}
          onClose={() => setApplying(null)}
        />
      )}

      {deleting && (
        <ConfirmModal
          title={`Excluir o plano "${deleting.name}"?`}
          message="O plano sai da lista. Os % ideais atuais dos ativos não mudam."
          confirmLabel="Excluir plano"
          danger
          onConfirm={() => {
            update((prev) => ({
              ...prev,
              plans: prev.plans.filter((p) => p.id !== deleting.id),
              activePlanId: prev.activePlanId === deleting.id ? null : prev.activePlanId,
            }));
            setDeleting(null);
            notify(`Plano "${deleting.name}" excluído.`);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function ApplyPreview({
  plan,
  assets,
  onConfirm,
  onClose,
}: {
  plan: Plan;
  assets: SectionProps['state']['assets'];
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { newIdealById, unallocated } = applyPlanToAssets(plan, assets);
  const changed = assets
    .map((a) => ({ asset: a, from: a.idealPct, to: newIdealById.get(a.id) ?? a.idealPct }))
    .filter((r) => Math.abs(r.to - r.from) > 0.0005)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));

  return (
    <Modal title={`Aplicar plano "${plan.name}"`} onClose={onClose} wide>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        Dentro de cada grupo, o % do plano é dividido entre os ativos na proporção do % ideal atual
        deles (se todos estiverem em 0, na proporção do % atual; se também 0, em partes iguais).
      </p>
      {unallocated.length > 0 && (
        <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Atenção: {unallocated.map((u) => `${fmtPct(u.pct)} em ${u.group}`).join(', ')} não tem
          nenhum ativo cadastrado e ficará <strong>não alocado</strong> — a soma dos % ideais não
          fechará 100% até você cadastrar um ativo nesses grupos.
        </div>
      )}
      {changed.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhum % ideal muda: os ativos já seguem este plano.</p>
      ) : (
        <div className="max-h-80 overflow-y-auto">
          <table className="tnum w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3 font-semibold">Ativo</th>
                <th className="py-2 pr-3 font-semibold">Grupo</th>
                <th className="py-2 pr-3 text-right font-semibold">Ideal atual</th>
                <th className="py-2 text-right font-semibold">Novo ideal</th>
              </tr>
            </thead>
            <tbody>
              {changed.map(({ asset, from, to }) => (
                <tr key={asset.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                  <td className="py-1.5 pr-3 font-medium">
                    {asset.name}
                    {asset.ticker && <span className="text-slate-400"> · {asset.ticker}</span>}
                  </td>
                  <td className="py-1.5 pr-3">{asset.group}</td>
                  <td className="py-1.5 pr-3 text-right">{fmtPct(from)}</td>
                  <td className="py-1.5 text-right font-bold text-emerald-700 dark:text-emerald-300">{fmtPct(to)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          Cancelar
        </button>
        <button type="button" onClick={onConfirm} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
          Aplicar plano
        </button>
      </div>
    </Modal>
  );
}

function PlanForm({
  initial,
  presetGroups,
  onSave,
  onClose,
}: {
  initial: Plan | null;
  /** % por grupo pré-preenchidos (salvar metas atuais da carteira). */
  presetGroups?: Record<Group, number>;
  onSave: (plan: Plan) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [groups, setGroups] = useState<Record<Group, string>>(() =>
    Object.fromEntries(
      GROUPS.map((g) => [
        g,
        initial
          ? inputValue(initial.groups[g])
          : presetGroups
            ? inputValue(Math.round(presetGroups[g] * 100) / 100)
            : '',
      ]),
    ) as Record<Group, string>,
  );
  const [error, setError] = useState<string | null>(null);

  const parsed = GROUPS.map((g) => parseNumberInput(groups[g]));
  const sum = parsed.reduce<number>((s, v) => s + (v ?? 0), 0);

  const submit = () => {
    if (!name.trim()) return setError('Informe o nome do plano.');
    const result = {} as Record<Group, number>;
    for (let i = 0; i < GROUPS.length; i++) {
      const v = parsed[i];
      if (v === null || Number.isNaN(v) || v < 0 || v > 100) {
        return setError(`Informe o % de ${GROUPS[i]} entre 0 e 100.`);
      }
      result[GROUPS[i]] = v;
    }
    onSave({
      id: initial?.id ?? uid(),
      name: name.trim(),
      description: description.trim(),
      groups: result,
      builtin: initial?.builtin ?? false,
    });
  };

  return (
    <Modal
      title={initial ? `Editar plano "${initial.name}"` : presetGroups ? 'Salvar metas atuais como plano' : 'Novo plano'}
      onClose={onClose}
      wide
    >
      {presetGroups && (
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
          Os % abaixo são a soma derivada das metas atuais dos ativos por grupo. Dê um nome e
          salve — aplicar este plano depois reproduz exatamente esta alocação.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={labelClasses}>Nome *</span>
          <input className={inputClasses} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Aposentadoria" />
        </label>
        <label className="block">
          <span className={labelClasses}>Descrição (opcional)</span>
          <input className={inputClasses} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Para que serve este plano?" />
        </label>
        {GROUPS.map((g) => (
          <label key={g} className="block">
            <span className={labelClasses}>{g} — % ideal *</span>
            <input
              className={inputClasses}
              inputMode="decimal"
              value={groups[g]}
              onChange={(e) => setGroups({ ...groups, [g]: e.target.value })}
              placeholder="0"
            />
          </label>
        ))}
      </div>
      <p className={`tnum mt-3 text-sm font-semibold ${Math.abs(sum - 100) > 0.05 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-300'}`}>
        Soma: {fmtPct(sum)}{Math.abs(sum - 100) > 0.05 ? ' — o esperado é 100%' : ' ✓'}
      </p>
      {error && <p className="mt-2 text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          Cancelar
        </button>
        <button type="button" onClick={submit} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
          Salvar plano
        </button>
      </div>
    </Modal>
  );
}
