// Independent reference for the browser authenticator smoke test.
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
