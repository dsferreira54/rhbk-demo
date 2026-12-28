const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')

const oc = (...args) => execFileSync('oc', args, {encoding: 'utf8'}).trim()
const domain = oc('get', 'ingresses.config.openshift.io', 'cluster', '-o', 'jsonpath={.spec.domain}')
const panel = `https://painel-operadora.${domain}/`
const portal = `https://portal-guias.${domain}/`
const groups = `https://rhbk-demo.${domain}/admin/master/console/#/plataforma/groups`
const rosa = '/clinicas/vale/rosa'
const iris = '/clinicas/vale/iris'

function credentials(name) {
  const { data } = JSON.parse(oc('get', 'secret', name, '-n', 'rhbk-demo', '-o', 'json'))
  return key => Buffer.from(data[key], 'base64').toString()
}

function webPods() {
  const { items } = JSON.parse(oc('get', 'pods', '-n', 'rhbk-demo', '-l',
    'app in (painel-operadora,portal-guias)', '-o', 'json'))
  assert.equal(items.length, 2, 'Aguarde o rollout do Painel e do Portal.')
  return items.map(pod => pod.metadata.uid).sort()
}

const member = (admin, name) => admin.getByRole('grid', {name:'Members'}).getByRole('row')
  .filter({has: admin.getByRole('link', {name, exact:true})})

async function openMembers(admin) {
  const read = credentials('rhbk-initial-admin')
  await admin.goto(groups)
  await admin.locator('#username').fill(read('username'))
  await admin.locator('#password').fill(read('password'))
  await admin.locator('#kc-login').click()
  for (const name of ['clinicas', 'vale', 'iris']) {
    await admin.getByRole('link', {name, exact:true}).click()
  }
  await admin.getByRole('tab', {name:'Members'}).click()
  await member(admin, 'leo').waitFor()
  assert.equal(await member(admin, 'lia').count(), 0, 'Lia já pertence à Íris. Vínculo preservado.')
}

async function addLia(admin) {
  await admin.getByRole('button', {name:'Add member'}).click()
  const dialog = admin.getByRole('dialog')
  const row = dialog.getByRole('row').filter({has: admin.getByText('lia', {exact:true})})
  await row.getByRole('checkbox').check()
  await dialog.getByRole('button', {name:'Add', exact:true}).click()
  await member(admin, 'lia').waitFor()
}

async function removeLia(admin) {
  const row = member(admin, 'lia')
  await row.getByRole('button', {name:'Kebab toggle'}).click()
  await admin.getByRole('menuitem', {name:'Leave', exact:true}).click()
  await row.waitFor({state:'detached'})
  await member(admin, 'leo').waitFor()
}

async function openPortal(page) {
  const read = credentials('rhbk-prestadores')
  await page.goto(panel)
  await page.getByText('Entrar com conta local').click()
  await page.locator('#username').fill('lia')
  if (!await page.locator('#password').isVisible()) await page.locator('#kc-login').click()
  await page.locator('#password').fill(read('LIA_PASSWORD'))
  await page.locator('#kc-login').click()
  const popup = page.waitForEvent('popup')
  await page.getByText('Abrir Portal de Guias').click()
  const tab = await popup
  await tab.getByText('Fila de atendimento').waitFor()
  return tab
}

async function checkAccess(tab, granted) {
  const ids = granted ? ['101', '102', '103'] : ['101', '103']
  assert.deepEqual(await tab.locator('.paths code').allTextContents(), granted ? [iris, rosa] : [rosa])
  assert.deepEqual(await tab.locator('tbody a').allTextContents(), ids.map(id => 'GUIA-DEMO-' + id))
  const url = portal + 'api/guias'
  const list = await tab.request.get(url)
  assert.deepEqual((await list.json()).map(g => g.id), ids)
  for (const id of ['101', '102', '201']) {
    const response = await tab.request.get(url + '/' + id)
    assert.equal(response.status(), ids.includes(id) ? 200 : 404)
    if (!ids.includes(id)) assert.deepEqual(await response.json(), {message: 'Guia indisponível'})
  }
  await tab.getByText('Diagnóstico da sessão').click()
  await tab.locator('dd').getByText('prestador', {exact:true}).waitFor()
  const sso = await tab.locator('dl div').filter({hasText:'Sessão SSO'}).locator('dd').innerText()
  await tab.getByText('Diagnóstico da sessão').click()
  return sso
}

async function renew(tab, granted, sso) {
  const auth = tab.waitForRequest(req => new URL(req.url()).pathname.endsWith('/openid-connect/auth'))
  await tab.getByRole('button', {name:'Atualizar permissões'}).click()
  const params = new URL((await auth).url()).searchParams
  assert.equal(params.get('prompt'), 'none')
  assert.ok(params.get('scope').split(' ').includes('organization:vale'))
  await tab.getByText('Fila de atendimento').waitFor()
  assert.equal(await checkAccess(tab, granted), sso)
}

async function run(browser) {
  const pods = webPods()
  const admin = await browser.newPage({locale:'en-US'})
  const page = await browser.newPage({locale:'pt-BR'})
  await openMembers(admin)
  const tab = await openPortal(page)
  const sso = await checkAccess(tab, false)
  try {
    await addLia(admin)
    assert.equal(await checkAccess(tab, false), sso)
    await renew(tab, true, sso)
    console.log('Lia recebeu a guia 102 após renovar o token. A guia 201 permanece bloqueada.')
  } finally {
    await admin.getByRole('tab', {name:'Members'}).click()
    await member(admin, 'leo').waitFor()
    if (await member(admin, 'lia').count()) await removeLia(admin)
  }
  assert.equal(await checkAccess(tab, true), sso)
  await renew(tab, false, sso)
  assert.deepEqual(webPods(), pods)
  await tab.getByRole('button', {name:'Sair'}).click()
  await tab.getByText('Boas-vindas').waitFor()
  console.log('Vínculo removido, acesso à 102 revogado no novo token e pods preservados.')
}

async function main() {
  const browser = await chromium.launch({channel:'chrome'})
  try { await run(browser) } finally { await browser.close() }
}
main().catch(error => {
  console.error(error.message.split('\n')[0], error.stack.match(/clinic-groups.cjs:\d+/)?.[0] ?? '')
  process.exitCode = 1
})
