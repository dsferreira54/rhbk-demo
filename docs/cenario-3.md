# Cenário 3 · Entregar cada guia ao prestador certo

**Tempo de apresentação · 5 minutos**

[Guia 0 · Conheça o universo da demonstração](guia-0.html) · [Cenário 2 · A mesma analista em duas operadoras](cenario-2.md)

## Briefing

**Lia trabalha na Clínica Rosa**, que atende pessoas com planos da **Operadora Vale**. Uma guia é o registro de um pedido de atendimento. Lia precisa consultar a guia 101, que sua clínica enviou à Vale. **Leo**, da Clínica Íris, também presta atendimento para a Vale. Ele usa o mesmo Portal com o mesmo papel de **prestador** e consulta as guias da Íris. A **Serra** é outra operadora, com sua própria fila.

## Prepare o ambiente

1. Abra o [Painel da Operadora](https://painel-operadora.INGRESS_DOMAIN/). Se ainda estiver como Sofia ou Marina, clique em **Sair** e aguarde **Boas-vindas**. Use **Encerrar sessão anterior** caso a tela de entrada preserve uma conta do ensaio.
2. Abra o Secret **rhbk-prestadores** no namespace **rhbk-demo** do OpenShift. Consulte **LIA_PASSWORD** e **LEO_PASSWORD** antes de compartilhar a janela. O deploy gera essas duas senhas para o laboratório.
3. Mantenha o Painel e o Portal na mesma janela e compartilhe essa janela com o público.

| Conta | Usuário | Senha |
| --- | --- | --- |
| Lia, Clínica Rosa | `lia` | `SENHA_LIA` |
| Leo, Clínica Íris | `leo` | `SENHA_LEO` |

## 1. Abra a guia da Lia

1. No Painel, clique em **Entrar com conta local**. Confira o título **Plataforma de Saúde**.
2. Digite `lia` e a senha da Lia. Se a tela pedir o usuário primeiro, avance até o campo de senha. Confirme e espere **Olá, Lia.** e **Operadora Vale**.
3. Clique em **Abrir Portal de Guias**. Na nova aba, a fila mostra **GUIA-DEMO-101** e **GUIA-DEMO-103**, ambas da Clínica Rosa.
4. Expanda **Diagnóstico da sessão** e mostre **Organização** `vale`, **Audiência da API** `guias-api` e **Papel** `prestador`.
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

## 3. Abra a guia 102 com Leo

1. Clique em **Sair** no Portal. Aguarde **Boas-vindas** no Painel.
2. Clique em **Entrar com conta local** e use `leo` com a senha do Leo. Confira **Olá, Leo.** e **Operadora Vale**.
3. Abra o Portal. A fila agora mostra apenas **GUIA-DEMO-102**. Abra a guia e mostre **Clínica Íris · Em análise**. Abra **Diagnóstico da sessão** e confirme que o papel também é **prestador**.
4. Termine com **Sair** para preparar o próximo ensaio.

## O que a implementação prova

O Portal mantém o token no servidor e valida assinatura, validade, emissor, audiência e cliente autorizado antes de avaliar cada consulta. A listagem e a consulta direta aplicam a mesma regra. A API JSON devolve a mesma resposta pública de indisponibilidade para uma guia desconhecida ou fora do escopo. O diagnóstico detalhado aparece somente na tela do ensaio para os IDs fictícios predefinidos.

Os vínculos entre as clínicas e as contas nesta demo são sintéticos e fixos. A política roda na aplicação. Uma integração real pode consultar os vínculos por identificador imutável do usuário e registrar as decisões em auditoria interna.
