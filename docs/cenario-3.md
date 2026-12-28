# Cenário 3 · Entregar cada guia ao prestador certo

**Tempo de apresentação · 7 minutos**

[Guia 0 · Conheça o universo da demonstração](guia-0.html) · [Cenário 2 · A mesma analista em duas operadoras](cenario-2.md)

## Briefing

**Lia trabalha na Clínica Rosa**, que atende pessoas com planos da **Operadora Vale**. Uma guia é o registro de um pedido de atendimento. Lia precisa consultar a guia 101, que sua clínica enviou à Vale. **Leo**, da Clínica Íris, também presta atendimento para a Vale. Ele usa o mesmo Portal com o mesmo papel de **prestador** e consulta as guias da Íris. A **Serra** é outra operadora, com sua própria fila.

Hoje Lia vai cobrir um turno na Íris. A equipe responsável já aprovou o acesso temporário. Você interpreta Lia, o administrador que concede e retira esse acesso e, ao final, Leo. Acompanhe a guia 102 da Íris nas três etapas.

## Prepare duas janelas

1. Abra o [Painel da Operadora](https://painel-operadora.INGRESS_DOMAIN/). Se ainda estiver como Sofia ou Marina, clique em **Sair** e aguarde **Boas-vindas**. Use **Encerrar sessão anterior** caso a tela de entrada preserve uma conta do ensaio.
2. Abra `docs/cenario-3.local.md`, gerado pelo deploy, para consultar as senhas da tabela. Elas também estão no Secret `rhbk-prestadores` do namespace `rhbk-demo`.
3. Em outro perfil do navegador, abra [Groups no Console do Keycloak](https://rhbk-demo.INGRESS_DOMAIN/admin/master/console/#/plataforma/groups). Use os campos `username` e `password` do Secret `rhbk-initial-admin` do mesmo namespace. Faça login antes de compartilhar. Selecione o realm `plataforma`, exibido como **Plataforma de Saúde**.
4. No Console em inglês, clique nos nomes **clinicas → vale → iris** e na aba **Members**. Confira que Leo aparece e Lia ainda está fora desse grupo. Se ela já estiver lá, confirme a origem do vínculo antes de alterá-lo. Mantenha o guia e as credenciais fora da tela compartilhada.

| Conta | Usuário | Senha |
| --- | --- | --- |
| Lia, Clínica Rosa | `lia` | `SENHA_LIA` |
| Leo, Clínica Íris | `leo` | `SENHA_LEO` |

## 1. Abra a guia da Lia

1. No Painel, clique em **Entrar com conta local**. Confira o título **Plataforma de Saúde**.
2. Digite `lia` e a senha da Lia. Se a tela pedir o usuário primeiro, avance até o campo de senha. Confirme e espere **Olá, Lia.** e **Operadora Vale**.
3. Clique em **Abrir Portal de Guias**. Na nova aba, a fila mostra **GUIA-DEMO-101** e **GUIA-DEMO-103**, ambas da Clínica Rosa.
4. Mostre **Grupos de clínicas no token** com `/clinicas/vale/rosa`. Expanda **Diagnóstico da sessão** e mostre **Organização** `vale`, **Audiência da API** `guias-api`, **Papel** `prestador` e **groups · token de acesso**. Anote o resumo de **Sessão SSO**.
5. Clique em **GUIA-DEMO-101**. Mostre **Clínica Rosa · Recebida**. Abra **Diagnóstico do ensaio** e aponte **HTTP 200**. Clique em **Voltar à fila**.

> “O Keycloak confirmou a identidade, a operadora e o papel de Lia. A aplicação conferiu o vínculo dela com a clínica que enviou a guia.”

## 2. Teste duas recusas com a mesma conta

1. Na área **Verificação de permissões**, clique em **Consultar 102**. A tela mostra **Guia indisponível**. Abra **Diagnóstico do ensaio** para mostrar **HTTP 404** e **fora do vínculo com a clínica**. Volte à fila.
2. Clique em **Consultar 201**. Mostre a mesma mensagem. Abra **Diagnóstico do ensaio** para ver **HTTP 404** e **fora da operadora**. Volte à fila.

| Consulta | O que a API verifica | Resultado |
| --- | --- | --- |
| 101 | Vale e Clínica Rosa | 200 |
| 102 | Vale e Clínica Íris | 404 |
| 201 | Serra e Clínica Sol | 404 |

> “O papel prestador continua igual nas três consultas. Os vínculos com a clínica e com a operadora determinam quais registros a Lia pode abrir.”

## 3. Conceda acesso temporário no Console

1. Mostre a janela administrativa. Para explicar a origem do campo `groups`, abra **Clients → portal-guias → Client scopes** na aba do cliente. Entre em **portal-guias-dedicated → Grupos de clínicas**. Mostre **Group Membership**, **Token Claim Name** `groups`, **Full group path** e **Add to access token** ligados. As opções já estão provisionadas.
2. Vá a **Groups → clinicas → vale → iris → Members**. Clique em **Add member**. Marque somente `lia` e clique em **Add**. Confira Lia e Leo na lista.
3. Volte ao Portal da Lia. A tela ainda reflete o token emitido antes da concessão. Clique em **Atualizar permissões** para obter outro token usando o SSO existente.
4. Mostre os caminhos `/clinicas/vale/iris` e `/clinicas/vale/rosa`, a nova linha 102 e o mesmo resumo de **Sessão SSO**. Clique em **GUIA-DEMO-102** e expanda **Diagnóstico do ensaio**. Mostre **HTTP 200**. Volte à fila e confirme que **Consultar 201** continua indisponível. Volte à fila.

> “Lia continua como prestadora na Vale. O novo token informa o segundo vínculo, e a API passa a liberar a guia da Íris sem reiniciar a aplicação.”

## 4. Retire o vínculo e confira a recusa

1. Em **Members** do grupo `iris`, abra o menu de três pontos **na linha de lia**. Clique em **Leave**. Na versão ensaiada a remoção é imediata. Confira que Leo segue na Íris. Preserve a associação da Lia à Rosa.
2. No Portal da Lia, clique de novo em **Atualizar permissões**. A fila volta a ter 101 e 103. Clique em **Consultar 102** e confira **Guia indisponível**.
3. A alteração no Console afeta os próximos tokens. A API pode continuar aceitando os vínculos de um token anterior até sua expiração. O botão inicia nova autorização OIDC silenciosa com `prompt=none` e substitui a sessão local do Portal. Se a sessão SSO expirar, entre novamente pelo Painel.

## 5. Abra a guia 102 com Leo

1. Clique em **Sair** no Portal. Aguarde **Boas-vindas** no Painel.
2. Clique em **Entrar com conta local** e use `leo` com a senha do Leo. Confira **Olá, Leo.** e **Operadora Vale**.
3. Abra o Portal. A fila agora mostra apenas **GUIA-DEMO-102**. Abra a guia e mostre **Clínica Íris · Em análise**. Abra **Diagnóstico da sessão** e confirme que o papel também é **prestador**.
4. Termine com **Sair** para preparar o próximo ensaio.

## O que a implementação prova

O Portal mantém o token no servidor e valida assinatura, validade, emissor, audiência e cliente autorizado antes de avaliar cada consulta. A listagem e a consulta direta aplicam a mesma regra. A API JSON devolve a mesma resposta pública de indisponibilidade para uma guia desconhecida ou fora do escopo. O diagnóstico detalhado aparece somente na tela do ensaio para os IDs fictícios predefinidos.

Para o papel `prestador`, a API exige que o caminho completo `/clinicas/<operadora>/<clinica>` da guia conste no array `groups` do token de acesso e que a organização ativa corresponda à operadora da guia. Grupos pais e caminhos parciais não autorizam a consulta. As guias continuam sendo dados fictícios do laboratório.

Na primeira configuração de cada grupo, o Job lê `initialClinicGroups` em `apps/values.yaml`. O atributo `demo.seeded` registra o fim da carga inicial. As próximas sincronizações preservam as alterações de membros feitas no Console.
