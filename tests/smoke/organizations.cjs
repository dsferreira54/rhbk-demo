const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')

function oc(...args) {
  return execFileSync('oc', [...args, '-n', 'rhbk-demo'], { encoding: 'utf8' }).trim()
}
const base = 'https://' + oc('get', 'route', 'rhbk', '-o', 'jsonpath={.spec.host}')
const panel = 'https://' + oc('get', 'route', 'painel-operadora', '-o', 'jsonpath={.spec.host}') + '/'
const organizations = base + '/admin/master/console/#/plataforma/organizations'
function secret(name) {
  const { data } = JSON.parse(oc('get', 'secret', name, '-o', 'json'))
  return key => Buffer.from(data[key], 'base64').toString()
}

async function adminMembers(page) {
  const read = secret('rhbk-initial-admin')
  await page.goto(organizations)
  await page.locator('#username').fill(read('username'))
  await page.locator('#password').fill(read('password'))
  await page.locator('#kc-login').click()
  await page.getByText('Operadora Serra', {exact:true}).click()
  await page.getByText('Members', {exact:true}).click()
  await page.getByText('bia', {exact:true}).waitFor()
}

async function login(page, name) {
  const read = secret('rhbk-analistas')
  await page.goto(panel)
  await page.locator('.access').filter({hasText:'Sofia'}).getByText('Entrar com conta local').click()
  await page.locator('#username').waitFor()
  assert.equal(new URL(page.url()).pathname, '/realms/plataforma/protocol/openid-connect/auth')
  await page.locator('#username').fill(name)
  if (!await page.locator('#password').isVisible()) await page.locator('#kc-login').click()
  await page.locator('#password').fill(read(name.toUpperCase() + '_PASSWORD'))
  await page.locator('#kc-login').click()
  await page.locator('.current.vale').waitFor()
}

async function verify(page, alias) {
  assert.equal(page.url(), panel)
  await page.getByText('Diagnóstico da sessão').click()
  const values = await page.locator('dl div').evaluateAll(rows =>
    Object.fromEntries(rows.map(row => [row.firstChild.textContent, row.lastChild.textContent])))
  assert.equal(values['Cliente OIDC'], 'painel-operadora')
  assert.equal(values['Organização'], alias)
  assert.equal(values['Escopo solicitado'], 'organization:' + alias)
  assert.equal(values['ID interno'], alias === 'vale' ? 'OP-01' : 'OP-02')
  return values
}

async function change(page, alias, denied = false) {
  await page.getByText('Trocar operadora').click()
  const auth = page.waitForRequest(req => new URL(req.url()).pathname === '/realms/plataforma/protocol/openid-connect/auth')
  await page.getByRole('button', { name: alias === 'vale' ? 'Operadora Vale' : 'Operadora Serra' }).click()
  const params = new URL((await auth).url()).searchParams
  assert.ok(params.get('scope').split(' ').includes('organization:' + alias))
  assert.equal(params.get('prompt'), 'none')
  assert.equal(params.get('code_challenge_method'), 'S256')
  if (denied) await page.getByText('Acesso à Operadora Serra indisponível').waitFor()
  const expected = denied ? 'vale' : alias
  await page.locator('.current.' + expected).waitFor()
  return verify(page, expected)
}

async function queue(page, id, forbidden) {
  const popup = page.waitForEvent('popup')
  await page.getByText('Abrir Portal de Guias').click()
  const tab = await popup
  await tab.getByText('GUIA-DEMO-' + id).waitFor()
  assert.equal(await tab.getByText('GUIA-DEMO-' + forbidden).count(), 0)
  await tab.close()
}

const sofiaRow = page => page.getByRole('row').filter({has: page.getByText('sofia', {exact:true})})

async function add(admin) {
  await admin.getByText('Add member', {exact:true}).click()
  await admin.getByText('Add realm user', {exact:true}).click()
  await sofiaRow(admin).getByRole('checkbox').check()
  await admin.getByRole('button', {name:'Add', exact:true}).click()
  await admin.getByRole('dialog').waitFor({state:'hidden'})
  await sofiaRow(admin).waitFor()
}

async function remove(admin) {
  await sofiaRow(admin).getByRole('checkbox').check()
  await admin.getByRole('button', {name:'Remove member',exact:true}).click()
  await sofiaRow(admin).waitFor({state:'detached'})
  await admin.getByText('bia', {exact:true}).waitFor()
}

async function run(browser) {
  const admin = await browser.newPage({locale:'en-US'})
  const page = await browser.newPage({locale:'pt-BR'})
  await adminMembers(admin)
  assert.equal(await sofiaRow(admin).count(), 0, 'Sofia já pertence à Serra. Restaure o cenário antes do teste.')
  await login(page, 'sofia')
  const start = await verify(page, 'vale')
  const denied = await change(page, 'serra', true)
  assert.equal(denied['Sessão da aplicação'], start['Sessão da aplicação'])
  console.log('Sofia permaneceu na Vale após a recusa.')
  try {
    await add(admin)
    const serra = await change(page, 'serra')
    assert.equal(start['Sessão SSO'], serra['Sessão SSO'])
    assert.notEqual(start['Sessão da aplicação'], serra['Sessão da aplicação'])
    await queue(page, '201', '101')
    const vale = await change(page, 'vale')
    assert.equal(start['Sessão SSO'], vale['Sessão SSO'])
    await queue(page, '101', '201')
    console.log('Inclusão no Console, troca para Serra e retorno à Vale validados.')
  } finally {
    await admin.reload()
    await admin.getByText('bia', {exact:true}).waitFor()
    if (await sofiaRow(admin).count()) await remove(admin)
  }
  await change(page, 'serra', true)
  console.log('Vínculo de Sofia com a Serra removido e recusa reconfirmada.')
  const backup = await browser.newPage({locale:'pt-BR'})
  await login(backup, 'bia')
  await change(backup, 'serra')
  console.log('Conta de contingência validada.')
}

async function main() {
  const browser = await chromium.launch({channel:'chrome'})
  try { await run(browser) } finally { await browser.close() }
}
main().catch(error => {
  console.error(error.message.split('\n')[0])
  process.exitCode = 1
})
