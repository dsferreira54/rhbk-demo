# Cenário 4 · Segundo fator para confirmar uma revisão

**Tempo de apresentação · 4 minutos**

[Guia 0 · O universo da demonstração](guia-0.html) · [Cenário 3 · Acesso por clínica](cenario-3.md)

## Briefing

Rafa Silva é auditor da Operadora Vale. A Vale administra planos de saúde e recebe das clínicas pedidos de atendimento chamados guias. A Clínica Rosa enviou a guia 103. A equipe precisa de um registro de que Rafa terminou a conferência. A decisão clínica e a autorização do atendimento ficam fora deste ensaio.

Rafa consulta a fila com a senha habitual. Para registrar a revisão, a Vale exige que ele também informe um código temporário. O Keycloak confere o código. O Portal verifica o nível de autenticação recebido e espera Rafa confirmar a ação.

## Preparação

1. Use a cópia privada `docs/cenario-4.local.md` gerada pelo deploy. O usuário é `rafa` e a senha do laboratório é `SENHA_RAFA`. Na cópia pública, a senha é um marcador.
2. Abra o [Autenticador de Rafa](rafa.local.html) no navegador, em uma janela separada. Ele simula o celular de Rafa. O cartão mostra seis dígitos e o tempo até a próxima troca, que acontece a cada 30 segundos.
3. Compartilhe apenas a janela das aplicações. Abra o [Painel da Operadora](https://painel-operadora.INGRESS_DOMAIN/). Se aparecer a conta anterior, clique em **Sair**. Se necessário, use **Encerrar sessão anterior** em **Boas-vindas**.

## 1. Consulte a fila com a senha

1. Clique em **Entrar com conta local** e confira **Plataforma de Saúde**. Digite `rafa` em **Username or email**, clique em **Sign In**, informe a senha e confirme. Se os campos estiverem juntos, preencha ambos.
2. Confira **Olá, Rafa.** e **Operadora Vale**. Clique em **Abrir Portal de Guias** e acompanhe a nova aba.
3. Clique em **GUIA-DEMO-103**. Aponte **Clínica Rosa · Revisão pendente**, **Auditor** e **ACR 1**. ACR indica a classe de autenticação informada pelo Keycloak. Neste laboratório, 1 corresponde à entrada com senha.

> “Rafa pode consultar a guia. A Vale exige uma segunda prova de identidade na hora de registrar a revisão.”

## 2. Peça o segundo fator

1. Clique em **Verificar identidade**. No Keycloak, confira o usuário `rafa` e o campo **One-time code**.
2. No autenticador, clique em **Copiar código**. Nos últimos cinco segundos, aguarde a renovação automática. Volte ao Keycloak, cole os seis dígitos em **One-time code** e clique em **Sign In**. Se o navegador bloquear a cópia, digite os seis números, incluindo os zeros iniciais.
3. De volta à guia 103, pare antes de clicar. Mostre **Identidade confirmada**, **ACR 2** e **Revisão pendente**.
4. Abra **Diagnóstico da sessão**. Mostre `auditor`, `vale`, a audiência `guias-api` e **ACR do token de acesso** `2`.

> “O código confirmou quem está no teclado. Rafa ainda precisa decidir se conclui a revisão.”

## 3. Registre a revisão

1. Clique em **Confirmar revisão**. Mostre **Revisão registrada** e o horário de Brasília.
2. Clique em **Voltar à fila**. A guia 103 agora indica **Revisão confirmada**.
3. Clique em **Sair** e feche a janela do autenticador. Uma nova sessão começa com a guia pendente.

## Se algo sair diferente

- **Código recusado**. Aguarde o próximo código, confira a hora automática do computador e tente novamente. Se abandonar o desafio, retorne à [guia 103](https://portal-guias.INGRESS_DOMAIN/guias/103) na mesma sessão. A revisão segue pendente.
- **Não aparece Verificar identidade**. Confira o usuário Rafa, a operadora Vale e a guia 103. Para repetir do início, clique em **Sair** e faça login novamente.
- **O autenticador pede a cópia privada**. Abra `rafa.local.html` na pasta `docs` do deploy atual. O arquivo `rafa.html` é o modelo público.

## Bastidores e limites

O cliente solicita ACR 2 como requisito essencial. O fluxo dos dois clientes da demo usa senha no primeiro nível e TOTP no segundo. O Portal valida o retorno OIDC, confere o ACR no ID token e no token de acesso e exige a mesma pessoa, sessão e organização. A API valida novamente o token, o papel de auditor e o vínculo com a operadora da guia. Uma tentativa direta com o nível inicial recebe HTTP 403.

A confirmação gera o evento `review_confirmed` no log do Portal. O registro fictício fica em memória, por sessão SSO, em uma réplica. A reinicialização do Portal descarta o estado. O deploy lê a chave TOTP do Secret `rhbk-auditor` e gera o autenticador local. A página calcula os códigos no navegador e funciona offline. Mantenha o arquivo e o roteiro privados. Quando trocar de cluster, use os arquivos do novo deploy.

Para validar no Chrome, execute `node tests/smoke/step-up.cjs`. Para consultar os eventos da demonstração, use `oc logs -n rhbk-demo deployment/portal-guias -c web | grep review_confirmed`.
