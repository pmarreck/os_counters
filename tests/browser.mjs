import {tmpdir} from "node:os"
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'

export async function browserChecks(installClock, checks) {
const profile=fs.mkdtempSync(path.join(tmpdir(),"counter-check-"))
const p=spawn('chromium',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
let id=0,buf=''
const errors=[]
const callbacks=new Map()
p.stdio[4].setEncoding('utf8').on('data',data=>{
 buf+=data
 while(buf.includes('\0')){
 const j=buf.indexOf('\0'),msg=JSON.parse(buf.slice(0,j))
 buf=buf.slice(j+1)
 if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text)
 if(msg.method==='Runtime.consoleAPICalled' && msg.params.type==='error') errors.push(msg.params.args.map(arg=>arg.value||arg.description))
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
 await dom('Network.enable')
 await dom('Network.setBlockedURLs',{urls:['*counter.png','*preview.png']})
 await dom('Runtime.enable')
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:'('+installClock+')()'})
 const arg=process.argv[2] || 'result-docs/README.html'
 const url=arg.startsWith('https://')?arg:pathToFileURL(path.resolve(arg)).href
 const until=async condition=>{
   for(let attempt=0;attempt<120;attempt++){
     if(await js(condition))return
     await new Promise(resolve=>setTimeout(resolve,100))
   }
   throw Error('Timed out waiting for '+condition+' '+JSON.stringify(errors))
 }
 const click=async selector=>{await js('document.querySelector('+JSON.stringify(selector)+').click()'); await js('paint()')}
 const keypress=async key=>{
   const text=key==='Enter'?'\r':key.length===1?key:''
   const codes = {Enter:13, Backspace:8, Delete:46, ArrowLeft:37, ArrowRight:39, ArrowUp:38, ArrowDown:40, Home:36, End:35}
   const code = key===' '?'Space':key.length===1?'Key'+key.toUpperCase():key
   const windowsVirtualKeyCode = codes[key] || key.toUpperCase().charCodeAt(0)
   await dom('Input.dispatchKeyEvent',{type:'keyDown',key,text,code,windowsVirtualKeyCode})
   await dom('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode})
 }
 const drag=async()=>{
   const [x,y,scroll]=await js(`(() => {
     Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}})
     const canvas=document.querySelector('#tty canvas')
     canvas.scrollIntoView()
     const box=canvas.getBoundingClientRect()
     return [box.left+3,box.top+7,scrollY]
   })()`)
   assert.ok(scroll>0)
   assert.equal(await js('document.querySelector("#tty textarea").offsetParent===document.querySelector("#tty")'),true)
   const positions=[]
   for(const [type,dx] of [['mousePressed',0],['mouseMoved',55],['mouseReleased',55]]){
     await dom('Input.dispatchMouseEvent',{type,x:x+dx,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1})
     positions.push(await js('scrollY'))
   }
   const copied=await js('window.copied')
   console.log({scroll,positions,copied})
   assert.deepEqual({positions,copied},{positions:[scroll,scroll,scroll],copied:'Split 0'})
 }
 const counts=async (split,safe)=>{await js('paint()');assert.deepEqual(await js('[document.querySelector("#split").textContent,document.querySelector("#safe").textContent]'), [String(split),String(safe)])}
 const size=(width,deviceScaleFactor=1)=>dom('Emulation.setDeviceMetricsOverride',{width,height:width===3440?1440:860,deviceScaleFactor,mobile:width<500})
 const load=async suffix=>{
   await dom('Page.navigate',{url:url+suffix})
   await until('location.href==='+JSON.stringify(url+suffix)+' && document.readyState==="complete"')
 }
 const fit=async()=>assert.equal(await js('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll("#demo,.controls,.plot,.commands,.entry")].every(el=>el.scrollWidth<=el.clientWidth+1)'),true,'horizontal overflow')
 const capture=async name=>{
   if(process.env.PREVIEWS)fs.writeFileSync(path.join(process.env.PREVIEWS,name+'.png'),Buffer.from((await dom('Page.captureScreenshot')).data,'base64'))
 }
 const focus = selector=>js(`document.querySelector('${selector}').focus({preventScroll:true})`)
 const keys = async (...sequence)=>{
   for(const key of sequence) await keypress(key)
   await js('paint()')
 }
 const current = () => js(`[...document.querySelectorAll('#invocation,#exit,#stdout,#stderr')].map(el=>el.textContent.trim())`)
 await checks({dom,js,profile,until,click,keys,drag,counts,size,load,fit,capture,focus,current})
 assert.deepEqual(errors,[])
}finally{
 await send('Browser.close')
 if(p.exitCode===null)await new Promise(resolve=>p.once('exit',resolve))
 fs.rmSync(profile,{force:true,recursive:true,maxRetries:3})
}
}
