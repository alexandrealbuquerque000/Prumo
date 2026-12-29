# Segurança e privacidade

## Modelo de dados

O Prumo é um site estático, sem backend:

- **Sem contas e sem login.** Não há servidor recebendo dados.
- **Sem chamadas de rede** em tempo de uso: nenhum `fetch` para terceiros,
  nenhuma analytics, nenhuma fonte externa. O service worker só busca e
  guarda em cache os arquivos do próprio site (para funcionar offline).
- **Dados só no navegador**: a carteira fica em `localStorage`
  (chaves `rebalanceia.state.v1` e `rebalanceia.backup.v1`, mantidas do
  nome antigo para não apagar a carteira de quem já usava o app; o
  conteúdo atual é a v2, migrado automaticamente da v1). Quem tiver acesso ao navegador desbloqueado vê
  os dados — proteja o aparelho e exporte backups JSON para um lugar seguro.
- **Importação validada**: o JSON importado passa por validação rigorosa
  (tipos, grupos/moedas conhecidos, percentuais entre 0 e 100, ids únicos,
  versão suportada). Arquivo inválido é recusado sem tocar nos dados atuais.
  Ainda assim, só importe arquivos de fontes confiáveis.

## Relatar uma vulnerabilidade

Abra uma issue no repositório descrevendo o problema **sem** incluir dados
pessoais ou da sua carteira. Se for algo sensível, descreva o mínimo
necessário para reproduzir com dados fictícios.
