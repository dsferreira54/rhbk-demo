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
if (!(await api(roles)).some(r => r.name === 'auditor')) await api(roles, 'POST', { name: 'auditor' })
const auditorRole = await api(roles + '/auditor')

// Scope the custom flow to the two demo clients. Reconcile each execution so a
// retried Sync hook can resume after a partially provisioned flow.
const authPath = `/${platform}/authentication`
const flows = authPath + '/flows'
const browser = 'demo-browser-step-up'
const findBrowser = async () => (await api(flows)).find(flow => flow.alias === browser)
if (!await findBrowser()) {
  await api(flows, 'POST', { alias: browser, providerId: 'basic-flow', topLevel: true, builtIn: false })
}
const browserFlow = await findBrowser()
async function execution(parent, name, requirement, subflow = false) {
  const path = `${flows}/${parent}/executions`
  const find = async () => (await api(path)).find(item => item.level === 0 &&
    (subflow ? item.displayName === name : item.providerId === name))
  let item = await find()
  if (!item) {
    if (subflow) await api(path + '/flow', 'POST', { alias: name, type: 'basic-flow', provider: 'basic-flow' })
    else await api(path + '/execution', 'POST', { provider: name })
    item = await find()
  }
  if (!item) throw Error('Execução ausente: ' + name)
  if (item.requirement !== requirement) await api(path, 'PUT', { ...item, requirement })
  return item
}
await execution(browser, 'auth-cookie', 'ALTERNATIVE')
await execution(browser, 'identity-provider-redirector', 'ALTERNATIVE')
// An SSO cookie alone does not complete a request for organization:<alias>.
// Resolve membership before the password and OTP subflows.
const organizationLogin = await execution(browser, 'organization', 'ALTERNATIVE')
const forms = 'demo-step-up-forms'
const formExecution = await execution(browser, forms, 'ALTERNATIVE', true)
if (organizationLogin.index > formExecution.index) {
  await api(`${authPath}/executions/${organizationLogin.id}/raise-priority`, 'POST')
}
for (const [level, maxAge, method] of [['1', '36000', 'auth-username-password-form'], ['2', '0', 'auth-otp-form']]) {
  const flow = 'demo-loa-' + level
  await execution(forms, flow, 'CONDITIONAL', true)
  const condition = await execution(flow, 'conditional-level-of-authentication', 'REQUIRED')
  const config = { 'loa-condition-level': level, 'loa-max-age': maxAge }
  if (!condition.authenticationConfig) {
    await api(`${authPath}/executions/${condition.id}/config`, 'POST', { alias: flow, config })
  } else {
    const path = `${authPath}/config/${condition.authenticationConfig}`
    const current = await api(path)
    if (Object.keys(config).some(key => current.config[key] !== config[key])) {
      await api(path, 'PUT', { ...current, config })
    }
  }
  await execution(flow, method, 'REQUIRED')
}
// When an organization cannot be resolved, both LoA conditions may be skipped
// for an existing SSO cookie. Return the normal login_required challenge to
// prompt=none clients instead of ending the browser flow without a user.
const fallback = 'demo-unresolved-login'
await execution(browser, fallback, 'ALTERNATIVE', true)
await execution(fallback, 'auth-username-password-form', 'REQUIRED')

