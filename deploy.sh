#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

namespace=rhbk-demo
gitops=openshift-gitops
argocd_admin_policy='g, rhbk-demo-argocd-admins, role:admin'
timeout=${DEPLOY_TIMEOUT_SECONDS:-900}
for command in oc jq git curl openssl; do
    command -v "$command" >/dev/null || { echo "Missing command: $command" >&2; exit 1; }
done
[[ $timeout =~ ^[1-9][0-9]*$ ]] || { echo "Invalid timeout" >&2; exit 1; }

oc whoami
oc whoami --show-server
domain=$(oc get ingresses.config.openshift.io cluster -o jsonpath='{.spec.domain}')
[[ -n $domain ]] || { echo "Missing cluster ingress domain" >&2; exit 1; }
echo "Demo hostname: rhbk-demo.$domain"

wait_for() {
    local message=$1 deadline=$((SECONDS + timeout))
    shift
    echo "Waiting for $message..."
    until "$@"; do
        if (( SECONDS >= deadline )); then
            echo "Timeout waiting for $message" >&2
            oc get applications.argoproj.io -n "$gitops" >&2 || true
            oc get subscriptions.operators.coreos.com,csv,pods -n "$namespace" >&2 || true
            return 1
        fi
        sleep 5
    done
}

gitops_available() {
    [[ $(oc get argocds.argoproj.io openshift-gitops -n "$gitops" \
        -o jsonpath='{.status.phase}' 2>/dev/null) == Available ]]
}

