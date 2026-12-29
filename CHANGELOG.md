# Changelog

Todas as mudanças relevantes do Rebalanceia, no formato
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [1.0.0] — 2026-12-29

### Adicionado

- Site completo de rebalanceamento a partir da planilha de investimentos:
  ativos (7 grupos, 18 setores + personalizados, BRL/USD, valor em R$ e/ou
  % atual, % ideal), patrimônio por soma ou manual e aporte.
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
