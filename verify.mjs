import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const html = readFileSync('README.html','utf8')
assert.doesNotMatch(html, /@@[A-Z]+@@|\/home\/|\/nix\/store\//)
assert.match(html, /id="native-run"/)
assert.match(html, /counter inc done/)
assert.match(html, /id="demo"/)
const [,encoded] = html.match(/const wasmBase64 = '([A-Za-z0-9+/=]+)'/)
const {instance} = await WebAssembly.instantiate(Buffer.from(encoded,'base64'))
for (let i = 1; i <= 6; ++i) assert.equal(instance.exports.inc(), i)
instance.exports.reset()
assert.equal(instance.exports.inc(), 1)
for (const [file,w,h] of [['counter.png',180,180],['preview.png',1200,630]]) {
  const png = readFileSync(file)
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16),w)
  assert.equal(png.readUInt32BE(20),h)
}
