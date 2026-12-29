// Testes de registrar aporte feito (+ desfazer pela carteira
// anterior), cartão "aporte que resolve" e parser da posição colada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Asset } from '../types';
import { calcPortfolio, sumValues } from './domain';
import {
  applyDistribution,
  checkRegister,
  planDistribution,
  resolveAporteCard,
} from './operations';
import { applyPastedPosition, parseMoneyToken, parsePastedPosition } from './position';

const TOL = { classification: 1.1, group: 1.2, sector: 1.3, asset: 1.5, currency: 1.2 };

function asset(partial: Partial<Asset> & { id: string; name: string }): Asset {
  return {
    ticker: '',
    group: 'Pós-fixada',
    sector: 'CDB',
    currency: 'BRL',
    valueBRL: null,
    currentPct: null,
    idealPct: 0,
    ...partial,
  };
}

// Carteira simples: R$ 10.000, A acima da meta (60% × 50%), B abaixo.
const carteira = (): Asset[] => [
  asset({ id: 'a', name: 'Ativo A', ticker: 'AAAA3', group: 'Ações', sector: 'Bancário', valueBRL: 6000, idealPct: 50 }),
  asset({ id: 'b', name: 'Ativo B', valueBRL: 4000, idealPct: 50 }),
];

test('registrar aporte sem vendas: aplica aos valores e soma fecha o aporte', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, sumValues(assets), 2000, TOL);
  const check = checkRegister(calc.rows, sumValues(assets), 2000, 'sem-vendas');
  assert.equal(check.ok, true);
  // Só B está abaixo da meta: recebe os R$ 2.000 inteiros.
  assert.deepEqual(
    check.entries.map((e) => [e.assetId, e.delta, e.oldValue, e.newValue]),
    [['b', 2000, 4000, 6000]],
  );
  const depois = applyDistribution(assets, check.entries);
  assert.equal(sumValues(depois), 12000);
  assert.equal(depois.find((a) => a.id === 'a')!.valueBRL, 6000); // intacto
  // Desfazer = restaurar a carteira anterior (guardada em memória pela tela).
  assert.equal(sumValues(assets), 10000);
  assert.equal(assets.find((a) => a.id === 'b')!.valueBRL, 4000);
});

test('registrar com vendas: compra e venda levam ao ideal, sem valor negativo', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, sumValues(assets), 0, TOL);
  const check = checkRegister(calc.rows, sumValues(assets), 0, 'com-vendas');
  assert.equal(check.ok, true);
  const depois = applyDistribution(assets, check.entries);
  assert.equal(depois.find((a) => a.id === 'a')!.valueBRL, 5000);
  assert.equal(depois.find((a) => a.id === 'b')!.valueBRL, 5000);
  assert.equal(sumValues(depois), 10000);
});

test('registrar: centavos fecham exatos mesmo com rateio quebrado', () => {
  const assets = [
    asset({ id: 'a', name: 'A', valueBRL: 100, idealPct: 33.33 }),
    asset({ id: 'b', name: 'B', valueBRL: 100, idealPct: 33.33 }),
    asset({ id: 'c', name: 'C', valueBRL: 100, idealPct: 33.34 }),
  ];
  const calc = calcPortfolio(assets, 300, 100, TOL);
  const entries = planDistribution(calc.rows, 'sem-vendas');
  const soma = entries.reduce((s, e) => s + e.delta, 0);
  assert.ok(Math.abs(soma - 100) < 1e-9, `soma ${soma}`);
  for (const e of entries) assert.equal(Math.round(e.delta * 100) / 100, e.delta);
});

test('registrar sem valores em R$ é recusado com motivo (carteira só em %)', () => {
  const assets = [
    asset({ id: 'a', name: 'A', currentPct: 60, idealPct: 50 }),
    asset({ id: 'b', name: 'B', currentPct: 40, idealPct: 50 }),
  ];
  const calc = calcPortfolio(assets, 0, 2000, TOL);
  const check = checkRegister(calc.rows, 0, 2000, 'sem-vendas');
  assert.equal(check.ok, false);
  assert.match(check.reason!, /valor em R\$/);
});

