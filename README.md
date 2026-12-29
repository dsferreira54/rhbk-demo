# Red Hat build of Keycloak no OpenShift

Para conhecer a história da demonstração, abra o [Guia 0](docs/guia-0.html) no navegador após clonar o repositório. Acompanhe Joana da recepção da clínica até a fila de trabalho da operadora. O guia funciona localmente antes de instalar o ambiente.

Laboratório GitOps para clusters descartáveis. O [cenário 1](docs/cenario-1.md) demonstra brokering OIDC e SSO entre o Painel da Operadora e o Portal de Guias. Após o deploy, abra `docs/cenario-1.local.md` para seguir o roteiro com os links do cluster e as credenciais públicas de demonstração.

O [cenário 2](docs/cenario-2.md) mostra como conceder uma segunda organização a Sofia pelo Console do Keycloak. O deploy gera `docs/cenario-2.local.md` com links e senhas locais das analistas. O arquivo fica fora do Git. Em instalações da primeira versão, execute `./deploy.sh` para criar o Secret `rhbk-analistas` necessário ao Job.

O [cenário 3](docs/cenario-3.md) usa grupos hierárquicos do Keycloak e o mapper **Group Membership** do cliente `portal-guias`. A API verifica o caminho da clínica no campo `groups` do token de acesso ao listar ou abrir guias. Para demonstrar uma concessão e uma revogação, altere a associação da Lia à Íris no Console e clique em **Atualizar permissões** no Portal a cada mudança. O Portal recebe um novo token via SSO. A carga inicial em `apps/values.yaml` é aplicada uma vez por grupo.

Execute `./deploy.sh` e abra `docs/cenario-3.local.md` para consultar os links e as senhas. Use `node --test tests/clinic-groups.test.mjs` para validar as regras de caminhos e `node tests/smoke/guides.cjs` para conferir Lia e Leo. O teste `node tests/smoke/clinic-groups.cjs` usa o Console em inglês e os Secrets `rhbk-initial-admin` e `rhbk-prestadores`. Ele preserva um vínculo preexistente, ou adiciona e remove temporariamente Lia da Íris, confere a API antes e depois de cada renovação e compara os pods das aplicações.

No [cenário 4](docs/cenario-4.md), Rafa consulta a guia 103 com a senha e usa TOTP para confirmar a revisão. O deploy gera o roteiro privado `docs/cenario-4.local.md` e o autenticador `docs/rafa.local.html`. Abra o autenticador no navegador e clique em **Copiar código** quando o Keycloak pedir o segundo fator. Guarde os dois arquivos em local privado. O teste `node tests/smoke/step-up.cjs` verifica a cópia e a confirmação, o bloqueio antes do segundo fator e a recusa para outro papel.

No [cenário 5](docs/cenario-5.md), Ana abre **Integração de Guias** no Painel. O serviço `integrador-vale` usa Client Credentials para ler o status da guia 101. A API recusa escrita, consulta de outra operadora e audiência incorreta. O deploy cria e preserva `rhbk-integrador` e gera `docs/cenario-5.local.md`. Execute `node tests/smoke/integration.cjs` para testar no Chrome.

A instalação usa OpenShift GitOps, um operador RHBK restrito ao namespace `rhbk-demo`, uma instância Keycloak com uma réplica, PostgreSQL 16 com volume persistente e uma Route HTTPS com re-encriptação para o RHBK.

## Trocar de conta e repetir a demonstração

Clique em **Sair** no canto superior direito do Painel da Operadora ou do Portal de Guias. Aguarde a tela **Boas-vindas**. Você pode escolher outra conta na mesma janela. Para passar de Marina para Sofia, clique em **Entrar com conta local** e confira o título **Plataforma de Saúde**.

Se o Painel já mostrar **Boas-vindas** e o Keycloak ainda reconhecer uma conta anterior, clique em **Encerrar sessão anterior**. Confirme a saída se o Keycloak solicitar.

