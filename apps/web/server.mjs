import { createServer } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import * as oidc from 'openid-client'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { render } from './view.mjs'
import { runIntegration, serviceStatus } from './integration.mjs'
import { operators, resolveOperator } from './organizations.mjs'
import { guides, examples, guideRole, clinicGroups, decideGuide, listGuides, reviewGuide, canReview } from './guides.mjs'

const { DOMAIN, CLIENT_ID } = process.env
const portal = CLIENT_ID === 'portal-guias'
const issuer = `https://rhbk-demo.${DOMAIN}/realms/plataforma`
const origin = `https://${CLIENT_ID}.${DOMAIN}`
const panelHome = `https://painel-operadora.${DOMAIN}/`
const otherHome = portal ? panelHome : `https://portal-guias.${DOMAIN}/`
const config = await oidc.discovery(new URL(issuer), CLIENT_ID, undefined, oidc.None())
oidc.enableNonRepudiationChecks(config)
const keys = createRemoteJWKSet(new URL(config.serverMetadata().jwks_uri))
const css = readFileSync(new URL('./style.css', import.meta.url))
const sessionScript = readFileSync(new URL('./session.js', import.meta.url))
const sessions = new Map()
const pending = new Map()
// One synthetic review per SSO session, shared across Portal session rotations.
const reviews = new Map()
setInterval(() => {
  for (const store of [sessions, pending, reviews]) {
    for (const [key, item] of store) if (item.expires <= Date.now()) store.delete(key)
  }
}, 30000).unref()

const fingerprint = id => createHash('sha256').update(id).digest('hex').slice(0, 10)
const cookie = (name, id, ttl) => `__Host-${name}=${id}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${ttl}`
function getCookie(req, name) {
  return req.headers.cookie?.split(/;\s*/).find(v => v.startsWith(`__Host-${name}=`))?.split('=')[1]
}
function redirect(res, location, cookies = []) {
  res.writeHead(303, { Location: location, 'Set-Cookie': cookies })
  res.end()
}

async function authorize(res, { alias = 'vale', local = false, previous, stepUp = false } = {}) {
  const verifier = oidc.randomPKCECodeVerifier()
  const txn = {
    verifier, alias, previous, stepUp, state: oidc.randomState(), nonce: oidc.randomNonce(), expires: Date.now() + 300000
  }
  const id = randomUUID()
  pending.set(id, txn)
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: origin + '/callback', response_type: 'code',
    scope: `openid profile email organization:${alias}`,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256', state: txn.state, nonce: txn.nonce,
    ...(stepUp ? { claims: JSON.stringify({ id_token: { acr: { essential: true, values: ['2'] } } }) }
      : portal || previous ? { prompt: 'none' } : { kc_idp_hint: local ? '' : 'vale' })
  })
  redirect(res, url.href, [cookie('login', id, 300)])
}

async function callback(req, res, url) {
  const key = getCookie(req, 'login')
  const txn = pending.get(key)
  pending.delete(key)
  if (!txn || txn.expires <= Date.now()) throw Error('expired_login')
  const keyForSession = getCookie(req, 'session')
  const current = sessions.get(keyForSession)
  if (txn.previous && (txn.previous !== current || current.expires <= Date.now())) throw Error('expired_session')
  function denySwitch() {
    if (!txn.previous) throw Error('access_denied')
    if (txn.stepUp) return redirect(res, '/guias/103', [cookie('login','',0)])
    if (portal) throw Error('refresh_denied')
    current.denied = operators[txn.alias].name
    redirect(res, '/', [cookie('login','',0)])
  }
  let tokens
  try {
    tokens = await oidc.authorizationCodeGrant(config, url, {
      pkceCodeVerifier: txn.verifier, expectedState: txn.state, expectedNonce: txn.nonce,
      idTokenExpected: true
    })
  } catch (error) {
    if (error instanceof oidc.AuthorizationResponseError &&
        ['access_denied', 'invalid_scope', 'interaction_required', 'login_required'].includes(error.error)) return denySwitch()
    throw error
  }
  const profile = tokens.claims()
  const payload = await verifyAccessToken(tokens.access_token)
  if (payload.typ !== 'Bearer' || payload.azp !== CLIENT_ID || payload.sub !== profile.sub || payload.sid !== profile.sid ||
      (txn.previous && current.sub !== payload.sub) ||
      (portal && txn.previous && (current.sid !== payload.sid || sessions.get(keyForSession) !== current)) ||
      !guideRole(payload)) {
    throw Error('access_denied')
  }
  const operator = resolveOperator(payload.organization, txn.alias)
  if (!operator) return denySwitch()
  if (txn.stepUp && (profile.acr !== '2' || payload.acr !== '2' ||
      !canReview({ role: guideRole(payload), operator: operator.alias }))) return denySwitch()
  const id = randomUUID()
  sessions.delete(keyForSession)
  sessions.set(id, {
    firstName: profile.given_name, name: profile.name, client: CLIENT_ID, operator, sub: payload.sub,
    sid: profile.sid, idToken: tokens.id_token, accessToken: tokens.access_token, role: guideRole(payload),
    acr: payload.acr, elevated: txn.stepUp, groups: clinicGroups(payload),
    expires: payload.exp * 1000, sso: fingerprint(payload.sid), app: fingerprint(id), issuer
  })
  redirect(res, txn.stepUp ? '/guias/103' : '/', [cookie('session', id, payload.exp - Math.ceil(Date.now()/1000)), cookie('login','',0)])
}

