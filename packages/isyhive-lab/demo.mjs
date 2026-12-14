import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
import {once} from 'node:events'
const lab=randomUUID()
const clients=[]
function client(role){
  const child=spawn(process.execPath,[fileURLToPath(new URL('./hive.mjs',import.meta.url)),lab,role],{stdio:['pipe','pipe','inherit'],windowsHide:true})
  const end=once(child,'close')
  const reader=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  let n=0
  async function rpc(method,params={},notice=false){
    const id=notice?undefined:++n
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')
    if(notice)return
    const r=JSON.parse((await reader.next()).value)
    assert.equal(r.id,id)
    assert.ok(!r.error)
    return r.result
  }
  const c={role,rpc,close:async()=>{child.stdin.end();assert.equal((await end)[0],0)},
    async call(name,args={},mode='ok'){
      const r=await rpc('tools/call',{name:'isyco_'+name,arguments:args})
      if(mode==='race')return !r.isError
      assert.equal(!!r.isError,mode==='deny',r.content[0].text)
      return r.isError?null:JSON.parse(r.content[0].text)
    }}
  clients.push(c)
  return c
}
try{
  const [a,b,c]=['isycode','codex','opencode'].map(client)
  await Promise.all(clients.map(async t=>{
    const init=await t.rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:t.role+'-mock',version:'1'}})
    assert.ok(init.capabilities.tools)
    await t.rpc('notifications/initialized',{},true)
    assert.equal((await t.rpc('tools/list')).tools.length,7)
  }))
  console.log('ISyHive | SIMULACION LOCAL | '+lab)
  console.log('Aurora / ISyCode   <-->   Bosque / Codex + OpenCode')
  const {code}=await a.call('link')
  await a.call('accept',{code},'deny')
  await b.call('accept',{code:'000000'},'deny')
  await b.call('accept',{code})
  await c.call('accept',{code},'deny')
  console.log('Enlace ficticio confirmado. Codigo de un uso: '+code)
  const request={ref:'aurora-1',title:'Revisar el saludo de la demo'}
  const {id}=await a.call('send',request)
  assert.equal((await a.call('send',request)).id,id)
  await a.call('send',{...request,title:'otra'},'deny')
  await a.call('claim',{id},'deny')
  const wins=await Promise.all([b,c].map(t=>t.call('claim',{id},'race')))
  assert.equal(wins.filter(Boolean).length,1)
  const [winner,other]=wins[0]?[b,c]:[c,b]
  console.log('Reserva simultanea: gana '+winner.role+' | '+other.role+' queda libre')
  await other.call('reply',{id,result:'incorrecto'},'deny')
  await winner.call('reply',{id,result:'Saludo revisado'})
  const second=await other.call('send',{ref:'bosque-1',title:'Confirmar recepcion'})
  await a.call('claim',{id:second.id})
  await a.call('reply',{id:second.id,result:'Recibido'})
  for(const t of clients){
    const board=(await t.call('status')).tasks
    assert.deepEqual(board.map(x=>x.result),['Saludo revisado','Recibido'])
    assert.ok(board.every(x=>x.state==='done'))
    if(t===a)for(const x of board)console.log('#'+x.id+' '+x.by+' -> '+x.owner+' | '+x.result)
  }
  await c.call('unlink')
  await b.call('send',request,'deny')
  assert.equal((await a.call('status')).phase,'closed')
  console.log('OK | 3 clientes simulados, 2 tareas, 1 reserva por tarea. Enlace cerrado.')
}finally{await Promise.all(clients.map(t=>t.close()))}
