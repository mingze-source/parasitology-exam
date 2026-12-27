import {thumbOf} from '../BankImage'
import { Credit } from './Gallery';
import { QuestionLinks } from './Learn/QuestionLinks';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Play, Search, Star } from 'lucide-react';
import { Question, CATEGORY_LABELS, ParasiteCategory } from '../types';
import { getAllQuestions } from '../lib/questionCache';
import { useGrowing } from '../lib/onScreen';
import { useBookmarks } from '../lib/bookmarks';
import { toDate } from '../lib/review';
import { ScientificText } from './ScientificText';
import { ScientificNote } from './ScientificNote';
import { MarkedPhoto } from './MarkedPhoto';
import { PhotoFeatures } from './PhotoFeatures';
import { useExplain } from '../lib/explain';
import { ImageModal } from './ImageModal';
import { BookmarkButton, NoteEditor } from './BookmarkControls';

export default function Bookmarks() {
  const { ready, map } = useBookmarks();
  const [bank, setBank] = useState<Map<string, Question> | null>(null);
  const [search, setSearch] = useState('');
  const [onlyNotes, setOnlyNotes] = useState(false);
  const [zoom, setZoom] = useState('');
  const navigate = useNavigate();
  const explainOf = useExplain();

  useEffect(() => {
    getAllQuestions().then(qs => setBank(new Map(qs.map((q: Question) => [q.id, q])))).catch(() => setBank(new Map()));
  }, []);

  const items = useMemo(() => {
    if (!bank) return [];
    return [...map.values()]
      .map(b => ({ b, q: bank.get(b.questionId) }))
      .filter((x): x is { b: typeof x.b; q: Question } => !!x.q)
      .sort((a, z) => (toDate(z.b.updatedAt)?.getTime() ?? 0) - (toDate(a.b.updatedAt)?.getTime() ?? 0));
  }, [map, bank]);

  const missing = bank ? [...map.keys()].filter(id => !bank.has(id)).length : 0;
  const term = search.trim().toLowerCase();
  const shown = items.filter(({ b, q }) =>
    (!onlyNotes || b.note) &&
    (!term || q.answer.toLowerCase().includes(term) || b.note.toLowerCase().includes(term)));

  const list = useGrowing(shown.length, 12, `${term}|${onlyNotes}`);

  const startExam = () => {
    const qs = [...shown.map(x => x.q)].sort(() => Math.random() - 0.5).slice(0, 50);
    navigate('/exam', { state: { examMode: 'cram', questions: qs } });
  };

  if (!ready || !bank) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Loader2 className="animate-spin text-brand-primary" size={40} />
        <p className="text-slate-500 font-medium">載入收藏中…</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-1 sm:px-2 pb-20 mt-4 md:mt-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-[40px] font-bold text-ink leading-tight">收藏與筆記</h1>
          <p className="mt-2 text-[15px] text-slate-500">
            作答中、對答頁或錯題本按 <Star size={14} className="inline -mt-0.5 text-amber-500" fill="currentColor" aria-label="星號" /> 收藏，也能替每一題寫自己的筆記。目前共 <b className="text-ink tnum">{items.length}</b> 題。
          </p>
        </div>
        <button type="button" onClick={startExam} disabled={shown.length === 0} className="btn btn-primary">
          <Play size={18} fill="currentColor" aria-hidden="true" />考這些題目{shown.length > 50 ? '（隨機 50 題）' : ''}
        </button>
      </header>

      {items.length > 0 && (
        <div className="card p-4 md:p-5 mb-6 flex flex-col sm:flex-row gap-3 sm:items-center">
          <label className="relative block flex-1">
            <span className="sr-only">搜尋蟲名或筆記</span>
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜尋蟲名或筆記內容"
              className="w-full h-12 pl-11 pr-4 rounded-xl border-[1.5px] border-[var(--ui-field)] bg-surface text-[15px] text-ink placeholder:text-slate-600 focus:outline-none focus:border-brand-primary"
            />
          </label>
          <button type="button" className="chip shrink-0" aria-pressed={onlyNotes} onClick={() => setOnlyNotes(v => !v)}>
            只看有筆記的 <span className="chip-count tnum">{items.filter(x => x.b.note).length}</span>
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="card p-10 text-center">
          <h2 className="font-display text-xl font-bold text-ink">{items.length === 0 ? '還沒有收藏的題目' : '沒有符合的題目'}</h2>
          <p className="mt-2 text-sm text-slate-500">
            {items.length === 0 ? '考試時遇到想再看一次的玻片，按右上的星號就會收進這裡。' : '換個關鍵字試試。'}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
          {shown.slice(0, list.count).map(({ b, q }) => (
            <li key={q.id} className="card overflow-hidden grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <button
                type="button"
                onClick={() => setZoom(q.imageUrl)}
                className="relative block w-full aspect-[4/3] sm:aspect-auto sm:min-h-[200px] bg-[var(--ui-surface-3)] border-b sm:border-b-0 sm:border-r border-[var(--ui-line-2)] cursor-zoom-in"
                aria-label="放大圖片"
              >
                <MarkedPhoto pad={8} marks={explainOf(q.imageUrl)?.marks || []} src={thumbOf(q.imageUrl)} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-contain p-2" />
              </button>
              <div className="p-4 md:p-5 flex flex-col gap-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] text-slate-500 truncate">{CATEGORY_LABELS[q.category as ParasiteCategory] || q.category}</span>
                  <BookmarkButton questionId={q.id} className="-mr-2" />
                </div>
                <p className="text-lg font-bold text-ink break-words"><ScientificText text={q.answer} /></p><Credit file={q.imageUrl}/>
                <QuestionLinks question={q} showSimilar />
                <ScientificNote note={q.note || ''} />
                <NoteEditor questionId={q.id} defaultOpen={!!b.note} />
              </div>
              <PhotoFeatures explain={explainOf(q.imageUrl)} className="m-4 mt-0 sm:col-span-2 sm:mt-4" />
            </li>
          ))}
        </ul>
      )}
      {list.more && <div ref={list.end} className="h-px" />}

      {missing > 0 && (
        <p className="mt-6 text-[13px] text-slate-500">另有 {missing} 題收藏的題目已從題庫移除，不再顯示。</p>
      )}

      <ImageModal isOpen={!!zoom} imageUrl={zoom} onClose={() => setZoom('')} />
    </div>
  );
}
