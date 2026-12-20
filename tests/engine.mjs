// Run the very same bundled Lua in a disposable JS context without a browser.
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const source = readFileSync(process.argv[2], 'utf8')
const run = runInNewContext(source + '\nloadLua()', {})
const command = (...args) => Array.from(run.invoke(null, args))
assert.deepEqual(command('inc','done'), [0,'1',''])
assert.deepEqual(command('create','items','-51'), [0,"Counter 'items' created with value -51",''])
assert.deepEqual(command('set','items','bad'), [1,'','Value must be a number'])
assert.deepEqual(command('dec','items'), [0,'-52',''])
assert.deepEqual(command('get'), [2,'','Usage: fs-counter get <key>'])
assert.deepEqual(command('list'), [0,'done\t1\nitems\t-52',''])
assert.deepEqual(command('destroy','items'), [0,'1',"'items' counters destroyed:"])
assert.equal(command('destroy','items')[0],1)
assert.equal(command('destroy','items','-f')[0],0)
assert.match(command('--help')[1], /fs-counter inc mycounter/)
assert.deepEqual(command('set','done','999999999'), [0,'999999999',''])
assert.equal(command('inc','done')[0],1)
assert.deepEqual(command('get','done'), [0,'999999999',''])
for (let i=0; i<15; ++i) assert.equal(command('create','item'+i)[0],0)
assert.equal(command('create','extra')[0],1)
assert.deepEqual(command(),[0,'',''])
assert.deepEqual(command('list'),[0,'done\t0',''])
console.log('Browser CLI, error recovery, resource bounds and reset passed')
