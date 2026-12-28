const { DOMAIN, KC_USER, KC_PASSWORD } = process.env
const base = `https://rhbk-demo.${DOMAIN}`
const upstream = 'operadora-vale'
const platform = 'plataforma'
const issuer = `${base}/realms/${upstream}`
const auth = await fetch(`${base}/realms/master/protocol/openid-connect/token`, {
  method: 'POST',
  body: new URLSearchParams({
    grant_type: 'password', client_id: 'admin-cli', username: KC_USER, password: KC_PASSWORD
  })
})
if (!auth.ok) throw Error(`Falha na autenticação administrativa (${auth.status})`)
const token = (await auth.json()).access_token

async function api(path, method = 'GET', data) {
  const response = await fetch(`${base}/admin/realms${path}`, {
    method, signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: typeof data === 'string' ? data : JSON.stringify(data)
  })
  if (!response.ok) throw Error(`${method} ${path} HTTP ${response.status}`)
  if (method === 'GET') return response.json()
}

const realms = await api('')
for (const [realm, displayName] of [[upstream,'Operadora Vale'], [platform,'Plataforma de Saúde']]) {
  if (!realms.some(item => item.realm === realm)) {
    await api('', 'POST', {
      realm, displayName, enabled: true, organizationsEnabled: realm === platform,
      internationalizationEnabled: true, supportedLocales: ['pt-BR'], defaultLocale: 'pt-BR',
      accessTokenLifespan: 900
    })
  }
}

async function client(realm, clientId, redirectUris, extra = {}) {
  const path = `/${realm}/clients`
  const lookup = async () => (await api(`${path}?clientId=${clientId}`))[0]
  const current = await lookup()
  const spec = {
    clientId, redirectUris, enabled: true, protocol: 'openid-connect',
    standardFlowEnabled: redirectUris.length > 0, directAccessGrantsEnabled: false,
    implicitFlowEnabled: false, ...extra
  }
  if (current) await api(`${path}/${current.id}`, 'PUT', spec)
  else await api(path, 'POST', spec)
  return lookup()
}

const brokerEndpoint = `${base}/realms/${platform}/broker/vale/endpoint`
const broker = await client(upstream, 'broker-plataforma', [brokerEndpoint], {
  publicClient: false, attributes: { 'post.logout.redirect.uris': brokerEndpoint + '/logout_response' }
})
const secret = await api(`/${upstream}/clients/${broker.id}/client-secret`)
const provider = {
  alias: 'vale', displayName: 'Operadora Vale', providerId: 'oidc', enabled: true,
  config: {
    issuer, clientId: broker.clientId, clientSecret: secret.value,
    authorizationUrl: `${issuer}/protocol/openid-connect/auth`,
    logoutUrl: `${issuer}/protocol/openid-connect/logout`,
    backchannelSupported: 'false', sendIdTokenOnLogout: 'true',
    tokenUrl: `${issuer}/protocol/openid-connect/token`,
    userInfoUrl: `${issuer}/protocol/openid-connect/userinfo`,
    jwksUrl: `${issuer}/protocol/openid-connect/certs`,
    useJwksUrl: 'true', validateSignature: 'true', defaultScope: 'openid profile email',
    pkceEnabled: 'true', pkceMethod: 'S256', clientAuthMethod: 'client_secret_post'
  }
}
const providers = `/${platform}/identity-provider/instances`
if ((await api(providers)).some(p => p.alias === 'vale')) await api(`${providers}/vale`, 'PUT', provider)
else await api(providers, 'POST', provider)

const resource = await client(platform, 'guias-api', [], { bearerOnly: true })
const roles = `/${platform}/clients/${resource.id}/roles`
const role = 'operacao-interna'
if (!(await api(roles)).some(r => r.name === role)) await api(roles, 'POST', { name: role })
const operation = await api(`${roles}/${role}`)
if (!(await api(roles)).some(r => r.name === 'prestador')) await api(roles, 'POST', { name: 'prestador' })
const providerRole = await api(roles + '/prestador')

