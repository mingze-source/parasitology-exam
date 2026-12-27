// The photo archives (*.bin) are not in git. They live in a private Vercel Blob store, and every
// deployment copies them next to the API functions before the build, so visitors are served exactly
// as when the files were in the repository: no extra request, no quota per photo.
//
//   node scripts/photo-store.mjs            fetch missing archives, store the ones the store lacks
//   node scripts/photo-store.mjs manifest   write content/photos.json after packing new photos
//
// content/photos.json lists each archive with its size and SHA-256. The store keeps a file under its
// hash, so nothing in it is ever overwritten and an older deployment still finds its own files.
// Access: a store connected to the Vercel project, or BLOB_READ_WRITE_TOKEN elsewhere.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'

const DIRS=['content/learn/media','content/photos']
const LIST='content/photos.json'
const CACHE='node_modules/.cache/photo-store' // Vercel keeps node_modules between builds
const PREFIX='archives/'
const PARALLEL=6

const sha=data=>createHash('sha256').update(data).digest('hex')
const nameOf=entry=>entry.sha256+'.bin'

export function manifest(){
  const list=DIRS.flatMap(dir=>fs.readdirSync(dir).filter(f=>f.endsWith('.bin')).sort().map(f=>{
    const data=fs.readFileSync(path.join(dir,f))
    return {file:dir+'/'+f,size:data.length,sha256:sha(data)}
  }))
  fs.writeFileSync(LIST,'[\n'+list.map(e=>JSON.stringify(e)).join(',\n')+'\n]\n')
  return list
}

async function each(items,work){
  const queue=[...items]
  await Promise.all(Array.from({length:PARALLEL},async()=>{while(queue.length)await work(queue.shift())}))
}

async function retry(work){
  for(let n=1;;n++)try{return await work()}catch(error){
    if(n===4)throw error
    await new Promise(r=>setTimeout(r,1000*2**n))
  }
}

function good(file,entry){
  if(!fs.existsSync(file))return false
  const data=fs.readFileSync(file)
  return data.length===entry.size&&sha(data)===entry.sha256
}

/** `store` is @vercel/blob, or null when this machine has no access to the store. */
export async function sync(store,{strict=false,log=console.log}={}){
  const list=JSON.parse(fs.readFileSync(LIST,'utf8'))
  const missing=[]
  let cached=0
  for(const entry of list){
    if(good(entry.file,entry))continue
    // A changed archive without a new list is a mistake to fix, not something to overwrite
    if(fs.existsSync(entry.file))throw Error(entry.file+' differs from '+LIST+'. Run: node scripts/photo-store.mjs manifest')
    const kept=path.join(CACHE,nameOf(entry))
    if(good(kept,entry)){fs.mkdirSync(path.dirname(entry.file),{recursive:true});fs.copyFileSync(kept,entry.file);cached++}
    else missing.push(entry)
  }
  if(!store){
    if(missing.length&&strict)throw Error(missing.length+' photo archives are missing and no Blob store is connected to this project')
    log(missing.length?`Photos: ${missing.length} of ${list.length} archives missing, and no access to the photo store. The site runs without those photos.`:`Photos: all ${list.length} archives are here (store not connected)`)
    return {fetched:0,cached,stored:0,missing:missing.length}
  }
  await each(missing,async entry=>{
    const data=await retry(async()=>{
      const found=await store.get(PREFIX+nameOf(entry),{access:'private'})
      if(!found?.stream)throw Error(entry.file+' is not in the photo store')
      const body=Buffer.from(await new Response(found.stream).arrayBuffer())
      if(body.length!==entry.size||sha(body)!==entry.sha256)throw Error(entry.file+' arrived damaged')
      return body
    })
    for(const file of [entry.file,path.join(CACHE,nameOf(entry))]){
      fs.mkdirSync(path.dirname(file),{recursive:true})
      fs.writeFileSync(file,data)
    }
  })
  // Every archive is here and checked now; give the store what it does not hold yet
  const held=new Map()
  let cursor
  do{
    const page=await retry(()=>store.list({prefix:PREFIX,cursor}))
    for(const b of page.blobs)held.set(b.pathname,b.size)
    cursor=page.hasMore?page.cursor:undefined
  }while(cursor)
  const lacking=list.filter(e=>held.get(PREFIX+nameOf(e))!==e.size)
  await each(lacking,entry=>retry(()=>store.put(PREFIX+nameOf(entry),fs.readFileSync(entry.file),
    {access:'private',allowOverwrite:true,contentType:'application/octet-stream'})))
  log(`Photos: ${list.length} archives checked (${missing.length} fetched, ${cached} from the build cache, ${lacking.length} newly stored)`)
  return {fetched:missing.length,cached,stored:lacking.length,missing:0}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv[2]==='manifest')console.log(manifest().length+' archives listed in '+LIST)
  else{
    const access=process.env.BLOB_READ_WRITE_TOKEN||(process.env.BLOB_STORE_ID&&process.env.VERCEL_OIDC_TOKEN)
    await sync(access?await import('@vercel/blob'):null,{strict:!!process.env.VERCEL})
  }
}
