// Prumo — sua carteira no prumo: metas coerentes entre níveis (a meta
// do ativo é a fonte única) e aporte sem vender à toa.
// 100% local.
//
// Sem login, sem servidor, sem chamadas de rede: o estado inteiro vive no
// localStorage do navegador e o site funciona offline (PWA).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ListOrdered,
  PiggyBank,
  Settings as SettingsIcon,
  Target,
  TrendingUp,
} from 'lucide-react';
import { AppState } from './types';
import { calcPortfolio } from './lib/domain';
import { baseForCalc, momentBase } from './lib/moment';
import { loadState, saveState } from './lib/storage';
import { SectionProps, TabId } from './components/props';
import { Dashboard } from './components/Dashboard';
import { Assets } from './components/Assets';
import { Rebalance } from './components/Rebalance';
import { Goals } from './components/Goals';
import { Simulator } from './components/Simulator';
import { Settings } from './components/Settings';

// Estrutura pensada para o propósito: ver (Painel) → decidir metas
// (Metas, com os planos dentro) → aportar (Aporte) → cadastrar (Ativos)
// → projetar (Simulador) → Ajustes. (Histórico removido na v2.2; o link
// antigo #historico cai no Painel, como qualquer hash desconhecido.)
const TABS: { id: TabId; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'painel', label: 'Painel', Icon: LayoutDashboard },
  { id: 'metas', label: 'Metas', Icon: Target },
  { id: 'rebalancear', label: 'Aporte', Icon: PiggyBank },
  { id: 'ativos', label: 'Ativos', Icon: ListOrdered },
  { id: 'simulador', label: 'Simulador', Icon: TrendingUp },
  { id: 'ajustes', label: 'Ajustes', Icon: SettingsIcon },
];

