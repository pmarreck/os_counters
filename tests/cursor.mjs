// Run in the page before startup. Chromium still paints every frame. Only the
// time observed by the pulse changes, independently of the machine's load.
export function installClock() {
  const raf = window.requestAnimationFrame.bind(window)
  let now = 1000
  performance.now = () => now
  window.requestAnimationFrame = fn => raf(() => fn(now))
  const interval = window.setInterval
  window.nativeBlinks = 0
  window.setInterval = (fn, ms, ...args) => {
    if (ms === 530) window.nativeBlinks++
    return interval(fn, ms, ...args)
  }
  window.paint = async (delta = 0) => {
    now += delta
    for (let i = 0; i < 3; ++i) await new Promise(raf)
  }
  window.block = () => {
    const canvas = document.querySelector('#tty canvas')
    const {width, height} = canvas
    const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data
    const xs = [], ys = []
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i] === 240 && rgba[i+1] === 204 && rgba[i+2] === 9) {
        xs.push((i/4) % width)
        ys.push(Math.floor(i/4/width))
      }
    }
    if (xs.length < 35) throw Error('Expected a painted block, found '+xs.length+' pixels')
    return {x:Math.min(...xs), y:Math.min(...ys), w:Math.max(...xs)-Math.min(...xs)+1,
      h:Math.max(...ys)-Math.min(...ys)+1, pixels:xs.length}
  }
  window.cursorFrames = async () => {
    await paint()
    const {x, y, w, h} = block()
    const canvas = document.querySelector('#tty canvas')
    const ctx = canvas.getContext('2d')
    const frames = []
    for (const delta of [0, 250, 250, 250, 250]) {
      await paint(delta)
      frames.push([...ctx.getImageData(x+Math.floor(w/2), y+Math.floor(h/2), 1, 1).data])
    }
    return frames
  }
}

export async function checkCursor(assert, js, dom, initiallyFocused) {
  const full = [240,204,9,255], bare = [19,39,56,255]
  const half = full.map((v,i) => (v + bare[i])/2)
  const pulse = [full,half,bare,half,full]
  const steady = [full,full,full,full,full]
  const compare = (frames, expected) => {
    assert.equal(frames.length, 5)
    for (const [i, frame] of frames.entries()) {
      assert.ok(frame.every((v,c) => Math.abs(v-expected[i][c]) <= 1), JSON.stringify({frames,expected}))
    }
  }
  const initial = await js('cursorFrames()')
  console.log('Cursor pixels',initial)
  compare(initial,initiallyFocused ? pulse : steady)
  const carets = await js(`(() => {
    const host = document.querySelector('#tty')
    const color = el => getComputedStyle(el).caretColor
    return {colors:[host,host.querySelector('textarea'),...host.querySelectorAll('[contenteditable]')].map(color),
      outside:color(document.querySelector('#command'))}
  })()`)
  const transparent = 'rgba(0, 0, 0, 0)'
  for (const color of carets.colors) assert.equal(color, transparent, 'browser caret in terminal')
  assert.notEqual(carets.outside, transparent)
  const focus = async (selector, expected) => {
    await js(`document.querySelector('${selector}').focus({preventScroll:true})`)
    assert.equal(await js(`document.activeElement === document.querySelector('${selector}')`),true)
    compare(await js('cursorFrames()'),expected)
  }
  await focus('#tty', pulse)
  await focus('#tty textarea', pulse)
  await js('paint(500)')
  compare(await js(`document.hasFocus = () => false
    window.dispatchEvent(new Event('blur'))
    cursorFrames()`),steady)
  compare(await js(`delete document.hasFocus
    window.dispatchEvent(new Event('focus'))
    cursorFrames()`),pulse)
  await js('paint(500)')
  compare(await js(`Object.defineProperty(document,"hidden",{configurable:true,value:true})
    Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"})
    document.dispatchEvent(new Event("visibilitychange"))
    cursorFrames()`),steady)
  compare(await js(`delete document.hidden
    delete document.visibilityState
    document.dispatchEvent(new Event("visibilitychange"))
    cursorFrames()`),pulse)
  await js('paint(500)')
  await focus('#reset', steady)
  await focus('#tty', pulse)
  await dom('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  compare(await js('cursorFrames()'),steady)
  await dom('Emulation.setEmulatedMedia',{features:[]})
  await js('paint()')
  assert.equal(await js('nativeBlinks'),0)
}
