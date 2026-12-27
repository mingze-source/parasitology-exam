import {BankImage} from '../BankImage'
import {useLearn} from '../learn/context'
import React,{useState,useMemo,useDeferredValue} from 'react'
import { Link,useNavigate,useSearchParams } from 'react-router-dom'
import {Search,ArrowRight,ChevronLeft,ChevronRight,BookOpen,Shuffle,Tag} from 'lucide-react'
import {bank,lookup,type Photo} from '../catalog'
import {useGrowing} from '../lib/onScreen'
import {ImageModal} from './ImageModal'
import {BookmarkButton} from './BookmarkControls'

export function Credit({file,exam=false,short=false}:{file?:string|null;exam?:boolean;short?:boolean}){
  const q=lookup(file)
  if(!q)return null
  const s=q.source
  const link="underline underline-offset-2 text-brand-primary"
  const cover=exam&&q.source.title.startsWith('封面')
  return <span className="block text-[12px] leading-relaxed text-slate-500 break-words" data-source={q.id}>
    圖片來源：{s.provider}{s.book&&!cover&&<>《{s.book}》</>}{!exam&&s.locator&&' '+s.locator}
    {!short&&s.author&&<> · {exam&&s.author.length>55?<details><summary>查看完整署名</summary>{s.author}</details>:s.author}</>}
    {!short&&s.license&&<> · {s.terms&&!exam?<a className={link} target="_blank" rel="noreferrer" href={s.terms}>{s.license}</a>:s.license}</>}
    {!exam&&!short&&s.url&&<> · <a className={link} href={s.url} target="_blank" rel="noreferrer">原始頁面 ↗</a></>}
    {!exam&&!short&&<details className="mt-1"><summary className="cursor-pointer text-slate-400">原圖說明</summary>{s.title} · 本站縮圖依比例縮放，點圖可放大。</details>}
  </span>
}

const Card=React.memo(function Card({q,show,hidden,toggle,spots=0}:{key?:React.Key;spots?:number;hidden?:boolean;toggle?:(file:string)=>void;q:Photo;show:(q:Photo)=>void}){
 const {isAdmin}=useLearn()
 return <article className="skip-offscreen [--row:440px] card overflow-hidden min-w-0 flex flex-col" data-photo={q.id}>
    <button type="button" onClick={()=>show(q)} className="block relative w-full bg-[var(--ui-surface-3)] group" aria-label={'放大 '+q.zh}>
      <BankImage src={'/thumb/'+q.id+'.webp'} alt={q.zh} className="w-full aspect-[4/3] object-contain transition-opacity group-hover:opacity-85"/>
      {spots>0&&<span className="absolute right-2 top-2 h-6 px-1.5 rounded-md bg-[var(--ui-accent)] text-[#FFFFFF] text-[11px] font-bold inline-flex items-center gap-1" title="有特徵標註"><Tag size={11}/>特徵標註</span>}
    </button>
    <div className="p-4 flex-1">{toggle&&<button className="text-brand-primary underline" onClick={()=>toggle(q.file)}>{hidden?"取消隱藏":"隱藏照片"}</button>}
      <div className="flex justify-between gap-1 items-center"><span className="text-[12px] font-bold text-brand-primary">{q.category}</span><BookmarkButton questionId={q.id}/></div>
      <h3 className="text-lg font-bold text-ink">{q.labels.length===1?q.zh:q.labels.map(l=>l.split(' ')[0]).join('、')}</h3>
      <p lang="en" className="italic text-sm text-slate-400 break-words">{q.labels.length===1?q.en:q.labels.map(l=>l.split(' ').slice(1).join(' ')).join(' / ')}</p>
       {q.source.book&&<p className="text-sm text-slate-400 mt-1">{q.source.title.split('_')[0]}</p>}
      {q.flags.includes('來源待核')&&<span className='text-sm text-amber-600 font-bold'>來源待核 · 僅考大類或種名</span>}
      {q.note&&<p className="mt-1 text-xs leading-relaxed text-slate-400">{q.note}</p>}
      <div className="mt-3 border-t border-[var(--ui-line)] pt-3"><Credit file={q.file}/>{isAdmin&&q.flags.includes('管理員新增')&&<Link className="inline-block mt-3 underline text-brand-primary text-sm" to={'/admin?edit='+q.id}>編輯題目與來源</Link>}</div>
    </div>
 </article>
})

const columns='grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
const nothing=<p className="card p-6 text-center text-slate-400">找不到符合的圖片，請清除搜尋條件再試。</p>

