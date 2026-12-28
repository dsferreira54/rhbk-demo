export const guides = [
  { id: '101', operator: 'vale', clinic: 'rosa', label: 'Clínica Rosa', status: 'Recebida', color: 'blue' },
  { id: '102', operator: 'vale', clinic: 'iris', label: 'Clínica Íris', status: 'Em análise', color: 'green' },
  { id: '103', operator: 'vale', clinic: 'rosa', label: 'Clínica Rosa', status: 'Revisão pendente', color: 'gold' },
  { id: '201', operator: 'serra', clinic: 'sol', label: 'Clínica Sol', status: 'Recebida', color: 'blue' }
]

export const examples = ['101', '102', '201']

export function clinicGroups(payload) {
  const { groups } = payload
  if (!Array.isArray(groups) || !groups.every(path => typeof path === 'string')) return []
  return groups.filter(path => /^\/clinicas\/[^/]+\/[^/]+$/.test(path)).sort()
}

export function guideRole(payload) {
  const roles = payload.resource_access?.['guias-api']?.roles
  if (!Array.isArray(roles)) return null
  if (roles?.includes('prestador')) return 'prestador'
  if (roles?.includes('auditor')) return 'auditor'
  if (roles?.includes('operacao-interna')) return 'operacao-interna'
  return null
}

export function decideGuide(actor, guide) {
  if (!actor.role) return 'papel insuficiente'
  if (!guide) return 'guia desconhecida'
  if (actor.operator !== guide.operator) return 'fora da operadora'
  if (actor.role === 'prestador' && !actor.groups?.includes(`/clinicas/${guide.operator}/${guide.clinic}`)) {
    return 'fora do vínculo com a clínica'
  }
  return 'permitido'
}

export function listGuides(actor) {
  return guides.filter(guide => decideGuide(actor, guide) === 'permitido')
}

export const reviewGuide = guides.find(guide => guide.id === '103')

export function canReview(actor) {
  return actor.role === 'auditor' && decideGuide(actor, reviewGuide) === 'permitido'
}
