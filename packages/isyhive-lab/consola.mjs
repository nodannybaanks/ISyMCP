import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline'
const [role,lab='taller']=process.argv.slice(2)
if(!['isycode','codex','opencode'].includes(role)||!/^[a-z0-9-]{1,40}$/.test(lab)){
  console.error('Uso: node consola.mjs isycode|codex|opencode [laboratorio]')
  process.exit(1)
}
const child=spawn(process.execPath,[fileURLToPath(new URL('./hive.mjs',import.meta.url)),lab,role],{stdio:['pipe','pipe','inherit'],windowsHide:true})
const reader=createInterface({input:child.stdout})[Symbol.asyncIterator]()
let n=0
async function rpc(method,params={},notice=false){
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:notice?undefined:++n,method,params})+'\n')
  if(notice)return
  const msg=JSON.parse((await reader.next()).value)
  if(msg.error)throw Error(msg.error.message)
  return msg.result
}
await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'consola-demo',version:'1'}})
await rpc('notifications/initialized',{},true)
const terminal=createInterface({input:process.stdin,output:process.stdout,prompt:role+' > '})
console.log('ISyHive | simulacion local | '+lab+' | '+(role==='isycode'?'Aurora':'Bosque'))
const help='/isyco link | accept CODIGO | status | send REF TITULO | claim ID | reply ID TEXTO | unlink | exit'
console.log(help)
terminal.prompt()
try{
  for await(const line of terminal){
    const parts=line.trim().split(/\s+/)
    if(parts[0]==='/isyco')parts.shift()
    const [cmd,x,...tail]=parts
    if(cmd==='exit')break
    const args={status:{},link:{},accept:{code:x},send:{ref:x,title:tail.join(' ')},claim:{id:Number(x)},reply:{id:Number(x),result:tail.join(' ')},unlink:{}}
    if(!Object.hasOwn(args,cmd))console.log(help)
    else {
      const result=await rpc('tools/call',{name:'isyco_'+cmd,arguments:args[cmd]})
      const text=result.content[0].text
      if(result.isError)console.log('Aviso: '+text)
      else console.dir(JSON.parse(text),{depth:null})
    }
    if(process.stdin.isTTY && !terminal.closed)terminal.prompt()
  }
}finally{terminal.close();child.stdin.end()}
