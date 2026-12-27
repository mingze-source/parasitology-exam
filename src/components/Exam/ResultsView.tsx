import {thumbOf} from '../../BankImage'
import { Credit } from '../Gallery';
import {gradePhoto} from '../../catalog';
import React, { useState, useMemo, useEffect } from 'react';
import { Question, ParasiteCategory, CATEGORY_LABELS } from '../../types';
import { 
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, 
  ResponsiveContainer, Tooltip 
} from 'recharts';
import { Check, X, RotateCcw, Award, DownloadCloud, FileText, Share2, AlertTriangle, Edit3, RefreshCw, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { db } from '../../lib/firebase';
import { currentUser } from '../../lib/session';
import { collection, addDoc, serverTimestamp, doc, setDoc, writeBatch, query, where, getDocs } from '../../lib/store';
import { ScientificText } from '../ScientificText';
import { ScientificNote } from '../ScientificNote';
import { MarkedPhoto } from '../MarkedPhoto';
import { PhotoFeatures } from '../PhotoFeatures';
import { useExplain, explainText } from '../../lib/explain';
import { ImageModal } from '../ImageModal';

import toast from 'react-hot-toast';
import { exportQuestionsPdf, watermarkFor } from '../../lib/mistakesPdf';
import { schedule, ratingFor, GRADUATE_DAYS } from '../../lib/review';
import { recognizeHandwriting, type HandwritingInk } from '../../lib/handwritingRecognition';
import { checkAnswer } from '../../lib/grading';
import { touring } from '../../tour/flag';
import { useLeaveGuard } from '../../lib/useLeaveGuard';
import { BookmarkButton, NoteEditor } from '../BookmarkControls';
import { QuestionLinks } from '../Learn/QuestionLinks';
import { invalidateExamResults } from '../../lib/examResultsCache';

const GRADING_CONCURRENCY = 4; // handwritten answers recognised at the same time

interface Props {
  questions: Question[];
  onRetake: () => void;
  seenIds: string[];
  onSeenUpdate: (ids: string[]) => void;
  /** How many questions were shown; the rest were skipped by handing in early. */
  reached: number;
  answerMode: 'paper' | 'typing' | 'handwriting';
  typedAnswers?: Record<string, string>;
  handwrittenAnswers?: Record<string, string>;
  handwrittenInks?: Record<string, HandwritingInk>;
  flaggedIds?: string[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const hasCJK = (str: string) => /[\u4e00-\u9fa5]/.test(str);

interface HandwritingGrade {
  score: number;
  transcription: string;
  explanation: string;
}

// Recognise one handwritten answer (as both English and Traditional Chinese)
// and grade it with the same strict rules as typing mode.
// Only each recogniser's TOP candidate is graded, so the engine's
// alternative guesses can never turn a wrong answer into a correct one.
async function gradeHandwrittenInk(ink: HandwritingInk, correctAnswer: Question): Promise<HandwritingGrade> {
  const [enResult, zhResult] = await Promise.allSettled([
    recognizeHandwriting(ink, 'en'),
    recognizeHandwriting(ink, 'zh_TW'),
  ]);
  if (enResult.status === 'rejected' && zhResult.status === 'rejected') {
    throw enResult.reason;
  }
  const enCandidates = enResult.status === 'fulfilled' ? enResult.value : [];
  const zhCandidates = zhResult.status === 'fulfilled' ? zhResult.value : [];
  const enTop = (enCandidates[0] || '').trim();
  const zhTop = (zhCandidates[0] || '').trim();

  const enGrade = gradePhoto(enTop, correctAnswer);
  const zhGrade = gradePhoto(zhTop, correctAnswer);

  let transcription: string;
  let score: number;
  if (enGrade.score > zhGrade.score) {
    transcription = enTop; score = enGrade.score;
  } else if (zhGrade.score > enGrade.score) {
    transcription = zhTop; score = zhGrade.score;
  } else {
    // Same score (usually both 0): show whichever reading looks like what was written
    transcription = hasCJK(zhTop) ? zhTop : (enTop || zhTop);
    score = enGrade.score;
  }

  const verdict = score === 2
    ? '學名正確，得 2 分。'
    : score === 1
      ? '中文名正確，得 1 分。'
      : '與正確答案不符，得 0 分。';
  const others = Array.from(new Set([enTop, zhTop].filter(t => t && t !== transcription)));
  const explanation = others.length
    ? `${verdict}（另一種辨識結果：${others.join('、')}；若辨識有誤可手動修正）`
    : verdict;

  return { score, transcription: transcription || '(無法辨識)', explanation };
}

export default function ResultsView({ questions, onRetake, seenIds, onSeenUpdate, reached, answerMode, typedAnswers, handwrittenAnswers, handwrittenInks, flaggedIds = [] }: Props) {
  const explainOf = useExplain();
  // Grading state: true = correct, false = incorrect
  const [isGraded, setIsGraded] = useState(false);
  const [gradedResults, setGradedResults] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [showOnlyMistakes, setShowOnlyMistakes] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // New states for auto-grading
  const [userScores, setUserScores] = useState<Record<string, number>>({});
  const [userTranscriptions, setUserTranscriptions] = useState<Record<string, string>>({});
  const [userExplanations, setUserExplanations] = useState<Record<string, string>>({});
  const [userConfidences, setUserConfidences] = useState<Record<string, number>>({});
  const [isGradingAI, setIsGradingAI] = useState(false);
  const [gradingProgress, setGradingProgress] = useState(0);
  const [gradingStatus, setGradingStatus] = useState<string>('');

  // New states and handlers for manual correction and re-grading
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [editText, setEditText] = useState<string>('');
  const [editScore, setEditScore] = useState<number>(0);
  const [gradingSingleId, setGradingSingleId] = useState<string | null>(null);

  const startEditing = (qId: string) => {
    setEditingQId(qId);
    setEditText(userTranscriptions[qId] || '');
    setEditScore(userScores[qId] !== undefined ? userScores[qId] : (gradedResults[qId] ? 2 : 0));
  };

  const saveEditing = (qId: string) => {
    setUserTranscriptions(prev => ({ ...prev, [qId]: editText }));
    setUserScores(prev => ({ ...prev, [qId]: editScore }));
    setGradedResults(prev => ({ ...prev, [qId]: editScore >= 1 }));
    setEditingQId(null);
    toast.success('答案與評分已成功修正！');
  };

  const regradeSingleQuestion = async (q: Question) => {
    const ink = handwrittenInks ? handwrittenInks[q.id] : null;
    if (!ink || ink.strokes.length === 0) {
      toast.error('此題無手寫作答內容！');
      return;
    }

    setGradingSingleId(q.id);
    try {
      const result = await gradeHandwrittenInk(ink, q);
      setGradedResults(prev => ({ ...prev, [q.id]: result.score >= 1 }));
      setUserScores(prev => ({ ...prev, [q.id]: result.score }));
      setUserTranscriptions(prev => ({ ...prev, [q.id]: result.transcription }));
      setUserExplanations(prev => ({ ...prev, [q.id]: result.explanation }));
      setUserConfidences(prev => ({ ...prev, [q.id]: 100 }));
      toast.success('重新辨識與評分成功！');
    } catch (e: any) {
      console.error(`Regrading question ${q.id} failed:`, e);
      toast.error(`重新辨識失敗：${e?.message || e}`);
    } finally {
      setGradingSingleId(null);
    }
  };

  // Initialize all grades based on mode
  useEffect(() => {
    let cancelled = false;
    const initialGrades: Record<string, boolean> = {};
    const initialScores: Record<string, number> = {};
    const initialTranscriptions: Record<string, string> = {};

    if (answerMode === 'paper') {
      questions.forEach((q, i) => {
        initialGrades[q.id] = i < reached; // correct until marked wrong; never shown = not answered
        initialScores[q.id] = i < reached ? 2 : 0;
      });
      setGradedResults(initialGrades);
      setUserScores(initialScores);
    } else if (answerMode === 'typing') {
      questions.forEach(q => {
        const typed = typedAnswers ? (typedAnswers[q.id] || '') : '';
        const grading = gradePhoto(typed, q);
        initialGrades[q.id] = grading.score >= 1;
        initialScores[q.id] = grading.score;
        initialTranscriptions[q.id] = typed;
      });
      setGradedResults(initialGrades);
      setUserScores(initialScores);
      setUserTranscriptions(initialTranscriptions);
    } else if (answerMode === 'handwriting') {
      // Recognise and grade the handwritten answers
      const runAIHandwritingGrading = async () => {
        setIsGradingAI(true);
        setGradingProgress(0);
        setGradingStatus('準備中...');
        
        const finalGrades: Record<string, boolean> = {};
        const finalScores: Record<string, number> = {};
        const finalTranscriptions: Record<string, string> = {};
        const finalExplanations: Record<string, string> = {};
        const finalConfidences: Record<string, number> = {};

        let completed = 0;

        const gradeOne = async (q: Question) => {
          const ink = handwrittenInks ? handwrittenInks[q.id] : null;
          if (!ink || ink.strokes.length === 0) {
            finalGrades[q.id] = false;
            finalScores[q.id] = 0;
            finalTranscriptions[q.id] = '(未作答)';
            finalExplanations[q.id] = '此題無手寫作答內容。';
            finalConfidences[q.id] = 100;
            return;
          }

          let result: HandwritingGrade | null = null;
          let lastError = '';
          for (let attempt = 0; attempt < 3 && !result; attempt++) {
            try {
              result = await gradeHandwrittenInk(ink, q);
            } catch (e: any) {
              lastError = e?.message || String(e);
              console.error(`Attempt ${attempt + 1} to grade question ${q.id} failed:`, e);
              if (attempt < 2) {
                if (!cancelled) setGradingStatus('連線不穩，重新嘗試中...');
                await sleep(1500 * (attempt + 1));
              }
            }
          }

          if (result) {
            finalGrades[q.id] = result.score >= 1;
            finalScores[q.id] = result.score;
            finalTranscriptions[q.id] = result.transcription;
            finalExplanations[q.id] = result.explanation;
            finalConfidences[q.id] = 100;
          } else {
            finalGrades[q.id] = false;
            finalScores[q.id] = 0;
            finalTranscriptions[q.id] = '[辨識失敗]';
            finalExplanations[q.id] = `網路或手寫辨識服務異常，無法完成辨識。您可點「重新辨識」或手動修正。（錯誤原因：${lastError || '未知'}）`;
            finalConfidences[q.id] = 0;
          }
        };

        // A few questions at a time instead of one after another
        setGradingStatus('正在辨識手寫內容...');
        let nextIndex = 0;
        const worker = async () => {
          while (nextIndex < questions.length && !cancelled) {
            const q = questions[nextIndex++];
            await gradeOne(q);
            completed++;
            if (!cancelled) setGradingProgress(completed);
          }
        };
        await Promise.all(Array.from({ length: Math.min(GRADING_CONCURRENCY, questions.length) }, worker));
        if (cancelled) return;

        setGradedResults(finalGrades);
        setUserScores(finalScores);
        setUserTranscriptions(finalTranscriptions);
        setUserExplanations(finalExplanations);
        setUserConfidences(finalConfidences);
        setIsGradingAI(false);
      };

      runAIHandwritingGrading();
    }
    return () => { cancelled = true; };
  }, [questions, reached, answerMode, typedAnswers, handwrittenInks]);

  // Nothing is stored until "儲存紀錄" is pressed: warn before the page is closed or reloaded
  const guard = useLeaveGuard(!isGraded && !touring.on, {
    title: '成績還沒儲存', body: '現在離開，這一場的成績不會留下紀錄，答錯的題目也不會進錯題本。要保留的話，請先按「儲存紀錄」。', leave: '不儲存，離開', stay: '留在這一頁',
  });

  const stats = useMemo(() => {
    // Collect all unique categories present in the session
    const uniqueCategories = Array.from(new Set(questions.map(q => q.category)));
    
    return uniqueCategories.map(cat => {
      const catQuestions = questions.filter(q => q.category === cat);
      let percentage = 0;
      let correctCount = 0;
      
      if (answerMode === 'paper') {
        correctCount = catQuestions.filter(q => gradedResults[q.id]).length;
        percentage = catQuestions.length > 0 ? (correctCount / catQuestions.length) * 100 : 0;
      } else {
        let earnedPoints = 0;
        catQuestions.forEach(q => {
          const isCorrect = gradedResults[q.id];
          let currentScore = userScores[q.id] || 0;
          if (isCorrect && currentScore === 0) {
            currentScore = 2; // override manual check to full points
          } else if (!isCorrect) {
            currentScore = 0; // override manual X to 0
          }
          earnedPoints += currentScore;
          if (isCorrect) correctCount++;
        });
        const maxPoints = catQuestions.length * 2;
        percentage = maxPoints > 0 ? (earnedPoints / maxPoints) * 100 : 0;
      }
      
      // Map to Chinese label for chart if it matches ParasiteCategory
      const label = CATEGORY_LABELS[cat as ParasiteCategory] || cat;
      
      return {
        subject: label,
        A: percentage,
        fullMark: 100,
        correct: correctCount,
        total: catQuestions.length
      };
    });
  }, [questions, gradedResults, userScores, answerMode]);

  const { totalPoints, maxPossiblePoints, score, incorrectCount } = useMemo(() => {
    const isCorrectList = Object.values(gradedResults);
    const correctCount = isCorrectList.filter(v => v).length;
    const incorr = questions.length - correctCount;

    if (answerMode === 'paper') {
      return {
        totalPoints: correctCount,
        maxPossiblePoints: questions.length,
        score: Math.round((correctCount / questions.length) * 100),
        incorrectCount: incorr
      };
    } else {
      let earnedPoints = 0;
      questions.forEach(q => {
        const isCorrect = gradedResults[q.id];
        let currentScore = userScores[q.id] || 0;
        if (isCorrect && currentScore === 0) {
          currentScore = 2;
        } else if (!isCorrect) {
          currentScore = 0;
        }
        earnedPoints += currentScore;
      });
      const maxPoints = questions.length * 2;
      return {
        totalPoints: earnedPoints,
        maxPossiblePoints: maxPoints,
        score: maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0,
        incorrectCount: incorr
      };
    }
  }, [questions, gradedResults, userScores, answerMode]);

  const saveResultsAndMistakes = async () => {
    if (!currentUser()) {
      toast.error('請先登入後再儲存學習紀錄');
      return;
    }
    
    setSaving(true);
    try {
      const batch = writeBatch(db);
      const userId = currentUser().uid;

      // 1. Save general exam result
      const resultData = {
        userId,
        questions: questions.map(q => ({ id: q.id, answer: q.answer, category: q.category, imageUrl: q.imageUrl })),
        gradedResults,
        score,
        answerMode,
        userScores,
        userTranscriptions,
        userExplanations,
        timestamp: serverTimestamp()
      };
      
      const examRef = doc(collection(db, 'examResults'));
      batch.set(examRef, resultData);

      // 2. Mistakes notebook with spaced review:
      //    wrong -> (re)schedule for tomorrow; correct on a question already in the
      //    notebook -> push the next review further out, or remove it after 3 in a row.
      const existing = new Map<string, any>();
      try {
        const snap = await getDocs(query(collection(db, 'mistakes'), where('userId', '==', userId)));
        snap.docs.forEach(d => existing.set(d.data().questionId, d.data()));
      } catch (err) {
        console.error('Load mistakes for scheduling failed:', err);
      }
      const now = new Date();
      let graduated = 0;
      for (const q of questions) {
        const mistakeRef = doc(db, 'mistakes', `${userId}_${q.id}`);
        const prev = existing.get(q.id);
        const correct = !!gradedResults[q.id];
        if (!correct) {
          batch.set(mistakeRef, {
            userId,
            questionId: q.id,
            question: q,
            lastAttemptedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            ...schedule(prev, 1, now),
          }, { merge: true });
        } else if (prev) {
          const next = schedule(prev, ratingFor(true, userScores[q.id], answerMode), now);
          if (next === null) {
            batch.delete(mistakeRef);
            graduated++;
          } else {
            batch.set(mistakeRef, { userId, question: q, updatedAt: serverTimestamp(), lastCorrectAt: serverTimestamp(), ...next }, { merge: true });
          }
        }
      }

      // 3. Update seen questions
      const newSeenIds = Array.from(new Set([...seenIds, ...questions.map(q => q.id)]));
      const userRef = doc(db, 'users', userId);
      batch.set(userRef, {
        seenQuestionIds: newSeenIds,
        updatedAt: serverTimestamp()
      }, { merge: true });

      await batch.commit();
      invalidateExamResults();

      onSeenUpdate(newSeenIds);
      setIsGraded(true);
      toast.success(graduated > 0 ? `已儲存。${graduated} 題已經記牢（預估 ${GRADUATE_DAYS} 天後仍記得），移出錯題本` : '學習紀錄與錯題已儲存');
    } catch (e) {
      console.error(e);
      toast.error('儲存失敗，請重試');
    } finally {
      setSaving(false);
    }
  };

  const exportMistakes = () => {
    const mistakes = questions.filter(q => !gradedResults[q.id]);
    if (mistakes.length === 0) {
      toast.success('恭喜！本次測驗沒有錯題。');
      return;
    }
    const modeLabel = answerMode === 'paper' ? '紙本作答' : answerMode === 'typing' ? '打字作答' : '螢幕手寫';
    const ok = exportQuestionsPdf({
      title: '寄生蟲學跑考・本次錯題',
      subtitle: `${new Date().toLocaleString('zh-TW', { hour12: false })}　${modeLabel}　得分 ${score} 分　錯 ${mistakes.length} / ${questions.length} 題`,
      watermark: watermarkFor(currentUser()),
      items: mistakes.map(q => ({
        imageUrl: q.imageUrl,
        answer: q.answer,
        category: CATEGORY_LABELS[q.category as ParasiteCategory] || q.category,
        note: [q.note, explainText(explainOf(q.imageUrl))].filter(Boolean).join('\n'),
        userAnswer: answerMode === 'paper' ? undefined : (userTranscriptions[q.id] || ''),
      })),
    });
    if (!ok) toast.error('瀏覽器擋住了新視窗，請允許彈出視窗後再試一次。');
  };

  if (isGradingAI) {
    const pct = questions.length > 0 ? (gradingProgress / questions.length) * 100 : 0;
    return (
      <div className="max-w-md mx-auto mt-16 md:mt-24 px-2">
        <div className="card p-8 text-center">
          <Loader2 size={36} className="animate-spin text-brand-primary mx-auto" aria-hidden="true" />
          <h2 className="mt-5 font-display text-2xl font-bold text-ink">正在批改手寫答案</h2>
          <p className="mt-2 text-sm text-slate-500">辨識每一題的筆跡，再跟正確答案比對。</p>
          <div className="mt-6 h-2 rounded-full bg-[var(--ui-line-2)] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={gradingProgress}>
            <div className="h-full bg-brand-primary rounded-full transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-3 text-sm text-slate-500 tnum">已完成 {gradingProgress} / {questions.length} 題</p>
          {gradingStatus && <p className="mt-2 text-[13px] text-slate-500">{gradingStatus}</p>}
        </div>
      </div>
    );
  }

  const correctCount = questions.length - incorrectCount;
  const modeHint =
    answerMode === 'paper' ? '對照你寫在紙上的答案，把答錯的題目按成「錯」。'
    : answerMode === 'typing' ? '已依題目可接受的名稱自動批改（主題題答對 2 分），判錯的題目可以手動修正。'
    : '已辨識手寫並批改（學名 2 分、中文 1 分，學名要逐字正確），辨識有誤可以手動修正。';

  return (
    <div className="max-w-7xl mx-auto px-1 sm:px-2 mt-4 md:mt-8 pb-20">
      {guard.dialog}
      <header className="mb-8">
        <h1 className="font-display text-3xl md:text-[40px] font-bold text-ink leading-tight">測驗結果</h1>
        <p className="mt-2 text-[15px] text-slate-500 max-w-2xl">{modeHint}</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] gap-6 lg:gap-10 items-start">
        {/* Score */}
        <section aria-label="成績" className="lg:sticky lg:top-28 flex flex-col gap-4">
          <div className="card p-6">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-slate-500">得分</p>
                <p className="mt-1 font-display font-bold text-ink leading-none tnum">
                  <span className="text-[72px]">{score}</span><span className="text-xl text-slate-500 ml-1">/ 100</span>
                </p>
              </div>
              <dl className="text-right text-sm leading-7">
                <div><dt className="inline text-slate-500">答對 </dt><dd className="inline font-bold text-emerald-500 tnum">{correctCount}</dd></div>
                <div><dt className="inline text-slate-500">答錯 </dt><dd className="inline font-bold text-rose-500 tnum">{incorrectCount}</dd></div>
              </dl>
            </div>

            <div className="mt-4 pt-4 border-t border-[var(--ui-line-2)]">
              <p className="text-[13px] text-slate-500">各類別得分率</p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="64%" data={stats}>
                    <PolarGrid stroke="var(--ui-grid)" />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--ui-muted)', fontSize: 12, fontWeight: 600 }} tickFormatter={(v: any) => String(v).replace(/\s*[（(][^)）]*[)）]\s*/g, '')} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar name="得分率" dataKey="A" stroke="var(--ui-accent)" strokeWidth={2} fill="var(--ui-accent)" fillOpacity={0.18} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <button onClick={saveResultsAndMistakes} disabled={isGraded || saving} className="btn btn-primary btn-lg btn-block">
            {saving ? <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              : isGraded ? <Check size={18} aria-hidden="true" />
              : <DownloadCloud size={18} aria-hidden="true" />}
            {isGraded ? '已儲存紀錄' : '儲存紀錄'}
          </button>
          <p className="-mt-2 text-[13px] text-slate-500 text-center">{isGraded ? '紀錄已儲存，對錯不能再修改。' : '儲存後才會記成「看過」，答錯的題目也才會進錯題本。儲存後對錯就不能再改，請先確認。'}</p>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={exportMistakes} className="btn btn-secondary">
              <FileText size={18} aria-hidden="true" />錯題 PDF
            </button>
            <button onClick={() => guard.ask(onRetake)} className="btn btn-secondary">
              <RotateCcw size={18} aria-hidden="true" />再考一次
            </button>
          </div>
        </section>

        {/* Answer sheet */}
        <section aria-labelledby="sheet-heading" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 id="sheet-heading" className="font-display text-2xl font-bold text-ink">逐題對答</h2>
            <button type="button" className="chip" aria-pressed={showOnlyMistakes} onClick={() => setShowOnlyMistakes(prev => !prev)}>
              只看答錯的 <span className="chip-count tnum">{incorrectCount}</span>
            </button>
          </div>

          {flaggedIds.length > 0 && (
            <p role="status" className="mb-3 rounded-xl border border-[var(--ui-warn-line)] bg-[var(--ui-warn-tint)] px-4 py-3 text-[14px] text-amber-500">
              你在考試中標記了 {flaggedIds.length} 張照片。到下面有黃色旗子的題目，寫原因並送出，就會出現在「學習區 → 圖片待更正」。
            </p>
          )}
          <ol className="flex flex-col gap-3">
            {questions.map((q, idx) => {
              const isCorrect = gradedResults[q.id];
              if (showOnlyMistakes && isCorrect) return null;
              const pts = isCorrect ? (userScores[q.id] || 2) : 0;
              const explain = explainOf(q.imageUrl);

              return (
                <li
                  key={q.id}
                  className={`skip-offscreen rounded-2xl border p-4 md:p-5 flex flex-col sm:flex-row sm:flex-wrap gap-4 ${isCorrect ? 'bg-surface border-[var(--ui-line)]' : 'bg-[var(--ui-danger-tint)] border-[var(--ui-danger-line)]'}`}
                >
                  <button
                    type="button"
                    onClick={() => { setSelectedImageUrl(q.imageUrl); setIsModalOpen(true); }}
                    className={`group relative shrink-0 w-full ${explain?.marks.length ? 'sm:w-60 h-72 sm:h-60' : 'sm:w-28 h-44 sm:h-28'} rounded-xl overflow-hidden bg-[var(--ui-surface-3)] border border-[var(--ui-line-2)] focus-visible:outline-2 focus-visible:outline-brand-primary`}
                    aria-label={`放大第 ${idx + 1} 題圖片`}
                  >
                    <MarkedPhoto src={thumbOf(q.imageUrl)} marks={explain?.marks || []} alt="" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                    <span className="absolute right-1.5 bottom-1.5 rounded-md bg-surface/90 border border-[var(--ui-line-2)] px-1.5 py-0.5 text-[11px] font-medium text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">放大</span>
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="font-display font-bold text-ink tnum">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="text-slate-500">{CATEGORY_LABELS[q.category as ParasiteCategory] || q.category}</span>
                      {answerMode !== 'paper' && (
                        <span className={`font-bold tnum ${pts === 2 ? 'text-emerald-500' : pts === 1 ? 'text-amber-500' : 'text-rose-500'}`}>{pts} 分</span>
                      )}
                    </div>

                    <p className="mt-1 text-[17px] font-bold text-ink break-words"><ScientificText text={q.answer} /></p><Credit file={q.imageUrl}/>
                    <QuestionLinks question={q} flagged={flaggedIds.includes(q.id)} showSimilar={!isCorrect} />

                    {answerMode === 'typing' && (
                      <p className="mt-1.5 text-sm text-slate-400">
                        你的答案：{userTranscriptions[q.id] ? <span className="font-medium text-ink">{userTranscriptions[q.id]}</span> : <span className="text-slate-600">未作答</span>}
                      </p>
                    )}

                    {answerMode === 'handwriting' && (
                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-[var(--ui-line-2)] bg-surface p-2">
                          <p className="text-[12px] text-slate-500 mb-1">你寫的</p>
                          {handwrittenAnswers && handwrittenAnswers[q.id]
                            ? <img src={handwrittenAnswers[q.id]} alt="手寫作答" className="h-16 w-full object-contain" />
                            : <p className="text-sm text-slate-600 py-4">未作答</p>}
                        </div>
                        <div className="rounded-xl border border-[var(--ui-line-2)] bg-[var(--ui-surface-2)] p-3">
                          <p className="text-[12px] text-slate-500">辨識結果</p>
                          <p className="mt-0.5 text-[15px] font-bold text-ink break-words">{userTranscriptions[q.id] || '（未辨識）'}</p>
                          {userExplanations[q.id] && <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{userExplanations[q.id]}</p>}
                        </div>
                      </div>
                    )}

                    {answerMode === 'handwriting' && userConfidences[q.id] === 0 && userTranscriptions[q.id] === '[辨識失敗]' && (
                      <div role="alert" className="mt-3 rounded-xl border border-[var(--ui-warn-line)] bg-[var(--ui-warn-tint)] p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                        <p className="flex-1 text-[13px] leading-relaxed text-amber-500"><AlertTriangle size={14} className="inline -mt-0.5 mr-1" aria-hidden="true" />未能辨識這次筆跡。可以重新辨識，或直接手動修正。</p>
                        <div className="flex gap-2 shrink-0">
                          <button type="button" onClick={() => regradeSingleQuestion(q)} disabled={gradingSingleId === q.id || isGraded} className="btn btn-secondary h-10 text-sm">
                            {gradingSingleId === q.id ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}重新辨識
                          </button>
                        </div>
                      </div>
                    )}

                    {answerMode !== 'paper' && editingQId !== q.id && !isGraded && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        <button type="button" onClick={() => startEditing(q.id)} className="btn btn-quiet h-9 px-2 text-[13px]">
                          <Edit3 size={14} aria-hidden="true" />手動修正
                        </button>
                        {answerMode === 'handwriting' && userConfidences[q.id] !== 0 && (
                          <button type="button" onClick={() => regradeSingleQuestion(q)} disabled={gradingSingleId === q.id} className="btn btn-quiet h-9 px-2 text-[13px]">
                            {gradingSingleId === q.id ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}重新辨識
                          </button>
                        )}
                      </div>
                    )}

                    {editingQId === q.id && !isGraded && (
                      <div className="mt-3 rounded-xl border border-[var(--ui-line)] bg-[var(--ui-surface-2)] p-4 flex flex-col gap-3">
                        <label className="flex flex-col gap-1.5">
                          <span className="text-[13px] font-bold text-slate-400">修正後的作答</span>
                          <input
                            type="text"
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="h-11 px-3 rounded-lg border-[1.5px] border-[var(--ui-field)] bg-surface text-[15px] text-ink focus:outline-none focus:border-brand-primary"
                            placeholder="輸入正確的作答文字"
                          />
                        </label>
                        <fieldset>
                          <legend className="text-[13px] font-bold text-slate-400 mb-1.5">得分</legend>
                          <div className="flex flex-wrap gap-2">
                            {[{ label: '0 分　錯', val: 0 }, { label: '1 分　中文對', val: 1 }, { label: '2 分　學名對', val: 2 }].map(opt => (
                              <button key={opt.val} type="button" className="chip" aria-pressed={editScore === opt.val} onClick={() => setEditScore(opt.val)}>{opt.label}</button>
                            ))}
                          </div>
                        </fieldset>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditingQId(null)} className="btn btn-quiet">取消</button>
                          <button type="button" onClick={() => saveEditing(q.id)} className="btn btn-primary h-10">儲存修正</button>
                        </div>
                      </div>
                    )}

                    <ScientificNote note={q.note || ''} className="mt-3" />
                    <div className="mt-2 flex flex-col gap-2">
                      <div className="flex items-center -ml-3"><BookmarkButton questionId={q.id} withLabel /></div>
                      <NoteEditor questionId={q.id} />
                    </div>
                  </div>

                  {/* Right / wrong toggle */}
                  <div className="flex sm:flex-col gap-2 shrink-0" role="group" aria-label={`第 ${idx + 1} 題對錯`}>
                    <button
                      type="button"
                      aria-pressed={!!isCorrect}
                      disabled={isGraded}
                      onClick={() => setGradedResults(prev => ({ ...prev, [q.id]: true }))}
                      className={`flex-1 sm:flex-none h-11 sm:w-11 rounded-xl border-[1.5px] grid place-items-center transition-colors ${isCorrect ? 'bg-brand-primary border-brand-primary text-on-accent' : 'bg-surface border-[var(--ui-field)] text-slate-500 hover:border-brand-primary'}`}
                      aria-label="對"
                    >
                      <Check size={20} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={!isCorrect}
                      disabled={isGraded}
                      onClick={() => setGradedResults(prev => ({ ...prev, [q.id]: false }))}
                      className={`flex-1 sm:flex-none h-11 sm:w-11 rounded-xl border-[1.5px] grid place-items-center transition-colors ${!isCorrect ? 'bg-rose-500 border-rose-500 text-on-accent' : 'bg-surface border-[var(--ui-field)] text-slate-500 hover:border-rose-500'}`}
                      aria-label="錯"
                    >
                      <X size={20} aria-hidden="true" />
                    </button>
                  </div>
                  <PhotoFeatures explain={explain} className="w-full" />
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <ImageModal isOpen={isModalOpen} imageUrl={selectedImageUrl} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}
