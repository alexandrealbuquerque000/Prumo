// Gráficos próprios em SVG/CSS — nenhuma biblioteca de gráficos.
import { fmtPct } from '../lib/format';

export const PALETTE = [
  '#059669', // emerald
  '#0ea5e9', // sky
  '#f59e0b', // amber
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f97316', // orange
  '#64748b', // slate
  '#84cc16', // lime
  '#06b6d4', // cyan
  '#eab308', // yellow
  '#a855f7', // purple
];

export interface Slice {
  label: string;
  value: number;
  color?: string;
}

/** Donut do % atual (ou de qualquer distribuição) com legenda. */
export function Donut({
  slices,
  centerLabel,
  centerValue,
  size = 190,
}: {
  slices: Slice[];
  centerLabel: string;
  centerValue: string;
  size?: number;
}) {
  const visible = slices.filter((s) => s.value > 0.005);
  const total = visible.reduce((s, x) => s + x.value, 0);
  const r = 70;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
      <svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        role="img"
        aria-label={`${centerLabel}: ${centerValue}`}
        className="shrink-0 -rotate-90"
      >
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="30" className="stroke-slate-200 dark:stroke-slate-800" />
        {total > 0 &&
          visible.map((s, i) => {
            const frac = s.value / total;
            const dash = frac * circumference;
            const el = (
              <circle
                key={s.label}
                cx="100"
                cy="100"
                r={r}
                fill="none"
                stroke={s.color ?? PALETTE[i % PALETTE.length]}
                strokeWidth="30"
                strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circumference - dash + 1.5}`}
                strokeDashoffset={-offset}
              >
                <title>{`${s.label}: ${fmtPct(s.value)}`}</title>
              </circle>
            );
            offset += dash;
            return el;
          })}
        <text
          x="100"
          y="94"
          textAnchor="middle"
          className="rotate-90 fill-slate-500 text-[11px] font-medium dark:fill-slate-400"
          style={{ transformOrigin: '100px 100px' }}
        >
          {centerLabel}
        </text>
        <text
          x="100"
          y="118"
          textAnchor="middle"
          className={`rotate-90 fill-slate-800 font-bold dark:fill-slate-100 ${centerValue.length > 12 ? "text-[13px]" : "text-[17px]"}`}
          style={{ transformOrigin: '100px 100px' }}
        >
          {centerValue}
        </text>
      </svg>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {visible.length === 0 && <li className="text-slate-500">Sem dados ainda.</li>}
        {visible.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-sm"
              style={{ backgroundColor: s.color ?? PALETTE[i % PALETTE.length] }}
            />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="tnum font-semibold">{fmtPct(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface BarRow {
  label: string;
  current: number;
  ideal: number;
}

/** Barras agrupadas % atual × % ideal (como o gráfico da aba Geral). */
export function CurrentVsIdealBars({ rows }: { rows: BarRow[] }) {
  const max = Math.max(10, ...rows.flatMap((r) => [r.current, r.ideal]));
  return (
    <div className="space-y-3">
      <div className="flex gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Atual
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-300 dark:bg-slate-600" /> Ideal
        </span>
      </div>
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr]">
          <span className="truncate text-sm font-medium" title={row.label}>
            {row.label}
          </span>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="h-3.5 flex-1 overflow-hidden rounded bg-slate-200/70 dark:bg-slate-800">
                <div
                  className="h-full rounded bg-emerald-500 transition-all duration-500"
                  style={{ width: `${(row.current / max) * 100}%` }}
                />
              </div>
              <span className="tnum w-16 text-right text-xs font-semibold">{fmtPct(row.current)}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3.5 flex-1 overflow-hidden rounded bg-slate-200/70 dark:bg-slate-800">
                <div
                  className="h-full rounded bg-slate-400 transition-all duration-500 dark:bg-slate-500"
                  style={{ width: `${(row.ideal / max) * 100}%` }}
                />
              </div>
              <span className="tnum w-16 text-right text-xs text-slate-500 dark:text-slate-400">
                {fmtPct(row.ideal)}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Linha de evolução do total simulado (hipótese, não acompanhamento). */
export function LineChart({
  points,
  formatY,
  height = 180,
}: {
  points: { x: number; y: number; label: string }[];
  formatY: (v: number) => string;
  height?: number;
}) {
  if (points.length < 2) {
    return <p className="text-sm text-slate-500">Dados insuficientes para o gráfico.</p>;
  }
  const w = 640;
  const h = height;
  const pad = { l: 8, r: 8, t: 14, b: 22 };
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const spanY = maxY - minY || 1;
  const spanX = maxX - minX || 1;
  const sx = (x: number) => pad.l + ((x - minX) / spanX) * (w - pad.l - pad.r);
  const sy = (y: number) => h - pad.b - ((y - minY) / spanY) * (h - pad.t - pad.b);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L${sx(maxX).toFixed(1)},${h - pad.b} L${sx(minX).toFixed(1)},${h - pad.b} Z`;
  const last = points[points.length - 1];
  const first = points[0];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Gráfico de evolução">
      <path d={area} className="fill-emerald-500/15" />
      <path d={path} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={sx(last.x)} cy={sy(last.y)} r="4" fill="#059669" />
      <text x={pad.l} y={12} className="fill-slate-500 text-[11px] dark:fill-slate-400">
        {formatY(maxY)}
      </text>
      <text x={pad.l} y={h - 6} className="fill-slate-500 text-[11px] dark:fill-slate-400">
        {first.label}
      </text>
      <text x={w - pad.r} y={h - 6} textAnchor="end" className="fill-slate-500 text-[11px] dark:fill-slate-400">
        {last.label}
      </text>
    </svg>
  );
}