configure_argocd_admin() {
    local instance policy patch
    instance=$(oc get argocds.argoproj.io openshift-gitops -n "$gitops" -o json)
    policy=$(jq -r '.spec.rbac.policy // ""' <<<"$instance")
    if ! grep -Fxq "$argocd_admin_policy" <<<"$policy"; then
        patch=$(jq --arg rule "$argocd_admin_policy" '
            {
                metadata: {resourceVersion: .metadata.resourceVersion},
                spec: {rbac: {policy: (
                    (.spec.rbac.policy // "") | rtrimstr("\n") |
                    if length == 0 then $rule else . + "\n" + $rule end |
                    . + "\n"
                )}}
            }' <<<"$instance")
        oc patch argocds.argoproj.io openshift-gitops -n "$gitops" --type=merge -p "$patch"
    fi
    oc apply -f gitops/bootstrap/argocd-admin-group.yaml
}

argocd_admin_policy_ready() {
    oc get configmap argocd-rbac-cm -n "$gitops" -o json |
        jq -e --arg rule "$argocd_admin_policy" '
            (.data["policy.csv"] // "" | split("\n") | index($rule)) != null
        ' >/dev/null
}

# OLM can alternate between Pending and Complete after installing the CSV.
# Request a fresh reconciliation only for an already completed plan.
refresh_stale_subscription() {
    local plan phase
    plan=$(oc get subscriptions.operators.coreos.com rhbk-operator -n "$namespace" \
        --ignore-not-found -o json | jq -r '
        .status | select(.state == "AtLatestKnown" and .installedCSV == .currentCSV)
        | select(any(.conditions[]?; .type == "InstallPlanPending" and .status == "True"))
        | .installPlanRef.name // empty') || return 1
    [[ -n $plan ]] || return 0
    phase=$(oc get installplans.operators.coreos.com "$plan" -n "$namespace" \
        -o jsonpath='{.status.phase}') || return 1
    if [[ $phase == Complete ]]; then
        oc annotate subscriptions.operators.coreos.com rhbk-operator -n "$namespace" \
            rhbk-demo-completed-plan="$plan" --overwrite
    fi
}

app_ready() {
    if [[ $1 == rhbk-demo-operators ]]; then
        refresh_stale_subscription || return 1
    fi
    oc get applications.argoproj.io "$1" -n "$gitops" -o json |
        jq -e --arg revision "$2" '
            .status.sync.revision == $revision and
            .status.sync.status == "Synced" and
            .status.health.status == "Healthy" and
            .status.operationState.phase == "Succeeded"
        ' >/dev/null
}

deploy_application() {
    local component=$1 app="rhbk-demo-$1" repo
    oc process --local -f gitops/bootstrap/application.yaml \
        -p COMPONENT="$component" -p INGRESS_DOMAIN="$domain" -p CHART_PATH="${2:-gitops/$component}" |
        oc apply -n "$gitops" -f -
    if [[ -z $revision ]]; then
        repo=$(oc get applications.argoproj.io "$app" -n "$gitops" -o jsonpath='{.spec.source.repoURL}')
        revision=$(git ls-remote --exit-code "$repo" refs/heads/main | cut -f1)
    fi
    oc annotate applications.argoproj.io "$app" -n "$gitops" \
        argocd.argoproj.io/refresh=hard --overwrite
    wait_for "$app at $revision" app_ready "$app" "$revision"
}

operator_ready() {
    local csv
    csv=$(oc get subscriptions.operators.coreos.com rhbk-operator -n "$namespace" \
        -o jsonpath='{.status.installedCSV}') || return 1
    [[ -n $csv ]] && [[ $(oc get csv "$csv" -n "$namespace" -o jsonpath='{.status.phase}') == Succeeded ]]
}

# Reuse a cluster-wide GitOps installation, including one still starting up.
existing=$(oc get subscriptions.operators.coreos.com -A -o json |
    jq -r '.items[] | select(.spec.name == "openshift-gitops-operator") | .metadata.namespace')
if [[ -z $existing ]]; then
    oc apply -f gitops/bootstrap/gitops.yaml
else
    echo "Reusing OpenShift GitOps in $existing"
fi
wait_for "default Argo CD instance" gitops_available
configure_argocd_admin
wait_for "Argo CD admin policy" argocd_admin_policy_ready
oc apply -f gitops/bootstrap/namespace.yaml
analysts=$(oc get secret rhbk-analistas -n "$namespace" --ignore-not-found -o name)
if [[ -z $analysts ]]; then
    {
        printf 'SOFIA_PASSWORD='
        openssl rand -hex 7
        printf 'BIA_PASSWORD='
        openssl rand -hex 7
    } | oc create secret generic rhbk-analistas -n "$namespace" --from-env-file=/dev/stdin
fi
if [[ -z $(oc get secret rhbk-prestadores -n "$namespace" --ignore-not-found -o name) ]]; then
    {
        printf 'LIA_PASSWORD='
        openssl rand -hex 10
        printf 'LEO_PASSWORD='
        openssl rand -hex 10
    } | oc create secret generic rhbk-prestadores -n "$namespace" --from-env-file=/dev/stdin
fi
if [[ -z $(oc get secret rhbk-auditor -n "$namespace" --ignore-not-found -o name) ]]; then
    {
        printf 'RAFA_PASSWORD='
        openssl rand -hex 10
        printf 'RAFA_OTP='
        openssl rand -hex 20
    } | oc create secret generic rhbk-auditor -n "$namespace" --from-env-file=/dev/stdin
fi
if [[ -z $(oc get secret rhbk-integrador -n "$namespace" --ignore-not-found -o name) ]]; then
    openssl rand -hex 32 | tr -d '\n' |
        oc create secret generic rhbk-integrador -n "$namespace" --from-file=INTEGRATOR_SECRET=/dev/stdin
fi
revision=""
deploy_application operators
wait_for "RHBK CSV in $namespace" operator_ready
oc wait --for=condition=Established crd/keycloaks.k8s.keycloak.org --timeout="${timeout}s"
oc rollout status deployment/rhbk-operator -n "$namespace" --timeout="${timeout}s"

# Generate once, without putting the password in Git, arguments or terminal output.
db_secret=$(oc get secret rhbk-database -n "$namespace" --ignore-not-found -o name)
if [[ -z $db_secret ]]; then
    db_claim=$(oc get pvc data-postgresql-0 -n "$namespace" --ignore-not-found -o name)
    if [[ -n $db_claim ]]; then
        echo "Existing database volume found. Restore Secret rhbk-database before retrying." >&2
        exit 1
    fi
    openssl rand -hex 32 | tr -d '\n' |
        oc create secret generic rhbk-database -n "$namespace" \
            --from-literal=POSTGRESQL_USER=keycloak \
            --from-literal=POSTGRESQL_DATABASE=keycloak \
            --from-file=POSTGRESQL_PASSWORD=/dev/stdin
fi

deploy_application workloads
oc wait --for=condition=Ready keycloaks.k8s.keycloak.org/rhbk -n "$namespace" --timeout="${timeout}s"
wait_for "final operator health" app_ready rhbk-demo-operators "$revision"
bash tests/smoke/discovery.sh
deploy_application modules apps
for module in painel-operadora portal-guias; do
    curl --fail --silent --show-error --retry 12 --retry-delay 5 --retry-all-errors \
        --connect-timeout 5 --max-time 15 "https://$module.$domain/health" -o /dev/null
    echo "https://$module.$domain/"
done
sed "s/INGRESS_DOMAIN/$domain/g" docs/cenario-1.md > docs/cenario-1.local.md
echo "Roteiro: $PWD/docs/cenario-1.local.md"
(
    umask 077
    guide=$(mktemp docs/.cenario-2.XXXXXX)
    trap 'rm -f "$guide"' EXIT
    oc get secret rhbk-analistas -n "$namespace" -o json |
        jq -er --arg domain "$domain" --rawfile guide docs/cenario-2.md '
            .data as $accounts | $guide |
            gsub("INGRESS_DOMAIN"; $domain) |
            gsub("SENHA_SOFIA"; ($accounts.SOFIA_PASSWORD | @base64d)) |
            gsub("SENHA_BIA"; ($accounts.BIA_PASSWORD | @base64d))
        ' > "$guide"
    mv "$guide" docs/cenario-2.local.md
)
echo "Roteiro: $PWD/docs/cenario-2.local.md"
(
    umask 077
    guide=$(mktemp docs/.cenario-3.XXXXXX)
    trap 'rm -f "$guide"' EXIT
    oc get secret rhbk-prestadores -n "$namespace" -o json |
        jq -er --arg domain "$domain" --rawfile guide docs/cenario-3.md '
            .data as $accounts | $guide |
            gsub("INGRESS_DOMAIN"; $domain) |
            gsub("SENHA_LIA"; ($accounts.LIA_PASSWORD | @base64d)) |
            gsub("SENHA_LEO"; ($accounts.LEO_PASSWORD | @base64d))
        ' > "$guide"
    mv "$guide" docs/cenario-3.local.md
)
echo "Roteiro: $PWD/docs/cenario-3.local.md"
(
    umask 077
    guide=$(mktemp docs/.cenario-4.XXXXXX)
    authenticator=$(mktemp docs/.cenario-4.XXXXXX)
    trap 'rm -f "$guide" "$authenticator"' EXIT
    oc get secret rhbk-auditor -n "$namespace" -o json |
        jq -er --rawfile page docs/rafa.html '
            .data.RAFA_OTP | select(type == "string" and length > 0) as $seed |
            $page | sub("RAFA_OTP_BASE64"; $seed)
        ' > "$authenticator"
    oc get secret rhbk-auditor -n "$namespace" -o json |
        jq -er --arg domain "$domain" --rawfile guide docs/cenario-4.md '
            .data as $account | $guide |
            gsub("INGRESS_DOMAIN"; $domain) |
            gsub("SENHA_RAFA"; ($account.RAFA_PASSWORD | @base64d))
        ' > "$guide"
    mv "$guide" docs/cenario-4.local.md
    mv "$authenticator" docs/rafa.local.html
)
echo "Roteiro: $PWD/docs/cenario-4.local.md"
echo "Autenticador de Rafa: $PWD/docs/rafa.local.html"
sed "s/INGRESS_DOMAIN/$domain/g" docs/cenario-5.md > docs/cenario-5.local.md
echo "Roteiro: $PWD/docs/cenario-5.local.md"
echo "Argo CD: https://$(oc get route openshift-gitops-server -n "$gitops" -o jsonpath='{.spec.host}')"
