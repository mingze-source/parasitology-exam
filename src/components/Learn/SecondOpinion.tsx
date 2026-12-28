import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Loader2, MessagesSquare } from 'lucide-react';
import { askSecondOpinion, secondOpinionFrom, useAsync, type SecondOpinionReply } from '../../learn/api';
import { compareOpinions, percent, type Candidate, type IdentifyClass } from '../../lib/identifyScore';

/**
 * Under an unsure result: a button that sends the circled part of the photo to an outside AI, then both answers side by side.
 * Nothing leaves the device before the button is pressed. Mount it with a key that changes with the photo.
 * `noAnswer`: what the site's model said instead of a name, or '' when it named candidates.
 */
export function SecondOpinion({ image, ours, noAnswer, classes }: { key?: React.Key; image: string; ours: Candidate[]; noAnswer: string; classes: IdentifyClass[] }) {
  const { data: companies } = useAsync(secondOpinionFrom, []);
  const [reply, setReply] = useState<SecondOpinionReply | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  if (!companies?.length) return null;

  const ask = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { const r = await askSecondOpinion(image); if (alive.current) setReply(r); }
    catch (e: any) { if (alive.current) setError(e?.message || '外部 AI 這次沒有回答成功，請再試一次。'); }
    finally { if (alive.current) setBusy(false); }
  };

  if (!reply) return (
    <div className="card mt-4 p-4" role="group" aria-label="外部 AI 第二意見">
      <h3 className="text-[15px] font-bold text-ink">不夠確定？請外部 AI 再看一次</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-500">按下後，只會把圈選的這一塊傳給 {companies.join(' 或 ')} 的 AI，整張照片和拍攝資訊不會傳出。{companies.includes('Google') && 'Google 可能用它改進產品，也可能有人工查看，'}請不要傳病人檢體或看得到個人資料的照片。</p>
      <button onClick={ask} disabled={busy} className="btn btn-secondary h-11 mt-3">{busy ? <><Loader2 size={16} className="animate-spin" />外部 AI 判讀中，最久約 1 分鐘</> : <><MessagesSquare size={16} />傳出這一塊，請 AI 再看一次</>}</button>
      {error && <p role="alert" className="mt-2 text-[14px] leading-relaxed text-rose-500">{error}上面網站模型的結果不受影響。</p>}
    </div>
  );

  const theirs = reply.candidates.map(c => classes.find(k => k.key === c.key)).filter((c): c is IdentifyClass => !!c);
  const names = ours.filter(c => c.cls.kind === 'parasite').slice(0, 3);
  const { kind, shared } = compareOpinions(noAnswer ? [] : names.map(c => c.cls.key), reply.parasite ? theirs.map(c => c.key) : []);
  const both = classes.find(c => c.key === shared)?.zh;
  const a = names[0]?.cls, b = theirs[0];
  return (
    <div className="card mt-4 p-4" role="group" aria-label="外部 AI 第二意見">
      <h3 className="text-[17px] font-bold text-ink">{!reply.parasite ? (noAnswer ? '外部 AI 也看不出寄生蟲' : '外部 AI 看不出寄生蟲')
        : kind === 'same' ? `兩邊都認為最像${both}` : kind === 'overlap' ? `第一名不同，但兩邊都列了${both}`
        : kind === 'only-theirs' ? '網站模型沒有答案，外部 AI 認為可能是下面幾種' : '兩邊答案不同，先不要當成答案'}</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-slate-500">{!reply.parasite ? '請重新對焦、換倍率，或重新圈選。' : kind === 'same' ? '兩邊也可能一起看錯，請再對照特徵。' : '請對照形態特徵再決定，不要只看哪一邊排前面。'}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Side title="網站的模型">{noAnswer ? <p className="text-[14px] text-slate-500">{noAnswer}</p> : <ol className="flex flex-col gap-1">{names.map(c => <Row key={c.cls.key} cls={c.cls} note={percent(c.similarity)} strong={c.cls.key === shared} />)}</ol>}</Side>
        <Side title={`${reply.model}（${reply.company}）`}>{!reply.parasite ? <p className="text-[14px] text-slate-500">看不出寄生蟲或病媒</p> : <ol className="flex flex-col gap-1">{theirs.map(c => <Row key={c.key} cls={c} strong={c.key === shared} />)}</ol>}
          {reply.seen && <p className="mt-2 text-[13px] leading-relaxed text-slate-500">它說看到：{reply.seen}</p>}</Side>
      </div>
      {reply.parasite && a?.species && b?.species && a.species !== b.species && <Link to={`/learn/compare?tool=side&a=${a.species}&b=${b.species}`} className="btn btn-secondary h-11 mt-3"><ArrowLeftRight size={16} />並排比較{a.zh}和{b.zh}</Link>}
      <p className="mt-3 text-[13px] leading-relaxed text-slate-500">外部 AI 只依可能性排序，沒有相似度。它也會看錯，描述的特徵請自己在照片上確認。</p>
    </div>
  );
}

const Side = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="min-w-0 rounded-lg border border-[var(--ui-line)] p-3"><p className="mb-2 text-[13px] text-slate-500">{title}</p>{children}</div>
);
function Row({ cls, note, strong }: { key?: React.Key; cls: IdentifyClass; note?: string; strong: boolean }) {
  return (
    <li className="flex items-baseline justify-between gap-2 text-[15px]">
      {cls.species ? <Link to={`/learn/s/${cls.species}`} className={`text-ink underline underline-offset-4 decoration-[var(--ui-line)] ${strong ? 'font-bold' : ''}`}>{cls.zh}</Link> : <span className={`text-ink ${strong ? 'font-bold' : ''}`}>{cls.zh}</span>}
      {note && <span className="shrink-0 text-[13px] text-slate-500">{note}</span>}
    </li>
  );
}
