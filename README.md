# ⚖️ Rebalanceia

**Rebalanceamento de investimentos 100% local e privado, direto no navegador.**

Sem login, sem servidor, sem rastreamento: seus dados ficam só no seu aparelho
(`localStorage`), o site funciona **offline** depois da primeira visita (PWA
instalável) e nenhuma chamada de rede é feita. Nasceu da planilha de gestão de
investimentos do Alexandre — mesmas fórmulas, mesmos grupos, setores,
tolerâncias e planos — com as fragilidades da planilha corrigidas.

## ✨ O que ele faz

- **Ativos** — cadastro, edição e exclusão com nome/ticker, grupo (Ações, ETFs,
  FIIs, Criptomoedas, Pré-fixada, Inflação, Pós-fixada), classificação derivada
  (Renda Fixa × Renda Variável), setor (os 18 da planilha + personalizados),
  moeda (BRL/USD), valor atual em R$ **e/ou** % atual, e % ideal. Busca,
  filtros e ordenação. Nenhum valor padrão forçado nos formulários.
- **Patrimônio e aporte** — patrimônio pela soma dos valores dos ativos ou
  manual (carteira só em %, como na planilha), mais o aporte a distribuir.
- **Rebalanceamento nos dois modos da planilha**
  - *Sem vendas (coluna J):* rateia o aporte entre quem está abaixo do ideal,
    proporcional ao déficit. Nunca vende.
  - *Com vendas (coluna K):* `K = (P+A)·ideal − P·atual`; negativo = vender,
    levando cada ativo ao ideal sobre o patrimônio pós-aporte.
  - Por ativo e agregado por **grupo, classificação, setor e moeda** (a
    distribuição sem vendas agregada não existia na planilha).
- **Checagem e tolerâncias** — razão atual/ideal com semáforo visual e
  tolerâncias editáveis (classificação 1,1 · grupo 1,2 · setor 1,3 · ativo
  1,5). Alerta **sobre e subalocação** (a planilha só alertava sobre), e
  ideal 0 com posição vira “fora do plano” em vez de checagem 0 mascarada.
- **Planos de alocação** — **Padrão** (RF 70% × RV 30%) e **USMLE**
  (RF 95% × RV 5%) prontos, editáveis, duplicáveis e com criação de planos
  novos. Aplicar um plano desdobra o % por grupo nos % ideais dos ativos,
  com prévia e aviso de % não alocado quando falta ativo no grupo.
- **Gráficos próprios** em SVG/CSS (donut, barras atual × ideal, linha de
  evolução) — nenhuma biblioteca de gráficos.
- **Simulador** de aportes futuros e metas, incluindo a alocação projetada
  se os aportes forem dirigidos sem vendas.
- **Histórico** de snapshots da carteira, com comparação e evolução do
  patrimônio.
- **Dados sob seu controle** — exportar/importar JSON com **validação
  rigorosa** (arquivo inválido nunca substitui seus dados), backup automático
  antes de operações destrutivas, dados de exemplo opcionais (estrutura da
  planilha, sem valores pessoais) e apagar tudo com confirmação.
- **Tema claro/escuro/sistema**, responsivo para computador e celular.

## 🚀 Como rodar

Pré-requisito: Node.js 22+.

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:3000
npm test           # testes unitários dos cálculos e da validação
npm run lint       # conferência de tipos (tsc --noEmit)
npm run build      # build de produção em dist/
npm run preview    # prévia do build
```

### Publicar no GitHub Pages

O workflow `.github/workflows/deploy-pages.yml` publica automaticamente a cada
push na `main` (ative em *Settings → Pages → Source: GitHub Actions*). A base
do site é `/Rebalanceia/` por padrão e pode ser trocada com a variável de
ambiente `VITE_BASE_PATH` (ex.: `VITE_BASE_PATH=/ npm run build` para servir
na raiz de um domínio próprio).

## 🧮 Fórmulas

O detalhamento está em [`docs/CALCULOS.md`](docs/CALCULOS.md). Resumo, com
`P` = patrimônio atual e `A` = aporte:

| Cálculo | Fórmula |
|---|---|
| Diferença | `ideal − atual` (pontos percentuais) |
| Sem vendas | `A × déficit ÷ Σ déficits positivos` (só quem está abaixo do ideal) |
| Com vendas | `(P + A) × ideal − P × atual` (negativo = vender) |
| Checagem | `atual ÷ ideal` (1,00 = no alvo; ideal 0 com posição = fora do plano) |

## 🔒 Privacidade

- Nenhuma conta, nenhum servidor, nenhuma analytics, nenhuma fonte externa.
- Os dados vivem em `localStorage` (`rebalanceia.state.v1`); apagar os dados
  do navegador apaga a carteira — exporte o backup JSON de vez em quando.
- O service worker só guarda em cache os arquivos do próprio site, para abrir
  offline. Veja [`SECURITY.md`](SECURITY.md).

> Ferramenta de organização pessoal. Não é recomendação de investimento.

## 🗂️ Estrutura

```
src/
  types.ts              tipos e taxonomia (grupos, setores, moedas)
  lib/
    domain.ts           núcleo de cálculo (puro e testado)
    validation.ts       validação rigorosa do JSON importado
    storage.ts          localStorage, planos padrão e dados de exemplo
    format.ts           formatação pt-BR e leitura de números
    *.test.ts           testes (node --test via tsx)
  components/           telas (Painel, Ativos, Rebalancear, Planos,
                        Simulador, Histórico, Ajustes), gráficos e UI
public/
  manifest.webmanifest  PWA instalável
  sw.js                 service worker offline
  icons/                ícones do app
```

Stack: React 19, Vite, TypeScript, Tailwind CSS 4 e lucide-react.

## 📄 Licença

[MIT](LICENSE). Contribuições são bem-vindas — veja
[`CONTRIBUTING.md`](CONTRIBUTING.md) e o histórico em
[`CHANGELOG.md`](CHANGELOG.md).
