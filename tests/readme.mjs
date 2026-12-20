import {browserChecks} from './browser.mjs'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

// Advance Ghostty Web 0.4's blink timer explicitly, leaving browser paints real.
function installBlinkClock() {
  window.paint = async () => {
    for(let i=0;i<3;++i) await new Promise(requestAnimationFrame)
  }
  const schedule = window.setInterval
  const cancel = window.clearInterval
  const timers = new Map()
  let id = 0
  window.setInterval = (fn, ms, ...args) => {
    if (ms !== 530) return schedule(fn, ms, ...args)
    timers.set(--id, fn)
    return id
  }
  window.clearInterval = key => {
    if (!timers.delete(key)) cancel(key)
  }
  window.cursorFrames = async () => {
    const canvas = document.querySelector('#tty canvas')
    const context = canvas.getContext('2d')
    const frames = []
    for (let tick = 0; tick < 3; tick++) {
      if (tick) for (const blink of timers.values()) blink()
      await new Promise(requestAnimationFrame)
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
      let block = 0
      for (let i = 0; i < pixels.length; i += 4) {
        // Only the block uses #f0cc09. The prompt is a different yellow.
        if (pixels[i] === 240 && pixels[i+1] === 204 && pixels[i+2] === 9) block++
      }
      frames.push(block > 48)
    }
    return frames
  }
}

async function checkCursor(js, initiallyFocused) {
  const blinking = [true, false, true]
  const steady = [true, true, true]
  const initial = await js('cursorFrames()')
  const carets = await js(`(() => {
    const host = document.querySelector('#tty')
    const keyboard = host.querySelector('textarea')
    const other = document.body.appendChild(document.createElement('input'))
    const color = el => getComputedStyle(el).caretColor
    const colors = [host, keyboard, ...host.querySelectorAll('[contenteditable]')].map(color)
    const outside = color(other)
    other.remove()
    return {colors, outside}
  })()`)
  console.log('Initial block frames and caret colors', initial, carets)
  const transparent = 'rgba(0, 0, 0, 0)'
  for (const color of carets.colors) assert.equal(color, transparent, 'browser caret in terminal')
  assert.notEqual(carets.outside, transparent)
  assert.deepEqual(initial, initiallyFocused ? blinking : steady)
  const focus = (selector, expected) => js(`(async () => {
    const target = document.querySelector('${selector}')
    target.focus({preventScroll:true})
    return [document.activeElement === target, await cursorFrames()]
  })()`).then(actual => assert.deepEqual(actual, [true, expected], selector))
  await focus('#tty', blinking)
  await focus('#tty textarea', blinking)
  // Simulate an inactive window while keyboard focus stays inside the terminal.
  assert.deepEqual(await js(`document.hasFocus = () => false
    window.dispatchEvent(new Event('blur'))
    cursorFrames()`), steady)
  assert.deepEqual(await js(`delete document.hasFocus
    window.dispatchEvent(new Event('focus'))
    cursorFrames()`), blinking)
  await focus('#reset', steady)
  await focus('#tty', blinking)
}

