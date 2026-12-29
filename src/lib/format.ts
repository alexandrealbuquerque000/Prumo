// Formatação pt-BR e leitura de números digitados (aceita vírgula decimal).

const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function fmtBRL(v: number): string {
  return brl.format(v);
}

/** R$ com sinal explícito para compras/vendas (+ comprar, − vender). */
export function fmtBRLSigned(v: number): string {
  if (Math.abs(v) < 0.005) return brl.format(0);
  return (v > 0 ? '+ ' : '− ') + brl.format(Math.abs(v));
}

export function fmtPct(v: number, digits = 2): string {
  return `${v.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function fmtPp(v: number): string {
  const sign = v > 0.0005 ? '+' : v < -0.0005 ? '−' : '';
  return `${sign}${Math.abs(v).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} p.p.`;
}

/** Checagem atual/ideal como razão (1,00 = no alvo) e como %. */
export function fmtCheck(ratio: number): string {
  if (!Number.isFinite(ratio)) return '∞';
  return ratio.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Lê um campo numérico digitado: aceita "1.234,56", "112.500" (ponto de
 * milhar pt-BR, como nos placeholders), "1234.56", "7,5".
 * Retorna null para vazio e NaN para texto inválido.
 */
export function parseNumberInput(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, '').replace(/^R\$/, '');
  if (s === '') return null;
  let normalized = s;
  if (s.includes(',')) {
    // Vírgula decimal: pontos são separadores de milhar.
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    // Só pontos em grupos de 3: milhar pt-BR ("112.500" = 112500, não
    // 112,5) — mesmo critério do parser de posição colada.
    normalized = s.replace(/\./g, '');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

/** Valor inicial de um campo numérico (sem forçar padrão: vazio se null). */
export function inputValue(v: number | null | undefined): string {
  if (v == null) return '';
  return String(v).replace('.', ',');
}
