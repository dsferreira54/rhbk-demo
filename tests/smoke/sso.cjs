const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')
const domain = execFileSync('oc', ['get','ingresses.config.openshift.io','cluster','-o','jsonpath={.spec.domain}'], {encoding:'utf8'})
const panel = `https://painel-operadora.${domain}/`
const portal = `https://portal-guias.${domain}/`
const local = process.argv.includes('--local')

async function diagnostics(page, client) {
  await page.getByText('Diagnóstico da sessão').click()
  const fields = await page.locator('dl div').evaluateAll(rows =>
    Object.fromEntries(rows.map(row => [row.firstChild.textContent, row.lastChild.textContent])))
  assert.equal(fields['Cliente OIDC'], client)
  assert.equal(fields['Organização'], 'vale')
  assert.ok(fields['Sessão SSO'] && fields['Sessão da aplicação'])
  return fields
}

async function run(browser) {
  const context = await browser.newContext({ locale: 'pt-BR', viewport: {width:1360, height:900} })
  context.setDefaultTimeout(15000)
  const requests = []
  context.on('request', request => {
    const { pathname, searchParams } = new URL(request.url())
    if (!pathname.endsWith('/protocol/openid-connect/auth')) return
    requests.push({
      client: searchParams.get('client_id'), pkce: searchParams.get('code_challenge_method'),
      redirect: searchParams.get('redirect_uri'), prompt: searchParams.get('prompt')
    })
  })
  const page = await context.newPage()
  try {
    const guest = await context.newPage()
    await guest.goto(portal)
    await guest.getByText('Entre pelo Painel').waitFor()
    assert.equal(await guest.locator('tbody tr').count(), 0)
    await guest.close()
    requests.length = 0
    await page.goto(panel)
    await page.getByText(local ? 'Entrar com conta local' : 'Entrar com a Operadora Vale').click()
    await page.locator('#username').waitFor()
    const realm = local ? 'plataforma' : 'operadora-vale'
    assert.equal(new URL(page.url()).pathname, `/realms/${realm}/protocol/openid-connect/auth`)
    console.log('Login', await page.title())
    await page.locator('#username').fill(local ? 'ensaio' : 'marina')
    if (!await page.locator('#password').isVisible()) await page.locator('#kc-login').click()
    await page.locator('#password').fill(local ? 'Ensaio!2026' : 'ValeDemo!2026')
    await page.locator('#kc-login').click()
    await page.getByText(local ? 'Olá, Ana.' : 'Olá, Marina.').waitFor()
    const first = await diagnostics(page, 'painel-operadora')
    const popup = page.waitForEvent('popup')
    await page.getByText('Abrir Portal de Guias').click()
    const next = await popup
    await next.getByText('GUIA-DEMO-101').waitFor()
    assert.equal(next.url(), portal)
    assert.equal(await next.locator('tbody tr').count(), 3)
    const second = await diagnostics(next, 'portal-guias')
    assert.equal(first['Sessão SSO'], second['Sessão SSO'])
    assert.notEqual(first['Sessão da aplicação'], second['Sessão da aplicação'])
    for (const [client, redirect] of [['painel-operadora',panel],['portal-guias',portal]]) {
      const auth = requests.find(req => req.client === client)
      assert.equal(auth.pkce, 'S256')
      assert.equal(auth.redirect, redirect + 'callback')
    }
    assert.equal(requests.at(-1).prompt, 'none')
    assert.equal(requests.filter(req => req.client === 'broker-plataforma').length, local ? 0 : 1)
    console.log('SSO validado com dois clientes, PKCE e sessões de aplicação distintas.')
    const [source, other] = local ? [next, page] : [page, next]
    const previousCookies = await context.cookies([panel, portal])
    await source.bringToFront()
    await source.getByRole('button', {name: 'Sair', exact: true}).click()
    await source.getByText('Boas-vindas').waitFor()
    assert.equal(source.url(), panel)
    const remaining = await context.cookies([panel, portal])
    assert.ok(!remaining.some(c => ['__Host-session', '__Host-login'].includes(c.name)))
    // The previous session cookies should also be unusable on the server.
    for (const root of [panel, portal]) {
      const old = previousCookies.find(c => c.name === '__Host-session' && c.domain === new URL(root).hostname)
      assert.ok(old)
      const check = await fetch(root + 'session', { headers: {cookie: `${old.name}=${old.value}`} })
      assert.equal(check.status, 200)
      assert.equal(await check.text(), '')
    }
    await other.bringToFront()
    await other.getByText('Boas-vindas').waitFor()
    await other.goto(portal)
    await other.getByText('Entre pelo Painel').waitFor()
    await source.bringToFront()
    await source.getByText(local ? 'Entrar com conta local' : 'Entrar com a Operadora Vale').click()
    await source.locator('#username').waitFor()
    assert.equal(new URL(source.url()).pathname, `/realms/${realm}/protocol/openid-connect/auth`)
    console.log('Saída pelo', local ? 'Portal' : 'Painel', 'validada nas duas abas. Novo login exigido.')
  } finally { await context.close() }
}

async function main() {
  const browser = await chromium.launch({channel: 'chrome'})
  try { await run(browser) } finally { await browser.close() }
}
main().catch(error => {
  console.error(error.message.split('\n')[0])
  process.exitCode = 1
})
