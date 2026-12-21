import {browserChecks} from './browser.mjs'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

import {installClock,checkCursor} from './cursor.mjs'

await browserChecks(installClock,async ({dom,js,profile,until,click,keys,drag,counts,size,load,fit,capture,focus,current})=>{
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
   await checkCursor(assert,js,dom,width>850)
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
 assert.deepEqual(await js('cursorFrames()'),Array(5).fill([240,204,9,255]))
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
