# 🧭 Prumo

**Sua carteira no prumo: metas claras, aporte certo, sem vender à toa.**

O Prumo alinha sua carteira às metas que você definiu — por **ativo, grupo,
classificação (Renda Fixa × Renda Variável), setor e moeda/dolarização
(BRL × USD)**, sempre coerentes entre si — distribuindo cada aporte novo
para quem está abaixo da meta, sem precisar vender nada. **Não guarda
patrimônio oficial**: o total varia com o mercado e qualquer base salva
envelhece, então o foco é o rebalanceamento do momento — % atuais ×
metas + o aporte de agora. 100% local e privado, direto no navegador: sem
login, sem servidor, sem rastreamento, funciona **offline** depois da
primeira visita (PWA instalável) e nenhuma chamada de rede é feita.

Nasceu da planilha de gestão de investimentos do Alexandre — mesmas fórmulas,
grupos, setores, tolerâncias e planos — com as fragilidades da planilha
corrigidas. Chamava-se *Rebalanceia* na v1; virou **Prumo** na v2, como o fio
de prumo que mostra se a parede está alinhada: aqui, quem fica alinhado é a
carteira.

## ✨ O que ele faz

- **Painel** — aporte do momento editável, **valor total agora (opcional,
  só para visualizar)**, **índice de alinhamento** 0–100, RF × RV,
  dolarização atual × meta, maior posição e alertas de tolerância. Sem
  patrimônio oficial guardado: a soma dos valores salvos é só referência
  a conferir, e ao reabrir um aviso leve pede conferir/atualizar a
  posição (% atuais) antes de calcular — sem travar nada. Quando algo
  passa da tolerância, aparece o cartão **"aporte que resolve"**: quanto
  de aporte realinha sem vender sobre a base do momento (ou o pedido do
  total agora, se ainda não houver base), com botão que já abre a tela de
  Aporte com esse valor e a distribuição pronta.
- **Metas coerentes entre níveis** — a meta de cada **ativo** é a fonte
  única da verdade; grupo, classificação, setor e moeda são a **soma
  derivada** das metas dos ativos daquele recorte, então nunca se
  contradizem. Cada nível mostra % atual × meta, barra de desvio, checagem
  (atual ÷ meta), semáforo por tolerância e distribuição do aporte.
  Editar um nível superior redistribui o novo total entre os ativos dele
  (proporcional às metas atuais), com **prévia antes → depois** e opção de
  compensar nos demais ativos para a soma continuar 100%. Soma das metas
  ≠ 100% gera aviso e botão de **normalizar** com prévia — nunca correção
  silenciosa.
- **Planos de alocação** (dentro de Metas) — **Padrão** (RF 70% × RV 30)
  como exemplo embutido, editável e duplicável, mais os seus planos.
  Aplicar desdobra o % por grupo nos ativos (todos os níveis acompanham
  por derivação), com prévia e aviso de % não alocado. **Salvar metas
  atuais como plano** captura a soma derivada por grupo.
- **Aporte nos dois modos da planilha**
  - *Sem vendas (coluna J):* rateia o aporte entre quem está abaixo da meta,
    proporcional ao déficit. Nunca vende — e nem precisa do total: só
    % atuais × metas + aporte. Mostra o **% após o aporte** quando há
    base do momento.
  - *Com vendas (coluna K):* `K = (P+A)·ideal − P·atual`; negativo = vender.
    Precisa de uma **base do momento** para o `P`: o **valor total agora
    (só para visualizar)** — efêmero, nunca salvo, some ao fechar — ou a
    soma dos valores salvos **conferida nesta sessão**. Sem base, as
    colunas em R$ mostram "—" em vez de calcular sobre total velho.
  - Por ativo e agregado por grupo, classificação, setor e moeda, com resumo
    copiável para executar na corretora.
  - **Registrar aporte feito** (nos dois modos): atalho para depois de
    executar aplicar a distribuição aos valores salvos de uma vez, com
    prévia antes → depois, confirmação e **desfazer** — sem criar
    histórico e sem virar acompanhamento patrimonial (no mês seguinte,
    confira a posição de novo).
- **Checagem e tolerâncias** editáveis por nível (classificação 1,1 · grupo
  1,2 · setor 1,3 · ativo 1,5 · moeda 1,2), alertando **sobre e
  subalocação**; meta 0 com posição vira “fora do plano”, sem mascarar.
- **Ativos** — nome/ticker, grupo, classificação derivada, setor (18 da
  planilha + personalizados), moeda, valor em R$ e/ou % atual e % ideal.
  Busca, filtros e ordenação. Nenhum valor padrão forçado nos formulários.
  **Colar posição da corretora**: cole o texto/CSV da posição (formatos
  brasileiros — `R$`, vírgula decimal, ponto de milhar, `;`/tab/vírgula),
  o Prumo casa nome/ticker com os ativos cadastrados (tolerante a caixa e
  acentos), mostra a prévia valor antigo → novo e as linhas não
  reconhecidas, e só aplica após confirmar. Tudo offline, nada é enviado.
- **Simulador** de aportes futuros e metas, com a alocação projetada se os
  aportes forem dirigidos sem vendas.
- **Dados sob seu controle** — exportar/importar JSON com **validação
  rigorosa** (arquivo inválido nunca substitui seus dados; backups antigos
  são importados e migrados), backup automático antes de operações destrutivas,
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
`P` = base do momento (total agora só para visualizar ou soma salva
conferida nesta sessão — nunca patrimônio oficial guardado) e `A` = aporte:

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
  migrou automaticamente até o formato atual (v4, Prumo 2.2+; a v2.3 não
  mudou o formato salvo), descartando patrimônio manual, metas
  independentes por nível e o histórico de snapshots (removido na v2.2)
  sem tocar na carteira, nos planos, nas tolerâncias nem no tema. O
  valor total agora (só para visualizar, v2.3) vive só na memória da
  sessão: nunca é gravado, exportado nem usado como base no mês seguinte. Apagar os dados do navegador apaga
  a carteira — exporte o backup JSON de vez em quando.
- O service worker só guarda em cache os arquivos do próprio site, para abrir
  offline. Veja [`SECURITY.md`](SECURITY.md).

> Ferramenta de organização pessoal. Não é recomendação de investimento.

## 🗂️ Estrutura

```
src/
  types.ts              tipos e taxonomia
  lib/
    domain.ts           núcleo de cálculo + plano Padrão (puro e testado)
    goals.ts            metas derivadas, redistribuição e normalização
    validation.ts       validação rigorosa + migração v1–v3 → v4
    moment.ts           base do momento: total só para visualizar (efêmero)
    operations.ts       registrar aporte feito + cartão "aporte que resolve"
    position.ts         parser da posição colada da corretora (offline)
    storage.ts          localStorage e dados de exemplo
    format.ts           formatação pt-BR e leitura de números
    *.test.ts           testes (node --test via tsx)
  components/           telas (Painel, Metas+Planos, Aporte, Ativos,
                        Simulador, Ajustes), colar posição, gráficos e UI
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
