// Testes de registrar aporte feito (atualiza % atuais, + desfazer pela
// carteira anterior), cartão "aporte que resolve" e colar posição
// convertendo valores em % atual (v2.4: nenhum dinheiro por ativo é
// guardado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Asset } from '../types';
import { calcPortfolio, suggestClassification } from './domain';
import {
  applyDistribution,
  checkRegister,
  planDistribution,
  resolveAporteCard,
} from './operations';
import { applyPastedPosition, parseMoneyToken, parsePastedPosition } from './position';

const TOL = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };

function asset(partial: Partial<Asset> & { id: string; name: string }): Asset {
  const merged: Omit<Asset, 'classification'> & Partial<Pick<Asset, 'classification'>> = {
    ticker: '',
    group: 'Pós-fixada',
    sector: 'CDB',
    currency: 'BRL',
    currentPct: null,
    idealPct: 0,
    ...partial,
  };
  return {
    ...merged,
    classification: partial.classification ?? suggestClassification(merged),
  };
}

// A acima da meta (60% × 50%), B abaixo (40% × 50%).
const carteira = (): Asset[] => [
  asset({ id: 'a', name: 'Ativo A', ticker: 'AAAA3', group: 'Ações', sector: 'Bancário', currentPct: 60, idealPct: 50 }),
  asset({ id: 'b', name: 'Ativo B', currentPct: 40, idealPct: 50 }),
];

test('registrar aporte sem vendas: % atuais viram os de depois (com diluição)', () => {
  const assets = carteira();
  // Total agora 10.000 + aporte 2.000: B compra 2.000 (4.000→6.000);
  // A não compra e é diluído (6.000 de 12.000). Ambos terminam 50%.
  const calc = calcPortfolio(assets, 10000, 2000, TOL);
  const check = checkRegister(calc.rows, 2000, 'sem-vendas', 10000);
  assert.equal(check.ok, true);
  const byId = new Map(check.entries.map((e) => [e.assetId, e]));
  assert.equal(byId.get('b')!.delta, 2000);
  assert.equal(byId.get('b')!.estimatedOld, 4000);
  assert.equal(byId.get('b')!.estimatedNew, 6000);
  assert.equal(byId.get('a')!.delta, 0); // diluído: entra na prévia mesmo sem comprar
  const depois = applyDistribution(assets, check.entries);
  assert.equal(depois.find((a) => a.id === 'a')!.currentPct, 50);
  assert.equal(depois.find((a) => a.id === 'b')!.currentPct, 50);
  assert.equal(depois.reduce((s, a) => s + (a.currentPct ?? 0), 0), 100);
  // Nenhum dinheiro por ativo gravado; desfazer = carteira anterior.
  assert.equal('valueBRL' in depois[0], false);
  assert.equal(assets.find((a) => a.id === 'b')!.currentPct, 40);
});

test('registrar com vendas: % atuais viram as metas, soma coerente', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 10000, 0, TOL);
  const check = checkRegister(calc.rows, 0, 'com-vendas', 10000);
  assert.equal(check.ok, true);
  const depois = applyDistribution(assets, check.entries);
  assert.equal(depois.find((a) => a.id === 'a')!.currentPct, 50);
  assert.equal(depois.find((a) => a.id === 'b')!.currentPct, 50);
  const deltas = check.entries.reduce((s, e) => s + e.delta, 0);
  assert.equal(deltas, 0); // compras e vendas se anulam sem aporte
});

test('registrar sem total opcional é recusado com motivo (nos dois modos)', () => {
  const assets = carteira();
  for (const mode of ['sem-vendas', 'com-vendas'] as const) {
    const calc = calcPortfolio(assets, 0, 2000, TOL);
    const check = checkRegister(calc.rows, 2000, mode, null);
    assert.equal(check.ok, false);
    assert.match(check.reason!, /valor total agora/);
  }
  // A distribuição em si continua calculável sem total (só não registra).
  const calc = calcPortfolio(assets, 0, 2000, TOL);
  assert.equal(calc.rows[1].buyNoSell, 2000);
});

