import {authHeaders} from '../../learn/api'
import {savePhoto} from '../../addedPhotos'
import {getIndex} from '../../learn/api'
import {BankImage} from '../../BankImage'
import React,{useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {ImagePlus,ArrowLeft,Save} from 'lucide-react'
import {useGrowing} from '../../lib/onScreen'
import {ImageModal} from '../ImageModal'
import {bank,type Photo} from '../../catalog'

type Entry=Photo & {species?:string;aliases?:string[]}
type Species={id:string;zh:string;latin:string;group:string}
const cats=['原蟲','線蟲','吸蟲','絛蟲','中間宿主','節肢動物','血球與包涵體','混淆物質','檢驗與圖譜','綜合鑑別']
const input='block w-full min-w-0 mt-1 h-11 rounded-xl border border-[var(--ui-field)] bg-surface text-ink text-[15px] font-normal px-3'
const updated=()=>bank.filter(q=>q.flags.includes('管理員新增')) as Entry[]
export default function PhotoAdmin(){
 const [params]=useSearchParams()
 const edit=params.get('edit')||'',species=params.get('species')||''
 if(!edit&&!species&&!params.has('new'))return <BankList/>
 return <PhotoForm key={params.toString()} edit={edit} speciesId={species}/>
}
function PhotoForm({edit,speciesId}:{key?:React.Key;edit:string;speciesId:string}){
 const [group,setGroup]=useState<File[]>([])
 const [resultText,progress]=useState('')
 const [drive,setDrive]=useState('')
 const [downloaded,setDownloaded]=useState<File|null>(null)
 const fileInput=React.useRef<HTMLInputElement>(null)
 const [importing,setImporting]=useState(false)
 async function importDrive(){
   report('');setImporting(true)
   try{
     const u=new URL(drive.trim())
     const id=u.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1]||u.searchParams.get('id')
     if(u.hostname!=='drive.google.com'||!id)throw Error('請貼上單張 Google 雲端硬碟圖片的連結。')
     const r=await fetch('/api/drive-photo',{method:'POST',headers:{...await authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({id})})
     if(!r.ok)throw Error(r.status===413?'連結圖片超過 4 MB，請改用檔案上傳。':'無法直接下載這張圖。私人檔案請先下載到電腦，再選擇檔案上傳。')
     const blob=await r.blob()
     const file=new File([blob],'drive-image',{type:blob.type})
     const check=await createImageBitmap(file)
     check.close()
     if(fileInput.current)fileInput.current.value=''
     setGroup([]);setDownloaded(file);show(URL.createObjectURL(file))
   }catch(e){report(e instanceof Error?e.message:'無法讀取圖片')}
   finally{setImporting(false)}
 }
 const list=updated()
 const item=list.find(q=>q.id===edit)
 const [species,setSpecies]=useState<Species[]>([])
 const [preview,show]=useState(item?.imageUrl||'')
 const [error,report]=useState(''),[busy,setBusy]=useState(false)
 const [cat,category]=useState(item?.category||'')
 const [link,connect]=useState(item?.species||speciesId)
 const [zh,name]=useState(item?.zh||''),[en,latin]=useState(item?.en||'')
 function select(s?:Species){
   connect(s?.id||'')
   if(s&&!zh&&!en){
     name(s.zh);latin(s.latin)
     if(cats.includes(s.group))category(s.group)
   }
 }
 useEffect(()=>{
   getIndex().then(({species})=>{
     setSpecies(species)
     if(speciesId&&!item)select(species.find((s:Species)=>s.id===speciesId))
   }).catch(()=>report('載入教材清單失敗，請重新整理。'))
 },[])
 useEffect(()=>()=>{if(preview.startsWith('blob:'))URL.revokeObjectURL(preview)},[preview])
 if(edit&&!item)return <p>找不到這筆新增資料。<Link to="/admin">回到圖片管理</Link></p>
 async function submit(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault()
   const data=new FormData(e.currentTarget)
   report('');setBusy(true)
   try{
     const file=downloaded||data.get('file')
     data.delete('file')
     if(!item&&group.length>1){
       const failures:string[]=[]
       let saved=0
       for(const [i,picture] of group.entries()){
         progress('正在加入第 '+(i+1)+' / '+group.length+' 張')
         try{await savePhoto(data,picture,undefined,bank);saved++}
         catch(e){failures.push(picture.name+'（'+(e instanceof Error?e.message:'上傳失敗')+'）')}
       }
       progress('已加入 '+saved+' 張。請重新載入圖庫查看。')
       report(failures.length?'未加入 '+failures.length+' 張。'+failures.join('、'):'')
       setBusy(false)
       return
     }
     const result={id:await savePhoto(data,file,item,bank)}
     window.location.replace('#/learn/gallery?photo='+result.id)
     window.location.reload()
   }catch(e){report(e instanceof Error?e.message:'無法儲存，請確認管理權限與連線。');setBusy(false)}
 }
 const field=(key:string,label:string,value='',placeholder='',required=false,max=180,type='text')=>
  <label className="min-w-0 text-sm font-bold">{label}{required?' *':''}<input name={key} className={input} type={type} required={required} maxLength={max} defaultValue={value} placeholder={placeholder}/></label>
 const s=item?.source
 return <main className="max-w-5xl mx-auto text-ink">
 <Link to="/admin" className="inline-flex items-center gap-1 mb-4 text-sm text-brand-primary"><ArrowLeft size={15}/>題庫列表</Link>
 <h1 className="text-3xl font-bold font-display">{item?'編輯題目與來源':'上傳圖片'}</h1>
 <p className="mt-2 mb-5 text-sm text-slate-500">儲存到正式題庫後，已核准的使用者重新整理即可抽考。* 為必填。{item&&<Link className="underline ml-3" to="/admin?new=1">另加新圖</Link>}</p>
 <form onSubmit={submit} className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
 <div className="card p-5 min-w-0">
 <div className="aspect-[4/3] rounded-xl bg-[var(--ui-surface-3)] grid place-items-center overflow-hidden mb-4">
 {item?<BankImage eager src={item.imageUrl} alt="題圖預覽" className="w-full h-full min-h-0 object-contain"/>:preview?<img className="w-full h-full min-h-0 object-contain" src={preview} alt="題圖預覽"/>:<div className="text-center text-sm text-slate-500"><ImagePlus size={36} className="mx-auto mb-2"/>圖片預覽</div>}
 </div>
 {!item&&<label className="text-sm font-bold">題目圖片 *<input name="file" className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:bg-[var(--ui-surface-3)] file:px-3 file:py-2" ref={fileInput} multiple disabled={busy||importing} type="file" required={!downloaded} accept="image/jpeg,image/png,image/webp" onChange={e=>{setDownloaded(null);setDrive('');progress('');setGroup(Array.from(e.target.files||[]));const f=e.target.files?.[0];show(f?URL.createObjectURL(f):'');report('')}}/></label>}
 <p className="text-xs leading-relaxed text-slate-500 mt-2">{item?'編輯時保留原圖及題號。':'JPG、PNG 或 WebP，每張最多 10 MB。圖片會轉成 WebP，最長邊 2,000 像素。請確認已取得使用授權。'}</p>
 {!item&&<div className="mt-4 pt-4 border-t border-[var(--ui-line)]">
 <p className="text-sm leading-relaxed mb-3">同一答案、圖說與來源的圖片可一次多選。若作者或頁碼不同，請分開上傳。</p>
 {group.length>1&&<div className="mb-3"><b>共 {group.length} 張，預覽第一張</b><p className="text-xs break-all max-h-28 overflow-auto">{group.map(f=>f.name).join('、')}</p></div>}
 <label className="text-sm font-bold">從 Google 雲端硬碟匯入<input className={input} type="text" placeholder="貼上單張圖片的分享連結" disabled={importing||busy} value={drive} onChange={e=>{setDrive(e.target.value);if(downloaded){setDownloaded(null);show('')}}}/></label>
 <button type="button" className="btn btn-secondary w-full mt-2" disabled={busy||importing||!drive.trim()} onClick={importDrive}>{importing?'讀取中…':'載入雲端圖片'}</button>
 <p className="text-xs mt-2 leading-relaxed text-slate-500">支援可直接下載的單張圖片，限 4 MB。私人圖片可下載後從上方選取。匯入後會儲存副本，原檔變更不會自動同步。請另外填寫原始出處。</p>
 {downloaded&&<p className="text-sm font-bold mt-2 text-brand-primary">已載入，請核對預覽後加入題庫。</p>}
 </div>}
 <div className="mt-5 pt-4 border-t border-[var(--ui-line)]"><label className="font-bold text-sm">連結教材頁<select name="species" className={input} value={link} onChange={e=>select(species.find(s=>s.id===e.target.value))}><option value="">不連結，直接加入題庫</option>{species.map(s=><option key={s.id} value={s.id}>{s.zh}</option>)}</select></label>
 <p className="text-xs leading-relaxed mt-2 text-slate-500">中間宿主與其他圖片也能獨立出題。連結教材後，請核對答案是否符合照片。</p></div>
 </div>
 <div className="grid gap-4 min-w-0">
 <section className="card p-5 grid gap-4 sm:grid-cols-2">
 <h2 className="font-bold text-lg sm:col-span-2">出題設定</h2>
 <label className="text-sm font-bold min-w-0">分類 *<select name="category" required className={input} value={cat} onChange={e=>category(e.target.value)}><option value="">請選擇分類</option>{cats.map(c=><option key={c}>{c}</option>)}</select></label>
 <label className="text-sm font-bold min-w-0">中文名或主題 *<input required maxLength={180} name="zh" className={input} value={zh} onChange={e=>name(e.target.value)} placeholder="例如 釘螺"/></label>
 <label className="text-sm font-bold min-w-0">學名或英文名<input name="en" maxLength={180} className={input} value={en} onChange={e=>latin(e.target.value)}/></label>
 {field('aliases','其他可接受答案',item?.aliases?.join('、'),'用頓號分隔',false,500)}
 <div className="sm:col-span-2">{field('prompt','題目',item?.prompt||'請辨識圖中所示的生物或主題。','',true,300)}</div>
 <div className="sm:col-span-2">{field('note','解答補充',item?.note||'','例如 鑑別重點或蟲期',false,800)}</div>
 </section>
 <section className="card p-5 grid gap-4 sm:grid-cols-2">
 <h2 className="font-bold text-lg sm:col-span-2">圖片來源</h2>
 {field('provider','來源名稱',s?.provider,'機構、書名或自行拍攝',true)}
 {field('author','作者或提供者',s?.author)}
 {field('license','授權狀態',s?.license,'自行拍攝、CC BY 或待確認',true)}
 {field('locator','頁碼或圖號',s?.locator)}
 <div className="sm:col-span-2">{field('url','原始頁面',s?.url,'https://…',false,1200,'url')}</div>
 <div className="sm:col-span-2">{field('title','原始圖說',s?.title,'留白時使用中文名或主題',false,800)}</div>
 </section>
 {resultText&&<p role="status" className="text-sm font-bold">{resultText} {!busy&&<button type="button" onClick={()=>{window.location.replace('#/learn/gallery');window.location.reload()}} className="underline">重新載入圖庫</button>}</p>}
 {error&&<p role="alert"  className="text-rose-600 text-sm">{error}</p>}
 <button className="btn btn-primary w-full" disabled={busy||importing||!!(drive&&!downloaded)}><Save size={18}/>{busy?'儲存中…':item?'儲存變更':group.length>1?'將 '+group.length+' 張加入題庫':'加入題庫'}</button>
 </div>
 </form>
 </main>
}

/** Every question in the bank: the built-in ones and those added here. */
function BankList(){
 const [find,search]=useState(''),[cat,setCat]=useState(''),[added,setAdded]=useState(false)
 const [zoom,show]=useState('')
 const term=React.useDeferredValue(find.trim().toLowerCase())
 const rows=React.useMemo(()=>bank.map(q=>({q,mine:q.flags.includes('管理員新增'),
   text:[q.answer,q.accepted.join(' '),q.category,q.source.provider,q.source.author,q.note,q.id].join(' ').toLowerCase()})),[])
 const mine=React.useMemo(()=>rows.filter(r=>r.mine).length,[rows])
 const list=React.useMemo(()=>rows.filter(r=>(!added||r.mine)&&(!cat||r.q.category===cat)&&r.text.includes(term)),[rows,added,cat,term])
 const {count,more,end}=useGrowing<HTMLParagraphElement>(list.length,30,[term,cat,added].join('|'))
 return <main className="max-w-5xl mx-auto text-ink">
 <div className="flex flex-wrap items-end justify-between gap-3"><div>
 <h1 className="text-3xl font-bold font-display">題庫</h1>
 <p className="mt-2 text-sm text-slate-500 tnum">共 {bank.length.toLocaleString()} 題：內建 {(bank.length-mine).toLocaleString()} 題、管理員新增 {mine.toLocaleString()} 題。內建題只能查看，自己新增的可以編輯。</p></div>
 <Link className="btn btn-primary" to="/admin?new=1"><ImagePlus size={18}/>新增圖片</Link></div>
 <section className="card p-5 mt-5">
 <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
 <input type="search" aria-label="搜尋題庫" placeholder="搜尋答案、學名、來源或作者" className={input} value={find} onChange={e=>search(e.target.value)}/>
 <select aria-label="分類" className={input} value={cat} onChange={e=>setCat(e.target.value)}><option value="">全部分類</option>{cats.map(c=><option key={c}>{c}</option>)}</select></div>
 <div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" className="chip" aria-pressed={added} onClick={()=>setAdded(v=>!v)}>只看管理員新增 <span className="chip-count tnum">{mine}</span></button>
 <span role="status" className="text-sm text-slate-500 tnum">符合 {list.length.toLocaleString()} 題</span></div>
 <ul className="mt-2">{list.slice(0,count).map(r=><BankRow key={r.q.id} q={r.q} mine={r.mine} show={show}/>)}</ul>
 {!list.length&&<p className="py-8 text-center text-slate-500">沒有符合的題目。</p>}
 {more&&<p ref={end} className="pt-4 text-center text-sm text-slate-500 tnum">已顯示 {count.toLocaleString()} / {list.length.toLocaleString()} 題</p>}
 </section>
 <ImageModal isOpen={!!zoom} imageUrl={zoom} onClose={()=>show('')}/>
 </main>
}

const BankRow=React.memo(function BankRow({q,mine,show}:{key?:React.Key;q:Photo;mine:boolean;show:(src:string)=>void}){
 return <li className="flex items-center gap-3 py-3 border-b border-[var(--ui-line-2)]">
 <button type="button" onClick={()=>show(q.imageUrl)} className="shrink-0 cursor-zoom-in" aria-label={'放大 '+q.answer}><BankImage className="w-20 h-16 rounded-lg object-contain bg-[var(--ui-surface-3)]" src={'/thumb/'+q.id+'.webp'} alt=""/></button>
 <span className="flex-1 min-w-0 text-sm break-words"><b className="text-[15px]">{q.answer}</b><span className="block text-slate-500">{q.category} · {q.source.provider}</span></span>
 {mine?<Link className="btn btn-secondary shrink-0" to={'/admin?edit='+q.id}>編輯</Link>:<span className="shrink-0 text-xs text-slate-500">內建</span>}
 </li>
})
