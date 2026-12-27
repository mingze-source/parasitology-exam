import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { splitLatin } from '../src/lib/latin';
import {matchSpecies} from '../src/learn/match'
import {EXAM_IDS,SAMPLE} from '../src/tour/photos'
import type {Photo} from '../src/catalog'

const read=(name:string)=>JSON.parse(fs.readFileSync('content/learn/'+name,'utf8'))
const bank:Photo[]=read('bank.json')
const index=read('index.json')
const imported=bank.filter(q=>q.source.trainingId)

test('photo bank ids are unique and counted in the index',()=>{
  assert.equal(new Set(bank.map(q=>q.id)).size,bank.length)
  assert.equal(index.counts.figures,bank.length)
})

test('photos from the training set carry a full credit and a usable answer',()=>{
  assert.ok(imported.length>3800)
  assert.equal(new Set(imported.map(q=>q.source.trainingId)).size,imported.length)
  for(const q of imported){
    const {provider,author,license,url,title}=q.source
    assert.ok(provider&&author&&license&&url&&title,q.id)
    assert.doesNotMatch(license!,/NC|ND|不明/,q.id)
    assert.ok(q.accepted.includes(q.zh)&&q.accepted.includes(q.en),q.id)
    // The provider is visible during an exam, so it must not name the parasite
    assert.ok(!q.accepted.some(a=>provider.toLowerCase().includes(a.toLowerCase())),q.id)
  }
})

test('imported parasites lead to a species page',()=>{
  // The course notes have no page for Gongylonema
  const missing=new Set(imported.filter(q=>!['血球與包涵體','混淆物質','中間宿主'].includes(q.category)&&!matchSpecies(q.answer,index)).map(q=>q.answer))
  assert.deepEqual([...missing],['美麗筒線蟲 Gongylonema pulchrum'])
})

test('every photo is in the archive its question points to',()=>{
  const first=read('media/index.json'),second=JSON.parse(fs.readFileSync('content/photos/index.json','utf8'))
  for(const q of bank)for(const key of ['img/'+q.file,'thumb/'+q.id+'.webp']){
    assert.ok((q.archive===2?second:first)[key],key)
    assert.ok(!(q.archive===2?first:second)[key],key)
  }
})

test('a species with photos in the bank has a cover and photos on its page',()=>{
  const files=new Set(bank.map(q=>q.file)),pictured=new Set(bank.map(q=>matchSpecies(q.answer,index)))
  for(const s of index.species){
    if(!pictured.has(s.id))continue
    assert.ok(files.has(s.thumb),s.id)
    const figures=read(`species/${s.id}.json`).parts.flatMap((p:any)=>p.blocks).filter((b:any)=>b.type==='figure')
    assert.equal(figures.length,s.photos,s.id)
  }
})

test('species that shorten to the same initial and epithet are kept apart',()=>{
  assert.equal(matchSpecies('曼氏裂頭絛蟲 Spirometra mansoni',index),'spirometra')
  assert.match(matchSpecies('曼氏血吸蟲 Schistosoma mansoni',index)||'',/^schistosoma/)
})

test('photo explanations tick features of their own parasite and circle spots inside the photo',()=>{
  const {features,photos}=read('explain.json')
  for(const [zh,sheet] of Object.entries<any>(features)){
    assert.ok(bank.some(q=>q.zh===zh),zh)
    const keys=sheet.groups.flatMap((g:any)=>g.items.map((f:any)=>f.key))
    assert.equal(new Set(keys).size,keys.length,zh)
    for(const f of sheet.groups.flatMap((g:any)=>g.items))assert.ok(f.label&&f.text,zh+f.key)
  }
  for(const [id,photo] of Object.entries<any>(photos)){
    const q=bank.find(x=>x.id===id)
    assert.ok(q&&features[q.zh]&&photo.note,id)
    const keys=features[q!.zh].groups.flatMap((g:any)=>g.items.map((f:any)=>f.key))
    assert.ok(Object.keys(photo.seen).length,id)
    for(const [key,circles] of Object.entries<any>(photo.seen)){
      assert.ok(keys.includes(key),id+key)
      for(const [x,y,r] of circles)assert.ok(x>0&&x<1&&y>0&&y<1&&r>0.01&&r<0.5,id+key)
    }
  }
})

test('only Latin species names are set in italics', () => {
  const latin = (s: string) => splitLatin(s).filter(p => p.latin).map(p => p.text);
  assert.deepEqual(latin('奧氏曼森絲蟲（M. ozzardi）約 7–10 mm 或更小'), ['M. ozzardi']);
  assert.deepEqual(latin('異形吸蟲（Heterophyes heterophyes）的成蟲'), ['Heterophyes heterophyes']);
  assert.deepEqual(latin('Howell-Jolly 氏小體、PVA、Giemsa 染色'), []);
});

test('the photos of the guided tour are in the bank and match what the tour types',()=>{
  const names=[...EXAM_IDS,SAMPLE].map(id=>bank.find(q=>q.id===id)?.en)
  assert.deepEqual(names,['Trichuris trichiura','Giardia lamblia','Clonorchis sinensis','Trichuris trichiura'])
})
