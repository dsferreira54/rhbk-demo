# Cenário 1 · Entrar com a conta da operadora e abrir dois módulos

**Tempo de palco · 5 minutos**

## Briefing · De quem é a conta que vamos usar?

**Joana** tem um plano de saúde. A **Vale** é a operadora, a organização que oferece esse plano e responde pela cobertura prevista no contrato. A **Clínica Rosa** é o prestador, o lugar onde Joana quer fazer um exame.

Na nossa história, o exame precisa de autorização prévia. **Lia**, da recepção da clínica, já enviou o pedido à Vale. O registro eletrônico desse pedido é uma **guia**. Na tela, ele aparece como `GUIA-DEMO-101`, com o status **Recebida**. O pedido chegou à Vale e ainda aguarda análise. Joana e o exame são o contexto narrado. A fila mostra apenas número, prestador e situação.

**Você vai entrar como Marina Silva, funcionária da Vale.** Ela começa no Painel da Operadora, a página de entrada da equipe, e abre o Portal de Guias para localizar o pedido. A Vale confirma quem é Marina uma vez e o segundo módulo aproveita a sessão. A decisão sobre o exame cabe à operadora em outra etapa.

> “A Clínica Rosa acabou de pedir autorização para um exame da Joana. Vamos acompanhar a Marina, que trabalha na operadora, enquanto ela procura esse pedido em outro sistema. Quantas vezes ela vai precisar se identificar?”

[Conheça os personagens e o caminho da guia no Guia 0](guia-0.html)

## Antes da reunião