/** The whole result as one list: more cards are added as the reader scrolls down. */
function PhotoFeed({photos}:{key?:React.Key;photos:Photo[]}){
 const [zoom,show]=useState<Photo|null>(null)
 const {count,more,end}=useGrowing(photos.length,12)
 return <div>
   <p className="text-sm py-3 text-slate-400 tnum">共 {photos.length.toLocaleString()} 張，往下滑會繼續載入</p>
   <div className={columns}>{photos.slice(0,count).map(q=><Card key={q.id} q={q} show={show}/>)}</div>
   {!photos.length&&nothing}
   {more?<p ref={end} className="py-8 text-center text-sm text-slate-400 tnum">已顯示 {count.toLocaleString()} / {photos.length.toLocaleString()} 張</p>
     :photos.length>12&&<p className="py-8 text-center text-sm text-slate-400">已經到底了</p>}
   <ImageModal isOpen={!!zoom} imageUrl={zoom?.imageUrl||''} onClose={()=>show(null)}/>
 </div>
}

/** Photos inside a species page, in pages so the sections below stay within reach.
 * onShow replaces the plain zoom window (the learning pages open their own viewer). */
export function PhotoGrid({photos,per=12,hidden,toggle,onShow,spots}:{key?:React.Key;onShow?:(q:Photo)=>void;spots?:(file:string)=>number;hidden?:Set<string>;toggle?:(file:string)=>void;photos:Photo[];per?:number}){
 const [page,move]=useState(0),[zoom,show]=useState<Photo|null>(null)
 const top=React.useRef<HTMLDivElement>(null)
 const last=Math.max(0,Math.ceil(photos.length/per)-1)
 const n=Math.min(page,last)
 const go=(v:number)=>{move(v);top.current?.scrollIntoView({block:'start'})}
 const pager=<div className="flex items-center justify-between gap-2 text-sm py-3">
   <span className="text-slate-400 tnum">{photos.length?n*per+1:0}–{Math.min((n+1)*per,photos.length)} / {photos.length.toLocaleString()} 張</span>
   <div className="flex items-center gap-2"><button aria-label="上一頁圖片" disabled={!n} className="btn btn-secondary p-2 disabled:opacity-30" onClick={()=>go(n-1)}><ChevronLeft size={16}/></button>
   <span className="text-ink tnum">{n+1} / {last+1}</span>
   <button aria-label="下一頁圖片" disabled={n===last} className="btn btn-secondary p-2 disabled:opacity-30" onClick={()=>go(n+1)}><ChevronRight size={16}/></button></div>
 </div>
 return <div className="scroll-mt-24" ref={top}>{pager}
   <div className={columns}>{photos.slice(n*per,n*per+per).map(q=><Card key={q.id} q={q} show={onShow||show} spots={spots?.(q.file)} hidden={hidden?.has(q.file)} toggle={toggle}/>)}</div>
   {!photos.length&&nothing}
   {last>0&&pager}<ImageModal isOpen={!!zoom} imageUrl={zoom?.imageUrl||''} onClose={()=>show(null)}/>
 </div>
}

