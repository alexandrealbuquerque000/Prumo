# Changelog

Todas as mudanças relevantes do Prumo, no formato
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e
[versionamento semântico](https://semver.org/lang/pt-BR/).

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
