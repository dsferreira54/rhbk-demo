import { createServer } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import * as oidc from 'openid-client'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { render } from './view.mjs'

const { DOMAIN, CLIENT_ID } = process.env
const portal = CLIENT_ID === 'portal-guias'
const issuer = `https://rhbk-demo.${DOMAIN}/realms/plataforma`
const origin = `https://${CLIENT_ID}.${DOMAIN}`
const config = await oidc.discovery(new URL(issuer), CLIENT_ID, undefined, oidc.None())
oidc.enableNonRepudiationChecks(config)
const keys = createRemoteJWKSet(new URL(config.serverMetadata().jwks_uri))
const css = readFileSync(new URL('./style.css', import.meta.url))
const sessions = new Map()
const pending = new Map()
setInterval(() => {
  for (const store of [sessions, pending]) {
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

async function authorize(res, local) {
  const verifier = oidc.randomPKCECodeVerifier()
  const txn = {
    verifier, state: oidc.randomState(), nonce: oidc.randomNonce(), expires: Date.now() + 300000
  }
  const id = randomUUID()
  pending.set(id, txn)
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: origin + '/callback', response_type: 'code',
    scope: 'openid profile email organization:vale',
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256', state: txn.state, nonce: txn.nonce,
    ...(portal ? { prompt: 'none' } : { kc_idp_hint: local ? '' : 'vale' })
  })
  redirect(res, url.href, [cookie('login', id, 300)])
}

async function callback(req, res, url) {
  const key = getCookie(req, 'login')
  const txn = pending.get(key)
  pending.delete(key)
  if (!txn || txn.expires <= Date.now()) throw Error('expired_login')
  const tokens = await oidc.authorizationCodeGrant(config, url, {
    pkceCodeVerifier: txn.verifier, expectedState: txn.state, expectedNonce: txn.nonce,
    idTokenExpected: true
  })
  const profile = tokens.claims()
  const { payload } = await jwtVerify(tokens.access_token, keys, {
    issuer, audience: 'guias-api', algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'sid']
  })
  if (payload.typ !== 'Bearer' || payload.azp !== CLIENT_ID || payload.sub !== profile.sub ||
      !Array.isArray(payload.organization) || !payload.organization.includes('vale') ||
      !payload.resource_access?.['guias-api']?.roles?.includes('operacao-interna')) {
    throw Error('access_denied')
  }
  const id = randomUUID()
  sessions.delete(getCookie(req, 'session'))
  sessions.set(id, {
    firstName: profile.given_name, name: profile.name, client: CLIENT_ID,
    expires: payload.exp * 1000, sso: fingerprint(payload.sid), app: fingerprint(id), issuer
  })
  redirect(res, '/', [cookie('session', id, payload.exp - Math.ceil(Date.now()/1000)), cookie('login','',0)])
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  const page = (session, error) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(render({ session, portal, error, domain: DOMAIN }))
  }
  try {
    const url = new URL(origin + req.url)
    if (url.pathname === '/health') return res.end('ok')
    if (url.pathname === '/style.css') {
      res.setHeader('Content-Type','text/css')
      return res.end(css)
    }
    if (url.pathname === '/callback') return await callback(req, res, url)
    if (url.pathname === '/login') return await authorize(res, url.searchParams.has('local'))
    if (url.pathname !== '/') {
      res.statusCode = 404
      return res.end()
    }
    const session = sessions.get(getCookie(req, 'session'))
    if (session?.expires > Date.now()) return page(session)
    if (portal) return await authorize(res, false)
    page()
  } catch (error) {
    console.error('OIDC', error.code ?? error.name, error.error ?? '', error.cause?.code ?? '')
    res.statusCode = 401
    page(null, true)
  }
}).listen(8080)
