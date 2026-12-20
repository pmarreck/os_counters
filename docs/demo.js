const q = selector => document.querySelector(selector)
const clients = document.querySelectorAll('[data-client]')
const limit = 12
let split, atomic, held, steps, show

function makeCounter() {
  try {
    const bytes = Uint8Array.from(atob(wasmBase64), c => c.charCodeAt(0))
    const counter = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
    q('#engine').textContent = 'WASM atomic add'
    return counter
  } catch {
    q('#engine').textContent = 'JS simulation'
    let n = 0
    return {reset() { n = 0 }, inc() { return ++n }}
  }
}
const counter = makeCounter()

function reset() {
  split = atomic = steps = 0
  held = {A:null, B:null}
  counter.reset()
  q('#trace').replaceChildren()
}

function step(client) {
  const read = held[client] === null
  if (read) {
    held[client] = split
  } else {
    split = held[client] + 1
    held[client] = null
    atomic = counter.inc()
  }
  const item = document.createElement('li')
  item.className = client
  item.textContent = client + (read ? ' read ' : ' set ') + split
  q('#trace').append(item)
  steps++
}

function draw() {
  for (const button of clients) {
    const id = button.dataset.client
    const value = held[id]
    const reserved = atomic + Number(held.A !== null) + Number(held.B !== null)
    button.textContent = id + ' · ' + (value === null ? 'Read' : 'Write ' + (value + 1))
    // Leave a step for every pending write, even at the limit.
    button.disabled = steps === limit || (reserved === limit/2 && value === null)
  }
  q('#split').textContent = split
  q('#safe').textContent = atomic
  q('#steps').textContent = steps + ' / ' + limit
  const lost = atomic - split
  const pending = ['A','B'].filter(id => held[id] !== null).map(id => id + ' read ' + held[id])
  const result = lost ? lost + (lost === 1 ? ' update lost.' : ' updates lost.') : 'No updates lost.'
  q('#status').textContent = !steps ? 'Choose a client to begin.' :
    result + (pending.length ? ' ' + pending.join(', ') + '.' : '') + (steps === limit ? ' Reset to try again.' : '')
  return 'Split ' + split + ' / Atomic ' + atomic
}

function submit(line) {
  const sequence = line.toUpperCase().replaceAll(' ', '')
  if (sequence === 'RESET') reset()
  else {
    if (!/^[AB]+$/.test(sequence)) return 'Use A, B or reset.'
    let a = held.A !== null, b = held.B !== null
    for (const id of sequence) {
      if (id === 'A') a = !a
      else b = !b
    }
    if (steps + sequence.length + Number(a) + Number(b) > limit) return 'Six increments max. Try reset.'
    for (const id of sequence) step(id)
  }
  return draw()
}

function choose(line) {
  const result = submit(line)
  if (show) show(result)
}

reset()
draw()
for (const button of clients) button.onclick = () => choose(button.dataset.client)
for (const button of document.querySelectorAll('[data-sequence]')) {
  button.onclick = () => {
    reset()
    choose(button.dataset.sequence)
  }
}
q('#reset').onclick = () => choose('reset')
q('#fallback').hidden = true
for (const id of ['inputs', 'reset', 'history']) q('#' + id).hidden = false
openTerminal(q('#tty'), 'step > ', submit).then(write => {
  show = write
  show(draw())
}).catch(() => { q('#terminal').hidden = true })