test('cartão aporte que resolve: só quando algo passa da tolerância', () => {
  // A em 60% × meta 50% = checagem 1,2 < tolerância 1,5 → sem cartão.
  const ok = carteira();
  assert.equal(resolveAporteCard(calcPortfolio(ok, 10000, 0, TOL).rows, 10000).kind, 'none');

  // A em 80% × 50% = 1,6 > 1,5 → cartão com o aporte que dilui até a meta:
  // P·(atual/ideal − 1) = 10000·(80/50 − 1) = 6.000.
  const fora = [
    asset({ id: 'a', name: 'Ativo A', valueBRL: 8000, idealPct: 50 }),
    asset({ id: 'b', name: 'Ativo B', valueBRL: 2000, idealPct: 50 }),
  ];
  const card = resolveAporteCard(calcPortfolio(fora, 10000, 0, TOL).rows, 10000);
  assert.equal(card.kind, 'aporte');
  if (card.kind === 'aporte') {
    assert.equal(card.amount, 6000);
    assert.deepEqual(card.offenders, ['Ativo A']);
  }

  // Fora do plano (meta 0 com posição): aporte não resolve.
  const legado = [
    asset({ id: 'a', name: 'Legado', valueBRL: 1000, idealPct: 0 }),
    asset({ id: 'b', name: 'Ativo B', valueBRL: 9000, idealPct: 100 }),
  ];
  const impossivel = resolveAporteCard(calcPortfolio(legado, 10000, 0, TOL).rows, 10000);
  assert.equal(impossivel.kind, 'impossivel');
  if (impossivel.kind === 'impossivel') assert.deepEqual(impossivel.offenders, ['Legado']);
});

// --- Colar posição da corretora ---