await browserChecks(installBlinkClock,async ({dom,js,profile,until,click,keys,drag,counts,size,load,fit,capture,focus,current})=>{
 const compareCLI = async () => {
   const dir = fs.mkdtempSync(path.join(profile,'native-'))
   const native = args => spawnSync(path.resolve('bin/fs-counter'),args,{
     encoding:'utf8',env:{...process.env, FS_COUNTER_DIR:dir}
   })
   assert.equal(native(['create','done','0']).status,0)
   for(const args of [['create','night_73','37'],['inc','night_73'],['set','night_73','bad'],
       ['get','night_73'],['dec','night_73'],['set','night_73','-13'],['list'],['destroy','night_73'],
       ['destroy','night_73','--force'],['inc'],['--help'],['--about']]){
     const line='counter '+args.join(' ')
     const {status,stdout,stderr}=native(args)
     await js('document.querySelector("#command").select()')
     await dom('Input.insertText',{text:line})
     await keys('Enter')
     const [actual,exit,out,err]=await current()
     assert.deepEqual([actual,exit,out],[line,'Exit '+status,stdout.trim()])
     if(args.includes('bad')){
       assert.match(stderr,/Value must be a number/)
       assert.equal(err,'Value must be a number')
     } else assert.equal(err,stderr.trim())
   }
   await click('#reset')
   await js('document.querySelector("#command").select()')
   await dom('Input.insertText',{text:'counter get dne'})
   await keys('ArrowLeft','ArrowLeft','o','Enter')
   assert.deepEqual(await current(),['counter get done','Exit 0','0',''])
   await click('#reset')
 }
 const disclosure=async width=>{
   const [x,y] = await js(`(() => {
     const summary=document.querySelector('summary')
     summary.scrollIntoView({block:'center'})
     const rect=summary.getBoundingClientRect()
     return [rect.left+9,rect.top+rect.height/2]
   })()`)
   await dom('Input.dispatchMouseEvent',{type:'mouseMoved',x,y})
   assert.equal(await js(`getComputedStyle(document.elementFromPoint(${x},${y})).cursor`),'pointer')
   assert.equal(await js(`[...document.querySelectorAll('button:enabled,a,summary')].every(el=>getComputedStyle(el).cursor==='pointer')`),true)
   if(width===390){
     await dom('Emulation.setTouchEmulationEnabled',{enabled:true})
     await dom('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
     await dom('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
     await dom('Emulation.setTouchEmulationEnabled',{enabled:false})
   }else{
     await focus('summary')
     await keys('Enter')
   }
   await until('document.querySelector("details").open')
   await fit()
   await click('summary')
 }
 for(const width of [1360,390,320,3440]){
   await size(width)
   await load('?width='+width)
   await until('document.querySelector("#inputs")!==null')
   await until('document.querySelector("#tty canvas")!==null')
   console.log(width,await js('[document.activeElement.tagName,document.querySelector("#engine").textContent,scrollY]'))
   assert.equal(await js('document.querySelector("#tty").contains(document.activeElement)'),width>850)
   assert.equal(await js('document.querySelector("#engine").textContent'),'WASM atomic add')
   assert.equal(await js('getComputedStyle(document.querySelector("summary")).cursor'),'pointer')
   assert.equal(await js('document.querySelectorAll("#frontmatter").length'),1)
   assert.equal(await js('JSON.parse(document.querySelector("#frontmatter").textContent).title'),'os_counters')
   await fit()
   await counts(0,0)
   await capture('top-'+width)
   if(width===1360)await drag()
   await checkCursor(js,width>850)
   if(width===1360) {
     await dom('Emulation.setPageScaleFactor',{pageScaleFactor:2})
     await fit()
     await keys('a','a','Enter')
     await counts(1,1)
     await dom('Emulation.setPageScaleFactor',{pageScaleFactor:1})
     await click('#reset')
   }
   if(width===1360)await compareCLI()
   if(width===3440)assert.ok(await js('document.querySelector("article").getBoundingClientRect().left >= document.querySelector("#demo").getBoundingClientRect().right && document.querySelector("main").offsetWidth>2000'))
   for(const id of 'ABAB')await click('[data-client="'+id+'"]')
   await counts(1,2)
   await js('document.querySelector("#demo").scrollIntoView()')
   await capture('race-'+width)
   await js('document.querySelector(".commands").scrollIntoView({block:"center"})')
   await capture('cli-'+width)
   await click('[data-sequence="AABB"]')
   await counts(2,2)
   await click('#reset')
   await counts(0,0)
   await js('document.querySelector("#tty").focus()')
   const type=async text=>{
     for(const key of [...text,'Enter']){
       await dom('Input.dispatchKeyEvent',{type:'keyDown',key,text:key==='Enter'?'\r':key,code:key==='Enter'?'Enter':'Key'+key.toUpperCase()})
       await dom('Input.dispatchKeyEvent',{type:'keyUp',key})
     }
   }
   await type('abab')
   await counts(1,2)
   await type('bad')
   await counts(1,2)
   await type('aabbaabb')
   await counts(5,6)
   await type('aa')
   await counts(5,6)
   await type('reset')
   await counts(0,0)
   await disclosure(width)
   await click('nav a[href="#install"]')
   await click('nav a[href="#demo"]')
   await js('history.back()')
   await until('location.hash==="#install"')
   await js('history.forward()')
   await until('location.hash==="#demo"')
 }
 await size(1360)
 await load('?fragment=1#demo')
 await until('document.querySelector("#tty canvas")!==null')
 assert.equal(await js('document.querySelector("#tty").contains(document.activeElement)'),false)
 assert.deepEqual(await js('cursorFrames()'),[true,true,true])
 await click('[data-client="A"]')
 await dom('Page.reload',{ignoreCache:true})
 await until('document.readyState==="complete" && document.querySelector("#tty canvas")!==null && document.querySelector("#steps").textContent==="0 / 12"')
 assert.equal(await js('location.hash'), '#demo')
 assert.equal(await js('document.querySelector("#tty").contains(document.activeElement)'),false)
 await dom('Emulation.setTouchEmulationEnabled',{enabled:true})
 await load('?touch=wide')
 await until('document.querySelector("#tty canvas")!==null')
 await js('paint()')
 assert.equal(await js('document.querySelector("#tty").contains(document.activeElement)'),false)
 await dom('Emulation.setTouchEmulationEnabled',{enabled:false})
 await size(320)
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'window.WebAssembly=undefined'})
 await load('?fallback=1#demo')
 await click('[data-sequence="ABAB"]')
 await counts(1,2)
 assert.equal(await js('document.querySelector("#engine").textContent'),'Elm simulation')
 await click('#reset')
 await counts(0,0)
 await until('document.querySelector("#terminal").textContent.includes("unavailable")')
 await click('form button')
 assert.deepEqual(await current(),['counter inc done','Exit 0','1',''])
 await dom('Emulation.setScriptExecutionDisabled',{value:true})
 await load('?static=1#native-run')
 await fit()
 assert.equal(await js('document.querySelectorAll("article table:last-of-type tbody tr").length'),3)
 assert.ok(await js('document.querySelector(".example").innerText.includes("counter get done") && !document.querySelector("#fallback").hidden'))
 console.log('Passed desktop, narrow, input, history, reset and fallbacks')
})
