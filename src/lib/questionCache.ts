import {bank,resetCatalog} from '../catalog'
import type {Question} from '../types'
export async function getAllQuestions(_options?:{force?:boolean}):Promise<Question[]> {return bank}
export function clearQuestionCache(){
  resetCatalog()
  try{localStorage.removeItem('questionBankCache.v1')}catch{}
}
