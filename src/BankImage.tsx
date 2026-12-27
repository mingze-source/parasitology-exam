import React,{useState,useEffect} from 'react'
import {getImage,holdImage} from './learn/api'
import {lookup} from './catalog'
import {useNear} from './lib/onScreen'

const fileOf=(src:string)=>src.startsWith('/media/')?src.slice(7):src.startsWith('/thumb/')?src.slice(1):null
export function resolvePhoto(src:string){
  const file=fileOf(src)
  return file?getImage(file):Promise.reject(Error('已停用舊圖庫'))
}
/** Small copy (long side 480 px) of a question's photo, for lists. */
export function thumbOf(src:string){
  const q=lookup(src)
  return q?'/thumb/'+q.id+'.webp':src
}

/** Loads when it is scrolled near the screen; `eager` loads at once (exam slide, zoom window). */
export function BankImage({src,eager=false,...props}:React.ImgHTMLAttributes<HTMLImageElement> & {key?:React.Key;eager?:boolean}){
 const [current,set]=useState({src:'',url:''})
 const [box,near]=useNear<HTMLSpanElement>(eager)
 const done=!!src&&current.src===src
 useEffect(()=>{
   if(typeof src!=='string'||!near||done)return
   const file=fileOf(src)
   if(!file){set({src,url:''});return}
   let alive=true
   const {promise,release}=holdImage(file)
   promise.then(url=>{if(alive)set({src,url})},()=>{if(alive)set({src,url:''})})
   return ()=>{alive=false;release()}
 },[src,near,done])
 // The waiting box takes the picture's own classes, so the page does not jump when it arrives
 if(!done)return <span ref={box} role={eager?'status':undefined} className={(props.className||'')+' block text-xs text-slate-500'}>{eager?'圖片載入中…':<span className="sr-only">圖片載入中</span>}</span>
 if(!current.url&&!props.onError)return <span className="text-xs text-slate-500">圖片無法取得</span>
 return <img decoding="async" {...props} src={current.url||'data:image/png;base64,AA=='}/>
}
