import {browserChecks} from './browser.mjs'
import {installClock,checkCursor} from './cursor.mjs'
import assert from 'node:assert/strict'

import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'

const shared = execFileSync('nix', ['build','--no-link','--print-out-paths','--max-jobs','1','--cores','2','.#terminal'], {encoding:'utf8'}).trim()
const {verifyRenderer} = await import(pathToFileURL(shared + '/renderer-check.mjs'))

await browserChecks(installClock,async ({dom,js,until,click,keys,drag,counts,size,load,focus,current})=>{
 const edit = async width=>{
   await focus('#tty')
   const home=await js('block()')
   const painted = async index=>{
     const actual=await js('block()')
     const cols=await js('document.querySelector("#tty canvas").width')/home.w
     const columns=Math.round(cols)
     const row=Math.floor((index+7)/columns)
     const column=(index+7)%columns
     assert.ok(Math.abs(actual.x-column*home.w)<=1 && Math.abs(actual.y-home.y-row*home.h)<=1,
       JSON.stringify({index,actual,home,row,column,cols}))
   }
   await js('paint(500)')
   await keys("a")
   await painted(1)
   await keys("x","b","b","Home","ArrowLeft")
   await painted(0)
   await keys('ArrowRight','Delete','a','x','Backspace')
   await painted(2)
   await keys('End','ArrowRight')
   await painted(4)
   await keys('ArrowLeft','ArrowLeft','Enter')
   await counts(2,2)
   await click('#reset')
   await focus('#tty')
   await keys(...'aabb','Enter')
   await counts(2,2)
   await keys('a','b','ArrowLeft','ArrowUp')
   await painted(4)
   await keys('ArrowDown')
   await painted(1)
   await keys('Home','Delete','Delete')
   const paste=async text=>js(`(() => {
      const clipboardData=new DataTransfer()
      clipboardData.setData('text/plain',${JSON.stringify(text)})
      document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))
      return paint()
   })()`)
   await keys(...'counter create night_run_long_name 3')
   await keys('ArrowLeft')
   await paste('7\n')
   const line='counter create night_run_long_name 73'
   await painted(line.length-1)
   await size(width===320?1360:320)
   await js('paint()')
   await painted(line.length-1)
   await focus('#reset')
   await focus('#tty')
   await js('paint()')
   await painted(line.length-1)
   await keys('Enter')
   assert.deepEqual(await current(),[line,'Exit 0',"Counter 'night_run_long_name' created with value 73",''])
   await size(width)
   await click('#reset')
   await focus('#tty')
 }
 const failures=[]
 const check=async (name,test)=>{
   try {await test()} catch(error) {failures.push({name,reason:error.message})}
 }
 for(const width of [1360,390,320,3440]){
   await size(width)
   await load('?pulse='+width)
   await until('document.querySelector("#tty canvas")!==null')
   await check('pulse '+width,()=>checkCursor(assert,js,dom,width>850))
   if(width===1360)await check('drag and edit',async ()=>{
     await drag()
     await focus('#tty')
     await keys('a','b','b','ArrowLeft','ArrowLeft','a','Enter')
     await counts(2,2)
   })
   if(width===1360 || width===320)await check('insertion '+width,async ()=>{
     await load('?editing='+width)
     await until('document.querySelector("#tty canvas")!==null')
     await edit(width)
   })
 }
 await size(1360)
 await load('?fragment=1#demo')
 await until('document.querySelector("#tty canvas")!==null')
 await check('fragment',async ()=>assert.deepEqual(await js('cursorFrames()'),Array(5).fill([240,204,9,255])))
 for(const scale of [1,1.25,2]){
   await size(1360,scale)
   await load("?scale="+scale+"#demo")
   await until('document.querySelector("#tty canvas")!==null')
   assert.equal(await js("devicePixelRatio"),scale)
   await checkCursor(assert,js,dom,false)
   await verifyRenderer(js)
 }
 assert.deepEqual(failures,[])
})
