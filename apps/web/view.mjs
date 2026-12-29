import { operators } from './organizations.mjs'
import { examples } from './guides.mjs'

const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const icons = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  exit: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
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
      <div class="access">
        <strong id="vale-login">Marina · Operadora Vale</strong>
        <a class="button" href="/login" aria-describedby="vale-login">${icon('lock')} Entrar com a Operadora Vale ${icon('arrow')}</a>
      </div>
      <div class="access">
        <strong id="local-login">Sofia, Bia, Ana, Lia, Leo e Rafa · Plataforma de Saúde</strong>
        <a class="button local" href="/login?local" aria-describedby="local-login">${icon('lock')} Entrar com conta local ${icon('arrow')}</a>
      </div>
      <form method="post" action="/logout"><button class="reset">Encerrar sessão anterior</button></form>
    </div>
    <div class="art" aria-hidden="true"><div class="orbit"><div class="paper">
      <div class="cross">+</div><i></i><i></i><i></i><b>${icon('check')}</b>
    </div></div></div>
  </section>`
}

function panel(domain, session) {
  const { operator, denied } = session
  const target = operator.alias === 'vale' ? 'serra' : 'vale'
  return `<div class="account">
      <div><h1>Olá, ${escape(session.firstName)}.</h1>
        <span class="tag current ${operator.alias}">${operator.name}</span>
      </div>
      <details class="switcher">
        <summary>Trocar operadora</summary>
        <form method="post" action="/trocar?org=${target}">
          <button type="submit">${operators[target].name} ${icon('arrow')}</button>
        </form>
      </details>
    </div>
    ${denied ? `<aside role="alert"><strong>Acesso à ${denied} indisponível</strong>
      <div>O vínculo com essa operadora não foi confirmado. Você continua na ${operator.name}.</div></aside>` : ''}
    <section class="card module">
      <div class="tile">${icon('file')}</div>
      <div><h2>Portal de Guias</h2><p>Consulte a fila de atendimento da ${operator.name}.</p></div>
      <a class="button" target="_blank" rel="noopener" href="https://portal-guias.${domain}/?org=${operator.alias}">Abrir Portal de Guias ${icon('arrow')}</a>
    </section>
    ${session.role === 'operacao-interna' && operator.alias === 'vale' ? `<section class="card module">
      <div class="tile">${icon('code')}</div>
      <div><h2>Integração de Guias</h2><p>Acompanhe as consultas automáticas da Vale.</p></div>
      <a class="button local" href="/integracao">Abrir integração ${icon('arrow')}</a>
    </section>` : ''}`
}

function integration({ result, unavailable }) {
  const button = (action, label, secondary = true) =>
    `<button class="button${secondary ? ' local' : ''}" formaction="/integracao?acao=${action}">${label}</button>`
  const messages = {
    permitido: ['Consulta permitida', `Status da guia · ${escape(result?.value)}`],
    somente_leitura: ['Alteração recusada', 'A conta de serviço só pode consultar. O status permanece igual.'],
    guia_indisponivel: ['Guia indisponível', 'A consulta à Serra não retornou dados da guia.'],
    token_invalido: ['Token recusado', 'A API exige guias-api como audiência.'],
    sem_leitura: ['Consulta recusada', 'Falta a permissão de leitura.']
  }
  const [title, reason] = messages[result?.decision] ?? ['Resposta inesperada', 'Confira a configuração da integração.']
  return `<div class="integration">
    <a href="/">← Voltar ao Painel</a>
    <h1>Integração de Guias</h1>
    <p>Você inicia o teste. O sistema da Vale usa a própria conta de serviço.</p>
    <div class="card">
      <div class="pipeline">
        <div>${icon('code')}<span><small>Conta de serviço</small>integrador-vale</span></div>${icon('arrow')}
        <div>${icon('lock')}<span><small>Keycloak</small>Client Credentials</span></div>${icon('arrow')}
        <div>${icon('file')}<span><small>API de Guias</small>guias-api</span></div>
      </div>
      <form method="post">
        <div><strong>GUIA-DEMO-101</strong><small>Operadora Vale · Clínica Rosa</small></div>
        ${button('consultar','Consultar status',false)}${button('alterar','Tentar alterar status')}
      </form>
      <form method="post">
        <strong>Testes adicionais</strong>${button('serra','Consultar 201 da Serra')}${button('destino','Usar token de relatórios')}
      </form>
    </div>
    ${unavailable ? '<aside role="alert">Não foi possível concluir a chamada. Confira o Keycloak e o Portal e tente novamente.</aside>' :
      result ? `<section class="api-result ${result.status === 200 ? 'allow' : 'deny'}" role="status">
        <div><span class="tag">HTTP ${result.status}</span><code>${result.method} ${result.path}</code></div>
        <h2>${title}</h2><p>${reason}</p>
        <div>${result.actor ? `Ator reconhecido pela API · <strong>${escape(result.actor)}</strong>` : 'A API não aceitou a identidade.'}</div>
      </section>
      <details class="card"><summary>${icon('code')} Diagnóstico da integração</summary>
        <dl>${Object.entries({
          'Cliente · azp': result.client, 'Audiência · aud': result.audience, 'Operadora': result.operator,
          'Papel · realm_access': result.role
        }).map(([key,value]) => `<div><dt>${key}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
        <p>Campos do token de serviço verificado pelo Painel antes do envio à API.</p>
      </details>` : '<p class="hint">Clique em <strong>Consultar status</strong> para ver a primeira resposta da API.</p>'}
  </div>`
}

