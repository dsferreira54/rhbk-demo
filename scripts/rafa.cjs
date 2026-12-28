// Lab-only authenticator. The seed stays in the cluster Secret and process memory.
const { execFileSync } = require('node:child_process')
const { createHmac } = require('node:crypto')

function auditorCredentials() {
  const { data } = JSON.parse(execFileSync('oc', ['get', 'secret', 'rhbk-auditor', '-n', 'rhbk-demo', '-o', 'json']))
  const seed = Buffer.from(data.RAFA_OTP, 'base64')
  function code() {
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
    const digest = createHmac('sha1', seed).update(counter).digest()
    const number = digest.readUInt32BE(digest[19] & 15) & 0x7fffffff
    return String(number % 1000000).padStart(6, '0')
  }
  return { password: Buffer.from(data.RAFA_PASSWORD, 'base64').toString(), code }
}

module.exports = auditorCredentials
if (require.main === module) {
  const { code } = auditorCredentials()
  function show() {
    const remaining = 30 - Math.floor(Date.now() / 1000) % 30
    process.stdout.write(`\rRafa · ${code()} · ${String(remaining).padStart(2)} s · Ctrl+C para sair  `)
  }
  show()
  setInterval(show, 1000)
}
