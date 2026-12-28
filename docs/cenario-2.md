# Cenário 2 · A mesma analista em duas operadoras

**Tempo de apresentação · 5 minutos**

[Guia 0 · Conheça o universo da demonstração](guia-0.html) · [Cenário 1 · Marina e o login único](cenario-1.md)

## Briefing · Por que Sofia precisa trocar de operadora?

Imagine duas cooperativas de saúde que contrataram a mesma plataforma. A **Vale** administra os planos de um grupo de pessoas. A **Serra** administra outros planos. Cada uma recebe das clínicas pedidos de atendimento chamados **guias** e tem sua própria fila de trabalho.

**Sofia Silva** é analista de uma equipe que presta apoio às operadoras. Até ontem ela só atendia a Vale. Hoje a supervisora pediu que também ajudasse a Serra. A solicitação de Sofia já foi aprovada pela equipe responsável. Falta registrar esse vínculo no sistema.

Você vai interpretar duas pessoas. **Sofia** tenta mudar de operadora pelo Painel. **Quem administra a plataforma** adiciona a conta existente de Sofia aos membros da Serra no Keycloak. Depois você volta à janela de Sofia e tenta de novo.

```mermaid
flowchart LR
    A[Sofia na Vale] --> B[Solicita a Serra]
    B --> C[Recusa · permanece na Vale]
    C --> D[Admin inclui Sofia na Serra]
    D --> E[Sofia pede a Serra de novo]
    E --> F[Serra · guia 201]
    F --> G[Volta à Vale · guia 101]
```

> “A Marina usou uma conta em dois módulos. Agora a Sofia precisa usar o mesmo módulo para duas operadoras. Será que basta escolher Serra na tela?”

## Preparação · Deixe duas janelas prontas

Use a cópia `docs/cenario-2.local.md` criada por `./deploy.sh`. Nela, os links e as senhas das analistas correspondem ao cluster atual. No repositório, `INGRESS_DOMAIN` indica o domínio do cluster e os campos de senha são marcadores.