async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, keys, {
    issuer, audience: 'guias-api', algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'sid']
  })
  if (payload.typ !== 'Bearer' || payload.azp !== CLIENT_ID) throw Error('invalid_access_token')
  return payload
}

async function guideActor(session) {
  const payload = await verifyAccessToken(session.accessToken)
  const operator = resolveOperator(payload.organization, session.operator.alias)
  if (!operator || payload.sub !== session.sub || payload.sid !== session.sid) throw Error('invalid_guide_context')
  return { groups: clinicGroups(payload), operator: operator.alias, role: guideRole(payload), acr: payload.acr }
}

function guideForSession(session, guide) {
  if (guide !== reviewGuide || !reviews.has(session.sid)) return guide
  return { ...guide, status: 'Revisão confirmada', color: 'green' }
}

async function reviewAction(req, res, session, start) {
  if (req.method !== 'POST' || req.headers.origin !== origin) {
    res.statusCode = 403
    return res.end('Solicitação inválida')
  }
  const actor = await guideActor(session)
  if (!canReview(actor) || sessions.get(getCookie(req, 'session')) !== session) {
    res.statusCode = 403
    return res.end('Revisão indisponível')
  }
  if (reviews.has(session.sid)) return redirect(res, '/guias/103')
  if (start) return authorize(res, { alias: actor.operator, previous: session, stepUp: true })
  if (actor.acr !== '2' || !session.elevated) {
    res.statusCode = 403
    return res.end('Confirme sua identidade para concluir a revisão')
  }
  const at = new Date().toISOString()
  reviews.set(session.sid, { at, expires: Date.now() + 36000000 })
  console.log(JSON.stringify({ event: 'review_confirmed', at, guide: reviewGuide.id,
    operator: actor.operator, subject: fingerprint(session.sub), role: actor.role, acr: actor.acr }))
  redirect(res, '/guias/103')
}

function logout(req, res, session) {
  if (req.method !== 'POST' || req.headers.origin !== origin) {
    res.statusCode = 403
    return res.end('Solicitação inválida')
  }
  const url = oidc.buildEndSessionUrl(config, {
    client_id: CLIENT_ID, post_logout_redirect_uri: otherHome + 'signed-out',
    ...(session && { id_token_hint: session.idToken })
  })
  pending.delete(getCookie(req, 'login'))
  sessions.delete(getCookie(req, 'session'))
  redirect(res, url.href, [cookie('login', '', 0), cookie('session', '', 0)])
}

