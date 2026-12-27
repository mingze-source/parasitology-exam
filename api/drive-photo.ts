import {learnUser,sendError} from './_lib/learnAccess.js'

// Copy only a Drive file chosen by a site administrator. Never forward Firebase credentials.
export default async function handler(req:any,res:any){
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST')return res.status(405).end()
  try{
    const user=await learnUser(req.headers,'drive-import',30)
    if(!user.admin)return res.status(403).end()
    const id=req.body?.id
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{10,128}$/.test(id))return res.status(400).end()
    const r=await fetch('https://drive.usercontent.google.com/download?export=download&id='+encodeURIComponent(id),{
      redirect:'error',signal:AbortSignal.timeout(16000)
    })
    const mime=(r.headers.get('content-type')||'').split(';')[0].toLowerCase()
    if(!r.ok||!r.body||!['image/png','image/jpeg','image/webp'].includes(mime))return res.status(422).end()
    const chunks:Buffer[]=[]
    const reader=r.body.getReader()
    let size=0
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>4000000){await reader.cancel();return res.status(413).end()}
      chunks.push(Buffer.from(value))
    }
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Type',mime)
    return res.status(200).send(Buffer.concat(chunks))
  }catch(e:any){
    if(e?.status)return sendError(res,e)
    return res.status(422).end()
  }
}