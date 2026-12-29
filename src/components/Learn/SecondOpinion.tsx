import React, { useEffect, useRef, useState } from 'react';
import { Loader2, ScanSearch } from 'lucide-react';
import { askSecondOpinion, compareSecondOpinion, secondOpinionFrom, useAsync } from '../../learn/api';
import { knownPhoto, knownPhotos, type Known, type Reading } from '../../learn/identify';
import { toCompare, type IdentifyClass, type Opinion, type Settled } from '../../lib/identifyScore';

/** `ours`: what the site's model listed when the outside model was asked. `known`: the photos both sides' names were compared with. */
export interface Told extends Opinion { image: string; ours: string[]; seen: string; model: string; company: string; known: Known[] }

/**
 * Under an unsure result: a button that sends the circled part of the photo to an outside AI. The outside model first names it
 * by itself; if it disagrees with the site's model, it weighs the names of both against known photos. Nothing leaves the device before the button is pressed.
 */
export function AskOutside({ image, ours, reading, onTold }: { key?: React.Key; image: string; ours: string[]; reading: Reading; onTold: (t: Told) => void }) {
  const { data: companies } = useAsync(secondOpinionFrom, []);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'' | 'look' | 'compare'>('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  if (!companies?.length) return null;

  const ask = async () => {
    if (step) return;
    setError(''); setStep('look');
    try {
      const r = await askSecondOpinion(image), first = r.candidates.map(c => c.key), keys = r.parasite ? toCompare(ours, { parasite: r.parasite, first }) : [];
      const told: Told = { image, ours, parasite: r.parasite, first, compared: null, seen: r.seen, model: r.model, company: r.company, known: [] };
      if (keys.length && alive.current) {
        setStep('compare');
        const near = await knownPhotos(reading, keys);
        const c = await compareSecondOpinion(image, keys.map(key => ({ key, photos: near.get(key)!.map(k => k.id) })));
        Object.assign(told, { compared: { ranking: c.ranking, sure: c.sure }, seen: c.seen, known: keys.flatMap(k => near.get(k)!) });
      }
      if (alive.current) onTold(told);
    } catch (e: any) { if (alive.current) setError(e?.message || '外部 AI 這次沒有回答成功，請再試一次。'); }
    finally { if (alive.current) setStep(''); }
  };

  return (
    <div className="card mt-4 p-4" role="group" aria-label="再確認一次">
      <h3 className="text-[15px] font-bold text-ink">想要更確定的答案？</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-slate-500">請外部 AI 獨立看一次。如果它和網站模型想的不同，會再拿兩邊的候選和已知照片比對，最後給你一個答案。</p>
      <button onClick={ask} disabled={!!step} className="btn btn-primary h-11 mt-3">{step ? <><Loader2 size={16} className="animate-spin" />{step === 'look' ? '外部 AI 判讀中…' : '兩邊想的不同，正在和已知照片比對…'}</> : <><ScanSearch size={16} />傳出這一塊，再確認一次</>}</button>
      <p className="mt-2 text-[13px] leading-relaxed text-slate-500">按下後，只會把圈選的這一塊傳給 {companies.join('、')} 的 AI，整張照片和拍攝資訊不會傳出。請不要傳病人檢體或看得到個人資料的照片。通常 10 到 30 秒。</p>
      {error && <p role="alert" className="mt-2 text-[14px] leading-relaxed text-rose-500">{error}網站模型的結果不受影響。</p>}
    </div>
  );
}

const AGREED = {
  both: '網站模型和外部 AI 各自判斷，第一名相同。',
  checked: '兩邊一開始想的不同，和已知照片逐一比對後，這一種最符合。',
  open: '兩邊想的不同，比對後仍沒有一種夠明確。',
};

/** How the one answer came about, folded away under it. */
export function HowSettled({ told, settled, classes }: { told: Told; settled: Settled; classes: IdentifyClass[] }) {
  const zh = (key: string) => classes.find(c => c.key === key)?.zh ?? key;
  const photos = told.known.filter(k => k.key === settled.key);
  return (
    <div className="card mt-3 p-4">
      <p className="text-[14px] leading-relaxed text-ink">{!told.parasite ? '外部 AI 在這一塊看不出寄生蟲。' : AGREED[settled.level]}</p>
      {told.parasite && told.seen && (told.compared?.ranking ?? told.first)[0] === settled.key && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">外部 AI 說看到：{told.seen}請自己在照片上確認。</p>}
      <details className="mt-2">
        <summary className="cursor-pointer text-[14px] text-slate-500">怎麼判斷的</summary>
        <dl className="mt-2 flex flex-col gap-1 text-[14px] leading-relaxed text-slate-500">
          <div><dt className="inline font-bold">網站模型的候選：</dt><dd className="inline">{told.ours.map(zh).join('、') || '沒有'}</dd></div>
          <div><dt className="inline font-bold">{told.model} 的候選：</dt><dd className="inline">{told.parasite ? told.first.map(zh).join('、') : '看不出寄生蟲'}</dd></div>
          {told.compared && <div><dt className="inline font-bold">比對後的順序：</dt><dd className="inline">{told.compared.ranking.map(zh).join('、')}</dd></div>}
        </dl>
        {photos.length > 0 && <><p className="mt-3 text-[14px] font-bold text-ink">拿來比對的{zh(settled.key)}照片</p>
          <ul className="mt-2 grid grid-cols-3 gap-2">{photos.map(p => <li key={p.id} className="min-w-0"><img src={knownPhoto(p.id)} alt={`${zh(p.key)}已知照片`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
            <a href={p.page} target="_blank" rel="noreferrer" title={p.credit} className="mt-1 block truncate text-[11.5px] text-slate-500 underline underline-offset-2">{p.credit}</a></li>)}</ul></>}
      </details>
    </div>
  );
}
