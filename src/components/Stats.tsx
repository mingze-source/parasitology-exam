import {BankImage,thumbOf} from '../BankImage'
import React, { useState, useEffect, useMemo } from 'react';
import { currentUser } from '../lib/session';
import { getMyExamResults } from '../lib/examResultsCache';
import { ExamResult, ParasiteCategory, CATEGORY_LABELS } from '../types';
import { Clock, TrendingUp, Calendar, ArrowRight, Loader2, AlertCircle, X, Check, Microscope } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { ScientificText } from './ScientificText';
import { ImageModal } from './ImageModal';
import ConfusionPanel from './ConfusionPanel';
import { 
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, 
  ResponsiveContainer, Tooltip 
} from 'recharts';

export default function Stats() {
  const [results, setResults] = useState<ExamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedResult, setSelectedResult] = useState<ExamResult | null>(null);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const navigate = useNavigate();

  // Calculate radar data for the selected result
  const radarData = useMemo(() => {
    if (!selectedResult || !selectedResult.questions || !selectedResult.gradedResults) return [];
    
    const categories = Array.from(new Set(selectedResult.questions.map(q => q.category)));
    return categories.map(cat => {
      const catQuestions = selectedResult.questions!.filter(q => q.category === cat);
      const correctCount = catQuestions.filter(q => selectedResult.gradedResults![q.id]).length;
      const totalCount = catQuestions.length;
      const label = CATEGORY_LABELS[cat as ParasiteCategory] || cat;
      
      return {
        subject: label,
        A: (correctCount / totalCount) * 100,
        fullMark: 100
      };
    });
  }, [selectedResult]);

  useEffect(() => {
    const fetchResults = async () => {
      if (!currentUser()) {
        setLoading(false);
        return;
      }

      try {
        // Sorted in the browser, so no composite Firestore index is needed
        setResults((await getMyExamResults()) as ExamResult[]);
      } catch (error) {
        console.error('Loading exam results failed:', error);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchResults();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Loader2 className="animate-spin text-brand-primary" size={40} />
        <p className="text-slate-500 font-medium">載入中...</p>
      </div>
    );
  }

  if (!currentUser()) {
    return (
      <div className="max-w-md mx-auto text-center p-12 card rounded-2xl">
        <AlertCircle size={48} className="text-orange-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold mb-2">請先登入</h2>
        <p className="text-slate-500">你需要登入才能查看歷史成績與學習曲線。</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="max-w-md mx-auto mt-10 text-center p-10 card">
        <AlertCircle size={40} className="text-rose-500 mx-auto mb-4" aria-hidden="true" />
        <h2 className="font-display text-xl font-bold text-ink mb-2">作答歷程載入失敗</h2>
        <p className="text-slate-500 text-sm mb-6">可能是網路不穩，或今天的資料庫用量已滿。你的紀錄沒有不見，請稍後再試。</p>
        <button onClick={() => window.location.reload()} className="btn btn-primary">重新載入</button>
      </div>
    );
  }

  const toDate = (r: ExamResult): Date | null => (r.timestamp && typeof r.timestamp.toDate === 'function') ? r.timestamp.toDate() : null;
  const avgScore = results.length > 0 ? Math.round(results.reduce((acc, curr) => acc + curr.score, 0) / results.length) : 0;
  const bestScore = results.length > 0 ? Math.max(...results.map(r => r.score)) : 0;
  // Oldest -> newest for the trend line (results are newest first)
  const trend = [...results].slice(0, 20).reverse().map(r => r.score);
  const trendPoints = trend.map((v, i) => `${trend.length === 1 ? 50 : (i / (trend.length - 1)) * 100},${40 - (v / 100) * 36 - 2}`).join(' ');

  return (
    <div className="max-w-4xl mx-auto px-1 sm:px-2 pb-20 mt-4 md:mt-8">
      <header className="mb-6">
        <h1 className="font-display text-3xl md:text-[40px] font-bold text-ink leading-tight">作答歷程</h1>
        <p className="mt-2 text-[15px] text-slate-500">每一次儲存的測驗都在這裡。點一筆紀錄可以看每題對錯。</p>
      </header>

      {results.length === 0 ? (
        <div className="card p-10 text-center">
          <h2 className="font-display text-xl font-bold text-ink">還沒有測驗紀錄</h2>
          <p className="mt-2 text-sm text-slate-500">考完一場並按「儲存紀錄」，就會出現在這裡。</p>
          <button onClick={() => navigate('/exam')} className="btn btn-primary btn-lg mt-6">開始測驗</button>
        </div>
      ) : (
        <>
          <section aria-label="總覽" className="card p-5 md:p-6 mb-6 grid grid-cols-3 sm:grid-cols-[repeat(3,auto)_minmax(0,1fr)] gap-x-8 gap-y-4 items-end">
            <div>
              <p className="text-[13px] text-slate-500">測驗次數</p>
              <p className="font-display text-3xl font-bold text-ink tnum">{results.length}</p>
            </div>
            <div>
              <p className="text-[13px] text-slate-500">平均分數</p>
              <p className="font-display text-3xl font-bold text-ink tnum">{avgScore}</p>
            </div>
            <div>
              <p className="text-[13px] text-slate-500">最高分</p>
              <p className="font-display text-3xl font-bold text-emerald-500 tnum">{bestScore}</p>
            </div>
            {trend.length > 1 && (
              <figure className="col-span-3 sm:col-span-1 m-0 min-w-0">
                <figcaption className="text-[13px] text-slate-500 mb-1">最近 {trend.length} 次分數</figcaption>
                <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-12" role="img" aria-label={`最近分數：${trend.join('、')}`}>
                  <line x1="0" y1="38" x2="100" y2="38" stroke="var(--ui-line-2)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  <polyline points={trendPoints} fill="none" stroke="var(--ui-accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
              </figure>
            )}
          </section>

          <ConfusionPanel results={results} />

          <h2 className="font-display text-2xl font-bold text-ink mb-3">每次測驗</h2>
          <ol className="card divide-y divide-[var(--ui-line-3)] overflow-hidden">
            {results.map((res) => {
              const d = toDate(res);
              const total = res.questions?.length;
              const wrong = res.questions ? res.questions.length - Object.values(res.gradedResults || {}).filter(v => v).length : undefined;
              return (
                <li key={res.id}>
                  <button type="button" onClick={() => setSelectedResult(res)} className="w-full text-left px-4 md:px-6 py-4 flex items-center gap-4 md:gap-6 hover:bg-[var(--ui-surface-2)] focus-visible:outline-2 focus-visible:outline-brand-primary focus-visible:-outline-offset-2 transition-colors">
                    <span className="w-12 shrink-0 text-center">
                      <span className="block font-display text-2xl font-bold text-ink leading-none tnum">{d ? d.getDate() : '—'}</span>
                      <span className="block mt-1 text-[12px] text-slate-500">{d ? `${d.getMonth() + 1} 月` : ''}</span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-medium text-ink">{d ? d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }) : '時間不明'}</span>
                      <span className="block mt-0.5 text-[13px] text-slate-500 tnum">
                        {total !== undefined ? `${total} 題・錯 ${wrong} 題` : '舊版紀錄'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`font-display text-3xl font-bold tnum ${res.score >= 80 ? 'text-emerald-500' : res.score >= 60 ? 'text-ink' : 'text-rose-500'}`}>{res.score}</span>
                      <span className="text-[13px] text-slate-500"> 分</span>
                    </span>
                    <ArrowRight size={18} className="shrink-0 text-slate-600" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <AnimatePresence>
        {selectedResult && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-[rgba(28,31,30,0.45)]" onClick={() => setSelectedResult(null)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="result-detail-title"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[92vh] bg-surface rounded-t-2xl sm:rounded-2xl border border-[var(--ui-line)] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-5 md:px-6 py-4 border-b border-[var(--ui-line-2)] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 id="result-detail-title" className="font-display text-xl md:text-2xl font-bold text-ink">測驗詳情</h2>
                  <p className="text-[13px] text-slate-500 truncate">{toDate(selectedResult)?.toLocaleString('zh-TW', { hour12: false }) || ''}</p>
                </div>
                <button type="button" onClick={() => setSelectedResult(null)} className="btn btn-quiet w-10 px-0" aria-label="關閉">
                  <X size={20} aria-hidden="true" />
                </button>
              </div>

              <div className="flex-grow overflow-y-auto p-5 md:p-6">
                {selectedResult.questions ? (
                  <>
                    <div className="grid md:grid-cols-[220px_minmax(0,1fr)] gap-6 items-center mb-6">
                      <div>
                        <p className="text-sm text-slate-500">得分</p>
                        <p className="font-display font-bold text-ink leading-none tnum"><span className="text-6xl">{selectedResult.score}</span><span className="text-lg text-slate-500 ml-1">/ 100</span></p>
                        <p className="mt-3 text-sm text-slate-500 tnum">
                          共 {selectedResult.questions.length} 題，錯 <b className="text-rose-500">{selectedResult.questions.length - Object.values(selectedResult.gradedResults || {}).filter(v => v).length}</b> 題
                        </p>
                      </div>
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart cx="50%" cy="50%" outerRadius="64%" data={radarData}>
                            <PolarGrid stroke="var(--ui-grid)" />
                            <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--ui-muted)', fontSize: 12, fontWeight: 600 }} tickFormatter={(v: any) => String(v).replace(/\s*[（(][^)）]*[)）]\s*/g, '')} />
                            <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                            <Radar name="得分率" dataKey="A" stroke="var(--ui-accent)" strokeWidth={2} fill="var(--ui-accent)" fillOpacity={0.18} />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <h3 className="font-display text-lg font-bold text-ink mb-3">每題對錯</h3>
                    <ol className="grid sm:grid-cols-2 gap-3">
                      {selectedResult.questions.map((q, idx) => {
                        const ok = selectedResult.gradedResults ? selectedResult.gradedResults[q.id] : undefined;
                        return (
                          <li key={q.id} className={`rounded-xl border p-3 flex gap-3 items-center ${ok === false ? 'bg-[var(--ui-danger-tint)] border-[var(--ui-danger-line)]' : 'bg-surface border-[var(--ui-line-2)]'}`}>
                            <button type="button" onClick={() => { setSelectedImageUrl(q.imageUrl); setIsModalOpen(true); }} className="w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-[var(--ui-surface-3)] border border-[var(--ui-line-2)]" aria-label={`放大第 ${idx + 1} 題圖片`}>
                              <BankImage src={thumbOf(q.imageUrl)} alt="" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className="text-[12px] text-slate-500 tnum">{String(idx + 1).padStart(2, '0')}</p>
                              <p className="text-[15px] font-bold text-ink truncate"><ScientificText text={q.answer} /></p>
                            </div>
                            {ok !== undefined && (
                              <span className={`shrink-0 w-7 h-7 rounded-full grid place-items-center ${ok ? 'bg-brand-primary text-on-accent' : 'bg-rose-500 text-on-accent'}`} aria-label={ok ? '答對' : '答錯'}>
                                {ok ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </>
                ) : (
                  <p className="text-center py-16 text-sm text-slate-500">這筆是舊版紀錄，沒有存每一題的資料。</p>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ImageModal isOpen={isModalOpen} imageUrl={selectedImageUrl} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}
