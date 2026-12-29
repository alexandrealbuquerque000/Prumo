# Cálculos do Rebalanceia

Notação: `P` = patrimônio atual (R$), `A` = aporte (R$). Percentuais são
sempre sobre o patrimônio, como na planilha original — sem conversão cambial:
ativo em USD entra pelo seu % sobre o patrimônio em R$.

## % atual de cada ativo

1. Se o ativo tem **valor em R$**, o % atual é `valor ÷ soma dos valores`.
2. Senão, vale o **% atual digitado à mão**.
3. Senão, 0%.

O patrimônio `P` é a soma dos valores dos ativos ou o valor manual,
conforme o modo escolhido no Painel. No modo “soma”, se nenhum ativo tem
valor em R$ (carteira só em %), usa-se o valor manual.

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
- Moedas não tinham regra na planilha; a checagem delas é só informativa.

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
ao patrimônio, então um aporte pequeno não “completa” ninguém até o ideal —
ele aproxima todo mundo proporcionalmente.

## Com vendas (fórmula K da planilha)

Leva cada ativo exatamente ao % ideal sobre o patrimônio pós-aporte:

```
comprar/vender = (P + A) × ideal − P × atual
```

Negativo = vender. A soma de todos os ativos é o aporte (quando % atual e
% ideal somam 100% cada). Sem aporte, compras e vendas se anulam.

## Agregados

Grupo, classificação (Renda Fixa = Pré-fixada + Inflação + Pós-fixada;
Renda Variável = Ações + ETFs + FIIs + Criptomoedas), setor e moeda somam
% atual, % ideal e as duas distribuições dos ativos do recorte. (Na
planilha, a distribuição sem vendas agregada não existia e a da aba Geral
era a com vendas, apesar do nome genérico.)

## Aplicar um plano

O plano define o % ideal por grupo. Ao aplicar, dentro de cada grupo o %
do plano é dividido entre os ativos na proporção do % ideal atual deles;
se todos estão em 0, na proporção do % atual; se também 0, em partes
iguais. Grupo do plano sem nenhum ativo fica **não alocado** (com aviso na
prévia), em vez de sumir silenciosamente.

## Simulador

Mês a mês: `saldo = (saldo + aporte mensal) × (1 + rentabilidade)`, com a
rentabilidade hipotética igual para todos. A alocação projetada dirige
cada aporte mensal pelo rateio sem vendas, sem rentabilidade diferenciada
entre ativos — é uma projeção de direção, não uma promessa de retorno.