/** Logo: fio de prumo sobre o alvo — alinhar a carteira às metas. */
function PrumoLogo() {
  return (
    <svg width="26" height="26" viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <line x1="24" y1="4" x2="24" y2="26" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="24" cy="6" r="3" fill="#fbbf24" />
      <path d="M24 24 L31 36 Q24 44 17 36 Z" fill="#fbbf24" />
      <circle cx="24" cy="34" r="2.4" fill="#0b2e2a" />
    </svg>
  );
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [tab, setTabState] = useState<TabId>(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'planos') return 'metas';
    return TABS.some((t) => t.id === hash) ? (hash as TabId) : 'painel';
  });
  const setTab = useCallback((next: TabId) => {
    setTabState(next);
    window.history.replaceState(null, '', `#${next}`);
  }, []);
  const [toast, setToast] = useState<string | null>(null);
  // DESFAZER da última ação que mexeu nos valores (registrar aporte, colar
  // posição): só em memória, sem histórico/snapshot salvo. Fica visível em
  // qualquer tela até ser usado ou dispensado.
  const [undo, setUndo] = useState<{
    label: string;
    assets: AppState['assets'];
    aporte: number | null;
  } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  // Persiste toda mudança no navegador.
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Tema claro/escuro/sistema.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = state.theme === 'escuro' || (state.theme === 'sistema' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [state.theme]);

  // Base do momento (v2.3): só memória da sessão, nunca salva. Ao
  // reabrir, o total de visualização volta vazio e a soma salva volta a
  // ser só referência a conferir — nada de confiar em total velho.
  const [viewTotal, setViewTotal] = useState<number | null>(null);
  const [baseConfirmed, setBaseConfirmed] = useState(false);
  const [freshnessDismissed, setFreshnessDismissed] = useState(false);

  const update = useCallback<SectionProps['update']>(
    (patch) => {
      const next = typeof patch === 'function' ? patch(state) : { ...state, ...patch };
      // Mexeu na POSIÇÃO nesta sessão (colar posição, editar valor/%,
      // registrar aporte, importar): a soma salva pode ser a base desta
      // sessão. Editar só meta/grupo/setor não confirma posição nenhuma.
      const posicaoMexida =
        next.assets.length !== state.assets.length ||
        next.assets.some((a, i) => {
          const antes = state.assets[i];
          return !antes || antes.id !== a.id || antes.valueBRL !== a.valueBRL || antes.currentPct !== a.currentPct;
        });
      if (posicaoMexida) setBaseConfirmed(true);
      setState(next);
    },
    [state],
  );

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  // Sem patrimônio oficial guardado: a base das contas em R$ é a do
  // momento (total só para visualizar ou soma salva conferida nesta
  // sessão); sem base, o cálculo em % segue exato e a tela pede o total.
  const base = momentBase(state.assets, viewTotal, baseConfirmed);
  const aporte = state.aporte ?? 0;
  const calc = useMemo(
    () => calcPortfolio(state.assets, baseForCalc(base), aporte, state.tolerances),
    [state.assets, base.total, aporte, state.tolerances],
  );

  const offerUndo = useCallback<SectionProps['offerUndo']>((label, before) => {
    setUndo({ label, assets: before.assets, aporte: before.aporte });
  }, []);

  const sectionProps: SectionProps = {
    state,
    update,
    calc,
    base,
    viewTotal,
    setViewTotal,
    confirmSavedSum: () => setBaseConfirmed(true),
    freshnessDismissed,
    dismissFreshness: () => setFreshnessDismissed(true),
    aporte,
    notify,
    goTo: setTab,
    offerUndo,
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-3 pb-24 sm:px-4">
      <header className="sticky top-0 z-40 -mx-3 border-b border-emerald-950/10 bg-[#f4f6f1]/90 px-3 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/90 sm:-mx-4 sm:px-4">
        <div className="flex items-center gap-3 py-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 shadow-md ring-1 ring-emerald-950/20">
            <PrumoLogo />
          </span>
          <div className="min-w-0">
            <h1 className="font-display truncate text-2xl font-bold leading-none tracking-tight">
              Prumo
            </h1>
            <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
              Sua carteira no prumo — metas claras, aporte certo, sem vender à toa
            </p>
          </div>
          <span className="ml-auto hidden shrink-0 rounded-full border border-emerald-800/20 bg-emerald-800/5 px-3 py-1 text-xs font-semibold text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200 sm:inline">
            100% local e offline
          </span>
        </div>
        <nav className="flex gap-1 overflow-x-auto pb-2" aria-label="Seções">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                tab === id
                  ? 'bg-emerald-800 text-white shadow-sm dark:bg-emerald-600'
                  : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-900'
              }`}
            >
              <Icon size={15} aria-hidden />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="animate-fade-in pt-4" key={tab}>
        {tab === 'painel' && <Dashboard {...sectionProps} />}
        {tab === 'metas' && <Goals {...sectionProps} />}
        {tab === 'rebalancear' && <Rebalance {...sectionProps} />}
        {tab === 'ativos' && <Assets {...sectionProps} />}
        {tab === 'simulador' && <Simulator {...sectionProps} />}
        {tab === 'ajustes' && <Settings {...sectionProps} />}
      </main>

      <footer className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500">
        Prumo — ferramenta de organização, não é recomendação de investimento. Nenhum dado sai do
        seu navegador.
      </footer>

      {undo && (
        <div
          role="status"
          className="animate-slide-up fixed bottom-5 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-medium text-white shadow-lg dark:bg-emerald-700"
        >
          <span className="min-w-0 flex-1">{undo.label}</span>
          <button
            type="button"
            onClick={() => {
              update({ assets: undo.assets, aporte: undo.aporte });
              setUndo(null);
              notify('Desfeito — carteira e aporte voltaram ao que eram.');
            }}
            className="shrink-0 rounded-lg bg-white/15 px-3 py-1.5 font-bold hover:bg-white/25"
          >
            Desfazer
          </button>
          <button
            type="button"
            aria-label="Dispensar desfazer"
            onClick={() => setUndo(null)}
            className="shrink-0 rounded-lg px-2 py-1.5 text-white/70 hover:bg-white/15 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {toast && !undo && (
        <div
          role="status"
          className="animate-slide-up fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-center text-sm font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
