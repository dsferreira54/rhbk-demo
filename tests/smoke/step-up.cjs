const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')
const auditorCredentials = require('../../scripts/rafa.cjs')

const domain = execFileSync('oc', ['get', 'ingresses.config.openshift.io', 'cluster', '-o', 'jsonpath={.spec.domain}'], {encoding:'utf8'})
const panel = `https://painel-operadora.${domain}`
const portal = `https://portal-guias.${domain}`
const guide = portal + '/api/guias/103'
const confirm = guide + '/revisao'
const post = request => request.post(confirm, {headers: {Origin: portal}, maxRedirects: 0})

async function login(context, user, password) {
  const page = await context.newPage()
  await page.goto(panel)
  await page.getByText('Entrar com conta local').click()
  await page.locator('#username').fill(user)
  if (!await page.locator('#password').isVisible()) await page.locator('#kc-login').click()
  await page.locator('#password').fill(password)
  await page.locator('#kc-login').click()
  const popup = page.waitForEvent('popup')
  await page.getByText('Abrir Portal de Guias').click()
  const tab = await popup
  await tab.getByText('GUIA-DEMO-103').click()
  await tab.getByText('Clínica Rosa · Revisão pendente').waitFor()
  return tab
}

async function run(browser) {
  const context = await browser.newContext({locale:'pt-BR'})
  context.setDefaultTimeout(18000)
  const {request} = context
  const status = async () => (await (await request.get(guide)).json()).status
  assert.equal((await post(request)).status(), 401)
  const auditor = auditorCredentials()
  const tab = await login(context, 'rafa', auditor.password)
  const verify = tab.getByRole('button', {name:'Verificar identidade'})
  await verify.waitFor()
  const level = tab.locator('.review .eyebrow')
  console.log('Consulta inicial', await level.innerText())
  assert.match(await level.textContent(), /ACR 1$/)
  assert.equal((await post(request)).status(), 403)
  const auth = tab.waitForRequest(req => new URL(req.url()).pathname.endsWith('/openid-connect/auth'))
  await verify.click()
  const claims = JSON.parse(new URL((await auth).url()).searchParams.get('claims'))
  assert.deepEqual(claims.id_token.acr, {essential:true, values:['2']})
  const otp = tab.locator('#otp')
  await otp.waitFor()
  console.log('Acesso inicial permitido, confirmação direta bloqueada, desafio TOTP recebido.')
  await tab.goto(portal + '/guias/103')
  await verify.waitFor()
  assert.equal(await status(), 'Revisão pendente')
  await verify.click()
  const rejected = tab.waitForResponse(res => res.request().method() === 'POST' &&
    new URL(res.url()).pathname.includes('/login-actions/authenticate'))
  await otp.fill('invalido')
  await tab.locator('#kc-login').click()
  await rejected
  await otp.waitFor()
  assert.equal(await status(), 'Revisão pendente')
  assert.equal((await post(request)).status(), 403)
  console.log('Desafio abandonado e código inválido mantiveram a guia pendente.')
  const app = await context.newPage()
  const file = process.env.RAFA_HTML || resolve(__dirname, '../../docs/rafa.local.html')
  await app.goto(pathToFileURL(file).href)
  const card = app.locator('#autenticador')
  await card.getByRole('button', {name:'Copiar código'}).click()
  await card.getByText('Copiado!', {exact:true}).waitFor()
  const value = await card.locator('.token-code').textContent()
  assert.ok(/^\d{6}$/.test(value) && value === auditor.code(), 'Código do autenticador incorreto')
  await tab.bringToFront()
  await otp.press(process.platform === 'darwin' ? 'Meta+v' : 'Control+v')
  assert.ok(await otp.inputValue() === value, 'Falha ao colar o código')
  await app.close()
  console.log('Código copiado do autenticador e colado no Keycloak.')
  await tab.locator('#kc-login').click()
  await tab.getByText('Identidade confirmada', {exact:true}).waitFor()
  assert.equal(tab.url(), portal + '/guias/103')
  assert.match(await level.textContent(), /ACR 2$/)
  assert.equal(await status(), 'Revisão pendente')
  assert.equal((await request.post(confirm, {headers: {Origin:'https://example.org'}})).status(), 403)
  const result = tab.waitForResponse(res => res.url() === confirm)
  await tab.getByRole('button', {name:'Confirmar revisão'}).click()
  assert.equal((await result).status(), 303)
  await tab.getByText('Revisão registrada', {exact:true}).waitFor()
  assert.equal(await status(), 'Revisão confirmada')
  assert.equal((await post(request)).status(), 303)
  await tab.getByText('Voltar à fila').click()
  await tab.getByText('Revisão confirmada', {exact:true}).waitFor()
  await tab.getByRole('button', {name:'Sair'}).click()
  await tab.getByText('Boas-vindas').waitFor()
  assert.equal((await post(request)).status(), 401)
  console.log('ACR 2, confirmação explícita, nova consulta e saída validados.')
  const staff = await login(context, 'ensaio', 'Ensaio!2026')
  assert.equal(await staff.locator('.review').count(), 0)
  assert.equal((await post(request)).status(), 403)
  console.log('Conta sem papel auditor bloqueada.')
  await context.close()
}

async function main() {
  const browser = await chromium.launch({channel:'chrome'})
  try { await run(browser) } finally { await browser.close() }
}
main().catch(error => {
  console.error(error.message.split('\n')[0], error.stack.match(/step-up.cjs:\d+/)?.[0] ?? '')
  process.exitCode = 1
})
