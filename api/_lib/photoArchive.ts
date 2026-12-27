import fs from "fs";
import path from "path";

// The index maps an approved photo name to one byte range in a versioned archive.
type Location = [number,number,number]

/** Reads single photos out of the archive parts in `dir`; null when the archive does not hold that name. */
export function photoArchive(dir:string){
  let index:Record<string,Location> | undefined
  return (rel:string)=>{
    index ??= JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'))
    const entry=index![rel]
    if(!entry)return null
    const [part,start,size]=entry
    const f=fs.openSync(path.join(dir,'photos-'+String(part).padStart(3,'0')+'.bin'),'r')
    try{
      const data=Buffer.alloc(size)
      let n=0
      while(n<size){
        const read=fs.readSync(f,data,n,size-n,start+n)
        if(!read)throw Error('Incomplete photo')
        n+=read
      }
      return data
    }finally{fs.closeSync(f)}
  }
}