| Janela | Onde abrir | Usuário | Senha |
| --- | --- | --- | --- |
| Sofia · visitante ou anônima limpa | [Login local de Sofia](https://painel-operadora.INGRESS_DOMAIN/login?local) | `sofia` | `SENHA_SOFIA` |
| Administração · perfil normal | [Organizations do realm plataforma](https://rhbk-demo.INGRESS_DOMAIN/admin/master/console/#/plataforma/organizations) | Secret `rhbk-initial-admin`, campo `username` | Mesmo Secret, campo `password` |
| Bia · reserva em perfil separado | [Login local de Bia](https://painel-operadora.INGRESS_DOMAIN/login?local) | `bia` | `SENHA_BIA` |

1. Antes de compartilhar a tela, abra o console web do OpenShift. Em **Workloads → Secrets**, escolha o projeto `rhbk-demo` e abra `rhbk-initial-admin`. Revele os campos apenas para entrar no Console do Keycloak. É a conta administrativa do Keycloak da demo.
2. Na janela normal, use o link **Organizations** da tabela. Faça login. Confirme **Plataforma de Saúde** no alto à esquerda e `#/plataforma/organizations` no endereço. Se necessário, selecione o realm `plataforma` em **Manage realms** e abra **Organizations**.
3. Clique em **Operadora Serra → Members**. Espere ver `bia`. Se `sofia` já aparecer, execute a restauração no final deste guia. Volte a **Organizations** e deixe a lista das duas operadoras aberta.
4. No Painel ou no Portal do cenário anterior, clique em **Sair** e aguarde **Boas-vindas**. Copie o link **Login local de Sofia** para uma janela de visitante. Mantenha o guia e as senhas fora da janela compartilhada. Ao passar de Sofia para o administrador, troque a janela compartilhada também.

## 1. Entre como Sofia na Vale · 0:00–0:50

1. Abra o [login local de Sofia](https://painel-operadora.INGRESS_DOMAIN/login?local). Se começar pela página inicial do Painel, escolha **Entrar com conta local** na opção **Sofia, Bia e Ana**.
2. Confira **PLATAFORMA DE SAÚDE**. Digite `sofia` em **Username or email** e clique em **Sign In**. Na etapa seguinte, digite a senha da tabela e confirme. Se os dois campos aparecerem juntos, preencha ambos e confirme uma vez.
3. Mostre **Olá, Sofia.** e o selo **Operadora Vale**. Clique em **Diagnóstico da sessão** e aponte **Cliente OIDC** `painel-operadora`, **Organização** `vale` e **ID interno** `OP-01`. Guarde os primeiros caracteres de **Sessão SSO** para comparar depois.

> “Sofia já tem uma conta e está trabalhando pela Vale. Vamos pedir acesso à Serra usando essa mesma identidade.”

## 2. Mostre a primeira tentativa · 0:50–1:30

Clique em **Trocar operadora** e, no menu, em **Operadora Serra**. Aguarde o retorno ao Painel. Leia **Acesso à Operadora Serra indisponível**. O selo continua **Operadora Vale**.

> “A plataforma conhece a Sofia, mas ainda não conseguiu confirmar o vínculo com a Serra. O Painel manteve o acesso à Vale.”

A opção Serra é uma solicitação. O servidor só aceita a troca após receber do Keycloak o contexto solicitado. Mantenha a janela aberta.

## 3. Adicione a conta existente pelo Console · 1:30–2:50

1. Mude para a janela administrativa que ficou em **Organizations**. Mostre **Operadora Vale** e **Operadora Serra**.
2. Clique no nome **Operadora Serra** e abra a aba **Members**. A lista de membros mostra Bia. Sofia ainda está fora dela.
3. Clique em **Add member → Add realm user**. Essa opção permite selecionar alguém que já tem conta na plataforma. **Invite member** inicia outro fluxo.
4. Na janela **Add member**, localize a linha de usuário `sofia`, nome **Sofia Silva**. Marque somente a caixa dessa linha e clique em **Add**.
5. Espere o diálogo fechar e mostre `sofia` ao lado de `bia` na lista de membros da Serra. Se aparecer **Unmanaged**, a conta existe independentemente dessa organização.

> “Eu acabei de associar uma conta existente a uma segunda operadora. A Sofia continua com a mesma conta e a mesma senha.”

## 4. Repita a troca no mesmo Painel · 2:50–3:55

1. Volte à janela de Sofia. Ainda é esperado ver a última tentativa recusada. Clique novamente em **Trocar operadora → Operadora Serra** para solicitar uma nova autorização.
2. Confira **Olá, Sofia.** e o selo **Operadora Serra**. Abra **Diagnóstico da sessão**. Mostre o que mudou.

| Campo | Antes | Depois |
| --- | --- | --- |
| Cliente OIDC | `painel-operadora` | `painel-operadora` |
| Organização | `vale` | `serra` |
| ID interno | `OP-01` | `OP-02` |
| Escopo solicitado | `organization:vale` | `organization:serra` |
| Sessão SSO | Código inicial | Mesmo código neste ensaio |
| Sessão da aplicação | Código inicial | Novo código |

> “O Painel fez uma nova consulta ao Keycloak. Agora a resposta confirma a Serra. A mesma pessoa continua no mesmo aplicativo, trabalhando em nome de outra operadora.”

## 5. Mostre a fila e volte à Vale · 3:55–5:00

1. Clique em **Abrir Portal de Guias**. Na nova aba, mostre **Operadora Serra** e `GUIA-DEMO-201` da **Clínica Sol**. Esta é a fila fictícia da Serra.
2. Feche a aba do Portal e volte ao Painel. Clique em **Trocar operadora → Operadora Vale**.
3. Mostre o selo da Vale e o diagnóstico `vale`. Se houver tempo, abra novamente o Portal e aponte a guia 101 da Clínica Rosa apresentada no cenário 1.

> “Sofia passou a atender a Serra e continua atendendo a Vale. Agora que sabemos em nome de quem ela trabalha, como decidir quais guias pode consultar?”

A fila ilustra a mudança de contexto. As regras por prestador e por guia na API são o tema do cenário 3.

## Como restaurar o ponto de partida

1. No Console, confira **Plataforma de Saúde → Organizations → Operadora Serra → Members**. Verifique o nome da operadora antes de continuar.
2. Marque **somente a linha de `sofia`**. Clique em **Remove member**. Na versão ensaiada, o botão remove o vínculo imediatamente. Se a sua versão pedir confirmação, confira a seleção antes de confirmar. Mantenha Bia na Serra e Sofia na Vale.
3. Espere `sofia` desaparecer da lista da Serra. A conta continua em **Users**. No Painel, estando na Vale, peça a Serra mais uma vez. Confirme o aviso de acesso indisponível.
4. Clique em **Sair** no canto superior direito do Painel ou do Portal. Aguarde **Boas-vindas**. A saída encerra a sessão nos dois módulos. O vínculo de Sofia com a Serra só muda pelo Console.

O deploy preserva a associação opcional de Sofia à Serra. Remover o vínculo altera a próxima autorização. Uma aba aberta anteriormente pode continuar mostrando o conteúdo que já recebeu.

## Se algo sair diferente no palco

- **Usuário ou senha inválidos.** Confira o título da tela. Se aparecer **OPERADORA VALE**, você abriu o login de Marina. Volte ao [login local de Sofia](https://painel-operadora.INGRESS_DOMAIN/login?local) e confira **PLATAFORMA DE SAÚDE** antes de digitar a senha. Vale é a organização em que Sofia trabalha, mas a conta dela fica na plataforma.
- **Apareceu Marina ou Ana.** Clique em **Sair** e depois em **Entrar com conta local**. Se já estiver em **Boas-vindas**, use **Encerrar sessão anterior** antes de entrar e confirme se solicitado.
- **Serra abriu na primeira tentativa.** Confira os membros da Serra e restaure o estado inicial. Faça outra tentativa em uma sessão nova.
- **A troca continuou indisponível.** Confirme a presença de `sofia` em **Members** da Serra no realm `plataforma`. Inicie outra troca no Painel. Se a sessão de login expirou, entre novamente.
- **O Console está indisponível.** Mostre a gravação. Para continuar ao vivo, entre como `bia` em outro perfil pelo mesmo link de conta local e peça a Serra. Diga que Bia é uma segunda analista com os dois vínculos previamente configurados.

## Se perguntarem como funciona

O Painel solicita o escopo de uma organização por vez. O Keycloak valida a associação e o servidor confere a assinatura, o emissor, a audiência, a validade, a identidade, o papel e a organização do token. O alias confirmado é associado ao identificador interno da operadora. Os códigos de sessão da tela são resumos para comparação.

Na versão testada, a tentativa silenciosa sem o vínculo retornou `login_required`. Outras condições, como uma sessão expirada, também podem impedir a confirmação. Por isso o aviso informa que o acesso está indisponível. Para diagnosticar, consulte os membros no Console.

[Documentação do RHBK 26.4 sobre Organizations](https://docs.redhat.com/en/documentation/red_hat_build_of_keycloak/26.4/html/server_administration_guide/managing_organizations)
