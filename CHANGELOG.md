# Changelog

Todas as mudanças relevantes do Prumo, no formato
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e
[versionamento semântico](https://semver.org/lang/pt-BR/).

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