// Keycloak sends this directly, without browser cookies. Only revoke the signed sid.
async function backchannelLogout(req, res) {
  if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    res.writeHead(400)
    return res.end()
  }
  try {
    let body = ''
    for await (const chunk of req) {
      if (body.length + chunk.length > 16384) throw Error('invalid_size')
      body += chunk
    }
    const token = new URLSearchParams(body).get('logout_token')
    const { payload } = await jwtVerify(token, keys, {
      issuer, audience: CLIENT_ID, algorithms: ['RS256'], maxTokenAge: '5m', clockTolerance: 10,
      requiredClaims: ['iat', 'jti', 'sid', 'events']
    })
    const event = payload.events?.['http://schemas.openid.net/event/backchannel-logout']
    if (!event || typeof event !== 'object' || Array.isArray(event) || 'nonce' in payload ||
        typeof payload.sid !== 'string' || !payload.sid) throw Error('invalid_logout')
    for (const [id, session] of sessions) {
      if (session.sid === payload.sid) sessions.delete(id)
    }
    res.writeHead(200)
  } catch {
    res.writeHead(400)
  }
  res.end()
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  const page = (session, error, guidePage) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(render({ session, portal, error, domain: DOMAIN, guidePage }))
  }
  try {
    const url = new URL(origin + req.url)
    if (url.pathname === '/health') return res.end('ok')
    const status = portal && /^\/api\/guias\/(\d{3})\/status$/.exec(url.pathname)
    if (status) return await serviceStatus(req, res, status[1], keys, issuer)
    if (url.pathname === '/backchannel-logout') return await backchannelLogout(req, res)
    if (url.pathname === '/session.js') {
      res.setHeader('Content-Type', 'text/javascript')
      return res.end(sessionScript)
    }
    if (url.pathname === '/style.css') {
      res.setHeader('Content-Type','text/css')
      return res.end(css)
    }
    if (url.pathname === '/callback') {
      res.setHeader('Referrer-Policy', 'no-referrer')
      return await callback(req, res, url)
    }
    if (url.pathname === '/login') return await authorize(res, {local: url.searchParams.has('local')})
    const session = sessions.get(getCookie(req, 'session'))
    const active = session?.expires > Date.now()
    if (!portal && url.pathname === '/integracao') {
      if (!active) return redirect(res, '/')
      const actor = await guideActor(session)
      if (actor.role !== 'operacao-interna' || actor.operator !== 'vale' ||
          (req.method === 'POST' && req.headers.origin !== origin)) {
        res.statusCode = 403
        return res.end('Integração disponível para a equipe interna da Vale.')
      }
      if (req.method === 'GET') return page(session, false, { integration: true })
      const action = url.searchParams.get('acao')
      if (req.method !== 'POST' || !['consultar','alterar','serra','destino'].includes(action)) {
        res.statusCode = 400
        return res.end('Ação inválida')
      }
      try {
        const result = await runIntegration(action, keys, issuer, otherHome)
        return page(session, false, { integration: true, result })
      } catch {
        res.statusCode = 502
        return page(session, false, { integration: true, unavailable: true })
      }
    }
    if (url.pathname === '/logout') return logout(req, res, session)
    if (url.pathname === '/signed-out') {
      // The return trip visits the other host to expire its now orphaned cookies.
      const expired = []
      if (!active) expired.push(cookie('session', '', 0))
      if (!pending.has(getCookie(req, 'login'))) expired.push(cookie('login', '', 0))
      return redirect(res, panelHome, expired)
    }
    if (url.pathname === '/session') return res.end(active ? session.app : '')
    const alias = url.searchParams.get('org')
    if (alias !== null && !Object.hasOwn(operators, alias)) {
      res.statusCode = 400
      return res.end('Operadora desconhecida')
    }
    if (!portal && url.pathname === '/trocar') {
      if (req.method !== 'POST' || req.headers.origin !== origin || !active || !alias) {
        res.statusCode = 403
        return res.end('Solicitação inválida')
      }
      return await authorize(res, {alias, previous: session})
    }
    if (portal && url.pathname === '/permissoes') {
      if (req.method !== 'POST' || req.headers.origin !== origin || !active || session.role !== 'prestador') {
        res.statusCode = 403
        return res.end('Solicitação inválida')
      }
      return await authorize(res, { alias: session.operator.alias, previous: session })
    }
    if (portal && ['/guias/103/identidade', '/api/guias/103/revisao'].includes(url.pathname)) {
      if (!active) { res.statusCode = 401; return res.end('Entre pelo Painel') }
      return await reviewAction(req, res, session, url.pathname === '/guias/103/identidade')
    }
    const api = portal && /^\/api\/guias(?:\/([^/]+))?$/.exec(url.pathname)
    const detail = portal && /^\/guias\/([^/]+)$/.exec(url.pathname)
    if (api || detail) {
      if (req.method !== 'GET') { res.writeHead(405, {Allow: 'GET'}); return res.end() }
      if (!active) { res.statusCode = 401; return res.end('Entre pelo Painel') }
      const actor = await guideActor(session)
      const id = (api || detail)[1]
      const guide = guideForSession(session, guides.find(item => item.id === id))
      const decision = decideGuide(actor, guide)
      const allowed = decision === 'permitido'
      if (id && !allowed) res.statusCode = 404
      if (api) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        return res.end(JSON.stringify(!id ? listGuides(actor).map(g => guideForSession(session, g)) : allowed ? guide : { message: 'Guia indisponível' }))
      }
      // Presenter diagnostics are limited to the known synthetic examples.
      const diagnostic = actor.role === 'prestador' && examples.includes(id) ? { id, decision } : null
      const review = id === reviewGuide.id && canReview(actor)
        ? { acr: actor.acr, elevated: session.elevated, at: reviews.get(session.sid)?.at } : null
      return page(session, false, { guide: allowed ? guide : null, diagnostic, review })
    }
    if (url.pathname !== '/') {
      res.statusCode = 404
      return res.end()
    }
    if (portal && (!active || alias)) return await authorize(res, {alias: alias ?? 'vale'})
    if (active) {
      page(session, false, portal ? { entries: listGuides(await guideActor(session)).map(g => guideForSession(session, g)) } : undefined)
      delete session.denied
      return
    }
    page()
  } catch (error) {
    console.error('OIDC', error.code ?? error.name, error.error ?? '', error.cause?.code ?? '')
    res.statusCode = 401
    page(null, true)
  }
}).listen(8080)
