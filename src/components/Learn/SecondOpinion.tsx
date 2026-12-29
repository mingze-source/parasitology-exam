import React, { useEffect, useRef, useState } from 'react';
import { Loader2, ScanSearch } from 'lucide-react';
import { askSecondOpinion, secondOpinionFrom, useAsync } from '../../learn/api';
import { type IdentifyClass, type Opinion, type Settled } from '../../lib/identifyScore';

/** `ours`: what the site's model listed when the outside model was asked. */
export interface Told extends Opinion { image: string; ours: string[]; seen: string; model: string; company: string }

/**
 * Under an unsure result: a button that sends the circled part of the photo to an outside AI. The outside model
 * names it by itself. Nothing leaves the device before the button is pressed.
 */
export function AskOutside({ image, ours, onTold }: { key?: React.Key; image: string; ours: string[]; onTold: (t: Told) => void }) {
  const { data: companies } = useAsync(secondOpinionFrom, []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  if (!companies?.length) return null;

  const ask = async () => {
    if (busy) return;
    setError(''); setBusy(true);
    try {
      const r = await askSecondOpinion(image);
      if (alive.current) onTold({ image, ours, parasite: r.parasite, first: r.candidates.map(c => c.key), seen: r.seen, model: r.model, company: r.company });
    } catch (e: any) { if (alive.current) setError(e?.message || '外部 AI 這次沒有回答成功，請再試一次。'); }
    finally { if (alive.current) setBusy(false); }
  };

  return (
    <div className="card mt-4 p-4" role="group" aria-label="再確認一次">
      <h3 className="text-[15px] font-bold text-ink">想要更確定的答案？</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-slate-500">請外部 AI 獨立看一次，再和網站模型的判斷合起來，給你一個答案。</p>
      <button onClick={ask} disabled={busy} className="btn btn-primary h-11 mt-3">{busy ? <><Loader2 size={16} className="animate-spin" />外部 AI 判讀中…</> : <><ScanSearch size={16} />傳出這一塊，再確認一次</>}</button>
      <p className="mt-2 text-[13px] leading-relaxed text-slate-500">按下後，只會把圈選的這一塊傳給 {companies.join('、')} 的 AI，整張照片和拍攝資訊不會傳出。用的是免費版，對方可能會用這張圖改進產品，也可能有人工查看，所以請不要傳病人檢體或看得到個人資料的照片。通常不到 20 秒。</p>
      {error && <p role="alert" className="mt-2 text-[14px] leading-relaxed text-rose-500">{error}網站模型的結果不受影響。</p>}
    </div>
  );
}

const AGREED = {
  both: '網站模型和外部 AI 各自判斷，第一名相同。',
  listed: '兩邊的第一名不同，但另一邊的候選裡也有這一種。',
  open: '兩邊想的不同，只有一邊想到這一種。',
};

/** How the one answer came about, folded away under it. */
export function HowSettled({ told, settled, classes }: { told: Told; settled: Settled; classes: IdentifyClass[] }) {
  const zh = (key: string) => classes.find(c => c.key === key)?.zh ?? key;
  return (
    <div className="card mt-3 p-4">
      <p className="text-[14px] leading-relaxed text-ink">{!told.parasite ? '外部 AI 在這一塊看不出寄生蟲。' : AGREED[settled.level]}</p>
      {told.parasite && told.seen && told.first[0] === settled.key && <p className="mt-1 text-[14px] leading-relaxed text-slate-500">外部 AI 說看到：{told.seen}請自己在照片上確認。</p>}
      <details className="mt-2">
        <summary className="cursor-pointer text-[14px] text-slate-500">怎麼判斷的</summary>
        <dl className="mt-2 flex flex-col gap-1 text-[14px] leading-relaxed text-slate-500">
          <div><dt className="inline font-bold">網站模型的候選：</dt><dd className="inline">{told.ours.map(zh).join('、') || '沒有'}</dd></div>
          <div><dt className="inline font-bold">{told.model} 的候選：</dt><dd className="inline">{told.parasite ? told.first.map(zh).join('、') : '看不出寄生蟲'}</dd></div>
        </dl>
      </details>
    </div>
  );
}
