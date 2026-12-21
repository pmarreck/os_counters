// Run from the build directory with the unpacked ghostty-web package.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const read = path => readFileSync(path, 'utf8')
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const markdown = input => execFileSync('pandoc',
  ['-f', 'gfm', '-t', 'html5', '--syntax-highlighting=none', '--wrap=none'], {input, encoding:'utf8'})
const json = data => JSON.stringify(data).replaceAll('<', '\\u003c')
const render = (source, values) => source.replace(/@@([A-Z]+)@@/g, (_, name) => {
  assert.ok(Object.hasOwn(values, name), 'Missing field ' + name)
  return values[name]
})

const md = read('README.md').replace(/^\[Try the two-client demo\].*\n/m, '')
const [, title, intro, example, guide] =
  md.match(/^# (.+)\n\n([^]+?)\n\n(```sh[^]+?)\n\n(## Why [^]+)/)
const url = 'https://pmarreck.github.io/os_counters/README.html'
const description = intro.split('.')[0].replaceAll('\n', ' ') + '.'
const wasm = readFileSync('counter.wasm')
const {exports: counter} = new WebAssembly.Instance(new WebAssembly.Module(wasm))
for (let i = 1; i <= 6; ++i) assert.equal(counter.inc(), i)
counter.reset()
assert.equal(counter.inc(), 1)
const page = render(read('page.html'), {
  TITLE: escape(title), DESCRIPTION: escape(description), URL: url,
  META: json({schema:1, kind:'guide', title, language:'en', demo:'counter', sources:['README.md']}),
  LEAD: markdown(intro), EXAMPLE: markdown(example), GUIDE: markdown(guide),
  STYLE: read('style.css'), WASM: wasm.toString('base64'),
  GHOSTTY: read('package/dist/ghostty-web.umd.cjs'),
  ELM: read('elm.min.js'), ENGINE: read('cli.js') + read('engine.js'),
  TERMINAL: read('ghostty.mjs') + '\n' + read('terminal.js'),
  LICENSE: escape(read('LICENSE') + '\n' + read('package/LICENSE') + '\n' + read('ghostty-LICENSE') + '\n' +
    read('fengari-LICENSE') + '\n' + read('elm-LICENSE') + '\n' + read('shared-LICENSE')),
})
assert.doesNotMatch(page, /@@[A-Z]+@@|\/home\/|\/nix\/store\//)
assert.match(page, /id="native-run"/)
writeFileSync('README.html', page)