1. Use a cópia `docs/cenario-1.local.md` gerada por `./deploy.sh` para o cluster atual. No arquivo de referência no GitHub, `INGRESS_DOMAIN` representa o domínio de aplicações do OpenShift.
2. Deixe este guia no seu monitor. Compartilhe a **janela** do navegador para que o público veja a troca de abas. Mantenha a barra de endereço visível.
3. Abra a janela da demonstração. Se já estiver no Painel ou no Portal com alguém conectado, clique em **Sair** no canto superior direito. Espere aparecer **Boas-vindas**. Você pode usar a mesma janela para o próximo ensaio.
4. Copie o endereço do [Painel da Operadora](https://painel-operadora.INGRESS_DOMAIN/) para essa janela. Espere a tela **Boas-vindas**. Deixe o Portal fechado até o passo 4.

| Conta fictícia | Onde digitar | Usuário | Senha |
| --- | --- | --- | --- |
| Marina Silva · fluxo principal | Operadora Vale | `marina` | `ValeDemo!2026` |
| Ana Silva · contingência | Plataforma de Saúde | `ensaio` | `Ensaio!2026` |

## 1. Comece pelo Painel · 0:00–0:40

Mostre o título **Painel da Operadora**. Explique que uma guia é o registro de uma solicitação de atendimento. Marina precisa ver quais solicitações aguardam análise.

> “Marina já tem uma conta na operadora. Quando a equipe recebe um módulo novo, ela consegue usá-lo com essa mesma conta?”

Clique no botão verde **Entrar com a Operadora Vale**. Aguarde o formulário antes de digitar.

## 2. Mostre quem valida a senha · 0:40–1:40

1. Aponte o cabeçalho **OPERADORA VALE**. Mostre o trecho `/realms/operadora-vale/` na barra de endereço. O encaminhamento pelo realm da plataforma é automático e pode passar rápido.
2. No campo **Username or email**, digite `marina`.
3. No campo **Password**, digite `ValeDemo!2026`. Clique em **Sign In**. Em português, os controles correspondem a usuário, senha e **Entrar**.
4. Aguarde o retorno automático ao Painel. Mostre **Olá, Marina.**, o nome **Marina Silva** no canto superior direito e **Operadora Vale**.

> “Quem conferiu a senha foi o provedor da Vale. O Keycloak da plataforma confia nessa identificação e abriu uma sessão para Marina. Essa integração entre provedores se chama identity brokering.”

No laboratório, dois realms da mesma instalação representam os dois provedores. A conta de Marina já está vinculada. O primeiro acesso durante a apresentação dispensa cadastro ou confirmação de perfil.

## 3. Marque os dados do primeiro módulo · 1:40–2:30

Clique em **Diagnóstico da sessão**, abaixo do cartão do Portal. Aponte **Cliente OIDC** e leia `painel-operadora`. Peça ao público que observe os primeiros caracteres das linhas **Sessão SSO** e **Sessão da aplicação**. Deixe o diagnóstico aberto.

> “Este é o identificador do Painel. Guardem esses dois códigos por um instante. Vamos descobrir o que o segundo módulo aproveita.”

Os códigos exibidos são resumos calculados para comparação. Eles mudam a cada novo ensaio em uma sessão limpa.

## 4. Abra o Portal de Guias · 2:30–3:35

1. No Painel, clique em **Abrir Portal de Guias**. O botão abre uma segunda aba. Se ela ficar em segundo plano, selecione-a. Se necessário, abra o [Portal de Guias](https://portal-guias.INGRESS_DOMAIN/) manualmente em outra aba **do mesmo perfil**.
2. Aponte a mudança do endereço de `painel-operadora` para `portal-guias`. Aguarde a tela **Fila de atendimento**. O formulário de senha só deve ter aparecido uma vez até aqui.
3. Mostre **Marina Silva**, **Operadora Vale** e as três guias. Use a primeira linha como exemplo. A `GUIA-DEMO-101` da Clínica Rosa está **Recebida**.

> “Marina já pode trabalhar na fila. O Portal pediu ao Keycloak que verificasse se havia uma sessão válida. Como havia, ela entrou diretamente.”

## 5. Compare as duas abas · 3:35–4:35

No Portal, abra **Diagnóstico da sessão**. Alterne entre as abas com o mouse. Se a janela for pequena, role até aparecerem as duas linhas de sessão.

| Campo | Painel | Portal | O que apontar |
| --- | --- | --- | --- |
| Cliente OIDC | `painel-operadora` | `portal-guias` | Dois registros de aplicação |
| Organização | `vale` | `vale` | Mesmo contexto de trabalho |
| Sessão SSO | Código A | Mesmo código A | A autenticação da plataforma foi aproveitada |
| Sessão da aplicação | Código B | Outro código C | Cada módulo criou a sua sessão |
| Emissor | Termina em `/realms/plataforma` | Mesmo emissor | Os dois módulos confiam na plataforma |

> “A senha foi digitada uma vez. O código SSO se repetiu e o código de cada aplicação mudou. Cada módulo consegue identificar Marina e manter sua própria sessão.”

## 6. Feche com uma pergunta · 4:35–5:00

> “Qual par de aplicações vocês escolheriam para repetir esse teste com o provedor de identidade da primeira operadora? E o que precisaria mudar quando chegasse uma segunda?”

A fila usa dados sintéticos. Este cenário demonstra autenticação federada e SSO. A autorização por guia faz parte de uma etapa posterior.

## Como repetir ou recuperar a apresentação

- **A tela da Vale foi pulada.** Clique em **Sair** no Painel ou no Portal. A saída encerra as sessões dos dois módulos, da plataforma e da Vale. Se já estiver em **Boas-vindas**, use **Encerrar sessão anterior** e confirme se solicitado. Clique em **Entrar com a Operadora Vale** para ver a tela de login novamente.
- **O Portal mostrou “Entre pelo Painel”.** Clique em **Voltar ao Painel**. Se houver uma conta conectada, clique em **Sair**. Repita o login e abra o Portal pelo botão. Abrir o Portal diretamente antes do login é uma forma de ensaiar esse caso.
- **O provedor Vale está indisponível.** Mostre a gravação do fluxo principal, se disponível. Avise que agora vai demonstrar apenas SSO com uma conta local. Em uma janela limpa, abra o Painel, clique em **Entrar com conta local** e confira o cabeçalho **PLATAFORMA DE SAÚDE**. Digite `ensaio`, clique em **Sign In**, informe `Ensaio!2026` na etapa de senha e confirme. Se os dois campos estiverem juntos, preencha ambos e confirme. Confira **Olá, Ana.** e repita os passos 3 a 5.
- **O ambiente foi recriado.** Rode `./deploy.sh` com a sessão do novo cluster. Abra a nova cópia local do guia para usar os endereços atualizados.

## Se a audiência pedir detalhes técnicos

O Painel envia `kc_idp_hint=vale` para o realm `plataforma`. A Vale autentica Marina e devolve o resultado ao broker. Cada módulo usa Authorization Code com PKCE S256, um callback HTTPS próprio em `/callback` e um cookie de sessão exclusivo do seu host. O Portal usa `prompt=none` para pedir a autorização silenciosa. O servidor valida os tokens e exibe só os campos selecionados. O vínculo com a organização `vale` e o papel `operacao-interna` em `guias-api` já estão preparados.
