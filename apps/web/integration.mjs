import { jwtVerify } from 'jose'
import { guides } from './guides.mjs'

const client = 'integrador-vale'
const read = 'guias-status-ler'
const audience = 'guias-api'
const actions = {
  consultar: { method: 'GET', id: '101', audience },
  alterar: { method: 'PATCH', id: '101', audience },
  serra: { method: 'GET', id: '201', audience },
  destino: { method: 'GET', id: '101', audience: 'relatorios-api' }
}

async function verify(token, keys, issuer, destination) {
  const { payload } = await jwtVerify(token, keys, {
    issuer, algorithms: ['RS256'], audience: destination, requiredClaims: ['exp', 'sub', 'azp']
  })
  if (payload.typ !== 'Bearer' || payload.azp !== client) throw Error('invalid_client')
  return payload
}

function hasRead(payload) {
  const roles = payload.realm_access?.roles
  return Array.isArray(roles) && roles.includes(read)
}

// Portal API. Browser cookies and request parameters never establish the service identity.
export async function serviceStatus(req, res, id, keys, issuer) {
  let actor
  function reply(status, decision, body = {}) {
    console.log(JSON.stringify({ event: 'integration_status', at: new Date().toISOString(),
      client: actor?.azp, guide: id, method: req.method, status, decision }))
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ...body, decision, client: actor?.azp }))
  }
  try {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
    actor = await verify(token, keys, issuer, audience)
  } catch {
    res.setHeader('WWW-Authenticate', 'Bearer')
    return reply(401, 'token_invalido')
  }
  if (!['GET', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PATCH')
    return reply(405, 'metodo_indisponivel')
  }
  if (!hasRead(actor)) return reply(403, 'sem_leitura')
  const guide = guides.find(item => item.id === id)
  if (!guide || actor.operadora !== 'vale' || guide.operator !== actor.operadora) {
    return reply(404, 'guia_indisponivel')
  }
  // The service contract is read-only. Never mutate the shared demonstration data.
  if (req.method === 'PATCH') return reply(403, 'somente_leitura')
  return reply(200, 'permitido', { status: guide.status })
}

// Panel backend. The presenter selects one of four fixed calls. Never forward
// browser cookies, human credentials, arbitrary URLs or raw API responses.
export async function runIntegration(action, keys, issuer, portal) {
  if (!Object.hasOwn(actions, action)) throw Error('invalid_action')
  const { method, id, audience: destination } = actions[action]
  const path = `/api/guias/${id}/status`
  const options = { redirect: 'error', signal: AbortSignal.timeout(12000) }
  const auth = await fetch(issuer + '/protocol/openid-connect/token', {
    ...options, method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(client + ':' + process.env.INTEGRATOR_SECRET).toString('base64') },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'destino-' + destination })
  })
  if (!auth.ok) throw Error('service_unavailable')
  const { access_token: token } = await auth.json()
  const claims = await verify(token, keys, issuer, destination)
  const response = await fetch(new URL(path, portal), {
    ...options, method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: method === 'PATCH' ? JSON.stringify({ status: 'Em análise' }) : undefined
  })
  const data = await response.json()
  return {
    method, path, status: response.status, decision: data.decision,
    actor: data.client, value: data.status, client: claims.azp,
    audience: [claims.aud].flat().join(', '), operator: claims.operadora, role: hasRead(claims) ? read : 'ausente'
  }
}