test('registrar: centavos do rateio fecham exatos mesmo quebrado', () => {
  const assets = [
    asset({ id: 'a', name: 'A', currentPct: 33.33, idealPct: 33.33 }),
    asset({ id: 'b', name: 'B', currentPct: 33.33, idealPct: 33.33 }),
    asset({ id: 'c', name: 'C', currentPct: 33.34, idealPct: 33.34 }),
  ];
  // Força déficit igual nos três mexendo nas metas:
  const comDeficit = assets.map((a) => ({ ...a, currentPct: 0, idealPct: 33.33 }));
  const calc = calcPortfolio(comDeficit, 300, 100, TOL);
  const entries = planDistribution(calc.rows, 'sem-vendas', 300, 100);
  const soma = entries.reduce((s, e) => s + e.delta, 0);
  assert.ok(Math.abs(soma - 100) < 1e-9, `soma ${soma}`);
  for (const e of entries) assert.equal(Math.round(e.delta * 100) / 100, e.delta);
});

test('cartão aporte que resolve: só quando algo passa da tolerância', () => {
  const ok = carteira(); // 60/50 = 1,2 < 1,5
  assert.equal(resolveAporteCard(calcPortfolio(ok, 10000, 0, TOL).rows, 10000).kind, 'none');

  const fora = [
    asset({ id: 'a', name: 'Ativo A', currentPct: 80, idealPct: 50 }),
    asset({ id: 'b', name: 'Ativo B', currentPct: 20, idealPct: 50 }),
  ];
  const card = resolveAporteCard(calcPortfolio(fora, 10000, 0, TOL).rows, 10000);
  assert.equal(card.kind, 'aporte');
  if (card.kind === 'aporte') {
    assert.equal(card.amount, 6000); // 10000·(80/50 − 1)
    assert.deepEqual(card.offenders, ['Ativo A']);
  }

  const legado = [
    asset({ id: 'a', name: 'Legado', currentPct: 10, idealPct: 0 }),
    asset({ id: 'b', name: 'Ativo B', currentPct: 90, idealPct: 100 }),
  ];
  const impossivel = resolveAporteCard(calcPortfolio(legado, 10000, 0, TOL).rows, 10000);
  assert.equal(impossivel.kind, 'impossivel');
  if (impossivel.kind === 'impossivel') assert.deepEqual(impossivel.offenders, ['Legado']);

  // Sem total opcional, o cartão pede o total em vez de inventar valor.
  const semBase = resolveAporteCard(calcPortfolio(fora, 0, 0, TOL).rows, null);
  assert.equal(semBase.kind, 'sem-base');
  if (semBase.kind === 'sem-base') assert.deepEqual(semBase.offenders, ['Ativo A']);
});

// --- Colar posição da corretora (converte para % atual) ---

const posicaoAssets = (): Asset[] => [
  asset({ id: 'bbas', name: 'Banco do Brasil', ticker: 'BBAS3', group: 'Ações', sector: 'Bancário', currentPct: 2, idealPct: 7 }),
  asset({ id: 'ipca', name: 'Tesouro IPCA+ 2029', group: 'Inflação', sector: 'Títulos públicos', currentPct: 40, idealPct: 45 }),
  asset({ id: 'selic', name: 'Tesouro Selic', sector: 'Títulos públicos', currentPct: 0, idealPct: 0 }),
  asset({ id: 'cdb', name: 'CDB Banco Inter', currentPct: 25, idealPct: 25 }),
  asset({ id: 'btc', name: 'Bitcoin', ticker: 'BTC/BRL', group: 'Criptomoedas', sector: 'DeFi', currentPct: 0.9, idealPct: 0.9 }),
  asset({ id: 'bnd', name: 'Vanguard Total Bond Market', ticker: 'BND', group: 'ETFs', sector: 'Multimercado', currency: 'USD', currentPct: 0, idealPct: 0 }),
  asset({ id: 'bndw', name: 'Vanguard Total World Bond', ticker: 'BNDW', group: 'ETFs', sector: 'Multimercado', currency: 'USD', currentPct: 3, idealPct: 3 }),
];

test('parser: formatos brasileiros de valor', () => {
  assert.equal(parseMoneyToken('R$ 1.234,56'), 1234.56);
  assert.equal(parseMoneyToken('1.234,56'), 1234.56);
  assert.equal(parseMoneyToken('1234,56'), 1234.56);
  assert.equal(parseMoneyToken('1234.56'), 1234.56);
  assert.equal(parseMoneyToken('1.234'), 1234); // milhar
  assert.equal(parseMoneyToken('1.234.567,89'), 1234567.89);
  assert.equal(parseMoneyToken('500'), 500);
});

