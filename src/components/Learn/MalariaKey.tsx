import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, ChevronRight, GitBranch } from 'lucide-react';

// Decision steps follow the comparison table in the notes (紅血球大小、點彩、環狀體、活動體、分裂體、配子體).
interface Step { id: string; q: string; options: { label: string; detail?: string; next?: string; result?: string }[] }

const STEPS: Record<string, Step> = {
  start: {
    id: 'start', q: '血片裡有沒有新月形（香蕉形）配子體？',
    options: [
      { label: '有', detail: '新月形配子體只見於惡性瘧', result: 'p-falciparum' },
      { label: '沒有／看不到配子體', next: 'size' },
    ],
  },
  size: {
    id: 'size', q: '被寄生的紅血球，和旁邊正常的紅血球比，大小怎樣？',
    options: [
      { label: '明顯脹大（1.5–2 倍）', next: 'shape' },
      { label: '略脹大，而且是卵圓形', next: 'shape' },
      { label: '不脹大，或比較小', next: 'small' },
    ],
  },
  shape: {
    id: 'shape', q: '紅血球的形狀和活動體看起來怎樣？',
    options: [
      { label: '紅血球卵圓、邊緣鋸齒狀；許氏點早出現且明顯；活動體緻密', result: 'p-ovale' },
      { label: '紅血球圓；許氏點細而多；活動體阿米巴狀', result: 'p-vivax' },
    ],
  },
  small: {
    id: 'small', q: '看到哪些時期、什麼樣子？',
    options: [
      { label: '幾乎只有纖細環狀體：雙核點、貼邊、一個紅血球多個環', detail: '惡性瘧周邊血通常只見環狀體與配子體', result: 'p-falciparum' },
      { label: '帶狀或籃狀活動體；分裂體 6–12 個排成菊花狀', detail: '諾氏瘧晚期也像三日瘧，要靠 PCR 確認', result: 'p-malariae' },
    ],
  },
};
const NAMES: Record<string, string> = { 'p-falciparum': '惡性瘧原蟲', 'p-vivax': '間日瘧原蟲', 'p-ovale': '卵圓瘧原蟲', 'p-malariae': '三日瘧原蟲' };

/** 血片鑑別流程：一步一步問，最後指向那一種的頁面。 */
export function MalariaKey() {
  const [path, setPath] = useState<{ step: string; choice: number }[]>([]);
  const [cur, setCur] = useState('start');
  const [result, setResult] = useState<{ id: string; detail?: string } | null>(null);
  const step = STEPS[cur];
  const choose = (k: number) => {
    const o = step.options[k];
    setPath(p => [...p, { step: cur, choice: k }]);
    if (o.result) setResult({ id: o.result, detail: o.detail });
    else setCur(o.next!);
  };
  const reset = () => { setPath([]); setCur('start'); setResult(null); };
  return (
    <section className="card p-5 md:p-6" aria-labelledby="key-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="key-h" className="font-display text-xl font-bold text-ink flex items-center gap-2"><GitBranch size={20} />血片鑑別流程：是哪一種瘧原蟲？</h2>
        {path.length > 0 && <button onClick={reset} className="btn btn-quiet h-9 px-2.5 text-[13px]"><RotateCcw size={15} />重來</button>}
      </div>
      {path.length > 0 && (
        <ol className="mt-3 flex flex-col gap-1 text-[13px] text-slate-500">
          {path.map((p, n) => <li key={n}><span className="tnum">{n + 1}.</span> {STEPS[p.step].q} → <b className="text-ink">{STEPS[p.step].options[p.choice].label}</b></li>)}
        </ol>
      )}
      <div className="mt-4" aria-live="polite">
        {result ? (
          <div className="rounded-xl border border-[var(--ui-accent)] bg-[var(--ui-accent-tint)] p-4">
            <p className="text-[13px] text-slate-500">最可能是</p>
            <p className="font-display text-2xl font-bold text-ink">{NAMES[result.id]}</p>
            {result.detail && <p className="mt-1 text-[14px] text-slate-400">{result.detail}</p>}
            <Link to={`/learn/s/${result.id}?sec=sec-morph`} className="mt-3 btn btn-primary h-10 inline-flex">看{NAMES[result.id]}的形態<ChevronRight size={16} /></Link>
          </div>
        ) : (
          <>
            <p className="font-bold text-ink text-[16px]">{step.q}</p>
            <div className="mt-3 grid gap-2">
              {step.options.map((o, k) => (
                <button key={k} onClick={() => choose(k)} className="rounded-xl border-[1.5px] border-[var(--ui-line)] hover:border-[var(--ui-strong)] px-4 py-3 text-left text-[15px] text-ink">{o.label}</button>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="mt-3 text-[12px] text-slate-600">依據：自編筆記的瘧原蟲比較表。實際判讀要看多個視野、多個時期。</p>
    </section>
  );
}
