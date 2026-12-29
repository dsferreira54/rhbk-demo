# Cenário 5 · Identidade própria para a integração

## Briefing

No [Guia 0](guia-0.html), a clínica envia um pedido de atendimento à empresa que administra o plano de saúde. Esse pedido é a guia. A Clínica Rosa já enviou a guia 101 à Operadora Vale. O sistema da Vale precisa consultar o andamento para atualizar uma fila interna. Ele pode ler a resposta, mas a mudança de status cabe à equipe responsável.

Ana, funcionária da Vale, aciona o teste pelo Painel. Em produção, um agendador poderia disparar a consulta. Quem se identifica perante a API é o programa `integrador-vale`. O Keycloak emite um token para essa conta de serviço por meio do fluxo **Client Credentials**.

## Roteiro de quatro minutos

1. Abra o [Painel da Operadora](https://painel-operadora.INGRESS_DOMAIN/). Se houver outra conta, clique em **Sair**. Clique em **Entrar com conta local**. Em **Plataforma de Saúde**, use `ensaio` e `Ensaio!2026`. Se aparecer apenas o usuário, clique em **Sign In** para avançar. Confirme **Olá, Ana.** e **Operadora Vale**.
2. Clique em **Abrir integração**. Aponte a diferença entre Ana no cabeçalho e `integrador-vale` no primeiro bloco. A confirmação de identidade de Rafa, do cenário 4, fica fora desta consulta.
3. Clique em **Consultar status**. Mostre `GET /api/guias/101/status`, **HTTP 200**, **Recebida** e o ator reconhecido pela API. A autenticação do serviço acontece nos bastidores.
4. Abra **Diagnóstico da integração**. O cliente (`azp`) identifica quem pediu o token. A audiência (`aud`) indica qual API deve aceitá-lo. A operadora é `vale` e o papel é `guias-status-ler`.
5. Clique em **Tentar alterar status**. O integrador envia um PATCH para mudar o status para Em análise. Mostre **HTTP 403**. A API reconheceu o serviço e recusou a escrita. Clique em **Consultar status** de novo para conferir **Recebida**.
6. Se houver tempo, clique em **Consultar 201 da Serra**. A API devolve **HTTP 404** sem os dados da guia. Depois clique em **Usar token de relatórios**. O Keycloak emite um token para `relatorios-api`. A API de Guias recusa com **HTTP 401**. Abra o diagnóstico e compare o destino com `guias-api`.
7. Clique em **Sair**. Para repetir sem trocar a conta, clique em **Voltar ao Painel** e abra a integração novamente.

> Qual sistema de vocês precisa consultar uma guia sem depender da conta de um funcionário? Que operações ele deve poder realizar?

## Bastidores e limites

O Painel restringe os controles à operação interna da Vale. A cada clique seu backend pede um novo token usando a credencial do Secret `rhbk-integrador`. O Job de provisionamento e o Painel recebem essa credencial. O navegador e o Portal ficam sem acesso a ela. A API de status no Portal valida assinatura, emissor, validade, audiência, tipo, cliente, papel e operadora. O mapper do cliente inclui `operadora=vale`. O papel de realm é atribuído à conta de serviço e limitado pelo mapeamento de escopo. Os dois client scopes opcionais `destino-guias-api` e `destino-relatorios-api` definem audiências explícitas.

Os botões iniciam chamadas reais com dados fictícios. O resultado HTTP mostrado é o da API, separado da página do Painel. O contrato do integrador é somente leitura. A demonstração não implementa um gravador de status, um agendador nem uma API de relatórios. A guia 103 continua reservada para a revisão por sessão do cenário 4.

Se faltar o botão, confira a conta, a operadora e a conclusão da sincronização do módulo. Se a chamada falhar, confira a saúde do Portal e do Keycloak. Use `node tests/smoke/integration.cjs` com Playwright e Chrome para validar o fluxo e procure eventos `integration_status` no log do Portal.
