import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {sync} from '../scripts/photo-store.mjs'

const list=JSON.parse(fs.readFileSync('content/photos.json','utf8')) as {file:string;size:number;sha256:string}[]

test('every archive part an index points to is in the list, whole',()=>{
  for(const dir of ['content/learn/media','content/photos']){
    const parts=new Map<number,number>()
    for(const [part,start,size] of Object.values<number[]>(JSON.parse(fs.readFileSync(dir+'/index.json','utf8'))))
      parts.set(part,Math.max(parts.get(part)??0,start+size))
    for(const [part,end] of parts)
      assert.equal(list.find(e=>e.file===`${dir}/photos-${String(part).padStart(3,'0')}.bin`)?.size,end,dir+part)
  }
})

test('archives are stored once, fetched when missing, and refused when damaged',async()=>{
  const home=process.cwd(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'photos-'))
  const body=Buffer.from('photo'),entry={file:'content/photos/photos-000.bin',size:5,sha256:createHash('sha256').update(body).digest('hex')}
  const held=new Map<string,Buffer>()
  const store={
    put:async(name:string,data:Buffer)=>{held.set(name,data)},
    get:async(name:string)=>held.has(name)?{stream:new Blob([held.get(name)!]).stream()}:null,
    list:async()=>({blobs:[...held].map(([pathname,b])=>({pathname,size:b.length})),hasMore:false}),
  }
  const quiet={strict:true,log:()=>{}}
  const drop=()=>{fs.rmSync(entry.file);fs.rmSync('node_modules',{recursive:true,force:true})}
  try{
    process.chdir(dir)
    fs.mkdirSync('content/photos',{recursive:true})
    fs.writeFileSync('content/photos.json',JSON.stringify([entry]))
    fs.writeFileSync(entry.file,body)
    assert.equal((await sync(store as any,quiet)).stored,1)
    assert.equal((await sync(store as any,quiet)).stored,0)
    drop()
    await assert.rejects(sync(null,quiet),/no Blob store/)
    assert.equal((await sync(store as any,quiet)).fetched,1)
    assert.deepEqual(fs.readFileSync(entry.file),body)
    fs.rmSync(entry.file)
    assert.equal((await sync(store as any,quiet)).cached,1)
    fs.writeFileSync(entry.file,'other')
    await assert.rejects(sync(store as any,quiet),/differs/)
  }finally{process.chdir(home);fs.rmSync(dir,{recursive:true})}
})
