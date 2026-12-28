import test from 'node:test'
import assert from 'node:assert/strict'
import { clinicGroups, guideRole, listGuides, decideGuide, guides } from '../apps/web/guides.mjs'

const rosa = '/clinicas/vale/rosa'
const iris = '/clinicas/vale/iris'
const sol = '/clinicas/serra/sol'

function provider(groups, operator = 'vale') {
  return { role: 'prestador', operator, groups: clinicGroups({ groups }) }
}

test('Missing, malformed and partial group paths confer no access', () => {
  for (const groups of [undefined, null, rosa, [rosa, null], [], ['rosa'], ['/clinicas/vale'],
    [rosa + '/subgrupo'], [rosa + '-2'], ['/clinicas/serra/rosa'], ['/outra/vale/rosa']]) {
    const actor = provider(groups)
    assert.deepEqual(listGuides(actor), [])
    assert.notEqual(decideGuide(actor, guides[0]), 'permitido')
  }
})

test('Full paths grant access only in the active organization and with a valid role', () => {
  const groups = [iris, sol, rosa]
  assert.deepEqual(listGuides(provider(groups)).map(g => g.id), ['101', '102', '103'])
  assert.equal(decideGuide(provider(groups), guides[3]), 'fora da operadora')
  assert.deepEqual(listGuides(provider(groups, 'serra')).map(g => g.id), ['201'])
  assert.equal(guideRole({resource_access:{'guias-api':{roles:'prestador'}}}), null)
  assert.deepEqual(listGuides({ ...provider(groups), role: null }), [])
})
