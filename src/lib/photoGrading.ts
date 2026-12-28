import {checkAnswer,stripStageWords} from './grading'
import {otherNames} from './aliases'
import type {Photo} from '../catalog'

export type Gradable=Pick<Photo,'zh'|'en'|'category'|'accepted'|'labels'|'flags'>
const norm=(v:string)=>v.normalize('NFKC').toLowerCase().trim().replace(/[\s.·、－-]/g,'')
const IRREGULAR:Record<string,string>={lice:'louse',larvae:'larva',flies:'fly',bodies:'body',mosquitoes:'mosquito'}
// Only everyday English nouns. Latin names must not lose their "s" ("hominis"), or a misspelt name would score.
const PLURAL=/\b(artifact|basophil|bug|cell|crystal|diatom|earthworm|egg|eosinophil|erythrocyte|film|flagellate|flea|grain|hair|hookworm|leukocyte|lymphocyte|maggot|metamyelocyte|midge|mite|monocyte|mosquito|myeloblast|myelocyte|neutrophil|nit|platelet|precipitate|promyelocyte|ring|shell|smear|spiral|spore|sprout|tick|worm|yeast|wbc|n?rbc|chigger|anisakid|heterophyid)s\b/g
/** "Platelets" and "platelet" are the same answer. */
const singular=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/\b(?:lice|larvae|bodies|mosquitoes)\b|flies\b/g,w=>IRREGULAR[w]).replace(PLURAL,'$1')
/** Score of a written answer for one photo: 2 = scientific name, 1 = Chinese name, 0 = wrong. */
export function gradeFor(input:string, q:Gradable){
  const v=norm(input)
  const full=(score:number)=>({score,scientificMatch:score===2,chineseMatch:score===1})
  if(!v)return full(0)
  const isSubject=q.category==='檢驗與圖譜'||(q.category==='綜合鑑別'&&!q.zh.endsWith('瘧原蟲'))
  const one=norm(singular(input))
  const exact=q.accepted.find(s=>norm(s)===v||norm(singular(s))===one||(/ spp\.?$/i.test(s)&&norm(s.replace(/ spp\.?$/i,''))===v))
  if(exact)return full(isSubject||!q.en||!/[一-龥]/.test(exact)?2:1)
  // Other names of the same species, with or without the stage ("溶組織阿米巴囊體")
  const bare=norm(stripStageWords(input))
  const alias=otherNames(q.zh).find(s=>norm(s)===v||norm(s)===bare)
  if(alias)return full(/[一-龥]/.test(alias)?1:2)
  if(q.flags?.some(f=>['來源待核','屬級辨識','依圖說細分','構造辨識','大類辨識','種級辨識','管理員新增'].includes(f)))return full(0)
  if(q.en&&/^[a-z]+ [a-z]+$/i.test(q.en)&&norm(q.en[0]+' '+q.en.split(' ')[1])===v)return full(2)
  if(isSubject||['混淆物質','血球與包涵體','中間宿主'].includes(q.category))return full(0)
  // Avoid matching only the first two words of two distinct subspecies.
  if(q.en.split(' ').length>2)return full(0)
  return full(Math.max(...q.labels.map(a=>checkAnswer(input,a).score)))
}
