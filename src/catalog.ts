import {fetchExtras,extra} from './addedPhotos'
import {getContent,markSecondArchive} from './learn/api'
import type { Question } from './types'
import {checkAnswer} from './lib/grading'
import {gradeFor} from './lib/photoGrading'
export type CreditData={provider:string;book?:string;locator?:string;author?:string;license?:string;terms?:string;title:string;url?:string;
  /** Photo id in the image-recognition training set, so the same photo never serves as both training and test data. */
  trainingId?:string}
export type Photo=Question & {zh:string;en:string;file:string;labels:string[];accepted:string[];source:CreditData;prompt:string;flags:string[];
  /** 2: the image is in content/photos, served by /api/learn-photos */
  archive?:2}
export let bank:Photo[]=[]
const files=new Map<string,Photo>()
export function resetCatalog(){
  files.clear()
  extra.clear()
  bank=[]
}
// Started by index.html before the program had loaded
declare global { interface Window { earlyBank?: Promise<Photo[]|null> } }
async function builtIn(){
  const early=window.earlyBank
  delete window.earlyBank
  return await early||getContent<Photo[]>('bank.json')
}
export async function prepareCatalog(active:()=>boolean){
  const [base,added]=await Promise.all([builtIn(),fetchExtras()])
  if(!active())return
  resetCatalog()
  markSecondArchive(base.filter(q=>q.archive===2).map(q=>q.id))
  const used=new Set(base.map(q=>q.id))
  for(const q of added)if(!used.has(q.id))extra.set(q.id,q)
  bank=[...extra.values(),...base]
  for(const q of bank)files.set(q.file,q)
}
export function lookup(file?:string|null){
  if(!file)return
  return files.get(file.slice(file.lastIndexOf('/')+1))
}
export function gradePhoto(input:string, question:Question){
  const q=lookup(question.imageUrl)
  return q?gradeFor(input,q):checkAnswer(input,question.answer)
}