O botão inicia o logout OIDC na plataforma e, para Marina, também na Vale. O Keycloak envia avisos assinados aos módulos para invalidar a sessão correspondente. O navegador passa pelos dois hosts para remover os cookies das aplicações. As abas abertas conferem a sessão ao voltar ao primeiro plano e a cada cinco segundos enquanto visíveis. A saída preserva os vínculos das operadoras e a sessão administrativa em outro perfil.

## Subir o laboratório

Use uma sessão `oc` de administrador no OpenShift, com acesso ao catálogo `redhat-operators`, às imagens de `registry.redhat.io`, ao GitHub e a uma StorageClass padrão. Os pods precisam acessar as Routes HTTPS do cluster e `registry.npmjs.org` para instalar as dependências do arquivo de lock. O ambiente local usa Bash, oc, Git, OpenSSL, jq e curl com suporte a `--retry-all-errors`. Helm é necessário para validação local dos charts. O Argo CD renderiza os charts publicados em `main`.

```bash
git clone https://github.com/dsferreira54/rhbk-demo.git
cd rhbk-demo
oc whoami --show-server
./deploy.sh
```

O script usa o contexto atual. Confirme o servidor antes de executar. Em outro cluster, faça o login correspondente e repita `./deploy.sh`. O hostname deriva do domínio de ingress de cada instalação. Os dados do laboratório pertencem ao volume daquele cluster. Ao recriar o cluster, o banco e as credenciais são novos.

## Como o deploy progride

O bootstrap instala o operador OpenShift GitOps no canal `latest` quando ainda não há uma assinatura. Quando ela já existe, espera a instância padrão `openshift-gitops`. O namespace do laboratório é marcado para gerenciamento pela instância padrão. As permissões adicionais do controller para OLM e Keycloak têm escopo local.

| Application | Wave | Recursos |
| --- | ---: | --- |
| `rhbk-demo-operators` | -10 | OperatorGroup limitado a `rhbk-demo` |
| `rhbk-demo-operators` | 0 | Subscription RHBK no canal `stable-v26.4` |
| `rhbk-demo-workloads` | -10 | Service de HTTPS com certificado da service CA do OpenShift, PostgreSQL e seu Service |
| `rhbk-demo-workloads` | 0 | Keycloak com conexão ao banco e TLS interno |
| `rhbk-demo-workloads` | 10 | Route com TLS reencrypt e redirecionamento de HTTP para HTTPS |
| `rhbk-demo-modules` | -20 | ConfigMaps do provisionamento e do código dos módulos |
| `rhbk-demo-modules` | -10 | Job de sincronização dos realms, clientes, provedor, organização e usuários |
| `rhbk-demo-modules` | 0 | Deployments e Services do Painel e do Portal |
| `rhbk-demo-modules` | 10 | Routes HTTPS dos dois módulos |

As waves ordenam recursos dentro de cada Application. Entre as duas, o script verifica o CSV no namespace da demo, o CRD estabelecido e o rollout do operador. Isso também cobre clusters que já têm o CRD disponível. O bootstrap gera a senha de banco diretamente no Secret `rhbk-database` na primeira execução e a reutiliza nas próximas. O operador gera a credencial administrativa inicial. Mantenha o Secret do banco e o volume juntos durante a vida do ambiente.

Se o PVC `data-postgresql-0` existir e o Secret `rhbk-database` estiver ausente, o script interrompe a execução. Restaure o Secret correspondente ao volume antes de repetir o deploy.

O teste de discovery do realm `master` precede a instalação dos módulos. O Job do chart `apps/` usa o Secret inicial `rhbk-initial-admin` para chamar a API administrativa. Ele cria os realms `operadora-vale` e `plataforma`, configura o broker e preserva as senhas das contas já existentes. Mantenha essa credencial inicial válida no laboratório. Uma sincronização completa da Application de módulos reaplica o provisionamento. Alterações feitas apenas no console do Keycloak ficam fora da detecção de diferenças do Argo CD.

No realm `plataforma`, o Job mantém Sofia na Vale e Bia nas duas operadoras. O apresentador controla o vínculo adicional de Sofia com a Serra. O bootstrap gera as senhas das analistas uma vez. Preserve o Secret `rhbk-analistas` junto com o banco. As sessões dos módulos residem na memória de cada réplica. Comece o ensaio após o rollout, em perfis de navegador limpos.

