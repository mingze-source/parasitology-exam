import {thumbOf} from '../BankImage'
import { Credit } from './Gallery';
import { QuestionLinks } from './Learn/QuestionLinks';
import React, { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { currentUser } from '../lib/session';
import { collection, query, where, getDocs, deleteDoc, doc } from '../lib/store';
import { Question, CATEGORY_LABELS, ParasiteCategory } from '../types';
import { Microscope, Trash2, Loader2, AlertCircle, Search, Filter, FileDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ScientificText } from './ScientificText';
import { ScientificNote } from './ScientificNote';
import { MarkedPhoto } from './MarkedPhoto';
import { PhotoFeatures } from './PhotoFeatures';
import { useExplain, explainText } from '../lib/explain';
import { ImageModal } from './ImageModal';
import toast from 'react-hot-toast';
import { exportQuestionsPdf, watermarkFor } from '../lib/mistakesPdf';
import { useGrowing } from '../lib/onScreen';
import { getAllQuestions } from '../lib/questionCache';
import { BookmarkButton, NoteEditor } from './BookmarkControls';
import { isDue, describeDue, recallNow, graduationProgress, toDate, GRADUATE_DAYS, type ReviewState } from '../lib/review';

interface MistakeRecord extends ReviewState {
  id: string;
  questionId: string;
  question: Question;
  lastAttemptedAt: any;
}

export default function MistakesReview() {
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const explainOf = useExplain();
  const [loadError, setLoadError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [onlyDue, setOnlyDue] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchMistakes();
  }, []);

  const fetchMistakes = async () => {
    if (!currentUser()) {
      setLoading(false);
      return;
    }

    try {
      // Sorted in the browser, so no composite Firestore index is needed
      const q = query(
        collection(db, 'mistakes'),
        where('userId', '==', currentUser().uid)
      );
      const snapshot = await getDocs(q);
      const when = (m: MistakeRecord) => toDate(m.lastAttemptedAt)?.getTime() ?? 0;
      const data = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as MistakeRecord))
        .filter(m => m.question)
        .sort((a, b) => when(b) - when(a));
      // Show the current version of each question (answer / note may have been edited since)
      try {
        const bank = new Map((await getAllQuestions()).map((q: Question) => [q.id, q]));
        data.forEach(m => { const fresh = bank.get(m.questionId); if (fresh) m.question = fresh; });
      } catch { /* fall back to the stored copy */ }
      const current=new Set((await getAllQuestions()).map(q=>q.id));setMistakes(data.filter(m=>current.has(m.questionId)));
    } catch (error) {
      console.error('Loading mistakes failed:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const removeMistake = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'mistakes', id));
      setMistakes(prev => prev.filter(m => m.id !== id));
      toast.success('已移出錯題本');
    } catch (error) {
      toast.error('移出失敗');
    }
  };

  const categories = ['All', ...Array.from(new Set(mistakes.map(m => m.question.category)))];

  const filteredMistakes = mistakes.filter(m => {
    const matchesSearch = m.question.answer.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = (filterCategory === 'All' || m.question.category === filterCategory) && (!onlyDue || isDue(m));
    return matchesSearch && matchesCategory;
  });

  const list = useGrowing(filteredMistakes.length, 12, `${searchTerm}|${filterCategory}|${onlyDue}`);

  const exportPdf = () => {
    if (filteredMistakes.length === 0) {
      toast.error('目前沒有可匯出的錯題');
      return;
    }
    const catLabel = filterCategory === 'All' ? '全部分類' : (CATEGORY_LABELS[filterCategory as ParasiteCategory] || filterCategory);
    const toDateText = (t: any) => (t && typeof t.toDate === 'function') ? t.toDate().toLocaleString('zh-TW', { hour12: false }) : '';
    const ok = exportQuestionsPdf({
      title: '寄生蟲學跑考・我的錯題本',
      subtitle: `匯出時間 ${new Date().toLocaleString('zh-TW', { hour12: false })}　${catLabel}${searchTerm ? `　搜尋「${searchTerm}」` : ''}　共 ${filteredMistakes.length} 題`,
      watermark: watermarkFor(currentUser()),
      items: filteredMistakes.map(m => ({
        imageUrl: m.question.imageUrl,
        answer: m.question.answer,
        category: CATEGORY_LABELS[m.question.category as ParasiteCategory] || m.question.category,
        note: [m.question.note, explainText(explainOf(m.question.imageUrl))].filter(Boolean).join('\n'),
        dateText: toDateText(m.lastAttemptedAt),
      })),
    });
    if (!ok) toast.error('瀏覽器擋住了新視窗，請允許彈出視窗後再試一次。');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Loader2 className="animate-spin text-brand-primary" size={40} />
        <p className="text-slate-500 font-medium">盤點錯題中...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="max-w-md mx-auto mt-10 text-center p-10 card">
        <AlertCircle size={40} className="text-rose-500 mx-auto mb-4" aria-hidden="true" />
        <h2 className="font-display text-xl font-bold text-ink mb-2">錯題本載入失敗</h2>
        <p className="text-slate-500 text-sm mb-6">可能是網路不穩，或今天的資料庫用量已滿。你的錯題沒有不見，請稍後再試。</p>
        <button onClick={() => window.location.reload()} className="btn btn-primary">重新載入</button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-1 sm:px-2 pb-20 mt-4 md:mt-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-[40px] font-bold text-ink leading-tight">錯題本</h1>
          <p className="mt-2 text-[15px] text-slate-500">
            答錯的題目會收進這裡，目前共 <b className="text-ink tnum">{mistakes.length}</b> 題。複習時間由記憶模型 FSRS 依你的作答紀錄排定，記牢後（預估 {GRADUATE_DAYS} 天後仍記得）會自動移出。
          </p>
        </div>
        <button type="button" onClick={exportPdf} disabled={filteredMistakes.length === 0} className="btn btn-secondary">
          <FileDown size={18} aria-hidden="true" />匯出 PDF
        </button>
      </header>

      <div className="card p-4 md:p-5 mb-6 flex flex-col gap-4">
        <label className="relative block">
          <span className="sr-only">搜尋蟲名</span>
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="搜尋蟲名（中文或學名）"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-12 pl-11 pr-4 rounded-xl border-[1.5px] border-[var(--ui-field)] bg-surface text-[15px] text-ink placeholder:text-slate-600 focus:outline-none focus:border-brand-primary"
          />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="依類別篩選">
          <button type="button" className="chip" aria-pressed={onlyDue} onClick={() => setOnlyDue(v => !v)}>
            今天到期 <span className="chip-count tnum">{mistakes.filter(m => isDue(m)).length}</span>
          </button>
          <span aria-hidden="true" className="w-px self-stretch bg-[var(--ui-line)] mx-1" />
          {categories.map(cat => (
            <button key={cat} type="button" className="chip" aria-pressed={filterCategory === cat} onClick={() => setFilterCategory(cat)}>
              {cat === 'All' ? '全部' : (CATEGORY_LABELS[cat as ParasiteCategory] || cat)}
              <span className="chip-count tnum">{cat === 'All' ? mistakes.length : mistakes.filter(m => m.question.category === cat).length}</span>
            </button>
          ))}
        </div>
      </div>

      {filteredMistakes.length === 0 ? (
        <div className="card p-10 text-center">
          <h2 className="font-display text-xl font-bold text-ink">{mistakes.length === 0 ? '錯題本是空的' : '沒有符合的錯題'}</h2>
          <p className="mt-2 text-sm text-slate-500">
            {mistakes.length === 0 ? '考完一場並按「儲存紀錄」，答錯的題目就會出現在這裡。' : '換個關鍵字，或選「全部」類別。'}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          <AnimatePresence mode="popLayout">
            {filteredMistakes.slice(0, list.count).map((m) => (
              <motion.li
                layout={list.count <= 48} // measuring every card gets slow in a long list
                key={m.id}
                initial={false}
                exit={{ opacity: 0, scale: 0.96 }}
                className="card flex flex-col overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => { setSelectedImageUrl(m.question.imageUrl); setIsModalOpen(true); }}
                  className="relative block w-full aspect-[4/3] bg-[var(--ui-surface-3)] border-b border-[var(--ui-line-2)] cursor-zoom-in focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:-outline-offset-2"
                  aria-label="放大圖片"
                >
                  <MarkedPhoto pad={8} marks={explainOf(m.question.imageUrl)?.marks || []} src={thumbOf(m.question.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-contain p-2" referrerPolicy="no-referrer" />
                </button>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[13px] text-slate-500">{CATEGORY_LABELS[m.question.category as ParasiteCategory] || m.question.category}</span>
                    <span className="flex items-center -mr-2 shrink-0">
                    <BookmarkButton questionId={m.questionId || m.question.id} />
                    <button type="button" onClick={() => removeMistake(m.id)} className="btn btn-quiet h-8 px-2 text-[13px]" aria-label="從錯題本移出這一題">
                      <Trash2 size={14} aria-hidden="true" />移出
                    </button>
                    </span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-ink break-words"><ScientificText text={m.question.answer} /></p><Credit file={m.question.imageUrl}/>
                  <QuestionLinks question={{ id: m.questionId || m.question.id, answer: m.question.answer, imageUrl: m.question.imageUrl }} showSimilar />
                  <PhotoFeatures explain={explainOf(m.question.imageUrl)} className="mt-3" />
                  <ScientificNote note={m.question.note || ''} className="mt-3" />
                  <div className="mt-2"><NoteEditor questionId={m.questionId || m.question.id} /></div>
                  <div className="mt-auto pt-4 flex flex-col gap-2 text-[12px] text-slate-500 tnum">
                    <div className="flex items-center justify-between gap-3">
                      <span>最近答錯：{m.lastAttemptedAt?.toDate ? m.lastAttemptedAt.toDate().toLocaleDateString('zh-TW') : '—'}</span>
                      <span className={isDue(m) ? 'font-bold text-amber-500' : ''}>{describeDue(m)}</span>
                    </div>
                    {(() => {
                      const r = recallNow(m);
                      const p = graduationProgress(m);
                      return (
                        <div title={`記牢程度：穩定度 ${m.fsrsS ? m.fsrsS.toFixed(1) : 0} 天，達 ${GRADUATE_DAYS} 天移出`}>
                          <div className="flex items-center justify-between">
                            <span>{r === null ? '尚未建立記憶紀錄' : `現在記得的機率約 ${Math.round(r * 100)}%`}</span>
                            <span>記牢 {Math.round(p * 100)}%</span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-[var(--ui-line-2)] overflow-hidden" role="progressbar" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="記牢程度">
                            <div className="h-full bg-brand-primary rounded-full" style={{ width: `${Math.round(p * 100)}%` }} />
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {list.more && <div ref={list.end} className="h-px" />}

      <ImageModal isOpen={isModalOpen} imageUrl={selectedImageUrl} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}
