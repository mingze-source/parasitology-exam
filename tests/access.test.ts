import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {fromOwnPage,newPass,readPass} from '../api/_lib/guestPass'
import {OPEN_ACCESS} from '../api/_lib/openAccess'
import learn from '../api/learn'
import photos from '../api/learn-photos'
import tutor from '../api/tutor'
import handwriting from '../api/recognize-handwriting'
import {firstAnswer,withModel} from '../api/_lib/gemini'
import {namedSpecies,search} from '../api/_lib/retrieval'
import guestPass from '../api/guest-pass'

const browser={'user-agent':'Mozilla/5.0 Chrome/141','x-real-ip':'203.0.113.9',host:'site.test'}
async function call(handler:any,req:any){
  const out:any={status:200,headers:{}}
  const res:any={setHeader:(k:string,v:string)=>{out.headers[k.toLowerCase()]=v},status:(s:number)=>{out.status=s;return res},
    json:(b:any)=>{out.body=b;return res},send:(b:any)=>{out.body=b;return res},end:()=>res,redirect:(s:number)=>{out.status=s;return res}}
  await handler({method:'GET',url:'/',query:{},...req,headers:{...browser,...req.headers}},res)
  return out
}
const cookie=()=>newPass().split(';')[0]

test('the learning zone refuses a request with neither an account nor a pass',async()=>{
  for(const path of ['bank.json','index.json','questions.json','thumb/p00000000000000000000.webp'])
    assert.equal((await call(learn,{query:{path}})).status,401,path)
  assert.equal((await call(photos,{query:{path:'thumb/p00000000000000000000.webp'}})).status,401)
  assert.equal((await call(learn,{query:{path:'index.json'},headers:{cookie:cookie()}})).status,OPEN_ACCESS?200:401)
})

test('a pass is only good while it is genuine and unexpired',()=>{
  const c=cookie()
  assert.ok(readPass({cookie:`a=1; ${c}; b=2`}))
  assert.equal(readPass({cookie:c.slice(0,-3)+(c.endsWith('AAA')?'BBB':'AAA')}),null)
  assert.equal(readPass({cookie:c.replace(/=\d/,'=9')}),null)
  assert.equal(readPass({cookie:c},Date.now()+13*3600_000),null)
  assert.equal(readPass({}),null)
})

test('passes are handed out only to the site\'s own pages',async()=>{
  const ask=(headers:any)=>call(guestPass,{method:'POST',headers})
  const ok=await ask({'sec-fetch-site':'same-origin'})
  assert.equal(ok.status,OPEN_ACCESS?204:401)
  if(OPEN_ACCESS)assert.match(ok.headers['set-cookie'],/HttpOnly; SameSite=Strict/)
  if(OPEN_ACCESS)for(const h of [{},{'sec-fetch-site':'cross-site'},{origin:'https://other.test'}])assert.equal((await ask(h)).status,403)
  assert.equal(fromOwnPage({origin:'https://site.test',host:'site.test'}),true)
})

test('the AI tutor and the handwriting proxy need an account or a pass',async()=>{
  const ask=(handler:any,headers:any,body:any)=>call(handler,{method:'POST',headers,body})
  assert.equal((await ask(tutor,{},{question:'蛔蟲',mode:'search'})).status,401)
  assert.equal((await ask(handwriting,{},{})).status,401)
  if(!OPEN_ACCESS)return
  const found=await ask(tutor,{cookie:cookie()},{question:'蛔蟲',mode:'answer'})
  assert.equal(found.status,200)
  assert.ok(found.body.passages.length)
assert.equal(found.body.answer,undefined) // no model is set up here
  assert.equal((await ask(handwriting,{cookie:cookie()},{})).status,502) // let in; an empty drawing is refused later
})

test('no personal e-mail address in the web page or the API',()=>{
  const hits=execFileSync('git',['ls-files','src','api','index.html','public/*.txt','server.ts'],{encoding:'utf8'}).trim().split('\n')
    .filter(f=>/\.(tsx?|html|txt)$/.test(f))
  assert.deepEqual(hits.filter(f=>existsSync(f)&&/[\w.]+@gmail\.com/.test(readFileSync(f,'utf8'))),[])
})

test('the next Gemini model answers when one is used up or gone, and a used-up one rests',async()=>{
  const asked:string[]=[]
  let now=1000
  const ask=async(m:string)=>{asked.push(m);if(m==='a')throw new Error('429 GenerateRequestsPerDayPerProjectPerModel');if(m==='b')throw new Error('404 NOT_FOUND');return m}
  assert.equal(await withModel(ask,['a','b','c'],()=>now),'c')
  assert.equal(await withModel(ask,['a','b','c'],()=>now),'c')
  assert.deepEqual(asked,['a','b','c','c'])
  now+=21*60_000
  await withModel(ask,['a','b','c'],()=>now)
  assert.deepEqual(asked.slice(4),['a','c'])
  const slow:string[]=[]
  assert.equal(await withModel(async m=>{slow.push(m);if(m==='f')throw new DOMException('The operation was aborted due to timeout','TimeoutError');return m},['f','g','x-lite'],()=>now),'x-lite')
  assert.deepEqual(slow,['f','x-lite'])
  await assert.rejects(withModel(async()=>{throw new Error('API key not valid')},['d','e'],()=>now),/API key/)
})

