import { Credit } from './Gallery';
import { resolvePhoto } from '../BankImage';
import LabHero, { type HeroSlide } from './LabHero';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, AlertCircle, Flame, Loader2 } from 'lucide-react';
import { ScientificText } from './ScientificText';
import { auth, db } from '../lib/firebase';
import { currentUser } from '../lib/session';
import { getAllQuestions } from '../lib/questionCache';
import { collection, getDocs, limit, query, where } from '../lib/store';
import toast from 'react-hot-toast';
import { CATEGORY_LABELS, ParasiteCategory } from '../types';
import { isDue } from '../lib/review';
import { getMyExamResults } from '../lib/examResultsCache';
import { CalendarClock } from 'lucide-react';
import HomeLearnSection from './Learn/HomeLearnSection';

const getCategoryLabel = (cat: string) => {
  const trimmed = cat.trim();
  if (CATEGORY_LABELS[trimmed as ParasiteCategory]) {
    return CATEGORY_LABELS[trimmed as ParasiteCategory];
  }
  const foundVal = Object.values(CATEGORY_LABELS).find(
    v => v.toLowerCase() === trimmed.toLowerCase()
  );
  if (foundVal) return foundVal;
  return trimmed;
};

const getMotivationalMessage = (accuracy: number, progress: number) => {
  if (progress === 0) {
    return "還沒有紀錄。考完一場並儲存，這裡就會開始統計。";
  }
  if (progress < 5) {
    return "剛開始練習。多考幾場，統計會更準。";
  }
  if (accuracy < 60) {
    return "答錯的題目會進錯題本，也會出現在考前衝刺，先從那裡補起。";
  }
  if (accuracy < 85) {
    return "表現穩定。把正確率最低的那幾類多練幾次。";
  }
  return "掌握度很高。用標準模擬考維持手感就好。";
};

