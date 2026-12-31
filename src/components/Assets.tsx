// Ativos: cadastro, edição, exclusão, busca, filtros, ordenação e
// colar posição da corretora (PastePosition). A posição de cada ativo
// é só o % atual (v2.4, sem campo de valor em moeda): com o valor
// total agora opcional, a tabela mostra na hora o estimado de cada um
// (total × % atual) e como ficaria após o aporte (sem vendas).
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { SectionProps } from './props';
import { Card, ConfirmModal, EmptyState, Modal, NumberField, StatusBadge, inputClasses, labelClasses } from './ui';
import { ViewTotalField } from './ViewTotal';
import {
  Asset,
  CLASSIFICATIONS,
  Classification,
  CURRENCIES,
  Currency,
  DEFAULT_SECTORS,
  GROUPS,
  Group,
} from '../types';
import { suggestClassification } from '../lib/domain';
import { fmtBRL, fmtPct, inputValue, parseNumberInput } from '../lib/format';
import { uid } from '../lib/storage';
import { PastePositionButton } from './PastePosition';

type SortKey = 'name' | 'currentPct' | 'idealPct' | 'diffPp' | 'value';

export function Assets(props: SectionProps) {
  const { state, update, calc, notify, base, aporte } = props;
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('todos');
  const [currencyFilter, setCurrencyFilter] = useState<string>('todas');
  const [classFilter, setClassFilter] = useState<string>('todas');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [sortKey, setSortKey] = useState<SortKey>('currentPct');
  const [sortAsc, setSortAsc] = useState(false);
  const [editing, setEditing] = useState<Asset | 'novo' | null>(null);
  const [deleting, setDeleting] = useState<Asset | null>(null);

  const sectors = useMemo(
    () => [...DEFAULT_SECTORS, ...state.customSectors.filter((s) => !DEFAULT_SECTORS.includes(s as never))],
    [state.customSectors],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = calc.rows.filter((r) => {
      if (q && !`${r.asset.name} ${r.asset.ticker} ${r.asset.sector}`.toLowerCase().includes(q)) return false;
      if (groupFilter !== 'todos' && r.asset.group !== groupFilter) return false;
      if (currencyFilter !== 'todas' && r.asset.currency !== currencyFilter) return false;
      if (classFilter !== 'todas' && r.asset.classification !== classFilter) return false;
      if (statusFilter !== 'todos' && r.status !== statusFilter) return false;
      return true;
    });
    const value = (r: (typeof filtered)[number]) =>
      sortKey === 'name'
        ? r.asset.name
        : sortKey === 'value'
          ? r.currentValue
          : r[sortKey];
    return [...filtered].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const cmp = typeof va === 'string' ? va.localeCompare(vb as string, 'pt-BR') : (va as number) - (vb as number);
      return sortAsc ? cmp : -cmp;
    });
  }, [calc.rows, search, groupFilter, currencyFilter, classFilter, statusFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  };

  const saveAsset = (asset: Asset, newSector: string | null) => {
    update((prev) => ({
      ...prev,
      assets: prev.assets.some((a) => a.id === asset.id)
        ? prev.assets.map((a) => (a.id === asset.id ? asset : a))
        : [...prev.assets, asset],
      customSectors:
        newSector && !prev.customSectors.includes(newSector)
          ? [...prev.customSectors, newSector]
          : prev.customSectors,
    }));
    setEditing(null);
    notify(`Ativo "${asset.name}" salvo — % atual ${fmtPct(asset.currentPct ?? 0)}, meta ${fmtPct(asset.idealPct)}.`);
  };

  const SortHeader = ({ label, sort, className = '' }: { label: string; sort: SortKey; className?: string }) => (
    <th className={`py-2 pr-3 font-semibold ${className}`}>
      <button type="button" onClick={() => toggleSort(sort)} className="inline-flex items-center gap-1 hover:text-emerald-600">
        {label}
        {sortKey === sort && (sortAsc ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
      </button>
    </th>
  );

  return (
    <Card
      title="Ativos"
      subtitle={`${state.assets.length} cadastrados · % atual soma ${fmtPct(calc.sumCurrentPct)} · % ideal soma ${fmtPct(calc.sumIdealPct)}`}
      action={
        <div className="flex flex-wrap gap-2">
          <PastePositionButton {...props} />
          <button
            type="button"
            onClick={() => setEditing('novo')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus size={16} aria-hidden /> Novo ativo
          </button>
        </div>
      }
    >
      {/* Total opcional + aporte: estimado por ativo recalcula na hora */}
      <div className="mb-4 grid gap-3 rounded-2xl bg-emerald-50/70 p-3 dark:bg-emerald-500/5 sm:grid-cols-2 sm:p-4">
        <ViewTotalField viewTotal={props.viewTotal} setViewTotal={props.setViewTotal} />
        <NumberField
          label="Aporte de agora (R$, opcional)"
          value={state.aporte}
          onCommit={(v) => update({ aporte: v })}
          placeholder="Ex.: 2.000"
          hint="Com total + aporte, cada ativo mostra como ficaria (sem vendas)."
        />
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 sm:col-span-2">
          {base.total != null
            ? `Valor estimado de cada ativo = ${fmtBRL(base.total)} × % atual, recalculado na hora ao editar o % ou o total.${aporte > 0 ? ` "Após aporte" soma a compra sem vendas de cada um sobre ${fmtBRL(base.total + aporte)}.` : ''}`
            : 'Você edita o % atual e a meta de cada ativo — é isso que fica salvo. O total é opcional, só para ver o valor estimado de cada ativo em dinheiro.'}
        </p>
      </div>

      {/* Busca e filtros */}
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <label className="relative block lg:col-span-2">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className={`${inputClasses} pl-9`}
            placeholder="Buscar por nome, ticker ou setor…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar ativos"
          />
        </label>
        <select className={inputClasses} value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} aria-label="Filtrar por grupo">
          <option value="todos">Todos os grupos</option>
          {GROUPS.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <select className={inputClasses} value={currencyFilter} onChange={(e) => setCurrencyFilter(e.target.value)} aria-label="Filtrar por moeda">
          <option value="todas">Todas as moedas</option>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select className={inputClasses} value={classFilter} onChange={(e) => setClassFilter(e.target.value)} aria-label="Filtrar por comportamento RF/RV">
          <option value="todas">RF e RV</option>
          {CLASSIFICATIONS.map((c) => (
            <option key={c} value={c}>{c === 'Renda Fixa' ? 'Renda Fixa (RF)' : 'Renda Variável (RV)'}</option>
          ))}
        </select>
        <select className={inputClasses} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filtrar por situação">
          <option value="todos">Todas as situações</option>
          <option value="ok">No alvo</option>
          <option value="sobre">Sobrealocado</option>
          <option value="sub">Subalocado</option>
          <option value="fora-do-plano">Fora do plano</option>
        </select>
      </div>

      {state.assets.length === 0 ? (
        <EmptyState>
          Nenhum ativo ainda. Toque em <strong>Novo ativo</strong> ou carregue o exemplo no Painel.
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>Nenhum ativo passa nos filtros atuais.</EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="tnum w-full text-[13px] sm:text-sm md:min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <SortHeader label="Ativo" sort="name" />
                <th className="hidden py-2 pr-3 font-semibold md:table-cell">Grupo · Setor</th>
                <th className="hidden py-2 pr-3 font-semibold lg:table-cell">Moeda</th>
                <SortHeader label="% atual" sort="currentPct" className="text-right" />
                <SortHeader label="% ideal" sort="idealPct" className="hidden text-right sm:table-cell" />
                <SortHeader label="Valor estimado agora" sort="value" className="text-right" />
                <th className="py-2 pr-3 text-right font-semibold">Após aporte (sem vendas)</th>
                <th className="hidden py-2 pr-3 font-semibold md:table-cell">Situação</th>
                <th className="py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.asset.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/40">
                  <td className="py-2 pr-3">
                    <div className="font-medium">{r.asset.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                      {r.asset.ticker && <span>{r.asset.ticker}</span>}
                      <ClassificationBadge classification={r.asset.classification} />
                    </div>
                  </td>
                  <td className="hidden py-2 pr-3 md:table-cell">
                    {r.asset.group}
                    <div className="text-xs text-slate-400">
                      {r.asset.classification} · {r.asset.sector}
                    </div>
                  </td>
                  <td className="hidden py-2 pr-3 lg:table-cell">{r.asset.currency}</td>
                  <td className="py-2 pr-3 text-right font-semibold">{fmtPct(r.currentPct)}</td>
                  <td className="hidden py-2 pr-3 text-right sm:table-cell">{fmtPct(r.idealPct)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-right font-semibold">
                    {base.total != null ? fmtBRL(r.currentValue) : '—'}
                    {base.total != null && (
                      <div className="hidden text-xs font-normal text-slate-400 sm:block">
                        {fmtBRL(base.total)} × {fmtPct(r.currentPct)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right">
                    {base.total != null && aporte > 0 ? (
                      <>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {fmtBRL(r.afterNoSellValue)}
                        </span>
                        <div className="text-xs text-slate-400">
                          {r.afterNoSellPct != null ? fmtPct(r.afterNoSellPct) : '—'}
                          {r.buyNoSell > 0.005 ? ` · compra ${fmtBRL(r.buyNoSell)}` : ' · sem compra'}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        {base.total == null ? 'informe o total' : 'informe o aporte'}
                      </span>
                    )}
                  </td>
                  <td className="hidden py-2 pr-3 md:table-cell"><StatusBadge status={r.status} /></td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setEditing(r.asset)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                      aria-label={`Editar ${r.asset.name}`}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(r.asset)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                      aria-label={`Excluir ${r.asset.name}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <AssetForm
          initial={editing === 'novo' ? null : editing}
          sectors={sectors}
          onSave={saveAsset}
          onClose={() => setEditing(null)}
        />
      )}

      {deleting && (
        <ConfirmModal
          title={`Excluir "${deleting.name}"?`}
          message="O ativo sai da carteira e dos cálculos. Essa ação não tem desfazer (exporte um backup antes, se quiser)."
          confirmLabel="Excluir ativo"
          danger
          onConfirm={() => {
            update((prev) => ({ ...prev, assets: prev.assets.filter((a) => a.id !== deleting.id) }));
            setDeleting(null);
            notify(`Ativo "${deleting.name}" excluído.`);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </Card>
  );
}

function AssetForm({
  initial,
  sectors,
  onSave,
  onClose,
}: {
  initial: Asset | null;
  sectors: string[];
  onSave: (asset: Asset, newSector: string | null) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [ticker, setTicker] = useState(initial?.ticker ?? '');
  const [group, setGroup] = useState<Group | ''>(initial?.group ?? '');
  const [sector, setSector] = useState(initial?.sector ?? '');
  const [newSector, setNewSector] = useState('');
  const [currency, setCurrency] = useState<Currency | ''>(initial?.currency ?? '');
  // Comportamento RF/RV: vazio = seguir a sugestão automática (ativo
  // novo acompanha grupo/setor/nome enquanto o usuário não escolhe).
  const [classification, setClassification] = useState<Classification | ''>(
    initial?.classification ?? '',
  );
  const [currentPct, setCurrentPct] = useState(inputValue(initial?.currentPct));
  const [idealPct, setIdealPct] = useState(initial ? inputValue(initial.idealPct) : '');
  const [error, setError] = useState<string | null>(null);

  const suggested: Classification | null = group
    ? suggestClassification({
        name,
        ticker,
        group,
        sector: sector === '__novo__' ? newSector : sector,
      })
    : null;
  const effectiveClassification: Classification | '' = classification || suggested || '';

  const submit = () => {
    const finalSector = sector === '__novo__' ? newSector.trim() : sector;
    const currentN = parseNumberInput(currentPct);
    const idealN = parseNumberInput(idealPct);
    if (!name.trim()) return setError('Informe o nome do ativo.');
    if (!group) return setError('Selecione o grupo.');
    if (!finalSector) return setError('Selecione ou crie o setor.');
    if (!currency) return setError('Selecione a moeda.');
    if (!effectiveClassification) return setError('Selecione o grupo para definir o comportamento RF/RV.');
    if (currentN !== null && (Number.isNaN(currentN) || currentN < 0 || currentN > 100))
      return setError('% atual deve ficar entre 0 e 100.');
    if (idealN === null || Number.isNaN(idealN) || idealN < 0 || idealN > 100)
      return setError('Informe o % ideal entre 0 e 100 (0 = fora do plano).');
    onSave(
      {
        id: initial?.id ?? uid(),
        name: name.trim(),
        ticker: ticker.trim(),
        group,
        classification: effectiveClassification,
        sector: finalSector,
        currency,
        currentPct: currentN,
        idealPct: idealN,
      },
      sector === '__novo__' ? finalSector : null,
    );
  };

  return (
    <Modal title={initial ? `Editar ${initial.name}` : 'Novo ativo'} onClose={onClose} wide>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={labelClasses}>Nome *</span>
          <input className={inputClasses} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Tesouro IPCA+ 2029" />
        </label>
        <label className="block">
          <span className={labelClasses}>Ticker (opcional)</span>
          <input className={inputClasses} value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="Ex.: BBAS3, VT, BTC/BRL" />
        </label>
        <label className="block">
          <span className={labelClasses}>Grupo *</span>
          <select className={inputClasses} value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            <option value="">Selecione…</option>
            {GROUPS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClasses}>Comportamento (RF × RV) *</span>
          <select
            className={inputClasses}
            value={effectiveClassification}
            onChange={(e) => setClassification(e.target.value as Classification)}
            aria-label="Comportamento: Renda Fixa ou Renda Variável"
          >
            <option value="">Selecione o grupo primeiro…</option>
            {CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {c === 'Renda Fixa' ? 'Renda Fixa (RF)' : 'Renda Variável (RV)'}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-slate-500">
            {suggested
              ? classification && classification !== suggested
                ? `Sua escolha prevalece. Sugestão automática: ${suggested}.`
                : `Sugestão automática pelo grupo/setor/nome: ${suggested} — pode trocar (ex.: ETF de Treasuries como SGOV conta como Renda Fixa).`
              : 'É o comportamento que manda na divisão RF × RV, independente do grupo.'}
          </span>
        </label>
        <label className="block">
          <span className={labelClasses}>Setor *</span>
          <select className={inputClasses} value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">Selecione…</option>
            {sectors.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
            <option value="__novo__">＋ Criar setor personalizado…</option>
          </select>
        </label>
        {sector === '__novo__' && (
          <label className="block">
            <span className={labelClasses}>Novo setor *</span>
            <input className={inputClasses} value={newSector} onChange={(e) => setNewSector(e.target.value)} placeholder="Ex.: Agro" />
          </label>
        )}
        <label className="block">
          <span className={labelClasses}>Moeda *</span>
          <select className={inputClasses} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            <option value="">Selecione…</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClasses}>% atual da carteira</span>
          <input className={inputClasses} inputMode="decimal" value={currentPct} onChange={(e) => setCurrentPct(e.target.value)} placeholder="Ex.: 7,5" autoFocus={!initial} />
          <span className="mt-1 block text-xs text-slate-500">
            É a posição guardada do ativo. Com o valor total agora (opcional), o estimado em R$
            sai dele na hora: total × % atual.
          </span>
        </label>
        <label className="block">
          <span className={labelClasses}>% ideal *</span>
          <input className={inputClasses} inputMode="decimal" value={idealPct} onChange={(e) => setIdealPct(e.target.value)} placeholder="Ex.: 45" />
          <span className="mt-1 block text-xs text-slate-500">0 = ativo fora do plano (candidato a venda).</span>
        </label>
      </div>
      {error && <p className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          Cancelar
        </button>
        <button type="button" onClick={submit} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
          Salvar ativo
        </button>
      </div>
    </Modal>
  );
}

/** Selo RF/RV do comportamento do ativo (visível também no celular). */
export function ClassificationBadge({ classification }: { classification: Classification }) {
  const rf = classification === 'Renda Fixa';
  return (
    <span
      title={classification}
      className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10px] font-bold tracking-wide ${
        rf
          ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'
          : 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300'
      }`}
    >
      {rf ? 'RF' : 'RV'}
    </span>
  );
}
