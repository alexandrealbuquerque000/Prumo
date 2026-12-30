// Colar posição da corretora: cola o texto/CSV da posição, confere a
// prévia (% atual → % novo convertido dos valores colados, linhas não
// reconhecidas) e só aplica após confirmar. Tudo no navegador — o
// texto colado não é enviado a lugar nenhum (ver lib/position.ts).
// Aplicar oferece DESFAZER, sem histórico.
import { useState } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { SectionProps } from './props';
import { Modal, inputClasses } from './ui';
import { applyPastedPosition, parsePastedPosition, ParsedPosition } from '../lib/position';
import { fmtBRL, fmtPct } from '../lib/format';

export function PastePositionButton({ state, update, notify, offerUndo, viewTotal }: SectionProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<ParsedPosition | null>(null);

  const close = () => {
    setOpen(false);
    setText('');
    setPreview(null);
  };

  const apply = () => {
    if (!preview || preview.matches.length === 0) return;
    offerUndo(
      `Posição colada aplicada a ${preview.matches.length} ${preview.matches.length === 1 ? 'ativo' : 'ativos'}.`,
      { assets: state.assets, aporte: state.aporte },
    );
    update({ assets: applyPastedPosition(state.assets, preview.matches) });
    notify('% atuais atualizados a partir da posição colada. Se foi engano, use Desfazer.');
    close();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
      >
        <ClipboardPaste size={16} aria-hidden /> Colar posição
      </button>

      {open && (
        <Modal title="Colar posição da corretora" onClose={close} wide>
          {preview === null ? (
            <>
              <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
                Cole as linhas da posição (texto ou CSV): uma por ativo, com nome ou ticker e o
                valor — ex.: <code className="tnum">BBAS3; R$ 2.550,00</code> ou{' '}
                <code className="tnum">Tesouro IPCA+ 2029 45.000,00</code>. O Prumo casa com os
                ativos cadastrados, converte os valores em % atual e mostra a prévia antes de
                aplicar — nenhum valor em moeda por ativo fica guardado. Nada sai do navegador.
              </p>
              {state.assets.length === 0 && (
                <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  Nenhum ativo cadastrado ainda: cadastre os ativos primeiro, para o Prumo saber
                  com o que casar cada linha.
                </p>
              )}
              <textarea
                className={`${inputClasses} tnum min-h-44 font-mono text-[13px] leading-relaxed`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={'BBAS3; 2.550,00\nTesouro IPCA+ 2029\tR$ 45.000,00\nCDB Banco Inter 25.000,00'}
                aria-label="Texto da posição da corretora"
                autoFocus
              />
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={close}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={text.trim() === '' || state.assets.length === 0}
                  onClick={() => setPreview(parsePastedPosition(text, state.assets, viewTotal))}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Conferir prévia
                </button>
              </div>
            </>
          ) : (
            <>
              {preview.matches.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Nenhuma linha casou com os ativos cadastrados. Veja os motivos abaixo, ajuste o
                  texto (nome completo ou ticker) e tente de novo.
                </p>
              ) : (
                <div className="max-h-[45vh] overflow-y-auto">
                  <table className="tnum w-full whitespace-nowrap text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2 pr-3 font-semibold">Ativo</th>
                        <th className="hidden py-2 pr-3 text-right font-semibold sm:table-cell">Valor colado</th>
                        <th className="py-2 pr-3 text-right font-semibold">% atual</th>
                        <th className="py-2 text-right font-semibold">% novo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.matches.map((m) => {
                        return (
                          <tr key={m.asset.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                            <td className="py-2 pr-3 font-medium">
                              {m.asset.name}
                              {m.asset.ticker && <span className="text-slate-400"> · {m.asset.ticker}</span>}
                              {m.lines > 1 && (
                                <div className="text-xs font-normal text-slate-400">
                                  {m.lines} linhas somadas
                                </div>
                              )}
                            </td>
                            <td className="hidden py-2 pr-3 text-right text-slate-500 dark:text-slate-400 sm:table-cell">
                              {fmtBRL(m.pastedValue)}
                            </td>
                            <td className="py-2 pr-3 text-right text-slate-500 dark:text-slate-400">
                              {fmtPct(m.oldPct)}
                            </td>
                            <td className="py-2 text-right font-bold">
                              {m.newPct != null ? fmtPct(m.newPct) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.unmatched.length > 0 && (
                <div className="mt-4 rounded-xl bg-amber-50 p-3 dark:bg-amber-500/10">
                  <h3 className="text-sm font-bold text-amber-900 dark:text-amber-100">
                    Não reconhecidas ({preview.unmatched.length}) — não serão aplicadas
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-sm text-amber-800 dark:text-amber-200">
                    {preview.unmatched.map((u, i) => (
                      <li key={i} className="break-words">
                        <code className="tnum text-[13px]">{u.line}</code>
                        <span className="text-amber-600 dark:text-amber-300"> — {u.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.matches.length > 0 && preview.denominator == null && (
                <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  A posição colada é parcial (não cobre todos os ativos) e não há valor total
                  agora informado: sem um denominador, não dá para converter em % sem inventar
                  proporção. Feche, informe o valor total agora (opcional) na tela de Ativos e
                  cole de novo — ou cole a posição completa.
                </p>
              )}
              {preview.matches.length > 0 && preview.denominator != null && (
                <p className="tnum mt-3 text-xs text-slate-500 dark:text-slate-400">
                  {preview.complete
                    ? `Posição completa: % novo = valor colado ÷ soma colada (${fmtBRL(preview.pastedSum)}).`
                    : `Posição parcial: % novo = valor colado ÷ valor total agora (${fmtBRL(preview.denominator)}). Quem não foi colado mantém o % atual — confira se a soma fecha 100%.`}{' '}
                  Só os ativos da tabela mudam. Dá para desfazer logo depois de aplicar.
                </p>
              )}
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Voltar e ajustar
                </button>
                <button
                  type="button"
                  disabled={preview.matches.length === 0 || preview.denominator == null}
                  onClick={apply}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Aplicar % em {preview.matches.length}{' '}
                  {preview.matches.length === 1 ? 'ativo' : 'ativos'}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
