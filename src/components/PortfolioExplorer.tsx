// Explorador interativo da carteira (v2.5): rosquinha SVG própria
// (sem biblioteca nova) com hover/clique/teclado, recortes por grupo,
// classificação (comportamento RF/RV), setor, moeda e ativos, e
// alternância carteira ATUAL × IDEAL (metas) ou comparação lado a
// lado. Os dados vêm de goalRows: % atual e meta derivada dos ativos
// (fonte única) — aqui é só visualização, nada é calculado à parte.
import { useMemo, useState } from 'react';
import { PortfolioCalc } from '../lib/domain';
import { goalRows } from '../lib/goals';
import { fmtPct } from '../lib/format';
import { GoalLevel, Tolerances } from '../types';
import { PALETTE } from './charts';

type Mode = 'atual' | 'ideal' | 'comparar';

const CUTS: { level: GoalLevel; label: string }[] = [
  { level: 'grupo', label: 'Grupo' },
  { level: 'classificacao', label: 'Classificação RF × RV' },
  { level: 'setor', label: 'Setor' },
  { level: 'moeda', label: 'Moeda / dolarização' },
  { level: 'ativo', label: 'Ativos' },
];

const FIXED_COLORS: Record<string, string> = {
  'Renda Fixa': '#0ea5e9',
  'Renda Variável': '#8b5cf6',
  BRL: '#059669',
  USD: '#f59e0b',
  'Ações': '#8b5cf6',
  ETFs: '#0ea5e9',
  FIIs: '#ec4899',
  Criptomoedas: '#f97316',
  'Pré-fixada': '#14b8a6',
  'Inflação': '#059669',
  'Pós-fixada': '#06b6d4',
};

/** Cor estável da fatia: fixa nos recortes conhecidos; nos demais,
 * paleta + matiz dourada para não repetir com muitos ativos. */
function colorOf(key: string, index: number): string {
  if (FIXED_COLORS[key]) return FIXED_COLORS[key];
  if (index < PALETTE.length) return PALETTE[index];
  return `hsl(${Math.round((index * 137.5) % 360)} 65% 48%)`;
}

interface Slice {
  key: string;
  label: string;
  detail: string;
  current: number;
  goal: number;
  count: number;
  color: string;
}

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

