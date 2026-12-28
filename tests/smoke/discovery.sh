#!/usr/bin/env bash
set -euo pipefail

host=$(oc get route rhbk -n rhbk-demo -o jsonpath='{.spec.host}')
issuer="https://$host/realms/master"
# Router admission and pod readiness may become visible at different times.
curl --fail --silent --show-error --connect-timeout 5 --max-time 15 \
    --retry 12 --retry-delay 5 --retry-all-errors \
    "$issuer/.well-known/openid-configuration" |
    jq -e --arg issuer "$issuer" '
        .issuer == $issuer and
        .authorization_endpoint == ($issuer + "/protocol/openid-connect/auth") and
        .token_endpoint == ($issuer + "/protocol/openid-connect/token")
    ' >/dev/null
echo "OIDC discovery verified: $issuer"
echo "Keycloak: https://$host/admin/"
