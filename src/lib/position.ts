// Colar posição da corretora: lê texto/CSV colado pelo usuário,
// reconhece "ativo + valor" nos formatos brasileiros, casa com os
// ativos cadastrados (nome/ticker, tolerante a caixa e acentos) e
// CONVERTE os valores colados em % atual (v2.4 — não se guarda valor
// em moeda por ativo; o valor colado só serve para achar a proporção).
//
// Tudo acontece no navegador: nenhuma rede, nenhum envio — o texto colado
// nem sai desta função. Nada é aplicado aqui: o resultado é uma prévia
// (valor antigo → novo + linhas não reconhecidas) para a tela confirmar.

import { Asset } from '../types';
import { roundCents, roundPct } from './operations';

export interface PositionMatch {
  asset: Asset;
  /** % atual cadastrado antes de colar. */
  oldPct: number;
  /** Valor colado (somado, se o ativo apareceu em mais de uma linha). */
  pastedValue: number;
  /**
   * % atual novo = valor colado ÷ denominador (soma colada, se a
   * posição colada cobre todos os ativos; ou o valor total agora
   * opcional, se é parcial). null = sem denominador honesto: colagem
   * parcial sem total informado — a tela pede o total ou a posição
   * completa em vez de inventar proporção.
   */
  newPct: number | null;
  /** Quantas linhas coladas foram somadas neste ativo. */
  lines: number;
}

export interface PositionUnmatched {
  line: string;
  reason: string;
}

export interface ParsedPosition {
  matches: PositionMatch[];
  unmatched: PositionUnmatched[];
  /** Soma dos valores colados que casaram. */
  pastedSum: number;
  /** A colagem cobre todos os ativos cadastrados? */
  complete: boolean;
  /** Denominador da conversão para % (null = falta total/posição completa). */
  denominator: number | null;
}

/** Minúsculas, sem acentos e só com letras/números/espaço (p/ comparar). */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

// Token de dinheiro solto na linha (não colado em letra: o "3" de BBAS3
// não é valor). Aceita R$, sinal, milhar com ponto e decimal com vírgula.
const MONEY_TOKEN =
  /(?<![A-Za-zÀ-ÿ0-9])(?:R\$\s*)?-?\d{1,3}(?:\.\d{3})+(?:,\d+)?(?![A-Za-zÀ-ÿ0-9])|(?<![A-Za-zÀ-ÿ0-9])(?:R\$\s*)?-?\d+,\d+(?![A-Za-zÀ-ÿ0-9])|(?<![A-Za-zÀ-ÿ0-9])(?:R\$\s*)?-?\d+\.\d+(?![A-Za-zÀ-ÿ0-9])|(?<![A-Za-zÀ-ÿ0-9])(?:R\$\s*)?-?\d+(?![A-Za-zÀ-ÿ0-9])/g;

/** Converte um token brasileiro ("R$ 1.234,56", "1.234", "1234.56"). */
export function parseMoneyToken(token: string): number {
  const s = token.replace(/R\$/g, '').replace(/\s/g, '');
  if (s.includes(',')) {
    // Vírgula decimal: pontos são separadores de milhar.
    return Number(s.replace(/\./g, '').replace(',', '.'));
  }
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    // Só pontos em grupos de 3: separador de milhar (1.234 = mil duzentos…).
    return Number(s.replace(/\./g, ''));
  }
  return Number(s); // ponto decimal ou inteiro puro
}

interface LineParse {
  candidate: string;
  value: number;
}

/**
 * Extrai nome candidato + valor de uma linha. O valor é o ÚLTIMO token de
 * dinheiro (em "BBAS3 100 25,50 2.550,00" o total é o último; quantidade
 * e preço unitário ficam no caminho e são ignorados no casamento).
 * Percentuais e datas são removidos antes, para não virarem "valor".
 */
function parseLine(rawLine: string): LineParse | null {
  const line = rawLine
    .replace(/-?\d+(?:[.,]\d+)?\s*%/g, ' ') // coluna de % não é valor
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' '); // data não é valor
  const tokens = [...line.matchAll(MONEY_TOKEN)];
  if (tokens.length === 0) return null;
  const last = tokens[tokens.length - 1];
  const value = parseMoneyToken(last[0]);
  if (!Number.isFinite(value)) return null;
  // Nome candidato: tudo antes do valor. Com separadores de CSV (; tab |),
  // vale o primeiro campo com letras (os demais são quantidade/preço).
  const before = line.slice(0, last.index);
  const fields = before.split(/[;\t|]/);
  const candidate =
    fields.find((f) => /[A-Za-zÀ-ÿ]/.test(f))?.trim() ?? before.trim();
  return { candidate: candidate.replace(/[-–—:,]+$/g, '').trim(), value };
}

/**
 * Casa o nome candidato com um ativo, do casamento mais forte ao mais
 * fraco. Retorna o ativo, ou o motivo de não casar (não encontrado /
 * ambíguo) para a prévia mostrar — nunca chuta entre dois ativos.
 */
