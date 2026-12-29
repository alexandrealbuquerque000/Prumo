// Rebalanceia — rebalanceamento de investimentos 100% local.
//
// Sem login, sem servidor, sem chamadas de rede: o estado inteiro vive no
// localStorage do navegador e o site funciona offline (PWA).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  LayoutDashboard,
  ListOrdered,
  Scale,
  Settings as SettingsIcon,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { AppState } from './types';
import { calcPortfolio, patrimonyOf } from './lib/domain';
import { loadState, saveState } from './lib/storage';
import { SectionProps, TabId } from './components/props';
import { Dashboard } from './components/Dashboard';
import { Assets } from './components/Assets';
import { Rebalance } from './components/Rebalance';
import { Plans } from './components/Plans';
import { Simulator } from './components/Simulator';
import { History } from './components/History';
import { Settings } from './components/Settings';

const TABS: { id: TabId; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'painel', label: 'Painel', Icon: LayoutDashboard },
  { id: 'ativos', label: 'Ativos', Icon: ListOrdered },
  { id: 'rebalancear', label: 'Rebalancear', Icon: Scale },
  { id: 'planos', label: 'Planos', Icon: Target },
  { id: 'simulador', label: 'Simulador', Icon: TrendingUp },
  { id: 'historico', label: 'Histórico', Icon: Camera },
  { id: 'ajustes', label: 'Ajustes', Icon: SettingsIcon },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [tab, setTabState] = useState<TabId>(() => {
    const hash = window.location.hash.replace('#', '') as TabId;
    return TABS.some((t) => t.id === hash) ? hash : 'painel';
  });
  const setTab = useCallback((next: TabId) => {
    setTabState(next);
    window.history.replaceState(null, '', `#${next}`);
  }, []);
  const [toast, setToast] = useState<string | null>(null);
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

  const update = useCallback<SectionProps['update']>((patch) => {
    setState((prev) => (typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }));
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const patrimony = patrimonyOf(state.assets, state.patrimonyMode, state.manualPatrimony);
  const aporte = state.aporte ?? 0;
  const calc = useMemo(
    () => calcPortfolio(state.assets, patrimony, aporte, state.tolerances),
    [state.assets, patrimony, aporte, state.tolerances],
  );

  const sectionProps: SectionProps = {
    state,
    update,
    calc,
    patrimony,
    aporte,
    notify,
    goTo: setTab,
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-3 pb-24 sm:px-4">
      <header className="sticky top-0 z-40 -mx-3 border-b border-slate-200/70 bg-slate-100/90 px-3 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/90 sm:-mx-4 sm:px-4">
        <div className="flex items-center gap-3 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm">
            <Wallet size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold leading-tight sm:text-xl">Rebalanceia</h1>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Rebalanceamento local e privado — seus dados ficam só neste navegador
            </p>
          </div>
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
                  ? 'bg-emerald-600 text-white shadow-sm'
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
        {tab === 'ativos' && <Assets {...sectionProps} />}
        {tab === 'rebalancear' && <Rebalance {...sectionProps} />}
        {tab === 'planos' && <Plans {...sectionProps} />}
        {tab === 'simulador' && <Simulator {...sectionProps} />}
        {tab === 'historico' && <History {...sectionProps} />}
        {tab === 'ajustes' && <Settings {...sectionProps} />}
      </main>

      <footer className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500">
        Rebalanceia — ferramenta de organização, não é recomendação de investimento. Nenhum dado sai
        do seu navegador.
      </footer>

      {toast && (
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
