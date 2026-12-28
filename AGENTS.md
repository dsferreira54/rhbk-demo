# RHBK demo

Este monorepo mantém um laboratório reutilizável de Red Hat build of Keycloak no OpenShift. A fase inicial entrega a plataforma. Desenvolva cada cenário em uma etapa própria, quando solicitado.

## Estrutura e responsabilidade

- `deploy.sh` usa a sessão ativa do oc para o bootstrap, trata as dependências entre Applications e valida o resultado.
- `gitops/bootstrap/` guarda os recursos iniciais do OpenShift GitOps, namespace da demo, RBAC e definição das Applications.
- `gitops/operators/` e `gitops/workloads/` são charts Helm reconciliados pelo Argo CD. O primeiro instala o operador do Keycloak. O segundo descreve a instância, o PostgreSQL e a exposição HTTPS.
- `apps/` é o chart dos módulos. Mantenha o código compartilhado em `apps/web/`, o provisionamento em `apps/provision/` e os manifests em `apps/templates/`. Registre o roteiro de cada cenário em `docs/`.
- Abra cada roteiro com um briefing curto, em linguagem de quem nunca trabalhou com planos de saúde. Diga quem está usando o sistema, para quem trabalha, o que acabou de acontecer e o que a pessoa precisa fazer. Ligue a cena ao Guia 0 e mantenha os exemplos coerentes com a tela.
- `tests/smoke/` concentra as verificações pós-deploy. Mantenha o README coerente com a fase implementada.
- Inclua **Sair** no cabeçalho de cada novo módulo autenticado. Integre o módulo ao logout do Keycloak e teste a troca de conta na mesma janela, inclusive com outra aba aberta.

## Fluxo de trabalho

1. Confira o estado do Git, as instruções aplicáveis e o destino do oc. Preserve mudanças do usuário e recursos de outros laboratórios.
2. Faça mudanças incrementais. Declare em Git o estado desejado e os procedimentos reproduzíveis para recursos gerados. Limite operações diretas no cluster ao bootstrap, diagnóstico e protótipos temporários.
3. Converta correções manuais em código. Se pausar a sincronização durante diagnóstico, restaure-a e confirme a reconciliação. Use sync waves dentro de cada Application. Para dependências entre Applications, valide prontidão explicitamente.
4. Execute validação de Bash e Helm e revise o diff antes de publicar. Organize commits lógicos. Quando autorizado a implantar, publique a revisão na branch acompanhada pelo Argo CD e confirme qual commit sincronizou.
5. Valide Applications Synced/Healthy, disponibilidade real dos recursos e smoke tests. Após mudanças no bootstrap, repita o deploy no mesmo cluster. Registre o que foi verificado e o que depende de novo cluster.

## Reutilização

- Use conteúdo genérico, dados fictícios e exemplos neutros. Exclua nomes de clientes, detalhes comerciais, dados pessoais, domínios específicos de clusters e material de reuniões de arquivos, exemplos, commits e logs publicados.
- Gere credenciais no ambiente de destino ou use Secrets existentes. Mantenha tokens, senhas, kubeconfigs e chaves fora do Git e das saídas compartilhadas. O cenário 1 tem uma exceção autorizada para as senhas públicas das personas fictícias `marina` e `ensaio`.
- Toda instalação deve funcionar após trocar de cluster. Derive o domínio de ingress via oc e use a StorageClass padrão. Preserve credenciais e dados entre reexecuções.
- Mantenha a demo isolada em `rhbk-demo`. Use permissões de escopo limitado. Deixe exclusão de dados e reset destrutivo para solicitação explícita.