test('colar posição completa: valores viram % atual somando 100', () => {
  const assets = [
    asset({ id: 'a', name: 'Ativo A', ticker: 'AAAA3', currentPct: 10, idealPct: 50 }),
    asset({ id: 'b', name: 'Ativo B', currentPct: 90, idealPct: 50 }),
  ];
  const parsed = parsePastedPosition('AAAA3; R$ 7.500,00\nAtivo B 2.500,00', assets);
  assert.equal(parsed.complete, true);
  assert.equal(parsed.pastedSum, 10000);
  assert.equal(parsed.denominator, 10000);
  const depois = applyPastedPosition(assets, parsed.matches);
  assert.equal(depois.find((a) => a.id === 'a')!.currentPct, 75);
  assert.equal(depois.find((a) => a.id === 'b')!.currentPct, 25);
  assert.equal('valueBRL' in depois[0], false);
});

test('colar posição parcial: usa o total opcional como denominador', () => {
  const texto = [
    'Ativo;Quantidade;Valor', // cabeçalho ignorado
    'BBAS3;100;R$ 2.550,00',
    'tesouro ipca+ 2029\t45.123,45',
    'CDB Banco Inter,25100.50',
    'BTC 1.000,00',
    'BNDW 3.100,00 3,1%', // % no fim não é o valor; BNDW não casa com BND
    'Total;R$ 77.874,95',
  ].join('\n');
  const parsed = parsePastedPosition(texto, posicaoAssets(), 100000);
  assert.equal(parsed.complete, false); // Selic e BND ficaram de fora
  assert.equal(parsed.denominator, 100000);
  const byId = new Map(parsed.matches.map((m) => [m.asset.id, m]));
  assert.equal(byId.get('bbas')!.pastedValue, 2550);
  assert.equal(byId.get('bbas')!.oldPct, 2);
  assert.equal(byId.get('bbas')!.newPct, 2.55); // 2.550 ÷ 100.000
  assert.equal(byId.get('ipca')!.newPct, 45.12345);
  assert.equal(byId.has('bnd'), false);
  assert.equal(parsed.unmatched.length, 1);
  assert.match(parsed.unmatched[0].reason, /total/);

  const depois = applyPastedPosition(posicaoAssets(), parsed.matches);
  assert.equal(depois.find((a) => a.id === 'bbas')!.currentPct, 2.55);
  assert.equal(depois.find((a) => a.id === 'selic')!.currentPct, 0); // não colado: intacto
});

test('colar posição parcial sem total: % novo null, nada é aplicado', () => {
  const parsed = parsePastedPosition('BBAS3 2.550,00', posicaoAssets());
  assert.equal(parsed.complete, false);
  assert.equal(parsed.denominator, null);
  assert.equal(parsed.matches[0].newPct, null);
  const depois = applyPastedPosition(posicaoAssets(), parsed.matches);
  assert.equal(depois.find((a) => a.id === 'bbas')!.currentPct, 2); // intacto
});

test('colar posição: acentos/caixa, nome dentro da linha e lotes somados', () => {
  const texto = [
    'BANCO DO BRASIL - BBAS3 R$ 1.000,00',
    'bbas3 500,00', // segundo lote do mesmo ativo: soma
    'Tesouro Selic 2027 10.000,00', // nome do ativo dentro da linha
  ].join('\n');
  const { matches, unmatched } = parsePastedPosition(texto, posicaoAssets(), 100000);
  assert.equal(unmatched.length, 0, JSON.stringify(unmatched));
  const bbas = matches.find((m) => m.asset.id === 'bbas')!;
  assert.equal(bbas.pastedValue, 1500);
  assert.equal(bbas.lines, 2);
  assert.equal(matches.find((m) => m.asset.id === 'selic')!.pastedValue, 10000);
});

test('colar posição: ambíguo e desconhecido vão para não reconhecidos, sem chutar', () => {
  const texto = [
    'Tesouro 10.000,00', // pode ser IPCA+ 2029 ou Selic
    'XPTO3 1.000,00', // não cadastrado
    'linha sem valor nenhum',
    'BBAS3 -500,00', // negativo
  ].join('\n');
  const { matches, unmatched } = parsePastedPosition(texto, posicaoAssets());
  assert.equal(matches.length, 0);
  assert.equal(unmatched.length, 4);
  assert.match(unmatched[0].reason, /ambíguo/);
  assert.match(unmatched[1].reason, /não cadastrado/);
  assert.match(unmatched[2].reason, /sem valor/);
  assert.match(unmatched[3].reason, /negativo/);
});
