# Como contribuir

Obrigado pelo interesse! O Prumo é um projeto pessoal, mas correções e
melhorias são bem-vindas.

## Rodando localmente

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # testes unitários
npm run lint    # tipos (tsc --noEmit)
npm run build   # build de produção
```

## Regras da casa

- **100% local e offline**: nada de chamadas de rede, analytics, fontes
  externas ou segredos no código. Os dados do usuário vivem só no
  `localStorage`.
- **Cálculo é sagrado**: qualquer mudança em `src/lib/domain.ts`, `src/lib/goals.ts` ou
  `src/lib/validation.ts` precisa de teste cobrindo o caso. Arquivo de
  importação inválido nunca pode substituir os dados atuais.
- **Sem valores padrão forçados** nos formulários: campo vazio significa
  “não informado”.
- Comentários e textos da interface em **português (pt-BR)**.
- Confira o visual renderizado no computador e no celular antes de abrir o
  pull request.

## Fluxo

1. Abra uma issue descrevendo o problema ou a ideia (ou comente em uma
   existente).
2. Faça a mudança em uma branch, com testes verdes.
3. Abra o pull request preenchendo o template.
