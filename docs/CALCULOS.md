# Cálculos do Prumo

Notação: `P` = valor total agora opcional (R$, efêmero), `A` = aporte (R$). Percentuais são
sempre sobre o total da carteira, como na planilha original — sem
conversão cambial: ativo em USD entra pelo seu % sobre o total em R$.

## Posição só em % e valor total agora opcional (v2.4)

A posição guardada de cada ativo é **só o % atual** — não há valor em
moeda por ativo nem patrimônio guardado, e nenhum total é calculado
somando aportes. O cálculo do momento é **% atuais × metas + aporte de
agora**. Para enxergar em dinheiro, `P` é o **valor total agora
(opcional)**: digitado na hora, vive só na memória da sessão — nunca é
salvo, exportado nem usado no mês seguinte. Fechou/reabriu, o campo
volta vazio e um aviso leve pede conferir os % atuais.

Com `P` informado, cada ativo mostra na hora:

```
valor estimado agora = P × % atual
como ficaria (sem vendas) = estimado + compra do rateio, % sobre P + A
como ficaria (com vendas) = (P + A) × % ideal
```

Sem `P`, a distribuição sem vendas continua exata (não usa `P`) e o que
depende de `P` mostra "—" e pede o total opcional, em vez de calcular
sobre número velho.

**Migração de dados antigos (v1–v4):** se havia valor em R$ por ativo,
o % atual de cada um vira exatamente a proporção que aquele valor
representava (`valor ÷ soma dos valores`; quem não tinha valor conta
0%, como valia antes) e o valor deixa de ser guardado. Planos,
tolerâncias e tema não são tocados. Era essa dupla fonte (valor salvo
× % editado) que fazia editar % "salvar sem salvar" e o total informado
não redistribuir o estimado — corrigido na v2.4.

## Diferença e checagem

- **Diferença** = `% ideal − % atual`, em pontos percentuais.
  Positiva = falta comprar; negativa = passou do alvo.
- **Checagem** = `% atual ÷ % ideal`. 1,00 = no alvo; acima = sobrealocado;
  abaixo = subalocado. Se o ideal é 0 e há posição, a checagem é ∞ e o
  ativo é marcado **fora do plano** (na planilha aparecia 0, mascarando a
  sobrealocação dos ativos legados).

## Tolerâncias (semáforo)

Cada nível tem uma tolerância editável — padrões da planilha:
classificação 1,1 · grupo 1,2 · setor 1,3 · ativo 1,5.

- Checagem **acima** da tolerância → sobrealocado (vermelho).
- Checagem **abaixo de 1 ÷ tolerância** → subalocado (âmbar). A folga é
  simétrica em razão: com tolerância 1,5, o ok vai de ideal÷1,5 a ideal×1,5.
- Moeda/dolarização não tinha regra na planilha; na v2 ganhou tolerância
  própria editável (padrão 1,2), como os demais níveis.

As tolerâncias são apenas alerta visual: não criam “banda morta” nas
distribuições, igual à planilha.

## Sem vendas (fórmula J da planilha)

Rateia o aporte entre os ativos abaixo do ideal, proporcional ao déficit:

```
déficit = max(ideal − atual, 0)
comprar = A × déficit ÷ Σ déficits positivos
```

Nunca é negativo e a soma é exatamente o aporte (quando há algum déficit).
É um rateio proporcional puro: não considera o tamanho do aporte em relação
ao total, então um aporte pequeno não “completa” ninguém até o ideal —
ele aproxima todo mundo proporcionalmente.

## Com vendas (fórmula K da planilha)

Leva cada ativo exatamente ao % ideal nesta conta do momento (sobre
`P + A`):

```
comprar/vender = (P + A) × ideal − P × atual
```

Negativo = vender. A soma de todos os ativos é o aporte (quando % atual e
% ideal somam 100% cada). Sem aporte, compras e vendas se anulam.

## Metas coerentes entre níveis (v2.1)

A meta de cada **ativo** (`% ideal`, que dirige a distribuição do
aporte) é a **fonte única da verdade** — é a única meta guardada. As
metas de grupo, classificação, setor e moeda são **derivadas**: a soma
das metas dos ativos daquele recorte, calculada na hora. Por isso os
níveis nunca se contradizem (classificação = soma dos ativos daquele
comportamento, sempre). Para cada item do nível:

- **% atual** = soma dos % atuais dos ativos do recorte;
- **meta** = soma dos % ideais dos ativos do recorte;
- **desvio** = `meta − atual`; **checagem** = `atual ÷ meta`, com o
  semáforo da tolerância do nível;
- **aporte sem vendas / com vendas** = soma das distribuições dos
  ativos do recorte (que, com metas derivadas, é igual a calcular
  direto contra a meta do nível: `(P + A)·meta − P·atual`).

**Editar um nível superior** (ex.: Renda Fixa 70% → 80%) redistribui o
novo total entre os ativos do recorte, proporcionalmente às metas
atuais deles (se todas 0, proporcional ao % atual; se também 0, partes
iguais), com prévia antes → depois por ativo. Na prévia, **compensar
nos demais ativos** reescala quem está fora do recorte para a soma
geral continuar 100%; sem compensar, só o recorte muda e a prévia
mostra a soma resultante. Recorte sem ativo não aceita meta.

A soma das metas dos ativos pode não fechar 100% (ex.: editando ativo a
ativo): a tela avisa e oferece **normalizar para 100%** — reescala
todas as metas proporcionalmente, com prévia. Nada é corrigido em
silêncio.

Na migração de estados antigos (v1/v2), metas independentes por nível
e patrimônio manual são descartados e prevalecem as metas dos ativos.
O total opcional nem entra no estado (um campo desses num arquivo
importado é ignorado).