export default function Home() {
  const [questionCount, setQuestionCount] = useState(0);
  const [countLoaded, setCountLoaded] = useState(false);
  const [review, setReview] = useState<{ due: number; total: number } | null>(null);

  // Mistakes due for spaced review today
  useEffect(() => {
    const u = currentUser();
    if (!u) return;
    Promise.all([getDocs(query(collection(db, 'mistakes'), where('userId', '==', u.uid))), getAllQuestions()])
      .then(([snap, bank]) => {
        // Count only questions still in the bank, like the exam and the mistakes page do
        const ids = new Set(bank.map(q => q.id));
        const docs = snap.docs.map(d => d.data() as any).filter(d => d.question && ids.has(d.questionId));
        setReview({ due: docs.filter(d => isDue(d)).length, total: docs.length });
      })
      .catch(err => console.error('Load review count failed:', err));
  }, []);
  const [sampleQuestions, setSampleQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cramLoading, setCramLoading] = useState(false);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [statsData, setStatsData] = useState<{
    answeredUniqueCount: number;
    averageAccuracy: number;
    categoryMastery: Array<{
      category: string;
      totalCount: number;
      answeredCount: number;
      accuracy: number;
    }>;
  }>({
    answeredUniqueCount: 0,
    averageAccuracy: 0,
    categoryMastery: []
  });
  const navigate = useNavigate();

  const startCramMode = async () => {
    if (!currentUser()) {
      toast.error('請先登入以分析您的個人學習數據！');
      return;
    }
    
    setCramLoading(true);
    try {
      // 1. Fetch all previous exam results for current user
      const savedResults = await getMyExamResults();

      if (savedResults.length === 0) {
        toast.error('您目前尚無答錯紀錄，請先進行一般測驗！', { duration: 4000 });
        setCramLoading(false);
        return;
      }
      
      // 2. Aggregate question stats
      const stats: Record<string, { total: number; wrong: number }> = {};
      savedResults.forEach(data => {
        const graded = data.gradedResults || {};
        const examQuestions = data.questions || [];
        
        examQuestions.forEach((eq: any) => {
          const qId = eq.id;
          if (!qId) return;
          if (!stats[qId]) {
            stats[qId] = { total: 0, wrong: 0 };
          }
          stats[qId].total += 1;
          const isCorrect = graded[qId];
          if (isCorrect === false) {
            stats[qId].wrong += 1;
          }
        });
      });
      
      // 3. Filter and sort by error rate descending
      const questionErrorRates = Object.entries(stats)
        .map(([qId, s]) => ({
          id: qId,
          errorRate: s.wrong / s.total,
          wrongCount: s.wrong,
          totalCount: s.total
        }))
        .filter(item => item.wrongCount > 0)
        .sort((a, b) => {
          if (b.errorRate !== a.errorRate) {
            return b.errorRate - a.errorRate;
          }
          return b.wrongCount - a.wrongCount;
        });
        
      if (questionErrorRates.length === 0) {
        toast.error('您目前答對率極高，沒有任何錯題紀錄！恭喜您！', { duration: 4000 });
        setCramLoading(false);
        return;
      }
      
      // 4. Take the top 10 that are still in the bank (older records use retired question IDs)
      const allQuestions: any[] = await getAllQuestions();
      const bankIds = new Set(allQuestions.map(q => q.id));
      const top10Ids = questionErrorRates.filter(item => bankIds.has(item.id)).slice(0, 10).map(item => item.id);
      
      const cramQuestions: any[] = [];
      top10Ids.forEach(id => {
        const found = allQuestions.find(q => q.id === id);
        if (found) {
          cramQuestions.push(found);
        }
      });
      
      if (cramQuestions.length === 0) {
        toast.error('你的錯題都來自舊題庫，請先用新題庫考一場並儲存紀錄。');
        setCramLoading(false);
        return;
      }
      
      toast.success(`已為您篩選出答錯率最高的 ${cramQuestions.length} 題，即將開始考前衝刺測驗！`, { icon: '🔥' });
      
      navigate('/exam', { 
        state: { 
          examMode: 'cram', 
          questions: cramQuestions 
        } 
      });
      
    } catch (err) {
      console.error("Cram mode loading failed:", err);
      toast.error('讀取衝刺模式題目失敗，請稍後重試。');
    } finally {
      setCramLoading(false);
    }
  };

  useEffect(() => {
    const fetchStats = async () => {
      setDashboardLoading(true);
      try {
        const allQuestions: any[] = await getAllQuestions();
        const total = allQuestions.length;
        setQuestionCount(total);
        setCountLoaded(true);
        
        // The microscope draws a random photo from the whole bank
        setSampleQuestions(allQuestions);

        let answeredUniqueCount = 0;
        let averageAccuracy = 0;
        let categoryMastery: Array<{
          category: string;
          totalCount: number;
          answeredCount: number;
          accuracy: number;
        }> = [];

        if (currentUser()) {
          const savedResults = await getMyExamResults();
          
          const answeredSet = new Set<string>();
          let totalCorrect = 0;
          let totalGraded = 0;
          
          const catStats: Record<string, { totalGraded: number; correct: number; uniqueAnswered: Set<string> }> = {};
          
          // Initialize standard categories
          const standardLabels = Object.values(CATEGORY_LABELS);
          standardLabels.forEach(label => {
            catStats[label] = { totalGraded: 0, correct: 0, uniqueAnswered: new Set<string>() };
          });
          
          savedResults.forEach(data => {
            const graded = data.gradedResults || {};
            const examQuestions = data.questions || [];
            
            examQuestions.forEach((eq: any) => {
              const qId = eq.id;
              if (!qId) return;
              
              const exists = allQuestions.some(q => q.id === qId);
              if (!exists) return;
              
              answeredSet.add(qId);
              
              const isCorrect = graded[qId];
              if (isCorrect !== undefined) {
                totalGraded += 1;
                if (isCorrect === true) {
                  totalCorrect += 1;
                }
              }
              
              const qCat = eq.category || 'Other';
              const label = getCategoryLabel(qCat);
              
              if (!catStats[label]) {
                catStats[label] = { totalGraded: 0, correct: 0, uniqueAnswered: new Set<string>() };
              }
              
              catStats[label].uniqueAnswered.add(qId);
              if (isCorrect !== undefined) {
                catStats[label].totalGraded += 1;
                if (isCorrect === true) {
                  catStats[label].correct += 1;
                }
              }
            });
          });
          
          answeredUniqueCount = answeredSet.size;
          averageAccuracy = totalGraded > 0 ? Math.round((totalCorrect / totalGraded) * 100) : 0;
          
          categoryMastery = Object.entries(catStats).map(([label, s]) => {
            const totalInPool = allQuestions.filter(q => getCategoryLabel(q.category || 'Other') === label).length;
            return {
              category: label,
              totalCount: totalInPool,
              answeredCount: s.uniqueAnswered.size,
              accuracy: s.totalGraded > 0 ? Math.round((s.correct / s.totalGraded) * 100) : 0
            };
          }).filter(c => c.totalCount > 0);
        }

        setStatsData({
          answeredUniqueCount,
          averageAccuracy,
          categoryMastery
        });

      } catch (e) {
        console.error("Failed to load learning stats:", e);
        setStatsError(true);
      } finally {
        setLoading(false);
        setDashboardLoading(false);
      }
    };
    
    const unsubscribe = auth.onAuthStateChanged((user) => {
      fetchStats();
    });
    
    return () => unsubscribe();
  }, []);

  const slides = useMemo<HeroSlide[]>(() => sampleQuestions.map(q => ({
    id: q.id, alt: `題庫樣本：${q.answer}`,
    load: () => resolvePhoto(q.imageUrl),   // needs the sign-in token, so it can't be a plain URL
    caption: <><span className="block text-[17px] font-bold text-ink"><ScientificText text={q.answer} /></span><Credit file={q.imageUrl} short /></>,
  })), [sampleQuestions]);

  const features = [
    {
      title: "限時挑戰",
      desc: "比照正式跑考，每題限時 20 秒，自動切換下一題。"
    },
    {
      title: "能力分析",
      desc: "利用雷達圖分析你在原蟲、絛蟲、線蟲等不同分類的精通度。"
    },
    {
      title: "詳盡解答",
      desc: "考後提供所有正確答案與備註，方便自行批改與複習。"
    }
  ];

  return (
    <div className="relative">
      <LabHero slides={slides} linked>
        <h1 className="font-display font-bold text-ink leading-[1.08] text-[50px] sm:text-6xl lg:text-[76px]">
          寄生蟲學<br />實驗跑考
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed font-medium text-slate-400 max-w-[22em]">
          每題 20 秒，練習辨識寄生蟲、中間宿主、血球與混淆物。
        </p>
        <div className="mt-7 flex flex-wrap gap-3" data-tour="home-start">
          <button onClick={() => navigate('/exam')} disabled={questionCount === 0} className="btn btn-primary btn-lg">
            <Play size={20} fill="currentColor" aria-hidden="true" />開始測驗
          </button>
          <button onClick={startCramMode} disabled={questionCount === 0 || cramLoading} className="btn btn-secondary btn-lg">
            {cramLoading
              ? <Loader2 size={20} className="animate-spin" aria-hidden="true" />
              : <Flame size={20} className="text-orange-500" aria-hidden="true" />}
            考前衝刺
          </button>
        </div>
      </LabHero>

    <div className="relative max-w-7xl mx-auto px-2 md:px-6 pb-6 md:pb-10">
      <div className="pt-7 flex flex-wrap items-center gap-x-7 gap-y-3 text-[15px] text-slate-500">
        <span>題庫共 <b className="text-ink tnum">{countLoaded ? questionCount.toLocaleString() : '…'}</b> 題</span>
        <Link to="/learn/gallery" className="text-ink font-medium underline decoration-[var(--ui-field)] underline-offset-4 hover:decoration-ink">瀏覽跑考圖庫與來源</Link>
        <Link to="/stats" className="text-ink font-medium underline decoration-[var(--ui-field)] underline-offset-4 hover:decoration-ink">看我的作答紀錄</Link>
      </div>
      {statsError && (
        <p role="alert" className="mt-5 text-sm text-rose-500 font-medium flex items-center gap-2">
          <AlertCircle size={18} aria-hidden="true" /> 資料載入失敗，可能是網路不穩或今天的資料庫用量已滿。請稍後重新整理。
        </p>
      )}
      {countLoaded && questionCount === 0 && (
        <p className="mt-5 text-sm text-rose-500 font-medium flex items-center gap-2">
          <AlertCircle size={18} /> 題庫目前是空的，請到「管理後台」上傳題目。
        </p>
      )}
      {review && review.total > 0 && (
        <div className="mt-6 card p-4 flex flex-wrap items-center gap-x-4 gap-y-3 max-w-xl">
          <span className={`w-10 h-10 rounded-lg grid place-items-center shrink-0 ${review.due > 0 ? 'bg-[var(--ui-warn-tint)] text-amber-500 border border-[var(--ui-warn-line)]' : 'bg-[var(--ui-accent-tint)] text-emerald-500'}`}>
            <CalendarClock size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">
              {review.due > 0 ? <>今天該複習 <span className="tnum">{review.due}</span> 題錯題</> : '今天的錯題都複習完了'}
            </p>
            <p className="text-[13px] text-slate-500">
              {review.due > 0 ? '記憶模型 FSRS 依你的作答預測遺忘時間，排出今天最該複習的題目。' : <>錯題本還有 <span className="tnum">{review.total}</span> 題，之後到期會再提醒。</>}
            </p>
          </div>
          {review.due > 0 && (
            <button onClick={() => navigate('/exam', { state: { examMode: 'review' } })} className="btn btn-primary h-10">開始複習</button>
          )}
        </div>
      )}

      <HomeLearnSection />

      {/* 學習進度 */}
      <section aria-labelledby="progress-heading" className="relative z-[1] mt-16 md:mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
          <div>
            <h2 id="progress-heading" className="font-display text-2xl md:text-3xl font-bold text-ink">學習進度</h2>
            <p className="mt-1 text-sm text-slate-500">依你儲存過的作答紀錄計算。</p>
          </div>
          <Link to="/stats" className="btn btn-quiet">看完整歷程</Link>
        </div>

        <div className="card grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Summary */}
          <div className="lg:col-span-4 p-6 md:p-8 border-b lg:border-b-0 lg:border-r border-[var(--ui-line-2)] flex flex-col">
            <p className="text-sm text-slate-500">題庫已看過</p>
            <p className="mt-1 font-display font-bold text-ink leading-none tnum">
              <span className="text-[64px] md:text-[76px]">{Math.round((statsData.answeredUniqueCount / (questionCount || 1)) * 100)}</span>
              <span className="text-2xl ml-1 text-slate-500">%</span>
            </p>
            <div className="mt-4 h-2 rounded-full bg-[var(--ui-line-2)] overflow-hidden" aria-hidden="true">
              <div className="h-full bg-brand-primary rounded-full" style={{ width: `${Math.min(100, (statsData.answeredUniqueCount / (questionCount || 1)) * 100)}%` }} />
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[13px] text-slate-500">已看過</dt>
                <dd className="mt-0.5 text-lg font-bold text-ink tnum">{statsData.answeredUniqueCount}<span className="text-sm font-normal text-slate-500"> / {questionCount} 題</span></dd>
              </div>
              <div>
                <dt className="text-[13px] text-slate-500">平均正確率</dt>
                <dd className={`mt-0.5 text-lg font-bold tnum ${
                  statsData.answeredUniqueCount === 0 ? 'text-slate-500' :
                  statsData.averageAccuracy >= 80 ? 'text-emerald-500' :
                  statsData.averageAccuracy >= 60 ? 'text-amber-500' : 'text-rose-500'
                }`}>{statsData.answeredUniqueCount > 0 ? `${statsData.averageAccuracy}%` : '—'}</dd>
              </div>
            </dl>

            <p className="mt-6 lg:mt-auto pt-6 text-sm leading-relaxed text-slate-400">
              {getMotivationalMessage(statsData.averageAccuracy, statsData.answeredUniqueCount)}
            </p>
          </div>

          {/* Per category */}
          <div className="lg:col-span-8 p-6 md:p-8">
            <div className="flex items-center justify-between text-[13px] text-slate-500 pb-2 border-b border-[var(--ui-line-2)]">
              <span>類別</span>
              <span className="flex gap-6"><span>看過</span><span className="w-14 text-right">正確率</span></span>
            </div>
            <ul className="divide-y divide-[var(--ui-line-3)]">
              {statsData.categoryMastery.map((cat, idx) => {
                const explorePercent = cat.totalCount > 0 ? Math.round((cat.answeredCount / cat.totalCount) * 100) : 0;
                const accClass = cat.answeredCount === 0 ? 'text-slate-600' : cat.accuracy >= 80 ? 'text-emerald-500' : cat.accuracy >= 60 ? 'text-amber-500' : 'text-rose-500';
                return (
                  <li key={idx} className="py-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-[15px] font-medium text-ink min-w-0 truncate">{cat.category}</span>
                      <span className="flex items-baseline gap-6 shrink-0">
                        <span className="text-[13px] text-slate-500 tnum">{cat.answeredCount}/{cat.totalCount}</span>
                        <span className={`w-14 text-right text-[15px] font-bold tnum ${accClass}`}>{cat.answeredCount > 0 ? `${cat.accuracy}%` : '—'}</span>
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-[var(--ui-line-3)] overflow-hidden" aria-hidden="true">
                      <div className="h-full rounded-full bg-brand-primary/80" style={{ width: `${explorePercent}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-[13px] text-slate-500">長條是這一類看過的比例。想集中練答錯最多的題目，可以用「考前衝刺」。</p>
          </div>
        </div>
      </section>

      <ul className="relative z-[1] grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8 mt-16 md:mt-20 border-t border-[var(--ui-line)] pt-10">
        {features.map((f, i) => (
          <li key={i} className="flex gap-4">
            <span>
              <span className="block font-display text-lg font-bold text-ink">{f.title}</span>
              <span className="block mt-1 text-sm leading-relaxed text-slate-500">{f.desc}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
    </div>
  );
}
