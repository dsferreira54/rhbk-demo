export const operators = {
  vale: { id: 'OP-01', name: 'Operadora Vale' },
  serra: { id: 'OP-02', name: 'Operadora Serra' }
}

// A requested alias is only a hint. Resolve it after verification of the signed access token.
export function resolveOperator(organization, requested) {
  if (!Array.isArray(organization) || organization.length !== 1 ||
      organization[0] !== requested || !Object.hasOwn(operators, requested)) return null
  return { alias: requested, ...operators[requested] }
}
