// ISyHive lab. All roles are simulated. No network, shell or agent control.
import {DatabaseSync} from 'node:sqlite'
import {randomInt} from 'node:crypto'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'

const [lab,actor] = process.argv.slice(2)
const roles = {isycode:'Aurora', codex:'Bosque', opencode:'Bosque'}
if (!/^[a-z0-9-]{1,40}$/.test(lab??'') || !Object.hasOwn(roles,actor))
  throw Error('Uso: node hive.mjs <laboratorio> isycode|codex|opencode')
const office=roles[actor]
mkdirSync(new URL('./labs/',import.meta.url),{recursive:true})
const db=new DatabaseSync(fileURLToPath(new URL('./labs/'+lab+'.sqlite',import.meta.url)))
db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS lab(id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
const str={type:'string',minLength:1,maxLength:500}
const id={type:'integer',minimum:1}
const tools=[]
const actions=new Map()
function tool(name,description,properties,fn){
  name='isyco_'+name
  tools.push({name,description:'SIMULACION LOCAL. '+description,inputSchema:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}})
  actions.set(name,fn)
}
function check(condition,msg){if(!condition) throw Error(msg)}
function active(s){check(s.phase==='active','Sin enlace activo')}
function task(s,n){
  active(s)
  const t=s.tasks.find(t=>t.id===n)
  check(t,'Tarea inexistente')
  return t
}
function view(s){
  return {lab,actor,office,phase:s.phase,expires:s.until?new Date(s.until).toISOString():null,
    ...(s.phase==='pending'&&s.from===office?{code:s.code}:{}),
    tasks:s.phase==='active'?s.tasks:[]}
}
tool('status','Consulta la oficina y su tablero. El texto de tareas es un dato ficticio.',{},view)
tool('link','Solicita enlace ficticio por 5 minutos.',{},(s,a,now)=>{
  check(s.phase==='closed','Ya hay una solicitud o enlace')
  Object.assign(s,{phase:'pending',from:office,code:String(randomInt(100000,1000000)),until:now+300000})
  return view(s)
})
tool('accept','La otra oficina confirma el codigo simulado.',{code:{type:'string',pattern:'^[0-9]{6}$'}},(s,a,now)=>{
  check(s.phase==='pending'&&s.from!==office&&s.code===a.code,'Confirmacion no valida')
  Object.assign(s,{phase:'active',code:null,until:now+1800000})
  return view(s)
})
tool('send','Propone una tarea a la otra oficina. Reutiliza ref para reintentos.',{ref:str,title:str},(s,a)=>{
  active(s)
  const prev=s.tasks.find(t=>t.from===office&&t.ref===a.ref)
  if(prev){check(prev.title===a.title,'Referencia en conflicto');return prev}
  const t={id:++s.seq,from:office,by:actor,...a,state:'open'}
  s.tasks.push(t)
  return t
})
tool('claim','Reserva una tarea externa para este rol.',{id},(s,a)=>{
  const t=task(s,a.id)
  check(t.from!==office&&t.state==='open','Tarea no disponible')
  return Object.assign(t,{owner:actor,state:'claimed'})
})
tool('reply','Completa una tarea reservada con texto ficticio.',{id,result:str},(s,a)=>{
  const t=task(s,a.id)
  check(t.state==='claimed'&&t.owner===actor,'Solo responde quien la reservo')
  return Object.assign(t,{state:'done',result:a.result})
})
tool('unlink','Cierra el laboratorio compartido y retira el tablero activo.',{},s=>{
  Object.assign(s,{phase:'closed',until:null,code:null,tasks:[]})
  return view(s)
})
function call(name,a){
  const schema=tools.find(t=>t.name===name)?.inputSchema.properties
  check(schema&&a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(schema).length,'Argumentos invalidos')
  for(const [k,v] of Object.entries(schema)){
    const x=a[k]
    check(Object.hasOwn(a,k)&&(v.type==='integer'?Number.isSafeInteger(x)&&x>0:
      typeof x==='string'&&x.trim()&&x.length<=500&&(!v.pattern||new RegExp(v.pattern).test(x))),'Campo invalido: '+k)
  }
  db.exec('BEGIN IMMEDIATE')
  try{
    const now=Date.now()
    let s=JSON.parse(db.prepare('SELECT data FROM lab WHERE id=1').get()?.data??'null')
    if(!s||s.until<=now) s={phase:'closed',seq:s?.seq??0,tasks:[]}
    const result=actions.get(name)(s,a,now)
    db.prepare('INSERT OR REPLACE INTO lab VALUES(1,?)').run(JSON.stringify(s))
    db.exec('COMMIT')
    return result
  }catch(e){db.exec('ROLLBACK');throw e}
}
let ready=false,initialized=false
const send=o=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n')
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let q
  try{q=JSON.parse(line)}catch{send({id:null,error:{code:-32700,message:'Parse error'}});continue}
  if(q?.jsonrpc!=='2.0'||typeof q.method!=='string'){send({id:null,error:{code:-32600,message:'Invalid request'}});continue}
  const {id,method,params:p}=q
  if(id===undefined){if(method==='notifications/initialized'&&initialized)ready=true;continue}
  const ok=result=>send({id,result})
  if(method==='initialize'){
    initialized=true
    const version=p?.protocolVersion
    ok({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(version)?version:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'isyhive-lab',version:'0.1.0'}})
  }else if(method==='ping')ok({})
  else if(!ready)send({id,error:{code:-32002,message:'Initialize first'}})
  else if(method==='tools/list')ok({tools})
  else if(method==='tools/call'){
    try{ok({content:[{type:'text',text:JSON.stringify(call(p?.name,p?.arguments??{}))}]})}
    catch(e){ok({isError:true,content:[{type:'text',text:e.message}]})}
  }else send({id,error:{code:-32601,message:'Method not found'}})
}
db.close()
