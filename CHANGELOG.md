# Changelog

Todas as mudanças relevantes do Prumo, no formato
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [2.5.0] — 2026-12-31

Classificação inteligente por comportamento + painel interativo, sem
mudar a lógica central (% atual e meta por ativo como fonte única,
total opcional efêmero, sem histórico, sem cotação).

### Adicionado

- **Comportamento RF/RV por ativo**, independente do grupo: o SGOV
  (ETF de Treasuries curtíssimos) agora conta como **Renda Fixa** na
  divisão RF × RV mesmo no grupo ETFs. Sugestão automática por
  grupo/setor/nome/ticker (ETF de tesouro/bonds → RF; ETF de
  ações/multimercado → RV conforme o setor/nome; FII e cripto → RV;
  CDB/Tesouro/pós/inflação/pré → RF; ações → RV), sempre editável no
  cadastro/edição do ativo — a escolha salva prevalece e nunca é
  sobrescrita pela sugestão. Selo RF/RV na lista de ativos (também no
  celular) e filtro RF/RV. % atual, meta derivada e redistribuição ao
  editar a meta do nível classificação passam a usar o comportamento
  (editar RF redistribui entre os ativos RF, incluindo o SGOV).
- **Carteira interativa no Painel**: rosquinha (donut) SVG própria,
  sem biblioteca nova, com hover/toque/clique e teclado (Tab + Enter),
  detalhe da fatia (nome, % atual, meta e desvio), legenda clicável
  com todos os itens do recorte e alternância de recortes — grupo,
  classificação RF × RV, setor, moeda/dolarização e ativos (todos
  visíveis) — e de visão: carteira atual, carteira ideal (metas) ou
  comparação lado a lado. Responsiva e nos temas claro/escuro.

### Migração

- Formato salvo v5 → **v6** (mesma chave de localStorage). O
  comportamento de cada ativo é inferido pela sugestão inteligente a
  partir de grupo/setor/nome/ticker (ex.: no exemplo, TLT e BNDW
  passam a RF e a meta RF derivada vai de 70% para 77%); carteira,
  planos, tolerâncias, tema e aporte intactos. Backups v1–v5 importam
  e migram do mesmo jeito; comportamento salvo no v6 é respeitado
  como está. Cache do service worker bumpado para `prumo-v2.5`.

### Testes

- 69 testes (7 novos em `classification.test.ts`): sugestão
  SGOV/TLT/bonds → RF e VT/SCHD/IAU/FII/cripto → RV, SGOV-ETF como RF
  no % atual e na meta derivada, redistribuição do nível
  classificação pelo comportamento, migração v5 → v6 inferindo sem
  quebrar o resto e escolha do usuário prevalecendo sobre a sugestão.

## [2.4.0] — 2026-12-29

Correção do fluxo reportado: informar o valor total agora não
redistribuía o valor estimado nos ativos e editar % "salvava sem
salvar". Causa raiz: duas fontes da verdade por ativo — valor em R$
salvo × % atual editado. Com valor salvo presente, o % editado era
ignorado no cálculo e a tabela de Ativos mostrava o valor velho em vez
do estimado sobre o total informado; Painel e Aporte nem mostravam o
estimado por ativo. Bump menor (não patch) porque o campo de valor por
ativo sai e o formato salvo muda (v4 → v5, com migração).

### Alterado

- **Posição só em %**: sai o campo de valor em moeda por ativo do
  cadastro/edição. O que se edita e persiste é o **% atual** (e a meta);
  dinheiro por ativo é só estimativa do momento, nunca guardada.
- **Valor total agora (opcional) redistribui na hora**: com o total
  informado, cada ativo mostra **valor estimado = total × % atual** e,
  com o aporte, **como ficaria** (valor estimado após + % após, nos dois
  modos) — no Painel (lista por ativo), em Ativos (total + aporte no
  topo da tabela) e na tela de Aporte (colunas novas; a tabela abre
  mostrando todos os ativos). Campos numéricos (total, aporte)
  recalculam **a cada tecla válida**, sem esperar blur/"salvar" e sem
  sobrescrever o texto em digitação.
- **Registrar aporte feito** agora atualiza os **% atuais** para os % de
  "como ficaria" (incluindo a diluição de quem não comprou), com prévia
  % antes → depois e desfazer. Exige o total opcional informado, porque
  o % depois depende da diluição; sem total, a distribuição continua
  calculável para executar na corretora.