## Índice de alinhamento e aporte para alinhar sem vender

- **Alinhamento** = `100 − ½ Σ |atual − ideal|` dos ativos (a metade
  evita contar o mesmo desvio duas vezes). 100 = exatamente nas metas.
- **Aporte para alinhar sem vender**: diluir quem passou da meta exige
  `P·atual/(P+A) ≤ ideal`, ou seja `A ≥ P·(atual/ideal − 1)`, com `P` =
  total opcional; vale o maior entre os sobrealocados. Sem total, o
  valor em R$ é desconhecido e a tela pede o total agora. Ativo com
  ideal 0 e posição torna o alinhamento sem vendas impossível (só sai
  vendendo), com ou sem base.

## Agregados

Grupo, classificação, setor e moeda somam % atual, % ideal e as duas
distribuições dos ativos do recorte.

## Classificação por comportamento (v2.5)

Desde a v2.5, Renda Fixa × Renda Variável **não** deriva mais do grupo:
cada ativo guarda o próprio comportamento (`classification`), editável
no cadastro/edição. É isso que faz o SGOV (ETF de Treasuries de
curtíssimo prazo, grupo ETFs) contar como **Renda Fixa**. A sugestão
automática (`suggestClassification` em `lib/domain.ts`) usa
grupo/setor/nome/ticker: Pré-fixada/Inflação/Pós-fixada → RF;
Ações/FIIs/cripto → RV; ETF de tesouro/bonds (SGOV, TLT, BND…) → RF;
ETF de ações/multimercado/ouro (VT, SCHD, IAU…) → RV. A escolha do
usuário prevalece e nunca é sobrescrita. % atual do nível, meta
derivada e redistribuição ao editar a meta RF/RV usam o
comportamento; grupo, setor e moeda não mudam. Na migração v5 → v6 o
comportamento é inferido pela mesma sugestão (backups antigos idem),
sem tocar em carteira, planos, tolerâncias nem tema. O plano continua
sendo % por grupo: o RF × RV exibido num plano é o padrão dos grupos
dele; depois de aplicar, vale o comportamento dos ativos. (Na
planilha, a distribuição sem vendas agregada não existia e a da aba Geral
era a com vendas, apesar do nome genérico.)

## Aplicar um plano

O plano define o % ideal por grupo. Ao aplicar, dentro de cada grupo o %
do plano é dividido entre os ativos na proporção do % ideal atual deles;
se todos estão em 0, na proporção do % atual; se também 0, em partes
iguais. Grupo do plano sem nenhum ativo fica **não alocado** (com aviso na
prévia), em vez de sumir silenciosamente. Como os níveis derivam dos
ativos, aplicar o plano deixa grupo, classificação, setor e moeda
coerentes automaticamente. **Salvar metas atuais como plano** captura o
% por grupo derivado das metas dos ativos.

## Simulador

Parte do valor total agora opcional ou de zero, dito na tela — não de
um patrimônio guardado. Mês a mês:
`saldo = (saldo + aporte mensal) × (1 + rentabilidade)`, com a
rentabilidade hipotética igual para todos. A alocação projetada dirige
cada aporte mensal pelo rateio sem vendas, sem rentabilidade diferenciada
entre ativos — é uma projeção de direção, não uma promessa de retorno nem
acompanhamento patrimonial.

## Registrar aporte feito e cartão "aporte que resolve"

Registrar é um **atalho do momento**: depois de executar a distribuição
(sem vendas ou com vendas) na corretora, os **% atuais viram os % de
"como ficaria"** — sem vendas, `(estimado + compra) ÷ (P + A)` (quem
não comprou é diluído e entra na prévia); com vendas, o próprio
% ideal. Deltas em R$ são arredondados para centavos com ajuste no
maior item, para a soma fechar exata. O aporte é zerado ao registrar
(já foi executado) e o desfazer restaura carteira e aporte anteriores
— guardados só em memória, sem histórico/snapshot e sem gravar
dinheiro por ativo. Como o % depois depende da diluição, registrar
**exige o valor total agora informado** (que continua efêmero); sem
ele, a distribuição continua válida para executar e depois é só
atualizar os % atuais em Ativos.

O cartão do Painel usa o aporte para alinhar sem vender (acima), mas só
aparece quando algum ativo passou da tolerância para cima (sobrealocado
ou fora do plano); o valor é arredondado para cima em centavos e o botão
preenche o aporte e abre a tela de Aporte com a distribuição pronta. Sem
total opcional, o cartão pede o total agora em vez de inventar um valor
(fora do plano continua "só vendendo", pois não depende de total).

## Colar posição da corretora (converte para % atual)

Cada linha colada vira "nome candidato + valor": o valor é o último token
de dinheiro da linha nos formatos brasileiros (`R$ 1.234,56`, `1234,56`,
`1.234` = milhar, `1234.56`), com percentuais e datas removidos antes —
em `BBAS3;100;25,50;2.550,00` vale o total, não quantidade nem preço. O
casamento com os ativos cadastrados é por nome/ticker normalizados (sem
caixa nem acentos), do mais forte ao mais fraco: igualdade, ticker como
palavra, nome dentro da linha (ou vice-versa) e todos os termos do nome
presentes. Empate entre dois ativos é ambíguo e não é aplicado; linhas
repetidas do mesmo ativo são somadas (lotes). Os valores colados são
**convertidos em % atual**: posição completa (cobre todos os ativos)
divide pela soma colada; posição parcial divide pelo valor total agora
opcional informado — sem denominador honesto, a prévia avisa e não
aplica, em vez de inventar proporção. A prévia mostra % atual → % novo
e os não reconhecidos; só a confirmação troca os % atuais.
