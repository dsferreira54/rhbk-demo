const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright')

const oc = (...args) => execFileSync('oc', args, {encoding: 'utf8'}).trim()
const domain = oc('get', 'ingresses.config.openshift.io', 'cluster', '-o', 'jsonpath={.spec.domain}')
const panel = `https://painel-operadora.${domain}/`
const portal = `https://portal-guias.${domain}/`
const {data} = JSON.parse(oc('get', 'secret', 'rhbk-prestadores', '-n', 'rhbk-demo', '-o', 'json'))

async function check(browser, name, visible, denied) {
  const context = await browser.newContext({locale: 'pt-BR'})
  context.setDefaultTimeout(15000)
  try {
    assert.equal((await context.request.get(portal + 'api/guias/101')).status(), 401)
    const page = await context.newPage()
    await page.goto(panel)
    await page.getByRole('link', {name: 'Entrar com conta local'}).click()
    await page.locator('#username').fill(name.toLowerCase())
    if (!await page.locator('#password').isVisible()) await page.locator('#kc-login').click()
    await page.locator('#password').fill(Buffer.from(data[name.toUpperCase() + '_PASSWORD'], 'base64').toString())
    await page.locator('#kc-login').click()
    await page.getByText(`Olá, ${name}.`).waitFor()
    const popup = page.waitForEvent('popup')
    await page.getByRole('link', {name: 'Abrir Portal de Guias'}).click()
    const tab = await popup
    await tab.getByRole('heading', {name: 'Fila de atendimento'}).waitFor()
    assert.deepEqual(await tab.locator('tbody a').allTextContents(), visible.map(id => 'GUIA-DEMO-' + id))
    await tab.getByText('Diagnóstico da sessão').click()
    await tab.locator('dd').getByText('prestador', {exact: true}).waitFor()
    const list = await context.request.get(portal + 'api/guias')
    assert.deepEqual((await list.json()).map(item => item.id), visible)
    for (const id of visible) {
      const res = await context.request.get(portal + 'api/guias/' + id)
      assert.equal(res.status(), 200)
      assert.equal((await res.json()).id, id)
    }

    await tab.getByRole('link', {name: 'GUIA-DEMO-' + visible[0]}).click()
    await tab.getByRole('heading', {name: 'GUIA-DEMO-' + visible[0]}).waitFor()
    await tab.getByRole('link', {name: 'Voltar à fila'}).click()
    for (const [id, reason] of denied) {
      const res = await context.request.get(portal + 'api/guias/' + id)
      assert.equal(res.status(), 404)
      assert.deepEqual(await res.json(), { message: 'Guia indisponível' })
      await tab.getByRole('link', {name: 'Consultar ' + id}).click()
      await tab.getByRole('heading', {name: 'Guia indisponível'}).waitFor()
      await tab.getByText('Diagnóstico do ensaio').click()
      await tab.getByText(reason, {exact: false}).waitFor()
      await tab.getByRole('link', {name: 'Voltar à fila'}).click()
    }
    const nonexistent = await context.request.get(portal + 'api/guias/999')
    assert.equal(nonexistent.status(), 404)
    assert.deepEqual(await nonexistent.json(), {message: 'Guia indisponível'})
    await tab.getByRole('button', {name: 'Sair', exact: true}).click()
    await tab.getByRole('heading', {name: 'Boas-vindas'}).waitFor()
    assert.equal((await context.request.get(portal + 'api/guias/' + visible[0])).status(), 401)
    console.log(`${name}: lista filtrada, guias autorizadas, recusas uniformes e logout verificados.`)
  } finally { await context.close() }
}

async function main() {
  const browser = await chromium.launch({channel: 'chrome'})
  try {
    await check(browser, 'Lia', ['101', '103'], [['102', 'fora do vínculo com a clínica'], ['201', 'fora da operadora']])
    await check(browser, 'Leo', ['102'], [['101', 'fora do vínculo com a clínica'], ['201', 'fora da operadora']])
  } finally { await browser.close() }
}

main().catch(error => {
  console.error(error.message.split('\n')[0])
  process.exitCode = 1
})
