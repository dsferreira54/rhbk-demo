const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const icons = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  file: 'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6m-6 4h4',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  check: 'm5 12 5 5 9-10',
}
function icon(key) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`
}

function login() {
  return `<section class="login card">
    <div class="copy">
      <div class="eyebrow">Painel da Operadora</div>
      <h1>Boas-vindas</h1>
      <p>Use sua conta da operadora para consultar as guias de atendimento.</p>
      <a class="button" href="/login">${icon('lock')} Entrar com a Operadora Vale ${icon('arrow')}</a>
      <a class="local" href="/login?local">Entrar com conta local</a>
    </div>
    <div class="art" aria-hidden="true"><div class="orbit"><div class="paper">
      <div class="cross">+</div><i></i><i></i><i></i><b>${icon('check')}</b>
    </div></div></div>
  </section>`
}

function panel(domain, session) {
  return `<h1>Olá, ${escape(session.firstName)}.</h1><p>Você está na Operadora Vale.</p>
    <section class="card module">
      <div class="tile">${icon('file')}</div>
      <div><h2>Portal de Guias</h2><p>Consulte a fila de atendimento e acompanhe o status das guias.</p></div>
      <a class="button" target="_blank" rel="noopener" href="https://portal-guias.${domain}/">Abrir Portal de Guias ${icon('arrow')}</a>
    </section>`
}

function queue() {
  const entries = [
    ['101','Clínica Rosa','Recebida','blue'],
    ['102','Clínica Íris','Em análise','green'],
    ['103','Clínica Rosa','Revisão pendente','gold']
  ]
  return `<h1>Fila de atendimento</h1><p>Operadora Vale · 3 guias na fila interna</p>
  <section class="card queue"><table>
    <thead><tr><th>Guia</th><th>Prestador</th><th>Status</th></tr></thead>
    <tbody>${entries.map(([id, clinic, status, color]) => `<tr>
      <td>GUIA-DEMO-${id}</td><td>${clinic}</td><td><span class="tag ${color}">${status}</span></td>
    </tr>`).join('')}</tbody>
  </table></section>`
}

function identity(session) {
  return `<details class="card">
    <summary>${icon('code')} Diagnóstico da sessão</summary>
    <dl>${Object.entries({
      'Cliente OIDC': session.client, 'Organização': 'vale',
      'Sessão SSO': session.sso, 'Sessão da aplicação': session.app,
      'Emissor': session.issuer, 'Audiência da API': 'guias-api', 'Papel': 'operacao-interna'
    }).map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
    <p>Os códigos de sessão são resumos para comparação.</p>
  </details>`
}

export function render({ session, portal, error, domain }) {
  const title = portal ? 'Portal de Guias' : 'Painel da Operadora'
  let body
  if (error) {
    body = `<section class="card copy"><h1>Entre pelo Painel</h1>
      <p>Não foi possível validar a sessão. Abra o Painel e entre novamente.</p>
      <a class="button" href="https://painel-operadora.${domain}/">Voltar ao Painel ${icon('arrow')}</a></section>`
  } else if (session) {
    body = (portal ? queue() : panel(domain, session)) + identity(session)
  } else body = login()
  return `<!doctype html>
    <html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title><link rel="stylesheet" href="/style.css"></head>
    <body><header><div class="wrap"><div class="brand">${icon('pulse')}${title}</div>
    ${session ? `<div class="user">${escape(session.name)}<small>Operadora Vale</small></div>` : ''}
    </div></header><main class="wrap">${body}</main>
    <footer class="wrap">Ambiente de demonstração · Dados fictícios</footer></body></html>`
}
