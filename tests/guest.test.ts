import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Timestamp} from 'firebase/firestore'
import {apply,list,read} from '../src/lib/localStore'
import {guestUser} from '../api/_lib/auth'
import {OPEN_ACCESS} from '../api/_lib/openAccess'

const ref=(name:string,id:string)=>({local:true as const,name,id})

test('guest records keep dates as timestamps and merge nested fields',async()=>{
  const at=new Date('2026-12-23T00:00:00Z')
  await apply([{ref:ref('learnProgress','guest'),data:{viewed:{ascaris:1},at}}])
  await apply([{ref:ref('learnProgress','guest'),data:{viewed:{trichuris:2}},merge:true}])
  const data=(await read(ref('learnProgress','guest'))).data()!
  assert.deepEqual(data.viewed,{ascaris:1,trichuris:2})
  assert.ok(data.at instanceof Timestamp)
  assert.equal(data.at.toMillis(),at.getTime())
})

test('guest records can be filtered, sorted and deleted',async()=>{
  await apply([1,3,2].map(n=>({ref:ref('t','r'+n),data:{userId:n===2?'other':'guest',n}})))
  const mine=await list({local:true,name:'t',filters:[{where:['userId','guest']},{orderBy:['n','desc']}]})
  assert.deepEqual(mine.docs.map(d=>d.id),['r3','r1'])
  await apply([{ref:ref('t','r3'),data:null}])
  assert.equal((await read(ref('t','r3'))).exists(),false)
})

test('the API lets guests in only while the switch is on, and never as someone signed in',()=>{
  const guest=guestUser({'x-real-ip':'203.0.113.5'})
  assert.equal(guest?.uid,OPEN_ACCESS?'guest:203.0.113.5':undefined)
  assert.equal(guestUser({authorization:'Bearer x'}),null)
})

test('no past exam questions of the school, and every national question can be answered and is explained',()=>{
  const read=(rel:string)=>JSON.parse(fs.readFileSync('content/learn/'+rel,'utf8'))
  const {questions}=read('questions.json'),index=read('index.json')
  assert.ok(questions.every((q:any)=>q.kind==='national'||q.kind==='predicted'))
  for(const f of ['cards.json','questions.json','search.json'])assert.equal(fs.readFileSync('content/learn/'+f,'utf8').includes('校內'),false,f)
  assert.equal(index.counts.questions,questions.length)
  const national=questions.filter((q:any)=>q.kind==='national')
  assert.equal(national.length,230)
  for(const q of national){
    assert.deepEqual(q.options.map((o:any)=>o.key),['A','B','C','D'],q.id)
    assert.ok(q.stem&&q.core&&q.answer.length&&q.answer.every((a:string)=>'ABCD'.includes(a)),q.id)
    for(const o of q.options){
      assert.ok(o.text.trim()&&o.explain.trim().length>=8,`${q.id} ${o.key}`)
      if(!q.free)assert.equal(o.explain.startsWith('正確'),q.answer.includes(o.key),`${q.id} ${o.key}`)
    }
  }
})