function queue(session, entries) {
  const { operator, role } = session
  return `<h1>Fila de atendimento</h1><p>${operator.name} · ${entries.length} ${entries.length === 1 ? 'guia disponível' : 'guias disponíveis'}</p>
  ${role === 'prestador' ? `<section class="card permissions">
    <div><strong>Grupos de clínicas no token</strong>
      <div class="paths">${session.groups.map(path => `<code>${escape(path)}</code>`).join('') || 'Nenhum vínculo de clínica'}</div>
    </div>
    <form method="post" action="/permissoes"><button class="button local">Atualizar permissões</button></form>
  </section>` : ''}
  <section class="card queue"><table>
    <thead><tr><th>Guia</th><th>Prestador</th><th>Status</th></tr></thead>
    <tbody>${entries.map(({id, label, status, color}) => `<tr>
      <td><a href="/guias/${id}">GUIA-DEMO-${id}</a></td><td>${label}</td><td><span class="tag ${color}">${status}</span></td>
    </tr>`).join('')}</tbody>
  </table></section>
  ${role === 'prestador' ? `<section class="card copy rehearsal">
    <h2>Verificação de permissões</h2>
    <p>Consulte as guias fictícias do ensaio com a mesma conta.</p>
    <nav aria-label="Guias do ensaio">${examples.map(id => `<a class="button local" href="/guias/${id}">Consultar ${id}</a>`).join('')}</nav>
  </section>` : ''}`
}

function reviewPanel({ acr, elevated, at }) {
  const result = at ? 'Revisão registrada' : elevated ? 'Identidade confirmada' : 'Confirme sua identidade para concluir a revisão'
  const description = at ? `Registro do auditor em ${new Date(at).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'})} (Brasília).`
    : elevated ? 'A guia continua pendente até você confirmar a revisão.'
      : 'Use o código temporário do autenticador para avançar. A guia permanece pendente durante a verificação.'
  return `<section class="review">
    <div class="eyebrow">Auditor · Operadora Vale · ACR ${escape(acr ?? 'indisponível')}</div>
    <h2>${result}</h2><p>${description}</p>
    ${at ? '' : `<form method="post" action="${elevated ? '/api/guias/103/revisao' : '/guias/103/identidade'}">
      <button class="button">${icon(elevated ? 'check' : 'lock')} ${elevated ? 'Confirmar revisão' : 'Verificar identidade'}</button>
    </form>`}
  </section>`
}

function guideDetail({ guide, diagnostic, review }) {
  return `<section class="card copy">
    ${guide ? `<h1>GUIA-DEMO-${guide.id}</h1><p>${guide.label} · ${guide.status}</p>` :
      '<h1>Guia indisponível</h1><p>Esta consulta não retornou dados.</p>'}
    ${review ? reviewPanel(review) : ''}
    <a class="button${review ? ' local' : ''}" href="/">Voltar à fila ${icon('arrow')}</a>
  </section>
  ${diagnostic ? `<details class="card">
    <summary>Diagnóstico do ensaio</summary>
    <p>Consulta ${diagnostic.id} · papel prestador · ${guide ? 'HTTP 200' : 'HTTP 404'} · ${diagnostic.decision}</p>
  </details>` : ''}`
}

function identity(session) {
  return `<details class="card">
    <summary>${icon('code')} Diagnóstico da sessão</summary>
    <dl>${Object.entries({
      'Cliente OIDC': session.client, 'Organização': session.operator.alias,
      'ID interno': session.operator.id, 'Escopo solicitado': 'organization:' + session.operator.alias,
      'Sessão SSO': session.sso, 'Sessão da aplicação': session.app,
      'Emissor': session.issuer, 'Audiência da API': 'guias-api', 'Papel': session.role,
      ...(session.client === 'portal-guias' && session.role === 'prestador'
        ? { 'groups · token de acesso': session.groups.join(' · ') || 'Nenhum vínculo de clínica' } : {}),
      ...(session.role === 'auditor' ? { 'ACR do token de acesso': session.acr ?? 'indisponível' } : {})
    }).map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
    <p>Os códigos de sessão são resumos para comparação.</p>
  </details>`
}

export function render({ session, portal, error, domain, guidePage }) {
  const title = portal ? 'Portal de Guias' : 'Painel da Operadora'
  let body
  if (error) {
    body = `<section class="card copy"><h1>Entre pelo Painel</h1>
      <p>Não foi possível validar a sessão. Abra o Painel e entre novamente.</p>
      <a class="button" href="https://painel-operadora.${domain}/">Voltar ao Painel ${icon('arrow')}</a></section>`
  } else if (guidePage?.integration) {
    body = integration(guidePage)
  } else if (session) {
    body = (portal ? (guidePage.entries ? queue(session, guidePage.entries) : guideDetail(guidePage)) : panel(domain, session)) + identity(session)
  } else body = login()
  return `<!doctype html>
    <html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title><link rel="stylesheet" href="/style.css"></head>
    <body><header><div class="wrap"><div class="brand">${icon('pulse')}${title}</div>
    ${session ? `<div class="user">${escape(session.name)}<small>${session.operator.name}</small></div>
      <form method="post" action="/logout">
        <button class="button logout" title="Encerrar a sessão no Painel e no Portal">${icon('exit')} Sair</button>
      </form>
      <script defer src="/session.js" data-session="${session.app}" data-home="https://painel-operadora.${domain}/"></script>` : ''}
    </div></header><main class="wrap">${body}</main>
    <footer class="wrap">Ambiente de demonstração · Dados fictícios</footer></body></html>`
}
