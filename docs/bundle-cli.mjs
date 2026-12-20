// Package only the project's static Lua sources. User input is always argv.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const [bundle, commands, memory] = process.argv.slice(2).map(path => readFileSync(path, 'utf8'))
const source = ['local install = (function()', commands, 'end)()', memory].join('\n')
const script = `function loadLua(document) {
  // Disconnect Fengari's optional script-tag loader from the document.
  const module = {exports:{}}
  ${bundle.replace(/^\/\/# sourceMappingURL=.*$/m, '')}
  return module.exports.load(${JSON.stringify(source).replaceAll('<','\\u003c')}, 'counter')()
}`
assert.doesNotMatch(script, /<\/script/i)
console.log(script)
