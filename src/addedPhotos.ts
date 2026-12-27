import {collection, getDocs, getDoc, doc, query, where, runTransaction} from 'firebase/firestore'
import {db} from './lib/firebase'
import {isGuest} from './lib/session'
import type {Photo} from './catalog'

export type Addition=Photo & {species:string; aliases:string[]; bankVersion:number; sha256:string}
export const extra=new Map<string,Addition>()
export async function fetchExtras():Promise<Addition[]>{
 // Local design preview has no signed-in user, so Firestore would refuse the read
 if(import.meta.env.DEV&&import.meta.env.VITE_LEARN_PREVIEW==='1')return []
 // The database rules only let approved accounts read these photos
 if(isGuest())return []
 const result=await getDocs(query(collection(db,'questions'),where('bankVersion','==',2)))
 return result.docs.map(d=>({...d.data(),id:d.id} as Addition)).sort((a,b)=>b.createdAt-a.createdAt)
}
export async function getUpload(id:string,thumb:boolean){
 const snap=await getDoc(doc(db,'meta',(thumb?'thumb_':'photo_')+id))
 const image=snap.data()?.image
 if(typeof image!=='string'||!image.startsWith('data:image/webp;base64,'))throw Error('找不到新增圖片')
 return image
}
export function mergeAdded(path:string,data:any){
 if(path==='index.json'){
   for(const s of data.species){
     const found=[...extra.values()].filter(q=>q.species===s.id)
     if(found.length){
       s.photos+=found.length;s.figures+=found.length
       if(!s.thumb)s.thumb=found[0].file
     }
   }
   data.counts.figures+=extra.size
 }
 if(path.startsWith('species/')){
   const blocks=[...extra.values()].filter(q=>path==='species/'+q.species+'.json')
   .map(q=>({type:'figure',file:q.file,id:q.id,caption:q.answer,tiles:[{file:q.file,label:'1',w:1,h:1}],source:{keys:[],drawn:false,text:q.source.provider,file:q.file}}))
   if(blocks.length)data.parts.unshift({title:'新增圖片',tab:'morph',blocks,shared:false,ref:{vol:'local',num:'',title:'圖庫',chapter:'',volTitle:'跑考圖庫'}})
 }
 return data
}
function encode(img:ImageBitmap,size:number){
 const canvas=document.createElement('canvas')
 const scale=Math.min(1,size/Math.max(img.width,img.height))
 canvas.width=Math.max(1,Math.round(img.width*scale))
 canvas.height=Math.max(1,Math.round(img.height*scale))
 canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height)
 const image=canvas.toDataURL('image/webp',0.93)
 if(!image.startsWith('data:image/webp;')||image.length>960000)throw Error('圖片轉換後過大或瀏覽器不支援 WebP，請縮小後以 Chrome 上傳。')
 return image
}
export async function savePhoto(data:FormData,file:FormDataEntryValue|null,original:Photo|undefined,bank:Photo[]){
 const field=(name:string)=>String(data.get(name)||'').trim()
 const zh=field('zh'),en=field('en'),category=field('category'),prompt=field('prompt')
 const url=field('url'),provider=field('provider'),license=field('license')
 if(!zh||!provider||!license||!prompt||!category)throw Error('請完整填寫必填欄位。')
 if(url&&!/^https?:\/\/[^\s]+$/i.test(url))throw Error('請填寫完整的 http 或 https 網址。')
 const source={provider,license,url,title:field('title')||zh,author:field('author'),locator:field('locator')}
 const aliases=field('aliases').split(/[，、,]/).map(s=>s.trim()).filter(Boolean)
 const answer=[zh,en].filter(Boolean).join(' ')
 const accepted=[...new Set([zh,en,answer,...aliases].filter(Boolean))]
 let id=original?.id||'',sha256=extra.get(id)?.sha256||'',image='',thumb=''
 if(!original){
   if(!(file instanceof File)||!file.size||file.size>10485760)throw Error('請選擇 10 MB 以內的圖片。')
   if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('請使用 JPG、PNG 或 WebP。')
   const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
   sha256=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
   id='p'+sha256.slice(0,20)
   if(bank.some(q=>q.id===id))throw Error('圖片已存在，未重複加入。')
   const img=await createImageBitmap(file)
   try{image=encode(img,2000);thumb=encode(img,480)}finally{img.close()}
 }
 const filename=id+'.webp'
 const q: Addition={id,file:filename,imageUrl:'/media/'+filename,zh,en,category,prompt,source,aliases,answer,accepted,labels:[answer],note:field('note'),species:field('species'),flags:['管理員新增'],createdAt:original?.createdAt||Date.now(),updatedAt:Date.now(),bankVersion:2,sha256}
 const ref=doc(db,'questions',id)
 await runTransaction(db,async tx=>{
   const previous=await tx.get(ref)
   if(original){
     if(previous.data()?.bankVersion!==2||previous.data()?.updatedAt!==original.updatedAt)throw Error('資料已變更，請重新整理再編輯。')
   }else{
     if(previous.exists())throw Error('圖片已存在。')
     tx.set(doc(db,'meta','photo_'+id),{image})
     tx.set(doc(db,'meta','thumb_'+id),{image:thumb})
   }
   tx.set(ref,q)
 })
 return id
}