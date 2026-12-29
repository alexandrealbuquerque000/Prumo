// Testes da validação de importação: arquivo inválido nunca passa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAndValidate, validateState } from './validation';
import { emptyState, exampleState, exportJSON } from './storage';

test('estado vazio e de exemplo são válidos (ida e volta do export)', () => {
  assert.equal(validateState(emptyState()).ok, true);
  const exemplo = exampleState();
  assert.equal(exemplo.assets.length, 36);
  const roundTrip = parseAndValidate(exportJSON(exemplo));
  assert.equal(roundTrip.ok, true);
  assert.equal(roundTrip.state!.assets.length, 36);
  assert.equal(roundTrip.state!.plans.length, 1); // só o Padrão embutido
  assert.equal(roundTrip.state!.plans[0].name, 'Padrão');
  assert.equal(roundTrip.state!.version, 4);
  const somaIdeal = roundTrip.state!.assets.reduce((s, a) => s + a.idealPct, 0);
  assert.ok(Math.abs(somaIdeal - 100) < 1e-9, `soma ideal ${somaIdeal}`);
});

test('JSON quebrado é rejeitado sem exceção', () => {
  const r = parseAndValidate('{não é json');
  assert.equal(r.ok, false);
  assert.equal(r.state, null);
});

test('grupo, moeda e percentuais inválidos são rejeitados', () => {
  const base = exampleState() as unknown as Record<string, unknown>;
  const clone = () => JSON.parse(JSON.stringify(base)) as Record<string, any>;

  const grupoRuim = clone();
  grupoRuim.assets[0].group = 'Ações '; // espaço final da planilha antiga
  assert.equal(validateState(grupoRuim).ok, false);

  const moedaRuim = clone();
  moedaRuim.assets[0].currency = 'EUR';
  assert.equal(validateState(moedaRuim).ok, false);

  const pctRuim = clone();
  pctRuim.assets[0].idealPct = 150;
  assert.equal(validateState(pctRuim).ok, false);

  const valorNegativo = clone();
  valorNegativo.assets[0].valueBRL = -10;
  assert.equal(validateState(valorNegativo).ok, false);

  const nomeVazio = clone();
  nomeVazio.assets[0].name = '   ';
  assert.equal(validateState(nomeVazio).ok, false);
});

test('ids duplicados, versão errada e tolerância inválida são rejeitados', () => {
  const base = exampleState() as unknown as Record<string, unknown>;
  const clone = () => JSON.parse(JSON.stringify(base)) as Record<string, any>;

  const dup = clone();
  dup.assets[1].id = dup.assets[0].id;
  assert.equal(validateState(dup).ok, false);

  const versao = clone();
  versao.version = 99;
  assert.equal(validateState(versao).ok, false);

  const tol = clone();
  tol.tolerances.asset = 0.5;
  assert.equal(validateState(tol).ok, false);

  const semPlanos = clone();
  semPlanos.plans = [];
  assert.equal(validateState(semPlanos).ok, false);

  const planoGrupoDesconhecido = clone();
  planoGrupoDesconhecido.plans[0].groups['Ouro'] = 5;
  assert.equal(validateState(planoGrupoDesconhecido).ok, false);
});

test('erros apontam onde está o problema', () => {
  const r = validateState({ version: 3, assets: [{ id: 'x' }], plans: [] });
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 2);
  assert.ok(r.errors.some((e) => e.includes('planos')));
});

test('migração v3 → v4: histórico descartado, carteira/planos/tolerâncias/tema intactos', () => {
  const v3 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  v3.version = 3;
  v3.theme = 'escuro';
  v3.tolerances = { classification: 1.1, group: 1.25, sector: 1.3, asset: 1.6, currency: 1.2 };
  v3.aporte = 2000;
  v3.snapshots = [
    {
      id: 'snap1',
      dateISO: '2026-12-01T12:00:00.000Z',
      label: 'Dezembro',
      patrimony: 100000,
      aporte: 2000,
      assets: [{ name: 'X', group: 'Ações', currentPct: 10, idealPct: 10, valueBRL: 10000 }],
    },
  ];
  const result = validateState({ app: 'prumo', state: v3 });
  assert.equal(result.ok, true, result.errors.join('; '));
  const migrated = result.state!;
  assert.equal(migrated.version, 4);
  assert.equal('snapshots' in migrated, false);
  assert.equal(migrated.assets.length, 36);
  assert.deepEqual(
    migrated.assets.map((a) => [a.name, a.idealPct]),
    exampleState().assets.map((a) => [a.name, a.idealPct]),
  );
  assert.deepEqual(migrated.plans.map((p) => p.name), ['Padrão']);
  assert.equal(migrated.tolerances.group, 1.25);
  assert.equal(migrated.tolerances.asset, 1.6);
  assert.equal(migrated.theme, 'escuro');
  assert.equal(migrated.aporte, 2000);
});

test('migração: histórico antigo corrompido não trava nem apaga a carteira', () => {
  const v3 = JSON.parse(JSON.stringify(exampleState())) as Record<string, any>;
  v3.version = 3;
  v3.snapshots = 'lixo qualquer';
  const result = validateState(v3);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.state!.assets.length, 36);
  assert.equal('snapshots' in result.state!, false);
});