- **Colar posição** converte os valores colados em **% atual**: posição
  completa ÷ soma colada; parcial ÷ valor total agora informado; parcial
  sem total não aplica (avisa em vez de inventar proporção).
- Some o conceito de "soma salva conferida nesta sessão" (não há mais
  soma salva): o total opcional é a única base em R$, efêmera como antes.

### Migração

- Formato salvo v4 → **v5** (mesma chave de localStorage). Valores em R$
  antigos por ativo viram % atual na **mesma proporção que valiam**
  (valor ÷ soma; sem valor = 0%, como antes) e deixam de ser guardados;
  carteira efetiva, planos, tolerâncias, tema e aporte intactos.
  Backups v1–v4 importam e migram do mesmo jeito. Cache do service
  worker bumpado para `prumo-v2.4` (estava parado em v2.2).

### Testes

- 62 testes, incluindo regressão do bug (`fluxo.test.ts`): editar %
  salva e persiste (localStorage), total opcional gera estimado =
  total × % por ativo, com aporte mostra como ficaria, distribuição
  coerente (compras somam o aporte nos dois modos), registrar fecha os
  % em 100 e compatibilidade com dados antigos com valor por ativo.

## [2.3.0] — 2026-12-29

### Alterado

- **Sem patrimônio oficial guardado**: o valor total da carteira não é
  dado fixo nem é calculado/guardado somando aportes — o mercado varia e
  qualquer base salva envelhece. O foco passa a ser o **rebalanceamento
  do momento**: % atuais × metas + o aporte de agora → distribuição. O
  Painel não apresenta mais "patrimônio atual" nem "com o aporte" como
  número oficial; a soma dos valores salvos aparece só como
  **referência a conferir**.
- **Ao reabrir, nada de confiar em total velho**: aviso leve (sem travar
  o uso) para conferir/atualizar a posição (% atuais) antes de calcular.
  A distribuição **sem vendas** já funciona só com % × metas + aporte; o
  que depende do total em R$ (modo com vendas, % após o aporte, aporte
  que alinha, cartão "aporte que resolve") espera uma base do momento em
  vez de calcular sobre a soma salva antiga — as colunas em R$ mostram
  "—" e a tela pede o total agora.
- **Registrar aporte** continua como atalho para aplicar a distribuição
  do momento aos valores salvos (prévia + confirmação + desfazer), sem
  prometer acompanhamento patrimonial: a soma resultante é referência, e
  no mês seguinte a posição pede conferência de novo. Sem vendas
  registra mesmo sem total (o delta é só o rateio do aporte); com
  vendas exige base do momento e recusa total de visualização diferente
  da soma salva (somaria valores de outra escala nos ativos).

### Adicionado

- **Valor total agora (opcional — só para visualizar)** no Painel, na
  tela de Aporte e no Simulador: digitar o total atual só para enxergar
  a distribuição em R$. É **efêmero** — vive só na memória da sessão,
  não é salvo, não entra no export/backup, não vira patrimônio oficial,
  não é somado com o aporte como verdade e não serve de base no mês
  seguinte; ao reabrir, o campo volta vazio. Em carteira só em %, ele
  destrava o modo com vendas e o % após o aporte sem inventar valores
  de ativo (registrar continua pedindo os valores reais).
- **"Conferi — usar soma salva nesta sessão"**: depois de conferir a
  posição (ou colar a posição/editar valores/registrar aporte), a soma
  salva vira a base das contas em R$ só naquela sessão.

### Testes

- Ampliados para 64: base do momento (reabrir sem confiar na soma
  velha, conferir nesta sessão, total de visualização vencendo a soma,
  inválidos ignorados), sem vendas independente do total, com vendas e
  % após o aporte sobre o total digitado, total de visualização fora do
  estado salvo/export (campo extra em arquivo é ignorado, carteira/
  planos/tolerâncias/tema intactos — a v2.3 não muda o formato salvo),
  registrar sem/com base e com total divergente, cartão "sem-base" e
  leitura de número digitado com ponto de milhar ("112.500" = 112500,
  como nos placeholders — antes virava 112,5).

## [2.2.0] — 2026-12-29

### Removido

