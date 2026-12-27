import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Loader2, Bot, Search, Info } from 'lucide-react';
import { askTutor, LearnError, type TutorPassage } from '../../learn/api';
import { Sci } from './RichText';

interface Turn { q: string; answer?: string; passages: TutorPassage[]; aiAvailable: boolean; aiNotAllowed?: boolean; aiError?: string; error?: string }

const EXAMPLES = ['痢疾阿米巴和大腸阿米巴的囊體怎麼分？', '哪些寄生蟲是吃生魚感染的？', '間日瘧為什麼會復發？要用什麼藥？', '鉤蟲和糞小桿線蟲的桿狀幼蟲差在哪？'];

const passageId = (turn: number, n: number) => `src-${turn}-${n}`;

/** Opens the list of passages under the answer and scrolls to one. (A #link would change the page: the address after # is the route.) */
function showPassage(turn: number, n: number) {
  const el = document.getElementById(passageId(turn, n));
  const list = el?.closest('details');
  if (list) list.open = true;
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** Answers in plain text with [n] markers that link to the passages below. */
function Answer({ text, passages, turn }: { text: string; passages: TutorPassage[]; turn: number }) {
  const lines = text.split('\n').filter(l => l.trim());
  return (
    <div className="flex flex-col gap-1.5 text-[15.5px] leading-relaxed text-ink">
      {lines.map((l, i) => {
        const bullet = /^\s*[-*•]\s+/.test(l);
        const clean = l.replace(/^\s*[-*•]\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1');
        const parts = clean.split(/(\[\d+\])/);
        return (
          <p key={i} className={bullet ? 'pl-4 relative before:content-["•"] before:absolute before:left-0 before:text-slate-500' : ''}>
            {parts.map((p, k) => {
              const m = p.match(/^\[(\d+)\]$/);
              if (m) {
                const n = Number(m[1]);
                return passages[n - 1] ? <button type="button" key={k} onClick={() => showPassage(turn, n)} aria-label={`看依據的筆記段落 ${n}`} className="mx-0.5 text-[12px] align-super font-bold text-brand-primary">[{n}]</button> : <span key={k}>{p}</span>;
              }
              return <Sci key={k} text={p} />;
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function Tutor() {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const ask = async (question: string, mode: 'answer' | 'search' = 'answer') => {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setQ('');
    try {
      const r = await askTutor(text, mode);
      setTurns(t => [{ q: text, ...r }, ...t]);
    } catch (e: any) {
      setTurns(t => [{ q: text, passages: [], aiAvailable: false, error: e instanceof LearnError ? e.message : '問答服務暫時無法使用，請稍後再試。' }, ...t]);
    } finally { setBusy(false); }
  };

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink flex items-center gap-2"><Bot size={30} />AI 助教</h1>
      <p className="mt-1 text-[14px] text-slate-500">只根據本站的筆記回答，每個重點都標出依據的段落，可以點回去核對。筆記沒寫的，它會說沒有提到。</p>
      <p className="mt-1 text-[13px] text-slate-500">問題會送到 AI 服務（例如 Google Gemini）產生回答，請不要輸入個人資料。AI 可能出錯，請核對依據的段落。</p>
      <form onSubmit={e => { e.preventDefault(); ask(q); }} className="mt-5 card p-3 flex flex-col gap-2">
        <textarea ref={inputRef} value={q} onChange={e => setQ(e.target.value)} maxLength={500} rows={2} placeholder="問一個寄生蟲學的問題…"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent as any).isComposing) { e.preventDefault(); ask(q); } }}
          className="w-full resize-none rounded-lg bg-transparent p-2 text-[15.5px] text-ink focus:outline-none" aria-label="你的問題" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">{EXAMPLES.map(x => <button type="button" key={x} onClick={() => ask(x)} className="text-[12px] h-7 px-2.5 rounded-full border border-[var(--ui-line)] text-slate-500 hover:text-ink">{x}</button>)}</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => ask(q, 'search')} disabled={!q.trim() || busy} className="btn btn-secondary h-10"><Search size={16} />只找筆記段落</button>
            <button disabled={!q.trim() || busy} className="btn btn-primary h-10">{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}問</button>
          </div>
        </div>
      </form>

      <div className="mt-6 flex flex-col gap-6">
        {turns.map((t, n) => (
          <article key={turns.length - n} className="card p-5">
            <p className="font-bold text-ink">{t.q}</p>
            {t.error && <p className="mt-2 text-rose-500 text-[14px] [overflow-wrap:anywhere]">{t.error}</p>}
            {!t.error && t.aiError && <p className="mt-2 text-[13px] text-amber-500 flex items-start gap-1.5"><Info size={15} className="mt-0.5 shrink-0" />{t.aiError}</p>}
            {t.answer && <div className="mt-3 [overflow-wrap:anywhere]"><Answer text={t.answer} passages={t.passages} turn={turns.length - n} /></div>}
            {!t.error && !t.answer && !t.aiAvailable && (
              <p className="mt-2 text-[13px] text-amber-500 flex items-start gap-1.5"><Info size={15} className="mt-0.5 shrink-0" />
                {t.aiNotAllowed ? 'AI 回答目前只開放給管理員允許的帳號；下面先列出最相關的筆記段落，一樣可以點回去讀。' : 'AI 回答尚未啟用（管理員需在 Vercel 設定語言模型），先列出最相關的筆記段落。'}
              </p>
            )}
            {t.passages.length > 0 && (
              <details className="mt-4" open={!t.answer}>
                <summary className="cursor-pointer text-[13px] font-bold text-slate-500">依據的筆記段落（{t.passages.length}）</summary>
                <ol className="mt-2 flex flex-col gap-2">
                  {t.passages.map(p => (
                    <li key={p.n} id={passageId(turns.length - n, p.n)} className="rounded-lg border border-[var(--ui-line-2)] bg-[var(--ui-surface-2)] p-3">
                      <p className="text-[13px] font-bold text-ink">[{p.n}] <Link to={p.kind === 'species' ? `/learn/s/${p.id}` : `/learn/t/${p.id}`} className="underline underline-offset-2"><Sci text={p.title} /></Link></p>
                      <p className="mt-1 text-[13px] leading-relaxed text-slate-400 line-clamp-4 whitespace-pre-line"><Sci text={p.text} /></p>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