for (const clientId of ['painel-operadora', 'portal-guias']) {
  const origin = `https://${clientId}.${DOMAIN}`
  const other = clientId === 'portal-guias' ? 'painel-operadora' : 'portal-guias'
  const app = await client(platform, clientId, [origin + '/callback'], {
    publicClient: true, frontchannelLogout: false,
    authenticationFlowBindingOverrides: { browser: browserFlow.id },
    attributes: {
      'pkce.code.challenge.method': 'S256',
      'post.logout.redirect.uris': `https://${other}.${DOMAIN}/signed-out`,
      'backchannel.logout.url': origin + '/backchannel-logout',
      'backchannel.logout.session.required': 'true'
    }
  })
  const path = `/${platform}/clients/${app.id}`
  if (clientId === 'portal-guias') {
    const mappers = path + '/protocol-mappers/models'
    const mapper = {
      name: 'Grupos de clínicas', protocol: 'openid-connect',
      protocolMapper: 'oidc-group-membership-mapper',
      config: {
        'claim.name': 'groups', 'full.path': 'true', 'access.token.claim': 'true',
        'id.token.claim': 'false', 'userinfo.token.claim': 'false', 'introspection.token.claim': 'false'
      }
    }
    const existing = (await api(mappers)).find(item => item.name === mapper.name)
    if (existing) await api(`${mappers}/${existing.id}`, 'PUT', { ...mapper, id: existing.id })
    else await api(mappers, 'POST', mapper)
  }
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

async function ensureUser(realm, username, firstName, password, factors = []) {
  const path = `/${realm}/users`
  const find = async () => (await api(`${path}?username=${username}&exact=true`))[0]
  if (!await find()) {
    await api(path, 'POST', {
      username, firstName, lastName: 'Silva', enabled: true,
      email: `${username}@vale.example`, emailVerified: true,
      credentials: password ? [{ type: 'password', value: password, temporary: false }, ...factors] : []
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
if (!process.env.RAFA_PASSWORD || !process.env.RAFA_OTP) throw Error('Credenciais do auditor ausentes')
const rafa = await ensureUser(platform, 'rafa', 'Rafa', process.env.RAFA_PASSWORD, [{
  type: 'otp', userLabel: 'Autenticador do laboratório',
  secretData: JSON.stringify({ value: process.env.RAFA_OTP }),
  credentialData: JSON.stringify({ subType: 'totp', digits: 6, counter: 0, period: 30, algorithm: 'HmacSHA1' })
}])
if (!(await api(`/${platform}/users/${rafa.id}/credentials`)).some(c => c.type === 'otp')) {
  throw Error('Segundo fator ausente na conta do auditor')
}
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
  [lia, providerRole], [leo, providerRole], [rafa, auditorRole]
]) {
  await ensureMember(vale, user)
  const mapping = `/${platform}/users/${user.id}/role-mappings/clients/${resource.id}`
  if (!(await api(mapping)).some(r => r.id === assigned.id)) await api(mapping, 'POST', [assigned])
}
const groups = `/${platform}/groups`
async function ensureGroup(name, parent) {
  const path = parent ? `${groups}/${parent.id}/children` : groups
  const find = async () => (await api(`${path}?search=${encodeURIComponent(name)}&exact=true`))
    .find(group => group.name === name)
  const existing = await find()
  if (existing) return existing
  await api(path, 'POST', { name })
  const created = await find()
  if (!created) throw Error('Grupo ausente: ' + name)
  return created
}

// Mark each leaf only after all initial assignments have succeeded. A retry can
// finish an interrupted seed without reverting later grants or revocations.
const clinics = await ensureGroup('clinicas')
for (const [alias, children] of Object.entries(JSON.parse(process.env.INITIAL_CLINIC_GROUPS))) {
  const operator = await ensureGroup(alias, clinics)
  for (const [name, members] of Object.entries(children)) {
    const leaf = await ensureGroup(name, operator)
    const path = `${groups}/${leaf.id}`
    const group = await api(path)
    if (group.attributes?.['demo.seeded']?.includes('true')) continue
    for (const member of members) {
      const user = (await api(`/${platform}/users?username=${encodeURIComponent(member)}&exact=true`))[0]
      if (!user) throw Error('Usuário inicial de clínica ausente')
      await api(`/${platform}/users/${user.id}/groups/${leaf.id}`, 'PUT')
    }
    await api(path, 'PUT', { name, attributes: { ...group.attributes, 'demo.seeded': ['true'] } })
  }
}
// Use a realm role so the default client-role audience resolver does not
// silently add guias-api when the negative test requests only relatorios-api.
async function provisionIntegration() {
  const secret = process.env.INTEGRATOR_SECRET
  if (!secret) throw Error('Credencial do integrador ausente')
  const app = await client(platform, 'integrador-vale', [], {
    publicClient: false, serviceAccountsEnabled: true, fullScopeAllowed: false,
    clientAuthenticatorType: 'client-secret', secret
  })
  const path = `/${platform}/clients/${app.id}`
  const user = await api(path + '/service-account-user')
  const name = 'guias-status-ler'
  const realmRoles = `/${platform}/roles`
  if (!(await api(realmRoles)).some(r => r.name === name)) await api(realmRoles, 'POST', { name })
  const read = await api(realmRoles + '/' + name)
  for (const mapping of [`/${platform}/users/${user.id}/role-mappings/realm`, path + '/scope-mappings/realm']) {
    if (!(await api(mapping)).some(r => r.id === read.id)) await api(mapping, 'POST', [read])
  }

  async function mapper(parent, name, protocolMapper, config) {
    const models = parent + '/protocol-mappers/models'
    const current = (await api(models)).find(item => item.name === name)
    const spec = { name, protocol: 'openid-connect', protocolMapper,
      config: { ...config, 'access.token.claim': 'true', 'id.token.claim': 'false', 'userinfo.token.claim': 'false' } }
    if (current) await api(models + '/' + current.id, 'PUT', { ...spec, id: current.id })
    else await api(models, 'POST', spec)
  }
  await mapper(path, 'Operadora da integração', 'oidc-hardcoded-claim-mapper', {
    'claim.name': 'operadora', 'claim.value': 'vale', 'jsonType.label': 'String'
  })
  const scopes = `/${platform}/client-scopes`
  for (const audience of ['guias-api', 'relatorios-api']) {
    const name = 'destino-' + audience
    const find = async () => (await api(scopes)).find(scope => scope.name === name)
    if (!await find()) await api(scopes, 'POST', { name, protocol: 'openid-connect' })
    const scope = await find()
    await mapper(scopes + '/' + scope.id, 'Destino ' + audience, 'oidc-audience-mapper',
      { 'included.custom.audience': audience })
    const optional = path + '/optional-client-scopes'
    if (!(await api(optional)).some(s => s.id === scope.id)) await api(optional + '/' + scope.id, 'PUT')
  }
}
await provisionIntegration()
console.log('Identidades, organizações, grupos e clientes configurados.')