test('visitors get a few AI answers, then only the passages',async()=>{
  if(!OPEN_ACCESS)return
  const real=globalThis.fetch
  Object.assign(process.env,{LLM_BASE_URL:'https://llm.test',LLM_MODEL:'m'})
  globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:'蛔蟲卵有蛋白膜 [1]'}}]}))
  try{
    const headers={cookie:cookie(),'x-real-ip':'203.0.113.77'}
    const ask=async()=>(await call(tutor,{method:'POST',headers,body:{question:'蛔蟲'}})).body
    for(let i=0;i<3;i++)assert.match((await ask()).answer,/蛋白膜/)
    const over=await ask()
    assert.equal(over.answer,undefined)
    assert.match(over.aiError,/每天 20 題/)
    assert.ok(over.passages.length)
  }finally{globalThis.fetch=real;delete process.env.LLM_BASE_URL;delete process.env.LLM_MODEL}
})

test('the tutor looks in the section the question is about',()=>{
  // the six passages that are sent to the model
  const sent=(q:string)=>search(q,6).map(h=>h.title)
  assert.ok(sent('棘阿米巴引起什麼病？').includes('棘阿米巴｜致病與臨床'))
  assert.ok(sent('蟯蟲怎麼治療？').includes('蟯蟲｜診斷與治療'))
  assert.ok(sent('旋毛蟲怎麼診斷？').includes('旋毛蟲｜診斷與治療'))
})

const species=JSON.parse(readFileSync('content/learn/index.json','utf8')).species as {id:string;zh:string;latin:string;aliases:string[];group:string}[]
const finds=(q:string,id:string)=>search(q).some(h=>h.id===id)

test('the tutor finds a species by any of its names',()=>{
  for(const s of species) for(const name of [s.zh,s.latin,...s.aliases])
    if(name.length>1) assert.ok(finds(`${name}怎麼感染人？`,s.id),`${name} → ${s.id}`)
  assert.deepEqual(namedSpecies('犬蛔蟲怎麼感染人？').map(s=>s.id),['toxocara'])
})

test('comparing two species gives the tutor passages of both',()=>{
  for(const [a,b] of [['ascaris','trichuris'],['e-histolytica','e-coli'],['hookworm','strongyloides']]){
    const zh=(id:string)=>species.find(s=>s.id===id)!.zh
    const ids=search(`${zh(a)}和${zh(b)}怎麼分？`).map(h=>h.id)
    for(const id of [a,b]) assert.ok(ids.filter(x=>x===id).length>=3,`${a} ${b}: ${ids}`)
  }
})

test('"which parasites" questions give the tutor many parasites',()=>{
  for(const [q,ids] of [['哪些寄生蟲是吃生魚感染的？',['clonorchis','diphyllobothrium','heterophyids']],
    ['哪些寄生蟲會造成貧血？',['hookworm','diphyllobothrium','t-malaria']],['蚊子傳播哪些寄生蟲？',['wuchereria','brugia','p-falciparum']]] as const)
    for(const id of ids) assert.ok(finds(q,id),`${q} ${id}`)
})

test('a question about a malaria parasite gets the shared section it asks about',()=>{
  const titles=(q:string)=>search(q).map(h=>h.title).join()
  assert.match(titles('間日瘧為什麼會復發？要用什麼藥？'),/5\.7 治療/)
  assert.match(titles('惡性瘧有什麼症狀？'),/5\.3 臨床/)
  assert.match(titles('三日瘧怎麼診斷？'),/5\.4 診斷/)
})

test('a slow answer is raced by a backup, and the slow model is not rested for it',async()=>{
  const asked:string[]=[]
  const ask=(slowMs:number)=>(m:string,signal:AbortSignal)=>new Promise<string>((ok,no)=>{
    asked.push(m)
    const t=setTimeout(()=>ok(m),m==='h-backup'?5:slowMs)
    signal.addEventListener('abort',()=>{clearTimeout(t);no(new DOMException('aborted','AbortError'))})
  })
  assert.equal(await firstAnswer(ask(5),['h1'],'h-backup',60),'h1')
  assert.deepEqual(asked,['h1'])
  assert.equal(await firstAnswer(ask(500),['h1'],'h-backup',20),'h-backup')
  await new Promise(r=>setTimeout(r,5))
  assert.equal(await firstAnswer(ask(5),['h1','h2'],'h-backup',60),'h1')
  await assert.rejects(firstAnswer(async()=>{throw new Error('API key not valid')},['h3'],'h-backup',50),/API key/)
})