- **Histórico/snapshots**: tela, navegação, salvamento de snapshots e os
  dados de histórico no estado deixaram de existir. A migração do estado
  antigo (v1–v3 → v4) descarta o histórico — mesmo corrompido — sem tocar
  em carteira, planos, tolerâncias e tema. O link antigo `#historico`
  cai no Painel.

### Adicionado

- **Registrar aporte feito** na tela de Aporte (sem vendas e com vendas):
  aplica a distribuição calculada aos valores dos ativos de uma vez, com
  prévia antes → depois, confirmação e **desfazer** (em memória, sem
  criar histórico). O aporte é zerado ao registrar, para não registrar o
  mesmo aporte duas vezes. Carteira só em % (sem valores em R$) pede os
  valores antes, em vez de inventar patrimônio.
- **Colar posição da corretora** em Ativos: cola texto/CSV, reconhece
  ativo + valor nos formatos brasileiros (`R$`, vírgula decimal, ponto de
  milhar, separadores `;`, vírgula e tab; quantidade/preço/%/data e linha
  de total não viram valor), casa por nome/ticker tolerante a caixa e
  acentos (ambíguo não chuta: vai para não reconhecidos), mostra prévia
  valor antigo → novo com os não reconhecidos e só aplica após confirmar,
  com desfazer. Offline: nada é enviado.
- **Cartão "aporte que resolve"** no Painel: quando um ativo passa da
  tolerância, diz quanto de aporte realinha sem vender e leva à tela de
  Aporte com o valor e a distribuição prontos. Ativo fora do plano com
  posição avisa que só vendendo resolve.

### Testes

- Ampliados para 50: migração v3 → v4 sem histórico (inclusive histórico
  corrompido), registrar aporte sem/com vendas + centavos exatos +
  recusa sem valores, cartão (aparece/não aparece/impossível) e parser
  da posição colada (formatos, separadores, lotes somados, ambíguo e
  desconhecido).

## [2.1.0] — 2026-12-29

### Alterado

- **Metas coerentes entre níveis (fonte única da verdade)**: a meta de
  cada ativo é a única meta guardada. Grupo, classificação (RF × RV),
  setor e moeda/dolarização são sempre a **soma derivada** das metas dos
  ativos daquele recorte — não existe mais meta independente por nível,
  então nenhum nível pode contradizer outro. Os avisos de divergência
  entre níveis e os botões de sincronizar/aplicar nível deixaram de
  existir (a divergência ficou impossível por construção).
- **Editar um nível superior** (ex.: Renda Fixa 70% → 80%) redistribui o
  novo total entre os ativos do recorte, proporcionalmente às metas
  atuais deles, com **prévia antes → depois por ativo** e confirmação.
  Na prévia dá para escolher **compensar nos demais ativos** (soma geral
  continua 100%) ou mexer só no recorte (a prévia mostra a soma
  resultante). Recorte sem ativo não aceita meta: cadastre um ativo antes.
- **Soma das metas** exibida na tela de Metas, com aviso se ≠ 100% e
  botão **normalizar para 100%** proporcional, também com prévia. Nunca
  há correção silenciosa.
- **Painel sem patrimônio manual**: patrimônio é sempre a soma dos
  valores em R$ dos ativos, automática. Painel reorganizado e enxuto
  (patrimônio/alinhamento em destaque, aporte editável ao lado, aviso de
  ativos sem valor). Com valores informados, o % atual de todos os
  ativos deriva dos valores (quem não tem valor conta 0%); sem nenhum
  valor, vale o % digitado, como na planilha.
- **Planos**: só o **Padrão** (RF 70 × RV 30) continua como exemplo
  embutido; o plano USMLE embutido foi removido do programa. Aplicar um
  plano desdobra nos ativos e todos os níveis acompanham por derivação.
  Novo botão **Salvar metas atuais como plano**, que captura a soma
  derivada por grupo.

### Migração (automática, sem apagar nada seu)

- Estado salvo/backups v1 e v2 são lidos e migrados para o formato v3:
  patrimônio manual e metas independentes por nível são descartados com
  segurança (prevalecem as metas dos ativos); ativos, planos do
  usuário, histórico, tolerâncias e tema ficam intactos.
