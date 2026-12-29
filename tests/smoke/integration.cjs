const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')
const oc = (...args) => execFileSync('oc', args, {encoding:'utf8'})
const domain = oc('get','ingresses.config.openshift.io','cluster','-o','jsonpath={.spec.domain}')
const panel = `https://painel-operadora.${domain}`
const portal = `https://portal-guias.${domain}`
const integration = panel + '/integracao'
const credential = Buffer.from(oc('get','secret','rhbk-integrador','-n','rhbk-demo','-o',
  'jsonpath={.data.INTEGRATOR_SECRET}'), 'base64').toString()
assert.ok(credential.length > 0)

async function login(page, user, password) {
  await page.getByText('Entrar com conta local').click()
  await page.locator('#username').fill(user)
  if (!await page.locator('#password').isVisible()) await page.locator('#kc-login').click()
  await page.locator('#password').fill(password)
  await page.locator('#kc-login').click()
  await page.getByText('Abrir Portal de Guias').waitFor()
}

async function run(browser) {
  const context = await browser.newContext({locale:'pt-BR'})
  context.setDefaultTimeout(17000)
  const {request} = context
  const page = await context.newPage()
  const status = portal + '/api/guias/101/status'
  assert.equal((await request.get(status)).status(), 401)
  assert.equal((await request.get(integration, {maxRedirects:0})).status(), 303)
  await page.goto(panel)
  await login(page, 'ensaio', 'Ensaio!2026')
  const popup = page.waitForEvent('popup')
  await page.getByText('Abrir Portal de Guias').click()
  const other = await popup
  await other.getByText('GUIA-DEMO-101').waitFor()
  assert.equal((await request.get(status)).status(), 401, 'A sessão humana não autoriza o serviço')
  const post = origin => request.post(integration + '?acao=consultar', { headers:{Origin:origin} })
  assert.equal((await post('https://example.org')).status(), 403)
  await page.bringToFront()
  await page.getByText('Abrir integração').click()
  let leaked = false
  const sensitive = /\beyJ[\w-]+\.[\w-]+\.[\w-]+|client_secret|Bearer |Basic /i
  page.on('request', req => {
    const data = JSON.stringify([req.url(),req.headers(),req.postData()])
    if (data.includes(credential) || sensitive.test(data) || req.url().includes('/openid-connect/token')) leaked = true
  })
  for (const [action, method, id, code, text] of [
    ['Consultar status','GET',101,200,'Recebida'],
    ['Tentar alterar status','PATCH',101,403,'Alteração recusada'],
    ['Consultar status','GET',101,200,'Recebida'],
    ['Consultar 201 da Serra','GET',201,404,'Guia indisponível'],
    ['Usar token de relatórios','GET',101,401,'Token recusado']
  ]) {
    await page.getByRole('button', {name:action, exact:true}).click()
    await page.waitForLoadState()
    assert.ok(!await page.locator('[role=alert]').count(), 'Falha do backend de integração')
    const result = await page.locator('.api-result').innerText()
    assert.ok(result.includes('HTTP ' + code) && result.includes(method + ' /api/guias/' + id + '/status'))
    assert.ok(result.includes(text))
    assert.equal(result.includes('integrador-vale'), code !== 401)
    if (code === 404) assert.doesNotMatch(result, /Recebida|Clínica Sol/)
    await page.getByText('Diagnóstico da integração').click()
    const fields = await page.locator('dd').allTextContents()
    assert.deepEqual(fields, ['integrador-vale',code === 401 ? 'relatorios-api' : 'guias-api','vale','guias-status-ler'])
    const html = await page.content()
    assert.ok(!leaked && !html.includes(credential) && !sensitive.test(html))
    console.log(method, id, code, text)
  }
  await page.getByRole('button', {name:'Sair'}).click()
  await page.getByText('Boas-vindas').waitFor()
  await other.bringToFront()
  await other.getByText('Boas-vindas').waitFor()
  await page.bringToFront()
  const encoded = oc('get','secret','rhbk-prestadores','-n','rhbk-demo','-o','jsonpath={.data.LIA_PASSWORD}')
  await login(page, 'lia', Buffer.from(encoded, 'base64').toString())
  assert.equal(await page.getByText('Abrir integração').count(), 0)
  assert.equal((await request.get(integration)).status(), 403)
  assert.equal((await post(panel)).status(), 403)
  await page.getByRole('button', {name:'Sair'}).click()
  await page.getByText('Boas-vindas').waitFor()
  console.log('Saída em duas abas, troca de conta e restrição à equipe interna validadas.')
  await context.close()
}
async function main() {
  const browser = await chromium.launch({channel:'chrome'})
  try { await run(browser) } finally { await browser.close() }
}
main().catch(error => {
  console.error(error.message.split('\n')[0], error.stack.match(/integration.cjs:\d+/)?.[0] ?? '')
  process.exitCode = 1
})
