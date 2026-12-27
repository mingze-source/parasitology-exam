// Build deterministic archives from a generated photo bank, or unpack the checked-in version.
// Photos marked "archive":2 in bank.json belong to content/photos (served by api/learn-photos.ts), the rest to
// content/learn/media (api/learn.ts): Vercel allows each function 250 MB including its files.
// `append` packs only the photos an index does not know yet into new parts, so existing parts stay byte-identical.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {manifest} from './photo-store.mjs'
const root='content/learn'
const bank=JSON.parse(fs.readFileSync(path.join(root,'bank.json'),'utf8'))
const LIMIT=240e6
const keys=list=>list.flatMap(q=>['img/'+q.file,'thumb/'+q.id+'.webp']).sort()
const archives=[
  {dir:path.join(root,'media'),counted:root,entries:keys(bank.filter(q=>q.archive!==2))},
  {dir:'content/photos',counted:'content/photos',entries:keys(bank.filter(q=>q.archive===2))},
]
const bytes=dir=>fs.readdirSync(dir,{withFileTypes:true}).reduce((n,f)=>n+(f.isDirectory()?(['img','thumb'].includes(f.name)?0:bytes(path.join(dir,f.name))):fs.statSync(path.join(dir,f.name)).size),0)
for(const {entries} of archives)for(const key of entries)assert(/^(?:img|thumb)\/p[a-f0-9]{20}\.(?:webp|png|jpg|gif)$/.test(key))
const hash=(key,data)=>{
  if(key.startsWith('img/'))assert.equal('p'+createHash('sha256').update(data).digest('hex').slice(0,20),path.parse(key).name)
  else assert.equal(data.subarray(8,12).toString(),'WEBP')
}
const mode=process.argv[2]
for(const {dir,counted,entries} of archives){
  const part=i=>path.join(dir,'photos-'+String(i).padStart(3,'0')+'.bin')
  const indexFile=path.join(dir,'index.json')
  if(mode==='pack'||mode==='append'){
    const index=mode==='append'&&fs.existsSync(indexFile)?JSON.parse(fs.readFileSync(indexFile,'utf8')):{}
    const first=Object.values(index).reduce((n,[p])=>Math.max(n,p+1),0)
    const chunks=[]
    let size=0
    for(const key of entries){
      if(index[key])continue
      const body=fs.readFileSync(path.join(root,key))
      hash(key,body)
      assert(body.length<=4080000)
      if(!chunks.length||size+body.length>4080000){chunks.push([]);size=0}
      index[key]=[first+chunks.length-1,size,body.length]
      chunks.at(-1).push(body)
      size+=body.length
    }
    fs.mkdirSync(dir,{recursive:true})
    chunks.forEach((chunk,i)=>fs.writeFileSync(part(first+i),Buffer.concat(chunk)))
    fs.writeFileSync(indexFile,JSON.stringify(index))
    console.log('Packed',chunks.length,'parts')
  }else{
    const index=JSON.parse(fs.readFileSync(indexFile,'utf8'))
    let prev=-1,buf
    assert.equal(Object.keys(index).length,entries.length)
    for(const key of entries){
      const [n,start,length]=index[key]
      if(prev!==n){buf=fs.readFileSync(part(n));prev=n}
      const data=buf.subarray(start,start+length)
      assert.equal(data.length,length)
      hash(key,data)
      if(mode==='unpack'){
        const file=path.join(root,key)
        fs.mkdirSync(path.dirname(file),{recursive:true})
        if(fs.existsSync(file))assert(fs.readFileSync(file).equals(data),file)
        else fs.writeFileSync(file,data,{flag:'wx'})
      }
    }
    console.log('Verified photos and thumbnails:',entries.length/2)
  }
  const size=bytes(counted)
  assert(size<LIMIT,counted+' is too large for one Vercel function')
  console.log(counted,Math.round(size/1e6),'MB')
}
// The new parts reach the site through the photo store: run scripts/photo-store.mjs afterwards
if(mode==='pack'||mode==='append')manifest()