export default function Gallery(){
 const [cat,setCat]=useState('全部'),[src,setSrc]=useState(''),[term,setTerm]=useState('')
 const {isAdmin}=useLearn()
 const nav=useNavigate()
 const [query,updateQuery]=useSearchParams()
 const focus=query.get('photo')
 const selected=focus&&bank.find(q=>q.id===focus)
 const clearFocus=()=>{if(focus)updateQuery({},{replace:true})}
 const [handwrite,setHandwrite]=useState(false)
 const options=['全部','原蟲','線蟲','吸蟲','絛蟲','中間宿主','節肢動物','血球與包涵體','混淆物質','檢驗與圖譜','綜合鑑別']
 const ordered=useMemo(()=>{
   const featured=['釘螺','間日瘧原蟲','日本血吸蟲','紅血球','花粉粒','蟯蟲','梨形鞭毛蟲','硬蜱','菱角','布氏薑片蟲','螃蟹（淡水蟹）','大腸阿米巴','中華肝吸蟲','血小板']
   const first=featured.map(z=>bank.find(q=>q.zh===z&&!q.flags.length)).filter((q):q is Photo=>!!q)
   return [...first,...bank.filter(q=>!first.includes(q))]
 },[])
 const text=useMemo(()=>new Map(ordered.map(q=>[q.id,
   [q.flags.join(' '),q.labels.join(' '),q.accepted.join(' '),q.source.provider,q.source.author,q.source.title,q.source.book,q.source.license,q.source.locator,q.note].join(' ').toLowerCase()])),[ordered])
 const counts=useMemo(()=>{
   const n:Record<string,number>={全部:bank.length}
   for(const q of bank)for(const k of [q.category,...q.flags])n[k]=(n[k]||0)+1
   return n
 },[])
 const providers=useMemo(()=>[...new Set(bank.map(q=>q.source.provider))],[])
 // The typed text shows at once; the list follows when the browser has time
 const wanted=useDeferredValue(term.trim().toLowerCase())
 const filtered=useMemo(()=>ordered.filter(q=>(!selected||q.id===focus)&&(cat==='全部'||cat===q.category)&&(!src||q.source.provider===src)&&
   text.get(q.id)!.includes(wanted)),[ordered,text,cat,src,wanted,selected,focus])
 function practice(){
   const rows=filtered.slice()
   for(let i=rows.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]]}
   nav('/exam',{state:{examMode:'gallery',handwrite,ids:rows.slice(0,20).map(q=>q.id)}})
 }
 return <div className="max-w-6xl">
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div><div className="flex gap-2 items-center mb-2 text-brand-primary text-sm font-bold"><BookOpen size={16}/>跑考題庫 · {bank.length.toLocaleString()} 張</div>
    <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">跑考圖庫</h1></div>
    <div className="flex flex-wrap items-center gap-2">{isAdmin&&<Link className="btn btn-secondary" to="/admin?new=1">上傳圖片</Link>}<select className="h-12 px-3 rounded-xl bg-surface border border-[var(--ui-field)] text-sm text-ink" aria-label="練習作答方式" value={handwrite?'handwriting':'typing'} onChange={e=>setHandwrite(e.target.value==='handwriting')}><option value="typing">打字作答</option><option value="handwriting">螢幕手寫</option></select><button type="button" onClick={practice} disabled={!filtered.length} className="btn btn-primary disabled:opacity-40"><Shuffle size={16}/>練習所選 {Math.min(filtered.length,20)} 題 <ArrowRight size={16}/></button></div>
  </div>
  <p className="text-[14px] text-slate-400 mt-3 mb-5">點圖可放大。選好範圍後可隨機抽考。手寫筆跡會送到 Google 辨識。<Link className="ml-2 underline" to="/learn/sources">來源與授權</Link></p>
  {selected&&<div className="card p-4 mb-4 text-sm flex gap-3 items-center flex-wrap"><b>跑考題庫已收錄這張圖，可直接練習。</b><button onClick={clearFocus} className="text-brand-primary underline">顯示全部圖片</button></div>}
  <div className="flex gap-2 flex-wrap mb-4">{options.map(c=><button key={c} aria-pressed={c===cat} className={'btn text-[13px] py-2 px-3 '+(c===cat?'btn-primary':'btn-secondary')} onClick={()=>{clearFocus();setCat(c)}}>{c} <span className="tnum text-xs opacity-75">{counts[c]||0}</span></button>)}</div>
  <div className="flex flex-wrap gap-2"><label className="flex flex-1 min-w-[190px] items-center rounded-xl px-3 gap-2 border border-[var(--ui-field)] bg-surface"><Search size={17} className="text-slate-500"/><input className="h-11 min-w-0 w-full text-sm bg-transparent text-ink" type="search" aria-label="搜尋圖片" placeholder="搜尋中文、學名、作者或圖譜" value={term} onChange={e=>{clearFocus();setTerm(e.target.value)}}/></label>
  <select aria-label="圖片來源" value={src} onChange={e=>{clearFocus();setSrc(e.target.value)}} className="border border-[var(--ui-field)] bg-surface rounded-xl px-3 h-11 text-sm text-ink"><option value="">所有來源</option>{providers.map(v=><option key={v}>{v}</option>)}</select></div>
  <div className="flex flex-wrap items-center gap-3 mt-3 text-sm text-slate-500">
   {['來源待核','管理員新增'].map(flag=>{const count=counts[flag]
     return count?<button key={flag} className="underline underline-offset-4 text-brand-primary" onClick={()=>{clearFocus();setCat('全部');setSrc('');setTerm(flag)}}>{flag} {count} 張</button>:null})}
   {(term||src||cat!=='全部')&&<button className="underline underline-offset-4" onClick={()=>{clearFocus();setCat('全部');setSrc('');setTerm('')}}>清除篩選</button>}
  </div>
  <PhotoFeed key={[cat,src,wanted,focus].join('|')} photos={filtered}/>
 </div>
}