import {tmpdir} from "node:os"
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const profile=fs.mkdtempSync(path.join(tmpdir(),"counter-check-"))
const p=spawn('chromium',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
let id=0,buf=''
const callbacks=new Map()
p.stdio[4].setEncoding('utf8').on('data',data=>{
 buf+=data
 while(buf.includes('\0')){
 const j=buf.indexOf('\0'),msg=JSON.parse(buf.slice(0,j))
 buf=buf.slice(j+1)
 if(callbacks.has(msg.id)){callbacks.get(msg.id)(msg);callbacks.delete(msg.id)}
 }
})
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const current=++id
 callbacks.set(current,m=>m.error?reject(Error(m.error.message)):resolve(m.result))
 p.stdio[3].write(JSON.stringify({id:current,method,params,sessionId})+'\0')
})
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 const dom=(m,a)=>send(m,a,sessionId)
 const js=async expression=>{
 const r=await dom('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
 return r.result.value
 }
 await dom('Page.enable')
 const arg=process.argv[2] || 'result-docs/README.html'
 const url=arg.startsWith('https://')?arg:pathToFileURL(path.resolve(arg)).href
 const until=async condition=>{
   for(let attempt=0;attempt<120;attempt++){
     if(await js(condition))return
     await new Promise(resolve=>setTimeout(resolve,100))
   }
   throw Error('Timed out waiting for '+condition)
 }
 const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()')
 const counts=async (split,safe)=>assert.deepEqual(await js('[document.querySelector("#split").textContent,document.querySelector("#safe").textContent]'), [String(split),String(safe)])
 const size=width=>dom('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:width<500})
 const load=async suffix=>{
   await dom('Page.navigate',{url:url+suffix})
   await until('location.href==='+JSON.stringify(url+suffix)+' && document.readyState==="complete"')
 }
 const fit=async()=>assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true,'horizontal overflow')
 const capture=async name=>{
   if(process.env.PREVIEWS)fs.writeFileSync(path.join(process.env.PREVIEWS,name+'.png'),Buffer.from((await dom('Page.captureScreenshot')).data,'base64'))
 }
 for(const width of [1360,390,320]){
   await size(width)
   await load('?width='+width)
   await until('!document.querySelector("#inputs").hidden')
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
   for(const id of 'ABAB')await click('[data-client="'+id+'"]')
   await counts(1,2)
   await js('document.querySelector("#demo").scrollIntoView()')
   await capture('race-'+width)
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
   await click('summary')
   await fit()
   await click('nav a[href="#install"]')
   await click('nav a[href="#demo"]')
   await js('history.back()')
   await until('location.hash==="#install"')
   await js('history.forward()')
   await until('location.hash==="#demo"')
 }
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'window.WebAssembly=undefined'})
 await load('?fallback=1#demo')
 await click('[data-sequence="ABAB"]')
 await counts(1,2)
 assert.equal(await js('document.querySelector("#engine").textContent'),'JS simulation')
 await click('#reset')
 await counts(0,0)
 await dom('Emulation.setScriptExecutionDisabled',{value:true})
 await load('?static=1#native-run')
 await fit()
 assert.equal(await js('document.querySelectorAll("article table:last-of-type tbody tr").length'),3)
 assert.ok(await js('document.querySelector(".example").innerText.includes("counter get done") && !document.querySelector("#fallback").hidden'))
 console.log('Passed desktop, narrow, input, history, reset and fallbacks')
}finally{
 await send('Browser.close')
 if(p.exitCode===null)await new Promise(resolve=>p.once('exit',resolve))
 fs.rmSync(profile,{force:true,recursive:true,maxRetries:3})
}