/** Caminho de um segmento de rosquinha entre dois ângulos. */
function arcPath(cx: number, cy: number, rOut: number, rIn: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, rOut, a0);
  const [x1, y1] = polar(cx, cy, rOut, a1);
  const [x2, y2] = polar(cx, cy, rIn, a1);
  const [x3, y3] = polar(cx, cy, rIn, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return [
    `M ${x0.toFixed(2)} ${y0.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function DonutChart({
  slices,
  field,
  title,
  activeKey,
  onActive,
  size,
}: {
  slices: Slice[];
  field: 'current' | 'goal';
  title: string;
  activeKey: string | null;
  onActive: (key: string | null) => void;
  size: number;
}) {
  const visible = slices.filter((s) => s[field] > 0.005);
  const total = visible.reduce((s, x) => s + x[field], 0);
  const active = slices.find((s) => s.key === activeKey) ?? null;
  const cx = 100;
  const cy = 100;
  const rOut = 88;
  const rIn = 58;
  let angle = 0;
  const gap = visible.length > 1 ? 1.4 : 0;

  return (
    <figure className="flex flex-col items-center">
      <svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        role="group"
        aria-label={`Rosquinha da carteira ${title.toLowerCase()}`}
        style={{ width: `min(${size}px, ${size > 240 ? '82vw' : '39vw'})`, height: 'auto' }}
        className="max-w-full drop-shadow-sm"
        onMouseLeave={() => onActive(null)}
      >
        <circle cx={cx} cy={cy} r={(rOut + rIn) / 2} fill="none" strokeWidth={rOut - rIn}
          className="stroke-slate-200/80 dark:stroke-slate-800" />
        {total > 0 &&
          visible.map((s) => {
            const sweep = (s[field] / total) * 360;
            const a0 = angle + gap / 2;
            const a1 = a0 + Math.max(sweep - gap, 0.1);
            angle += sweep;
            const isActive = activeKey === s.key;
            const dimmed = activeKey != null && !isActive;
            return (
              <path
                key={s.key}
                d={arcPath(cx, cy, isActive ? rOut + 5 : rOut, rIn, a0, Math.min(a1, a0 + 359.9))}
                fill={s.color}
                opacity={dimmed ? 0.35 : 1}
                tabIndex={0}
                role="button"
                aria-label={`${s.label}: ${fmtPct(s[field])} ${title.toLowerCase()}, meta ${fmtPct(s.goal)}, atual ${fmtPct(s.current)}`}
                className="cursor-pointer outline-none transition-all duration-300 focus-visible:opacity-100"
                onMouseEnter={() => onActive(s.key)}
                onClick={() => onActive(isActive ? null : s.key)}
                onFocus={() => onActive(s.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onActive(isActive ? null : s.key);
                  }
                }}
              >
                <title>{`${s.label} — ${fmtPct(s[field])}`}</title>
              </path>
            );
          })}
        <text x={cx} y={cy - 16} textAnchor="middle"
          className="pointer-events-none fill-slate-500 text-[10px] font-semibold uppercase tracking-wider dark:fill-slate-400">
          {title}
        </text>
        <text x={cx} y={cy + 8} textAnchor="middle"
          className="tnum pointer-events-none fill-slate-900 text-[19px] font-extrabold dark:fill-slate-50">
          {fmtPct(active ? active[field] : total, 1)}
        </text>
        <text x={cx} y={cy + 26} textAnchor="middle"
          className="pointer-events-none fill-slate-500 text-[10px] font-medium dark:fill-slate-400">
          {(active ? active.label : 'da carteira').slice(0, 26)}
        </text>
      </svg>
      <figcaption className="sr-only">
        {visible.map((s) => `${s.label} ${fmtPct(s[field])}`).join('; ')}
      </figcaption>
    </figure>
  );
}

export function PortfolioExplorer({
  calc,
  tolerances,
}: {
  calc: PortfolioCalc;
  tolerances: Tolerances;
}) {
  const [level, setLevel] = useState<GoalLevel>('grupo');
  const [mode, setMode] = useState<Mode>('comparar');
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const slices: Slice[] = useMemo(() => {
    const rows = goalRows(level, calc, tolerances);
    const sorted =
      level === 'setor' || level === 'ativo'
        ? [...rows].sort((a, b) => Math.max(b.currentPct, b.goalPct) - Math.max(a.currentPct, a.goalPct))
        : rows;
    return sorted.map((r, i) => ({
      key: r.key,
      label: level === 'moeda' ? (r.key === 'USD' ? 'USD — dolarização' : 'BRL — em reais') : r.label,
      detail: r.detail,
      current: r.currentPct,
      goal: r.goalPct,
      count: r.count,
      color: colorOf(r.key, i),
    }));
  }, [level, calc, tolerances]);

  const active = slices.find((s) => s.key === activeKey) ?? null;
  const diff = active ? active.goal - active.current : 0;

  const pill = (selected: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${
      selected
        ? 'bg-emerald-600 text-white shadow-sm'
        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
    }`;

  return (
    <div>
      {/* Recorte */}
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Recorte do gráfico">
        {CUTS.map((c) => (
          <button
            key={c.level}
            type="button"
            role="tab"
            aria-selected={level === c.level}
            className={pill(level === c.level)}
            onClick={() => {
              setLevel(c.level);
              setActiveKey(null);
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      {/* Atual × ideal */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Carteira atual ou ideal">
        {(
          [
            ['atual', 'Carteira atual'],
            ['ideal', 'Carteira ideal (metas)'],
            ['comparar', 'Comparar lado a lado'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            className={pill(mode === m)}
            onClick={() => setMode(m)}
          >
            {label}
          </button>
        ))}
        <span className="ml-1 hidden text-xs text-slate-400 sm:inline">
          Passe o mouse, toque ou use Tab + Enter numa fatia ou na legenda.
        </span>
      </div>

      {/* Detalhe da fatia ativa */}
      <div
        aria-live="polite"
        className="mt-3 flex min-h-[52px] flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl bg-gradient-to-r from-emerald-50 to-sky-50 px-4 py-2.5 text-sm dark:from-emerald-500/10 dark:to-sky-500/10"
      >
        {active ? (
          <>
            <span className="flex min-w-0 items-center gap-2 font-bold">
              <span className="h-3 w-3 shrink-0 rounded" style={{ backgroundColor: active.color }} />
              <span className="truncate">{active.label}</span>
              {active.detail && (
                <span className="truncate text-xs font-normal text-slate-500 dark:text-slate-400">
                  {active.detail}
                </span>
              )}
            </span>
            <span className="tnum">Atual <strong>{fmtPct(active.current)}</strong></span>
            <span className="tnum">Meta <strong>{fmtPct(active.goal)}</strong></span>
            <span className={`tnum font-semibold ${Math.abs(diff) < 0.05 ? 'text-emerald-600 dark:text-emerald-400' : diff > 0 ? 'text-sky-700 dark:text-sky-300' : 'text-amber-600 dark:text-amber-400'}`}>
              {Math.abs(diff) < 0.05
                ? 'no alvo'
                : diff > 0
                  ? `faltam ${fmtPct(diff)}`
                  : `sobram ${fmtPct(-diff)}`}
            </span>
            {active.count > 1 && (
              <span className="text-xs text-slate-500 dark:text-slate-400">{active.count} ativos</span>
            )}
          </>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">
            {level === 'classificacao'
              ? 'RF × RV pelo comportamento de cada ativo (ex.: SGOV conta como Renda Fixa). Toque numa fatia para detalhar.'
              : 'Toque numa fatia ou item da legenda para ver atual, meta e desvio.'}
          </span>
        )}
      </div>

      <div className="mt-2 grid items-start gap-4 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-wrap items-start justify-center gap-1 sm:gap-4">
          {(mode === 'atual' || mode === 'comparar') && (
            <DonutChart
              slices={slices}
              field="current"
              title="Atual"
              activeKey={activeKey}
              onActive={setActiveKey}
              size={mode === 'comparar' ? 240 : 280}
            />
          )}
          {(mode === 'ideal' || mode === 'comparar') && (
            <DonutChart
              slices={slices}
              field="goal"
              title="Ideal"
              activeKey={activeKey}
              onActive={setActiveKey}
              size={mode === 'comparar' ? 240 : 280}
            />
          )}
        </div>

        {/* Legenda clicável — todos os itens do recorte, inclusive 0% */}
        <ul
          className="max-h-[440px] min-w-0 space-y-1 overflow-y-auto pr-1 text-sm"
          aria-label="Legenda do gráfico"
        >
          {slices.map((s) => {
            const d = s.goal - s.current;
            const isActive = activeKey === s.key;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onMouseEnter={() => setActiveKey(s.key)}
                  onClick={() => setActiveKey(isActive ? null : s.key)}
                  onFocus={() => setActiveKey(s.key)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                    isActive
                      ? 'bg-emerald-50 ring-1 ring-emerald-300 dark:bg-emerald-500/10 dark:ring-emerald-500/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} />
                  <span className="min-w-0 flex-1 truncate font-medium" title={s.label}>
                    {s.label}
                    {s.detail && level === 'ativo' && (
                      <span className="block truncate text-[11px] font-normal text-slate-400">{s.detail}</span>
                    )}
                  </span>
                  <span className="tnum shrink-0 text-right">
                    <span className="font-bold">{fmtPct(s.current, 1)}</span>
                    <span className="text-slate-400"> → meta {fmtPct(s.goal, 1)}</span>
                    <span
                      className={`block text-[11px] font-semibold ${
                        Math.abs(d) < 0.05
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : d > 0
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {Math.abs(d) < 0.05 ? 'no alvo' : d > 0 ? `faltam ${fmtPct(d, 1)}` : `sobram ${fmtPct(-d, 1)}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {slices.length === 0 && <li className="text-slate-500">Sem dados ainda.</li>}
        </ul>
      </div>
    </div>
  );
}