As três Applications usam `prune` e `selfHeal`. Publique alterações nos charts na branch `main` para reconciliar o ambiente. Mudanças em `deploy.sh` e `gitops/bootstrap/` exigem executar o script novamente. O manifesto `gitops.yaml` só é aplicado na instalação inicial do GitOps. A variável `DEPLOY_TIMEOUT_SECONDS` ajusta o tempo máximo de cada espera, com valor padrão de 900 segundos.

## Validar e acessar

No console do Argo CD, selecione **Log in via OpenShift** e entre com o usuário `admin` do OpenShift. O bootstrap inclui esse usuário no grupo `rhbk-demo-argocd-admins` e associa o grupo à role `role:admin` do Argo CD. A associação tem efeito apenas no RBAC do Argo CD. Se já estiver com uma sessão aberta, saia e entre novamente para atualizar os grupos da sessão.

```bash
oc get applications.argoproj.io -n openshift-gitops
oc get subscriptions.operators.coreos.com,csv,pods,pvc,route -n rhbk-demo
oc get keycloaks.k8s.keycloak.org rhbk -n rhbk-demo
./tests/smoke/discovery.sh
```

Espere as três Applications em `Synced` e `Healthy`, o CSV do RHBK em `Succeeded` e o Keycloak em `Ready`. O teste confere certificado HTTPS, issuer e endpoints OIDC públicos. Para abrir o console administrativo, use a URL impressa ao final e consulte o Secret `rhbk-initial-admin` no namespace da demo pelo console do OpenShift. Mantenha as credenciais administrativas fora de logs, gravações e commits.

Para ensaiar o login e a saída automaticamente, use Node.js 22 ou superior e Google Chrome. Na raiz do repositório, instale Playwright localmente e execute os dois fluxos em perfis temporários. Os testes verificam a saída pelo Painel com Marina e pelo Portal com Ana, a invalidação das duas sessões e a exigência de novo login.

```bash
npm install --no-save --package-lock=false playwright
node tests/smoke/sso.cjs
node tests/smoke/sso.cjs --local
```

Com a sessão `oc` do laboratório e acesso aos dois Secrets de login, execute `node tests/smoke/organizations.cjs` antes da apresentação. O teste usa o Console em inglês e um perfil separado para o Painel. Ele para se Sofia já estiver na Serra. Caso contrário, testa a recusa, adiciona o vínculo, verifica as duas filas, remove o vínculo criado, confirma a recusa e testa a conta de reserva.

Se a Subscription ainda indicar `InstallPlanPending` com o CSV já atualizado e o InstallPlan em `Complete`, o bootstrap registra o plano na anotação `rhbk-demo-completed-plan` da Subscription da demo. Isso solicita uma nova avaliação pelo OLM e preserva a configuração do operador. O script verifica a saúde do operador novamente após a inicialização do Keycloak.

Para investigar uma sincronização, consulte as condições da Application e os eventos de instalação.

```bash
oc describe applications.argoproj.io rhbk-demo-operators -n openshift-gitops
oc describe applications.argoproj.io rhbk-demo-workloads -n openshift-gitops
oc describe applications.argoproj.io rhbk-demo-modules -n openshift-gitops
oc get installplan -n rhbk-demo
oc get events -n rhbk-demo --sort-by=.lastTimestamp
oc get events -n openshift-gitops-operator --sort-by=.lastTimestamp
```

## Validar uma alteração local

```bash
bash -n deploy.sh
bash -n tests/smoke/discovery.sh
helm lint gitops/operators
helm lint gitops/workloads --set-string ingressDomain=apps.example.test
helm lint apps --set-string ingressDomain=apps.example.test
helm template rhbk-demo-operators gitops/operators -n rhbk-demo
helm template rhbk-demo-workloads gitops/workloads -n rhbk-demo --set-string ingressDomain=apps.example.test
```

Consulte [AGENTS.md](AGENTS.md) para a organização do monorepo e os critérios de validação das próximas fases.
