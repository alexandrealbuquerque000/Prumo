# 🧭 Prumo

**Sua carteira no prumo: metas claras, aporte certo, sem vender à toa.**

O Prumo alinha sua carteira às metas que você definiu — por **ativo, grupo,
classificação (Renda Fixa × Renda Variável), setor e moeda/dolarização
(BRL × USD)** — distribuindo cada aporte novo para quem está abaixo da meta,
sem precisar vender nada. 100% local e privado, direto no navegador: sem
login, sem servidor, sem rastreamento, funciona **offline** depois da
primeira visita (PWA instalável) e nenhuma chamada de rede é feita.

Nasceu da planilha de gestão de investimentos do Alexandre — mesmas fórmulas,
grupos, setores, tolerâncias e planos — com as fragilidades da planilha
corrigidas. Chamava-se *Rebalanceia* na v1; virou **Prumo** na v2, como o fio
de prumo que mostra se a parede está alinhada: aqui, quem fica alinhado é a
carteira.

## ✨ O que ele faz

- **Painel** — patrimônio (soma dos ativos ou manual), aporte, **índice de
  alinhamento** 0–100, RF × RV, dolarização atual × meta, maior posição,
  **aporte estimado para alinhar sem vender** e alertas de tolerância.
- **Metas por nível** — % ideal editável direto na tabela para ativo, grupo,
  classificação, setor e moeda, cada nível com % atual × meta, barra de
  desvio, checagem (atual ÷ meta), semáforo por tolerância e distribuição do
  aporte. **Consistência entre níveis** conferida o tempo todo: soma ≠ 100%,
  meta do nível divergindo da soma dos ativos, classificação divergindo dos
  grupos e meta sem ativo viram aviso — com resolução nos dois sentidos
  (*aplicar o nível aos ativos*, *sincronizar a partir dos ativos*,
  *normalizar para 100%*), nunca correção silenciosa.
- **Planos de alocação** (dentro de Metas) — **Padrão** (RF 70% × RV 30%) e
  **USMLE** (RF 95% × RV 5%) prontos, editáveis, duplicáveis e novos. Aplicar
  desdobra o % por grupo nos ativos e atualiza as metas de grupo e
  classificação, com prévia e aviso de % não alocado.
- **Aporte nos dois modos da planilha**
  - *Sem vendas (coluna J):* rateia o aporte entre quem está abaixo da meta,
    proporcional ao déficit. Nunca vende. Mostra o **% após o aporte**.
  - *Com vendas (coluna K):* `K = (P+A)·ideal − P·atual`; negativo = vender.
  - Por ativo e agregado por grupo, classificação, setor e moeda, com resumo
    copiável para executar na corretora.
- **Checagem e tolerâncias** editáveis por nível (classificação 1,1 · grupo
  1,2 · setor 1,3 · ativo 1,5 · moeda 1,2), alertando **sobre e
  subalocação**; meta 0 com posição vira “fora do plano”, sem mascarar.
- **Ativos** — nome/ticker, grupo, classificação derivada, setor (18 da
  planilha + personalizados), moeda, valor em R$ e/ou % atual e % ideal.
  Busca, filtros e ordenação. Nenhum valor padrão forçado nos formulários.
- **Simulador** de aportes futuros e metas, com a alocação projetada se os
  aportes forem dirigidos sem vendas; **Histórico** de snapshots com
  comparação e evolução do patrimônio.
- **Dados sob seu controle** — exportar/importar JSON com **validação
  rigorosa** (arquivo inválido nunca substitui seus dados; backups da v1 são
  importados e migrados), backup automático antes de operações destrutivas,
  exemplo opcional sem valores pessoais e apagar tudo com confirmação.
- **Tema claro/escuro/sistema**, responsivo para computador e celular,
  gráficos próprios em SVG/CSS (nenhuma biblioteca de gráficos).

## 🚀 Como rodar

Pré-requisito: Node.js 22+.

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:3000
npm test           # testes unitários (cálculos, metas, migração, validação)
npm run lint       # conferência de tipos (tsc --noEmit)
npm run build      # build de produção em dist/
npm run preview    # prévia do build
```

### Publicar no GitHub Pages

O workflow `.github/workflows/deploy-pages.yml` publica automaticamente a cada
push na `main` (ative em *Settings → Pages → Source: GitHub Actions*). A base
do site é `/Prumo/` por padrão (nome do repositório) e pode ser trocada com a
variável de ambiente `VITE_BASE_PATH` (ex.: `VITE_BASE_PATH=/ npm run build`
para servir na raiz de um domínio próprio).

## 🧮 Fórmulas

O detalhamento está em [`docs/CALCULOS.md`](docs/CALCULOS.md). Resumo, com
`P` = patrimônio atual e `A` = aporte:

| Cálculo | Fórmula |
|---|---|
| Desvio | `meta − atual` (pontos percentuais) |
| Sem vendas | `A × déficit ÷ Σ déficits positivos` (só quem está abaixo da meta) |
| Com vendas | `(P + A) × meta − P × atual` (negativo = vender) |
| Checagem | `atual ÷ meta` (1,00 = na meta; meta 0 com posição = fora do plano) |
| Alinhamento | `100 − ½ Σ \|atual − meta\|` dos ativos |
| Aporte p/ alinhar s/ vender | `max P·(atual/meta − 1)` entre os sobrealocados |

## 🔒 Privacidade

- Nenhuma conta, nenhum servidor, nenhuma analytics, nenhuma fonte externa.
- Os dados vivem em `localStorage` nas chaves `rebalanceia.state.v1` /
  `rebalanceia.backup.v1` — mantidas do nome antigo de propósito, para a
  troca de nome não apagar a carteira de quem já usava o app; o conteúdo
  migrou da v1 para a v2 automaticamente. Apagar os dados do navegador apaga
  a carteira — exporte o backup JSON de vez em quando.
- O service worker só guarda em cache os arquivos do próprio site, para abrir
  offline. Veja [`SECURITY.md`](SECURITY.md).

> Ferramenta de organização pessoal. Não é recomendação de investimento.

## 🗂️ Estrutura

```
src/
  types.ts              tipos, taxonomia e metas por nível
  lib/
    domain.ts           núcleo de cálculo (puro e testado)
    goals.ts            metas por nível, consistência e sincronização
    validation.ts       validação rigorosa + migração v1 → v2
    storage.ts          localStorage, planos padrão e dados de exemplo
    format.ts           formatação pt-BR e leitura de números
    *.test.ts           testes (node --test via tsx)
  components/           telas (Painel, Metas+Planos, Aporte, Ativos,
                        Simulador, Histórico, Ajustes), gráficos e UI
public/
  manifest.webmanifest  PWA instalável
  sw.js                 service worker offline
  icons/                ícones do app (fio de prumo)
```

Stack: React 19, Vite, TypeScript, Tailwind CSS 4 e lucide-react.

## 📄 Licença

[MIT](LICENSE). Contribuições são bem-vindas — veja
[`CONTRIBUTING.md`](CONTRIBUTING.md) e o histórico em
[`CHANGELOG.md`](CHANGELOG.md).
