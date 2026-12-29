// Ajustes e dados: tolerâncias, tema, setores, import/export com validação
// rigorosa, backup automático, exemplo e apagar tudo.
import { useRef, useState } from 'react';
import { Download, FileUp, History as HistoryIcon, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { SectionProps } from './props';
import { Card, ConfirmModal, Modal, NumberField } from './ui';
import { AppState, DEFAULT_SECTORS, Theme } from '../types';
import { parseAndValidate } from '../lib/validation';
import { emptyState, exampleState, exportJSON, hasBackup, loadBackup, saveBackup } from '../lib/storage';
import { fmtPct } from '../lib/format';

export function Settings({ state, update, notify }: SectionProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<AppState | null>(null);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmExample, setConfirmExample] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [backupAvailable, setBackupAvailable] = useState(hasBackup());

  const download = () => {
    const blob = new Blob([exportJSON(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `prumo-backup-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup exportado em JSON.');
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    const result = parseAndValidate(text);
    if (!result.ok || !result.state) {
      // Arquivo inválido: nada é substituído, só mostramos os erros.
      setImportErrors(result.errors);
      return;
    }
    setPendingImport(result.state);
  };

  const applyImport = () => {
    if (!pendingImport) return;
    saveBackup(state);
    setBackupAvailable(true);
    update({ ...pendingImport, theme: state.theme });
    setPendingImport(null);
    notify('Dados importados. A cópia anterior ficou guardada como backup automático.');
  };

  const toleranceField = (
    key: keyof AppState['tolerances'],
    label: string,
    hint: string,
  ) => (
    <NumberField
      label={label}
      value={state.tolerances[key]}
      min={1}
      max={10}
      hint={hint}
      suffix="×"
      onCommit={(v) => {
        if (v != null) update((prev) => ({ ...prev, tolerances: { ...prev.tolerances, [key]: v } }));
      }}
    />
  );

  return (
    <div className="space-y-4">
      <Card
        title="Tolerâncias de alerta"
        subtitle="Checagem = % atual ÷ % ideal. Acima da tolerância: sobrealocado. Abaixo de 1 ÷ tolerância: subalocado. Ideal 0 com posição: fora do plano."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {toleranceField('classification', 'Classificação (RF/RV)', 'Padrão da planilha: 1,1')}
          {toleranceField('group', 'Grupo', 'Padrão da planilha: 1,2')}
          {toleranceField('sector', 'Setor', 'Padrão da planilha: 1,3')}
          {toleranceField('asset', 'Ativo', 'Padrão da planilha: 1,5')}
          {toleranceField('currency', 'Moeda (BRL/USD)', 'Novo na v2: 1,2')}
        </div>
        <button
          type="button"
          onClick={() =>
            update({ tolerances: { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 } })
          }
          className="mt-3 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
        >
          Restaurar padrões (1,1 · 1,2 · 1,3 · 1,5 · moeda 1,2)
        </button>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Tema">
          <div className="flex rounded-lg border border-slate-300 p-1 dark:border-slate-700" role="group" aria-label="Tema">
            {(
              [
                ['claro', 'Claro'],
                ['escuro', 'Escuro'],
                ['sistema', 'Sistema'],
              ] as [Theme, string][]
            ).map(([theme, label]) => (
              <button
                key={theme}
                type="button"
                onClick={() => update({ theme })}
                className={`flex-1 rounded-md px-2 py-1.5 text-sm font-semibold transition ${
                  state.theme === theme
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Setores personalizados" subtitle="Além dos 18 setores da planilha.">
          {state.customSectors.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nenhum setor personalizado. Crie um ao cadastrar ou editar um ativo.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {state.customSectors.map((sector) => {
                const inUse = state.assets.some((a) => a.sector === sector);
                return (
                  <li
                    key={sector}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm font-medium dark:bg-slate-800"
                  >
                    {sector}
                    <button
                      type="button"
                      disabled={inUse}
                      title={inUse ? 'Setor em uso por algum ativo' : `Remover setor ${sector}`}
                      aria-label={`Remover setor ${sector}`}
                      onClick={() =>
                        update((prev) => ({
                          ...prev,
                          customSectors: prev.customSectors.filter((s) => s !== sector),
                        }))
                      }
                      className="rounded-full p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-rose-500/15"
                    >
                      <X size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-400">
            Setores da planilha: {DEFAULT_SECTORS.join(', ')}.
          </p>
        </Card>
      </div>

      <Card
        title="Dados: backup, importação e exemplo"
        subtitle="Tudo fica só neste navegador (localStorage). Exporte o JSON para guardar ou levar para outro aparelho."
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Download size={16} aria-hidden /> Exportar backup (JSON)
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <FileUp size={16} aria-hidden /> Importar JSON…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Arquivo JSON para importar"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => setConfirmExample(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Sparkles size={16} aria-hidden /> Carregar exemplo da planilha
          </button>
          {backupAvailable && (
            <button
              type="button"
              onClick={() => setConfirmRestore(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <HistoryIcon size={16} aria-hidden /> Restaurar backup automático
            </button>
          )}
        </div>
        <p className="mt-3 flex gap-2 text-sm text-slate-500 dark:text-slate-400">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
          A importação valida o arquivo inteiro antes de tocar nos seus dados: grupo ou moeda
          desconhecidos, percentuais fora de 0–100, ids duplicados ou versão incompatível fazem o
          arquivo ser recusado, sem substituir nada. Antes de importar, carregar o exemplo ou apagar
          tudo, uma cópia automática do estado atual é guardada.
        </p>
      </Card>

      <Card title="Zona de perigo">
        <button
          type="button"
          onClick={() => setConfirmWipe(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
        >
          <Trash2 size={16} aria-hidden /> Apagar tudo
        </button>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Remove ativos, planos personalizados, histórico e ajustes deste navegador. Uma cópia
          automática é guardada antes, restaurável aqui em Ajustes.
        </p>
      </Card>

      {importErrors && (
        <Modal title="Arquivo recusado — nada foi alterado" onClose={() => setImportErrors(null)}>
          <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">
            O arquivo não passou na validação e os seus dados atuais foram mantidos:
          </p>
          <ul className="max-h-64 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-rose-700 dark:text-rose-300">
            {importErrors.slice(0, 30).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setImportErrors(null)}
            className="mt-5 w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Entendido
          </button>
        </Modal>
      )}

      {pendingImport && (
        <ConfirmModal
          title="Importar estes dados?"
          message={
            <>
              O arquivo é válido e contém <strong>{pendingImport.assets.length} ativos</strong>,{' '}
              <strong>{pendingImport.plans.length} planos</strong> e{' '}
              <strong>{pendingImport.snapshots.length} snapshots</strong> (% ideal soma{' '}
              {fmtPct(pendingImport.assets.reduce((s, a) => s + a.idealPct, 0))}). Isso substitui os
              dados atuais; uma cópia automática deles é guardada antes.
            </>
          }
          confirmLabel="Importar e substituir"
          onConfirm={applyImport}
          onClose={() => setPendingImport(null)}
        />
      )}

      {confirmExample && (
        <ConfirmModal
          title="Carregar dados de exemplo?"
          message="Substitui os ativos atuais pela estrutura da planilha (36 ativos, sem valores pessoais). Uma cópia automática do estado atual é guardada antes."
          confirmLabel="Carregar exemplo"
          onConfirm={() => {
            saveBackup(state);
            setBackupAvailable(true);
            update({ ...exampleState(), theme: state.theme });
            setConfirmExample(false);
            notify('Exemplo carregado.');
          }}
          onClose={() => setConfirmExample(false)}
        />
      )}

      {confirmRestore && (
        <ConfirmModal
          title="Restaurar backup automático?"
          message="Volta para a cópia guardada antes da última importação, exemplo ou exclusão. O estado atual vira o novo backup automático."
          confirmLabel="Restaurar backup"
          onConfirm={() => {
            const backup = loadBackup();
            if (backup) {
              saveBackup(state);
              update({ ...backup, theme: state.theme });
              notify('Backup automático restaurado.');
            } else {
              notify('Nenhum backup automático encontrado.');
            }
            setConfirmRestore(false);
          }}
          onClose={() => setConfirmRestore(false)}
        />
      )}

      {confirmWipe && (
        <ConfirmModal
          title="Apagar tudo mesmo?"
          message="Ativos, planos, histórico e ajustes saem deste navegador e o app volta ao estado inicial (só o plano Padrão de exemplo). Uma cópia automática é guardada antes e pode ser restaurada aqui."
          confirmLabel="Apagar tudo"
          danger
          onConfirm={() => {
            saveBackup(state);
            setBackupAvailable(true);
            update({ ...emptyState(), theme: state.theme });
            setConfirmWipe(false);
            notify('Tudo apagado. O backup automático continua disponível em Ajustes.');
          }}
          onClose={() => setConfirmWipe(false)}
        />
      )}
    </div>
  );
}