const posicaoAssets = (): Asset[] => [
  asset({ id: 'bbas', name: 'Banco do Brasil', ticker: 'BBAS3', group: 'Ações', sector: 'Bancário', valueBRL: 2000, idealPct: 7 }),
  asset({ id: 'ipca', name: 'Tesouro IPCA+ 2029', group: 'Inflação', sector: 'Títulos públicos', valueBRL: 40000, idealPct: 45 }),
  asset({ id: 'selic', name: 'Tesouro Selic', sector: 'Títulos públicos', valueBRL: null, idealPct: 0 }),
  asset({ id: 'cdb', name: 'CDB Banco Inter', valueBRL: 25000, idealPct: 25 }),
  asset({ id: 'btc', name: 'Bitcoin', ticker: 'BTC/BRL', group: 'Criptomoedas', sector: 'DeFi', valueBRL: 900, idealPct: 0.9 }),
  asset({ id: 'bnd', name: 'Vanguard Total Bond Market', ticker: 'BND', group: 'ETFs', sector: 'Multimercado', currency: 'USD', valueBRL: null, idealPct: 0 }),
  asset({ id: 'bndw', name: 'Vanguard Total World Bond', ticker: 'BNDW', group: 'ETFs', sector: 'Multimercado', currency: 'USD', valueBRL: 3000, idealPct: 3 }),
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

test('colar posição: casa por ticker/nome, separadores variados, prévia antigo → novo', () => {
  const texto = [
    'Ativo;Quantidade;Valor', // cabeçalho ignorado
    'BBAS3;100;R$ 2.550,00',
    'tesouro ipca+ 2029\t45.123,45',
    'CDB Banco Inter,25100.50',
    'BTC 1.000,00',
    'BNDW 3.100,00 3,1%', // % no fim não é o valor; BNDW não casa com BND
    'Total;R$ 77.874,95',
  ].join('\n');
  const { matches, unmatched } = parsePastedPosition(texto, posicaoAssets());
  const byId = new Map(matches.map((m) => [m.asset.id, m]));
  assert.equal(byId.get('bbas')!.newValue, 2550);
  assert.equal(byId.get('bbas')!.oldValue, 2000);
  assert.equal(byId.get('ipca')!.newValue, 45123.45);
  assert.equal(byId.get('cdb')!.newValue, 25100.5);
  assert.equal(byId.get('btc')!.newValue, 1000);
  assert.equal(byId.get('bndw')!.newValue, 3100);
  assert.equal(byId.has('bnd'), false);
  assert.equal(unmatched.length, 1);
  assert.match(unmatched[0].reason, /total/);

  const depois = applyPastedPosition(posicaoAssets(), matches);
  assert.equal(depois.find((a) => a.id === 'bbas')!.valueBRL, 2550);
  assert.equal(depois.find((a) => a.id === 'selic')!.valueBRL, null); // não colado: intacto
});

test('colar posição: acentos/caixa, nome dentro da linha e lotes somados', () => {
  const texto = [
    'BANCO DO BRASIL - BBAS3 R$ 1.000,00',
    'bbas3 500,00', // segundo lote do mesmo ativo: soma
    'Tesouro Selic 2027 10.000,00', // nome do ativo dentro da linha
  ].join('\n');
  const { matches, unmatched } = parsePastedPosition(texto, posicaoAssets());
  assert.equal(unmatched.length, 0, JSON.stringify(unmatched));
  const bbas = matches.find((m) => m.asset.id === 'bbas')!;
  assert.equal(bbas.newValue, 1500);
  assert.equal(bbas.lines, 2);
  assert.equal(matches.find((m) => m.asset.id === 'selic')!.newValue, 10000);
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

// --- v2.3: registrar/cartão com a base do momento ---

test('registrar sem vendas não precisa de base do momento (delta = rateio do aporte)', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 0, 2000, TOL); // sem base: total desconhecido
  const check = checkRegister(calc.rows, sumValues(assets), 2000, 'sem-vendas', {
    baseTotal: null,
    viewTotal: null,
  });
  assert.equal(check.ok, true);
  assert.deepEqual(check.entries.map((e) => [e.assetId, e.delta]), [['b', 2000]]);
});

test('registrar com vendas sem base do momento é recusado (nada de total velho)', () => {
  const assets = carteira();
  const calc = calcPortfolio(assets, 0, 0, TOL);
  const check = checkRegister(calc.rows, sumValues(assets), 0, 'com-vendas', {
    baseTotal: null,
    viewTotal: null,
  });
  assert.equal(check.ok, false);
  assert.match(check.reason!, /total agora|confira a posição/);
});

test('registrar com vendas: total de visualização diferente da soma salva é recusado', () => {
  const assets = carteira(); // soma salva R$ 10.000
  const calc = calcPortfolio(assets, 120000, 0, TOL); // conta na escala dos R$ 120 mil
  const check = checkRegister(calc.rows, sumValues(assets), 0, 'com-vendas', {
    baseTotal: 120000,
    viewTotal: 120000,
  });
  assert.equal(check.ok, false);
  assert.match(check.reason!, /difere da soma/);
  // Total digitado igual à soma salva: registra normalmente.
  const calcIgual = calcPortfolio(assets, 10000, 0, TOL);
  const ok = checkRegister(calcIgual.rows, sumValues(assets), 0, 'com-vendas', {
    baseTotal: 10000,
    viewTotal: 10000,
  });
  assert.equal(ok.ok, true);
});

test('total só para visualizar não vira valor de ativo em carteira só em %', () => {
  const assets = [
    asset({ id: 'a', name: 'A', currentPct: 60, idealPct: 50 }),
    asset({ id: 'b', name: 'B', currentPct: 40, idealPct: 50 }),
  ];
  const calc = calcPortfolio(assets, 10000, 2000, TOL);
  const check = checkRegister(calc.rows, 0, 2000, 'sem-vendas', {
    baseTotal: 10000,
    viewTotal: 10000,
  });
  assert.equal(check.ok, false);
  assert.match(check.reason!, /não vira valor/);
});

test('cartão sem base do momento pede o total agora em vez de inventar valor', () => {
  const fora = [
    asset({ id: 'a', name: 'Ativo A', valueBRL: 8000, idealPct: 50 }),
    asset({ id: 'b', name: 'Ativo B', valueBRL: 2000, idealPct: 50 }),
  ];
  const card = resolveAporteCard(calcPortfolio(fora, 0, 0, TOL).rows, null);
  assert.equal(card.kind, 'sem-base');
  if (card.kind === 'sem-base') assert.deepEqual(card.offenders, ['Ativo A']);
  // Fora do plano continua impossível mesmo sem base (não depende de total).
  const legado = [
    asset({ id: 'a', name: 'Legado', valueBRL: 1000, idealPct: 0 }),
    asset({ id: 'b', name: 'Ativo B', valueBRL: 9000, idealPct: 100 }),
  ];
  assert.equal(resolveAporteCard(calcPortfolio(legado, 0, 0, TOL).rows, null).kind, 'impossivel');
});