for (const clientId of ['painel-operadora', 'portal-guias']) {
  const origin = `https://${clientId}.${DOMAIN}`
  const other = clientId === 'portal-guias' ? 'painel-operadora' : 'portal-guias'
  const app = await client(platform, clientId, [origin + '/callback'], {
    publicClient: true, frontchannelLogout: false,
    attributes: {
      'pkce.code.challenge.method': 'S256',
      'post.logout.redirect.uris': `https://${other}.${DOMAIN}/signed-out`,
      'backchannel.logout.url': origin + '/backchannel-logout',
      'backchannel.logout.session.required': 'true'
    }
  })
  const path = `/${platform}/clients/${app.id}`
  const scopes = await api(`/${platform}/client-scopes`)
  const orgScope = scopes.find(scope => scope.name === 'organization')
  if (!orgScope) throw Error('Escopo organization ausente')
  if (!(await api(`${path}/optional-client-scopes`)).some(s => s.id === orgScope.id)) {
    await api(`${path}/optional-client-scopes/${orgScope.id}`, 'PUT')
  }
}

const organizations = `/${platform}/organizations`
async function ensureOrganization(alias, name) {
  const find = async () => (await api(organizations)).find(org => org.alias === alias)
  const current = await find()
  if (current) return current
  await api(organizations, 'POST', { name, alias, enabled: true })
  return find()
}
const vale = await ensureOrganization('vale', 'Operadora Vale')
const serra = await ensureOrganization('serra', 'Operadora Serra')

async function ensureUser(realm, username, firstName, password) {
  const path = `/${realm}/users`
  const find = async () => (await api(`${path}?username=${username}&exact=true`))[0]
  if (!await find()) {
    await api(path, 'POST', {
      username, firstName, lastName: 'Silva', enabled: true,
      email: `${username}@vale.example`, emailVerified: true,
      credentials: password ? [{ type: 'password', value: password, temporary: false }] : []
    })
  }
  return find()
}
const marina = await ensureUser(upstream, 'marina', 'Marina', 'ValeDemo!2026')
const linked = await ensureUser(platform, 'marina', 'Marina')
const local = await ensureUser(platform, 'ensaio', 'Ana', 'Ensaio!2026')
if (!process.env.SOFIA_PASSWORD || !process.env.BIA_PASSWORD) throw Error('Credenciais das analistas ausentes')
const sofia = await ensureUser(platform, 'sofia', 'Sofia', process.env.SOFIA_PASSWORD)
const bia = await ensureUser(platform, 'bia', 'Bia', process.env.BIA_PASSWORD)
if (!process.env.LIA_PASSWORD || !process.env.LEO_PASSWORD) throw Error('Credenciais dos prestadores ausentes')
const lia = await ensureUser(platform, 'lia', 'Lia', process.env.LIA_PASSWORD)
const leo = await ensureUser(platform, 'leo', 'Leo', process.env.LEO_PASSWORD)
const links = `/${platform}/users/${linked.id}/federated-identity`
if (!(await api(links)).some(link => link.identityProvider === 'vale' && link.userId === marina.id)) {
  await api(`${links}/vale`, 'POST', { identityProvider: 'vale', userId: marina.id, userName: marina.username })
}
async function ensureMember(org, user) {
  const members = `${organizations}/${org.id}/members`
  if (!(await api(members)).some(m => m.id === user.id)) await api(members, 'POST', user.id)
}
// Sofia's optional Serra membership is managed by the presenter, even across subsequent syncs.
await ensureMember(serra, bia)
for (const [user, assigned] of [
  ...[linked, local, sofia, bia].map(user => [user, operation]),
  [lia, providerRole], [leo, providerRole]
]) {
  await ensureMember(vale, user)
  const mapping = `/${platform}/users/${user.id}/role-mappings/clients/${resource.id}`
  if (!(await api(mapping)).some(r => r.id === assigned.id)) await api(mapping, 'POST', [assigned])
}
console.log('Identidades, organização e clientes configurados.')