- O plano USMLE só sai do estado salvo se for o embutido **intacto**
  (mesmo id e mesmos %); cópia editada ou plano seu com esse nome é
  preservado. Se ele era o plano ativo, o ativo volta para o Padrão.

### Testes

- Ampliados para 39: patrimônio = soma dos ativos, meta derivada de
  cada nível, redistribuição proporcional com/sem compensação,
  normalização, plano aplicado coerente em todos os níveis, salvar
  carteira como plano, migrações v1/v2 → v3 e ausência do USMLE
  embutido com Padrão presente.

## [2.0.0] — 2026-12-29

### Alterado

- **Novo nome: Prumo** (antes *Rebalanceia*) — como o fio de prumo que mostra
  se a parede está alinhada, o app mostra se a carteira está alinhada às
  metas. Nome, logo (fio de prumo em latão sobre verde-petróleo), título,
  PWA/manifest, ícones, README e pacote renomeados. As chaves de
  `localStorage` foram **mantidas** (`rebalanceia.*`) para não apagar a
  carteira de quem já usava o app.
- **Visual redesenhado** e navegação reorganizada pelo propósito: Painel →
  Metas (planos dentro) → Aporte → Ativos → Simulador → Histórico → Ajustes.
  O link antigo `#planos` continua abrindo a tela de Metas.
- Painel ganhou **índice de alinhamento** 0–100, dolarização atual × meta,
  maior posição e **aporte estimado para alinhar sem vender**.
- Tela de Aporte mostra o **% após o aporte** (sem vendas) e avisa quando
  alinhar sem vender é impossível (ativo fora do plano com posição).

### Adicionado

- **Metas editáveis por nível**: ativo, grupo/categoria, classificação
  RF × RV, setor e moeda/dolarização BRL × USD — cada nível com % atual ×
  meta editável na tabela, barra de desvio, checagem/semáforo por tolerância
  e distribuição do aporte (sem/com vendas).
- **Consistência entre níveis**: soma das metas ≠ 100%, meta do nível
  divergindo da soma dos ativos, classificação divergindo dos grupos e meta
  sem ativo no recorte geram aviso, com resolução nos dois sentidos —
  *aplicar o nível aos ativos* (reescala proporcional), *sincronizar a
  partir dos ativos* e *normalizar para 100%*. Nada é corrigido em silêncio.
- **Tolerância de moeda** editável (padrão 1,2; a planilha não tinha regra
  para moeda) e semáforo de dolarização.
- Aplicar um plano também atualiza as metas de grupo e classificação.
- **Migração automática v1 → v2**: dados salvos e backups JSON do nome
  antigo são lidos, ganham metas derivadas da soma dos % ideais dos ativos
  e a tolerância de moeda, sem alterar nenhum ativo.
- Testes ampliados: metas por nível, consistência, sincronização,
  normalização, alinhamento/aporte para alinhar e migração (29 testes).

## [1.0.0] — 2026-12-29

### Adicionado

- Site completo de rebalanceamento a partir da planilha de investimentos
  (ainda com o nome *Rebalanceia*): ativos (7 grupos, 18 setores +
  personalizados, BRL/USD, valor em R$ e/ou % atual, % ideal), patrimônio
  por soma ou manual e aporte.
- Rebalanceamento sem vendas (rateio proporcional ao déficit, fórmula J) e
  com vendas (`(P+A)·ideal − P·atual`, fórmula K), por ativo e agregado por
  grupo, classificação, setor e moeda.
- Checagem atual/ideal com semáforo e tolerâncias editáveis
  (1,1 / 1,2 / 1,3 / 1,5), alertando sobre e subalocação; ideal 0 com
  posição marcado como “fora do plano”.
- Planos Padrão (RF 70 × RV 30) e USMLE (RF 95 × RV 5), editáveis,
  duplicáveis e aplicáveis aos % ideais com prévia de desdobramento.
- Gráficos próprios em SVG/CSS, simulador de aportes/metas, histórico de
  snapshots, busca/filtros/ordenação de ativos e tema claro/escuro/sistema.
- Export/import JSON com validação rigorosa, backup automático, dados de
  exemplo da estrutura da planilha e apagar tudo com confirmação.
- PWA instalável e offline (manifest + service worker), sem fontes externas
  e sem nenhuma chamada de rede.
- Testes unitários dos cálculos e da validação; CI e deploy do GitHub Pages.