function matchAsset(
  candidate: string,
  assets: Asset[],
): { asset: Asset } | { reason: string } {
  const cand = normalizeText(candidate);
  if (!cand) return { reason: 'linha sem nome de ativo' };
  const candTokens = new Set(cand.split(' '));

  const levelOf = (asset: Asset): number => {
    const name = normalizeText(asset.name);
    const ticker = normalizeText(asset.ticker);
    if (cand === name || (ticker && cand === ticker)) return 1;
    if (ticker) {
      const tickerTokens = ticker.split(' ');
      const base = tickerTokens[0];
      // Ticker inteiro como palavra(s) na linha, ou a base dele (BTC em
      // BTC/BRL). Token exato: BND não casa com a linha do BNDW.
      if (tickerTokens.every((t) => candTokens.has(t)) || candTokens.has(base)) return 2;
    }
    if (name && (` ${cand} `.includes(` ${name} `) || (cand.length >= 4 && name.includes(cand))))
      return 3;
    const nameTokens = name.split(' ').filter((t) => t.length > 1);
    if (nameTokens.length > 0 && nameTokens.every((t) => candTokens.has(t))) return 4;
    return 0;
  };

  let best = 0;
  let winners: Asset[] = [];
  for (const asset of assets) {
    const level = levelOf(asset);
    if (level === 0) continue;
    if (best === 0 || level < best) {
      best = level;
      winners = [asset];
    } else if (level === best) {
      winners.push(asset);
    }
  }
  if (winners.length === 1) return { asset: winners[0] };
  if (winners.length > 1) {
    return {
      reason: `ambíguo — pode ser ${winners.map((a) => a.name).join(' ou ')}; use o nome completo ou o ticker`,
    };
  }
  return { reason: 'ativo não cadastrado (confira o nome/ticker ou cadastre antes)' };
}

const HEADER_WORDS = ['ativo', 'produto', 'nome', 'papel', 'valor', 'saldo', 'posicao', 'quantidade'];

/**
 * Lê o texto colado inteiro e devolve a prévia: casamentos (% atual →
 * % novo convertido do valor colado; linhas repetidas do mesmo ativo
 * são somadas, como lotes da corretora) e linhas não reconhecidas com
 * o motivo. Cabeçalho de CSV e linhas vazias são ignorados; linha de
 * total não é aplicada. `viewTotal` é o valor total agora opcional,
 * usado como denominador só quando a colagem é parcial.
 */
export function parsePastedPosition(
  text: string,
  assets: Asset[],
  viewTotal: number | null = null,
): ParsedPosition {
  const byId = new Map<string, PositionMatch>();
  const unmatched: PositionUnmatched[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const norm = normalizeText(line);
    if (norm === 'total' || norm.startsWith('total ')) {
      unmatched.push({ line, reason: 'linha de total — ignorada' });
      continue;
    }
    const parsed = parseLine(line);
    if (!parsed) {
      // Cabeçalho de CSV ("Ativo;Quantidade;Valor"): ignora em silêncio.
      // Exige 2+ palavras de cabeçalho para não engolir linha de verdade.
      const headerHits = HEADER_WORDS.filter((w) => norm.split(' ').includes(w)).length;
      if (headerHits >= 2) continue;
      unmatched.push({ line, reason: 'sem valor reconhecido na linha' });
      continue;
    }
    if (parsed.value < 0) {
      unmatched.push({ line, reason: 'valor negativo — confira a linha' });
      continue;
    }
    const matched = matchAsset(parsed.candidate, assets);
    if ('reason' in matched) {
      unmatched.push({ line, reason: matched.reason });
      continue;
    }
    const existing = byId.get(matched.asset.id);
    if (existing) {
      existing.pastedValue = roundCents(existing.pastedValue + parsed.value);
      existing.lines += 1;
    } else {
      byId.set(matched.asset.id, {
        asset: matched.asset,
        oldPct: matched.asset.currentPct ?? 0,
        pastedValue: roundCents(parsed.value),
        newPct: null,
        lines: 1,
      });
    }
  }

  const matches = [...byId.values()].sort((a, b) => b.pastedValue - a.pastedValue);
  const pastedSum = roundCents(matches.reduce((s, m) => s + m.pastedValue, 0));
  const complete = assets.length > 0 && matches.length === assets.length;
  const denominator = complete
    ? pastedSum > 0
      ? pastedSum
      : null
    : viewTotal != null && viewTotal > 0
      ? viewTotal
      : null;
  if (denominator != null) {
    for (const m of matches) m.newPct = roundPct((m.pastedValue / denominator) * 100);
  }
  return { matches, unmatched, pastedSum, complete, denominator };
}

/**
 * Aplica a prévia confirmada: o % atual dos ativos casados vira o %
 * convertido. Ativo não colado fica como está; match sem % novo
 * (colagem parcial sem total) não é aplicado.
 */
export function applyPastedPosition(assets: Asset[], matches: PositionMatch[]): Asset[] {
  const byId = new Map(
    matches.filter((m) => m.newPct != null).map((m) => [m.asset.id, m.newPct!]),
  );
  return assets.map((asset) =>
    byId.has(asset.id) ? { ...asset, currentPct: byId.get(asset.id)! } : asset,
  );
}
