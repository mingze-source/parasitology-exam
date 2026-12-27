import {BankImage,resolvePhoto} from '../../BankImage'
import { Credit } from '../Gallery';
import {lookup} from '../../catalog';
import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { db } from '../../lib/firebase';
import { currentUser } from '../../lib/session';
import { getAllQuestions } from '../../lib/questionCache';
import { collection, getDocs, doc, getDoc, query, where } from '../../lib/store';
import { Question, ParasiteCategory, CATEGORY_LABELS } from '../../types';
import { ArrowRight, AlertCircle, Microscope, Loader2, FileText, Keyboard, PenLine , Flag } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ResultsView from './ResultsView';
import toast from 'react-hot-toast';
import type { HandwritingInk, Stroke } from '../../lib/handwritingRecognition';
import { orderForReview, isDue } from '../../lib/review';
import { BookmarkButton } from '../BookmarkControls';
import { shuffle } from '../../lib/shuffle';
import { TOUR_EXAM } from '../../tour/flag';
import { pickExamMix } from '../../lib/examMix';
import { useLeaveGuard } from '../../lib/useLeaveGuard';

const EXAM_DURATION = 20; // seconds
const IMAGE_WAIT_MS = 8000; // start the clock anyway if the picture still hasn't loaded
const NEXT_GAP_MS = 700; // a second press sooner than this is a double click, not an answer to the new question

// Same answer written with different spacing / capitals counts as the same slide
const answerKey = (answer: string) => String(answer || '').trim().toLowerCase().replace(/\s+/g, ' ');

export default function ExamSession() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [fullPool, setFullPool] = useState<Question[]>([]);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [mistakeQuestions, setMistakeQuestions] = useState<Question[]>([]);
  // mistakeQuestions is ordered: the first dueCount items are due for review today
  const [dueCount, setDueCount] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(EXAM_DURATION);
  const [isStarted, setIsStarted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // The 20 s only start once the slide is on screen: { key of the question, time it ends }
  const [clock, setClock] = useState<{ key: string; deadline: number } | null>(null);
  const [failedImageKey, setFailedImageKey] = useState<string | null>(null);
  const [confirmFinishAt, setConfirmFinishAt] = useState<number | null>(null);
  const runRef = React.useRef(0);              // one number per exam run, so a retake gets a fresh clock
  const advancedKeyRef = React.useRef<string | null>(null);
  const nextQuestionRef = React.useRef<() => void>(() => {});
  
  // Custom answer modes and data states
  const [answerMode, setAnswerMode] = useState<'paper' | 'typing' | 'handwriting'>('paper');
  const [typedAnswers, setTypedAnswers] = useState<Record<string, string>>({});
  const [handwrittenAnswers, setHandwrittenAnswers] = useState<Record<string, string>>({});
  // Pen trajectories per question, used for handwriting recognition
  const [handwrittenInks, setHandwrittenInks] = useState<Record<string, HandwritingInk>>({});
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = React.useRef(false);
  const currentStrokeRef = React.useRef<Stroke | null>(null);
  // Photos the student marked as needing a fix during the exam (reason is written after submitting)
  const [reached, setReached] = useState(0); // questions shown before the exam was handed in
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  
  const location = useLocation();

  // Custom exam setup states
  const [examMode, setExamMode] = useState<'standard' | 'custom' | 'mistakes' | 'cram'>('standard');
  const [cramPool, setCramPool] = useState<Question[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [customLimit, setCustomLimit] = useState<number>(20);
  const [customMistakesLimit, setCustomMistakesLimit] = useState<number>(10);

  const getCanonicalCategory = (cat: string): string => {
    if (!cat) return '其他';
    const trimmed = cat.trim();
    if (CATEGORY_LABELS[trimmed as ParasiteCategory]) {
      return CATEGORY_LABELS[trimmed as ParasiteCategory];
    }
    const foundVal = Object.values(CATEGORY_LABELS).find(
      v => v.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (foundVal) return foundVal;
    return trimmed;
  };

  const matchCategory = (questionCat: string, targetCat: string) => {
    if (targetCat === 'All') return true;
    return getCanonicalCategory(questionCat) === getCanonicalCategory(targetCat);
  };

  const uniqueCategories: string[] = Array.from(
    new Set(fullPool.map(q => getCanonicalCategory(q.category)))
  ).filter(Boolean) as string[];

  const orderedUniqueCategories: string[] = [
    ...Object.values(CATEGORY_LABELS).filter(label => uniqueCategories.includes(label)),
    ...uniqueCategories.filter(label => !(Object.values(CATEGORY_LABELS) as string[]).includes(label))
  ];
  
  const processQuestions = (
    allQuestions: Question[], 
    alreadySeen: string[], 
    limit: number = 50,
    uniqueAnswers: boolean = false
  ) => {
    if (uniqueAnswers) {
      // Group questions by their trimmed canonical answer
      const groups: Record<string, Question[]> = Object.create(null);
      allQuestions.forEach(q => {
        const ans = answerKey(q.answer);
        if (!groups[ans]) {
          groups[ans] = [];
        }
        groups[ans].push(q);
      });

      // For each species group, separate unseen and seen questions
      const speciesWithUnseen: Question[] = [];
      const speciesFullySeen: Question[] = [];

      Object.entries(groups).forEach(([ans, items]) => {
        const unseenInGroup = items.filter(q => !alreadySeen.includes(q.id));
        const seenInGroup = items.filter(q => alreadySeen.includes(q.id));

        // Shuffle within unseen and seen for each species to select randomly
        const shuffledUnseen = shuffle(unseenInGroup);
        const shuffledSeen = shuffle(seenInGroup);

        if (shuffledUnseen.length > 0) {
          // This species has unseen questions.
          // Pick the first unseen question as representative
          speciesWithUnseen.push(shuffledUnseen[0]);
        } else if (shuffledSeen.length > 0) {
          // This species only has seen questions.
          // Pick the first seen question as representative
          speciesFullySeen.push(shuffledSeen[0]);
        }
      });

      // Shuffle species groups to keep order of species random in the exam
      const shuffledSpeciesWithUnseen = shuffle(speciesWithUnseen);
      const shuffledSpeciesFullySeen = shuffle(speciesFullySeen);

      // Prioritize species with unseen questions first, then fill with fully seen species
      const finalPool = [...shuffledSpeciesWithUnseen, ...shuffledSpeciesFullySeen];

      // Mostly parasites, as in the real exam
      return shuffle(pickExamMix(finalPool, limit));
    }

    // Default flow (non-unique answers)
    // 1. Separate unseen vs seen within all matching questions
    const unseen = allQuestions.filter(q => !alreadySeen.includes(q.id));
    const seen = allQuestions.filter(q => alreadySeen.includes(q.id));

    // Shuffle both lists, then take one photo per answer before a second one of the same answer:
    // some answers have over 200 photos and others only one.
    const spread = (list: Question[]) => {
      const turns = new Map<string, number>();
      return shuffle(list)
        .map(q => {
          const key = answerKey(q.answer);
          const turn = turns.get(key) ?? 0;
          turns.set(key, turn + 1);
          return { q, turn };
        })
        .sort((a, b) => a.turn - b.turn)
        .map(x => x.q);
    };
    const shuffledUnseen = spread(unseen);
    const shuffledSeen = spread(seen);

    let finalPool: Question[] = [];

    if (unseen.length === 0) {
      // "出過的等全部都答完之後再出" -> when all have been seen (unseen is empty), the seen ones can be re-entered into the rotation
      finalPool = shuffledSeen;
    } else {
      // Prioritize unseen first, then fill any remaining slots with seen ones to satisfy the user's selected limit
      finalPool = [...shuffledUnseen, ...shuffledSeen];
    }

    // 2. Take the exact limit requested, capped at the total questions available in this pool/category
    return shuffle(finalPool.slice(0, Math.min(limit, allQuestions.length)));
  };

  const loadMistakes = async (allQuestions: Question[]): Promise<{ list: Question[]; due: number }> => {
    try {
      const mistakeSnapshot = await getDocs(query(collection(db, 'mistakes'), where('userId', '==', currentUser().uid)));
      // Use the current copy from the question bank when it still exists (the
      // stored copy can be stale after an admin edit); due questions come first.
      const byId = new Map(allQuestions.map((q: Question) => [q.id, q]));
      const docs = mistakeSnapshot.docs.map(d => d.data() as any).filter(d => d?.question && byId.has(d.questionId));
      const ordered = orderForReview<any>(docs);
      return { list: ordered.map(d => (byId.get(d.questionId) || d.question) as Question), due: ordered.filter(d => isDue(d)).length };
    } catch (mErr) {
      console.error('Error fetching mistakes:', mErr);
      return { list: [], due: 0 };
    }
  };

  // A saved exam changes the mistakes notebook, so 錯題重考 has to read it again
  const onSaved = async (newSeen: string[]) => {
    setSeenIds(newSeen);
    const { list, due } = await loadMistakes(fullPool);
    setMistakeQuestions(list);
    setDueCount(due);
  };

  useEffect(() => {
    const fetchQuestions = async () => {
      try {
        // 1. Fetch all questions
        const allQuestions = await getAllQuestions();
        setFullPool(allQuestions);

        // 2. Fetch seen IDs for current user
        let currentSeen: string[] = [];
        let currentMistakes: Question[] = [];
        let currentDueCount = 0;
        if (currentUser()) {
          const userDocRef = doc(db, 'users', currentUser().uid);
          const userDoc = await getDoc(userDocRef);
          if (userDoc.exists()) {
            currentSeen = userDoc.data()?.seenQuestionIds || [];
          }

          ({ list: currentMistakes, due: currentDueCount } = await loadMistakes(allQuestions));
        }
        setSeenIds(currentSeen);
        setMistakeQuestions(currentMistakes);
        setDueCount(currentDueCount);

        // 3. Process
        const finalSet = processQuestions(allQuestions, currentSeen, 50, true);
        if (location.state?.examMode==='gallery' && location.state.ids?.length) {
          const byId = new Map(allQuestions.map(q=>[q.id,q]));
          const chosen=location.state.ids.map((id:string)=>byId.get(id)).filter(Boolean);
          if(chosen.length){
            setQuestions(chosen); setCramPool(chosen); setExamMode('cram'); setAnswerMode(location.state.handwrite?'handwriting':'typing');
            runRef.current++;setTimeLeft(EXAM_DURATION);setCurrentIndex(0);setIsStarted(true);
            try { window.history.replaceState({},document.title) } catch {}
          }
        } else if (location.state && location.state.examMode === 'review' && currentDueCount > 0) {
          setQuestions(currentMistakes.slice(0, Math.min(currentDueCount, 50)));
          setExamMode('mistakes');
          runRef.current += 1; setIsStarted(true);
          setTimeLeft(EXAM_DURATION);
          setCurrentIndex(0);
          try { window.history.replaceState({}, document.title); } catch { /* ignore */ }
        } else if (location.state && location.state.examMode === 'cram' && location.state.questions) {
          setQuestions(location.state.questions);
          setCramPool(location.state.questions);
          setExamMode('cram');
          runRef.current += 1; setIsStarted(true);
          setTimeLeft(EXAM_DURATION);
          setCurrentIndex(0);
          try {
            window.history.replaceState({}, document.title);
          } catch (historyErr) {
            console.error("Failed to clear history state:", historyErr);
          }
        } else {
          setQuestions(finalSet);
        }
      } catch (error) {
        console.error('Loading questions failed:', error);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchQuestions();
  }, []);

  useEffect(() => { if (isStarted) window.scrollTo(0, 0); }, [isStarted, isFinished]);

  // The guided tour starts a short exam with photos it knows the answers to
  const demoRef = React.useRef(false);
  useEffect(() => {
    const start = (e: Event) => {
      const chosen = (e as CustomEvent<string[]>).detail.map(id => fullPool.find(q => q.id === id)).filter((q): q is Question => !!q);
      if (!chosen.length) return;
      demoRef.current = true;
      setQuestions(chosen); setExamMode('custom'); setAnswerMode('typing');
      runRef.current += 1; setTimeLeft(EXAM_DURATION); setCurrentIndex(0); setIsStarted(true);
    };
    window.addEventListener(TOUR_EXAM, start);
    return () => window.removeEventListener(TOUR_EXAM, start);
  }, [fullPool]);

  useEffect(() => {
    if (mistakeQuestions.length > 0) {
      setCustomMistakesLimit(10);
    }
  }, [mistakeQuestions]);

  const qKey = `${runRef.current}:${currentIndex}:${questions[currentIndex]?.id ?? ''}`;
  const activeDeadline = clock && clock.key === qKey ? clock.deadline : null;
  const beginClock = (key: string) =>
    setClock(prev => (prev && prev.key === key ? prev : { key, deadline: Date.now() + EXAM_DURATION * 1000 }));

  // Countdown based on the clock time, so it stays right when the tab is in the background.
  useEffect(() => {
    if (!isStarted || isFinished || questions.length === 0) return;

    if (activeDeadline === null) {
      // Waiting for the picture
      setTimeLeft(EXAM_DURATION);
      const wait = setTimeout(() => beginClock(qKey), IMAGE_WAIT_MS);
      return () => clearTimeout(wait);
    }

    const tick = () => {
      const left = Math.ceil((activeDeadline - Date.now()) / 1000);
      if (left <= 0 && demoRef.current) {
        setTimeLeft(1); // the guided tour may stay on a question as long as it is paused
      } else if (left <= 0) {
        if (advancedKeyRef.current !== qKey) {
          advancedKeyRef.current = qKey;
          nextQuestionRef.current();
        }
      } else {
        setTimeLeft(left);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [isStarted, isFinished, qKey, activeDeadline, questions.length]);

  // Download the next slide ahead of time
  useEffect(() => {
    if (!isStarted || isFinished) return;
    const next = questions[currentIndex + 1];
    if (!next?.imageUrl) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    void resolvePhoto(next.imageUrl).then(url=>{img.src=url}).catch(()=>{});
  }, [isStarted, isFinished, currentIndex, questions]);

  // Warn before leaving in the middle of an exam. The clock keeps running meanwhile.
  const guard = useLeaveGuard(isStarted && !isFinished && !demoRef.current, {
    title: '考試還沒結束', body: '現在離開，這一場的作答會全部消失，也不會留下紀錄。倒數不會暫停。', leave: '放棄這場考試', stay: '繼續作答',
  });

  const shownAtRef = React.useRef(0);
  useEffect(() => { shownAtRef.current = Date.now(); }, [isStarted, qKey]);

  const nextQuestion = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setTimeLeft(EXAM_DURATION);
    } else {
      finishExam();
    }
  };

  const finishExam = () => {
    setReached(currentIndex + 1);
    setIsFinished(true);
  };
  nextQuestionRef.current = nextQuestion;
  // Pressed by the student (the clock calls nextQuestion itself)
  const pressNext = () => { if (Date.now() - shownAtRef.current >= NEXT_GAP_MS) nextQuestion(); };

  const startStandardExam = () => {
    const finalSet = processQuestions(fullPool, seenIds, 50, true);
    if (finalSet.length === 0) {
      toast.error('題庫目前為空或無符合題目！');
      return;
    }
    setQuestions(finalSet);
    setExamMode('standard');
    runRef.current += 1; setIsStarted(true);
    setTimeLeft(EXAM_DURATION);
    setCurrentIndex(0);
  };

  const startCustomExam = () => {
    const filteredPool = selectedCategory === 'All' ? fullPool : fullPool.filter(q => matchCategory(q.category, selectedCategory));
    const finalSet = processQuestions(filteredPool, seenIds, customLimit);
    if (finalSet.length === 0) {
      toast.error('此分類目前沒有符合的題目！');
      return;
    }
    setQuestions(finalSet);
    setExamMode('custom');
    runRef.current += 1; setIsStarted(true);
    setTimeLeft(EXAM_DURATION);
    setCurrentIndex(0);
  };

  // Due questions first (in random order among themselves), then the rest.
  const pickMistakes = () => {
    const n = Math.min(customMistakesLimit, mistakeQuestions.length);
    const due = shuffle(mistakeQuestions.slice(0, dueCount));
    const later = shuffle(mistakeQuestions.slice(dueCount));
    return shuffle([...due, ...later].slice(0, n));
  };

  const startMistakesExam = () => {
    if (mistakeQuestions.length === 0) {
      toast.error('目前沒有錯題紀錄！');
      return;
    }
    const finalSet = pickMistakes();
    setQuestions(finalSet);
    setExamMode('mistakes');
    runRef.current += 1; setIsStarted(true);
    setTimeLeft(EXAM_DURATION);
    setCurrentIndex(0);
  };

  // Canvas drawing effect for Handwriting Mode
  useEffect(() => {
    if (answerMode !== 'handwriting' || !isStarted || isFinished || questions.length === 0) return;

    const currentQId = questions[currentIndex]?.id;
    if (!currentQId) return;

    const canvas = document.getElementById(`handwriting-canvas-${currentQId}`) as HTMLCanvasElement | null;
    if (!canvas) return;

    canvasRef.current = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Logical size = CSS pixels when the question opened. The backing store is
    // scaled by devicePixelRatio so lines stay sharp on phones / retina screens.
    const rect = canvas.getBoundingClientRect();
    const logicalW = rect.width || 300;
    const logicalH = rect.height || 144;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ui-ink').trim() || '#1C1F1E'; // follows the theme
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 4.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Restore previously saved track if present
    const saved = handwrittenAnswers[currentQId];
    if (saved) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, logicalW, logicalH);
      };
      img.src = saved;
    }

    // Map the pointer to logical coordinates, so writing still lines up after
    // the canvas is resized (rotating the phone, resizing the window).
    const getCoordinates = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (logicalW / (r.width || logicalW)),
        y: (e.clientY - r.top) * (logicalH / (r.height || logicalH)),
      };
    };

    const inkStartTime = Date.now();
    let activePointer: number | null = null;

    const startDrawing = (e: PointerEvent) => {
      if (activePointer !== null) return; // ignore a second finger
      activePointer = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* not supported */ }
      isDrawingRef.current = true;
      const { x, y } = getCoordinates(e);
      // A dot, so a single tap (the dot of an "i") leaves a mark
      ctx.beginPath();
      ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, y);
      currentStrokeRef.current = [[Math.round(x)], [Math.round(y)], [Date.now() - inkStartTime]];
      if (e.cancelable) e.preventDefault();
    };

    const draw = (e: PointerEvent) => {
      if (!isDrawingRef.current || e.pointerId !== activePointer) return;
      const { x, y } = getCoordinates(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      const stroke = currentStrokeRef.current;
      if (stroke) {
        stroke[0].push(Math.round(x));
        stroke[1].push(Math.round(y));
        stroke[2].push(Date.now() - inkStartTime);
      }
      if (e.cancelable) e.preventDefault();
    };

    const commitStroke = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      activePointer = null;

      const base64 = canvas.toDataURL('image/png');

      setHandwrittenAnswers(prev => ({
        ...prev,
        [currentQId]: base64
      }));

      const finishedStroke = currentStrokeRef.current;
      currentStrokeRef.current = null;
      if (finishedStroke) {
        setHandwrittenInks(prev => {
          const existing = prev[currentQId];
          return {
            ...prev,
            [currentQId]: {
              width: logicalW,
              height: logicalH,
              strokes: [...(existing?.strokes || []), finishedStroke]
            }
          };
        });
      }
    };

    const stopDrawing = (e: PointerEvent) => {
      if (e.pointerId !== activePointer) return;
      commitStroke();
    };

    canvas.addEventListener('pointerdown', startDrawing);
    canvas.addEventListener('pointermove', draw);
    canvas.addEventListener('pointerup', stopDrawing);
    canvas.addEventListener('pointercancel', stopDrawing);

    return () => {
      // Time ran out in the middle of a stroke: keep it with THIS question
      // instead of losing it (or letting it spill into the next one).
      commitStroke();
      canvas.removeEventListener('pointerdown', startDrawing);
      canvas.removeEventListener('pointermove', draw);
      canvas.removeEventListener('pointerup', stopDrawing);
      canvas.removeEventListener('pointercancel', stopDrawing);
    };
  }, [currentIndex, isStarted, isFinished, answerMode, questions]);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
    const currentQId = questions[currentIndex]?.id;
    if (currentQId) {
      setHandwrittenAnswers(prev => {
        const updated = { ...prev };
        delete updated[currentQId];
        return updated;
      });
      setHandwrittenInks(prev => {
        const updated = { ...prev };
        delete updated[currentQId];
        return updated;
      });
    }
  };

  const resetExam = () => {
    setCurrentIndex(0);
    setIsStarted(false);
    setIsFinished(false);
    setTimeLeft(EXAM_DURATION);
    setConfirmFinishAt(null);
    setTypedAnswers({});
    setHandwrittenAnswers({});
    setHandwrittenInks({});
    setFlaggedIds([]);
    
    if (examMode === 'standard') {
      const finalSet = processQuestions(fullPool, seenIds, 50, true);
      setQuestions(finalSet);
    } else if (examMode === 'cram') {
      const shuffled = shuffle(cramPool);
      setQuestions(shuffled);
      // This set was chosen on another page and can't be picked again here, so start right away
      runRef.current += 1;
      setIsStarted(true);
    } else if (examMode === 'mistakes') {
      const finalSet = pickMistakes();
      setQuestions(finalSet);
    } else {
      const filteredPool = selectedCategory === 'All' ? fullPool : fullPool.filter(q => matchCategory(q.category, selectedCategory));
      const finalSet = processQuestions(filteredPool, seenIds, customLimit);
      setQuestions(finalSet);
    }
  };

  const customFilteredPool = selectedCategory === 'All' 
    ? fullPool 
    : fullPool.filter(q => matchCategory(q.category, selectedCategory));

  const uniqueAnswersCount = new Set(fullPool.map(q => answerKey(q.answer))).size;
  const maxStandardCount = Math.min(50, uniqueAnswersCount);
  const maxCustomCount = Math.min(customLimit, customFilteredPool.length);
  const maxMistakesCount = Math.min(customMistakesLimit, mistakeQuestions.length);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Loader2 className="animate-spin text-brand-primary" size={48} />
        <p className="text-slate-500 font-medium">考卷印製中...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="max-w-md mx-auto mt-20 text-center p-10 card">
        <AlertCircle size={48} className="text-rose-500 mx-auto mb-5" aria-hidden="true" />
        <h2 className="font-display text-2xl font-bold text-ink mb-3">題庫載入失敗</h2>
        <p className="text-slate-500 mb-7 text-[15px] leading-relaxed">可能是網路不穩，或今天的資料庫用量已滿。請稍後再試一次。</p>
        <button onClick={() => window.location.reload()} className="btn btn-primary">重新載入</button>
      </div>
    );
  }

  if (fullPool.length === 0) {
    return (
      <div className="max-w-md mx-auto mt-20 text-center p-12 glass-panel rounded-2xl">
        <AlertCircle size={64} className="text-red-500 mx-auto mb-6" />
        <h2 className="text-2xl font-bold mb-4">題庫目前為空</h2>
        <p className="text-slate-500 mb-8">管理員尚未在後台上傳任何題目，請稍後再試。</p>
        <button onClick={() => window.history.back()} className="text-brand-primary font-bold hover:underline">返回上一頁</button>
      </div>
    );
  }

  if (isFinished) {
    return (
      <ResultsView 
        questions={questions} 
        onRetake={resetExam} 
        seenIds={seenIds}
        onSeenUpdate={onSaved}
        reached={reached}
        answerMode={answerMode}
        typedAnswers={typedAnswers}
        handwrittenAnswers={handwrittenAnswers}
        handwrittenInks={handwrittenInks}
        flaggedIds={flaggedIds}
      />
    );
  }

  if (!isStarted) {
    const modes: { id: 'paper' | 'typing' | 'handwriting'; title: string; desc: string; icon: React.ReactNode }[] = [
      { id: 'paper', title: '紙筆作答', desc: '答案寫在紙上，交卷後自己對答案', icon: <FileText size={20} /> },
      { id: 'typing', title: '打字作答', desc: '輸入名稱或關鍵字，交卷後自動批改', icon: <Keyboard size={20} /> },
      { id: 'handwriting', title: '螢幕手寫', desc: '在手寫板寫下蟲名，自動辨識批改', icon: <PenLine size={20} /> },
    ];
    const check = <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

    return (
      <div className="max-w-6xl mx-auto px-1 sm:px-2 mt-4 md:mt-8 mb-16">
        <header className="mb-8 md:mb-10">
          <h1 className="font-display text-3xl md:text-[40px] font-bold text-ink leading-tight">跑考準備</h1>{<p className="text-sm mt-3 text-slate-500">題庫共 {fullPool.length.toLocaleString()} 張，含中間宿主及非蟲種圖片。選擇螢幕手寫後，筆跡會送到 Google 辨識。<a className="underline text-brand-primary" href="#/learn/gallery">查看題庫</a></p>}
          <p className="mt-2 text-[15px] text-slate-500">每題 20 秒，時間到會自動換下一題。先選作答方式，再選要考哪一種。</p>
        </header>

        <section aria-labelledby="mode-heading" className="mb-10" data-tour="exam-modes">
          <h2 id="mode-heading" className="font-display text-lg font-bold text-ink mb-3">作答方式</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {modes.map(m => (
              <button key={m.id} type="button" className="option" aria-pressed={answerMode === m.id} onClick={() => setAnswerMode(m.id)}>
                <span className="option-icon">{m.icon}</span>
                <span className="pr-6">
                  <span className="block font-bold text-[15px] text-ink">{m.title}</span>
                  <span className="block mt-0.5 text-[13px] leading-snug text-slate-500">{m.desc}</span>
                </span>
                <span className="option-check">{check}</span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="exam-heading" data-tour="exam-types">
          <h2 id="exam-heading" className="font-display text-lg font-bold text-ink mb-3">選擇測驗</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">

            {/* 標準模擬考 */}
            <article className="card p-6 flex flex-col">
              <h3 className="font-display text-xl font-bold text-ink">標準模擬考</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">從全部題庫抽題，相同答案只出一張圖，優先出你還沒看過的題目。最接近正式跑考。</p>
              <dl className="mt-5 mb-6 divide-y divide-[var(--ui-line-2)] border-y border-[var(--ui-line-2)] text-sm">
                <div className="flex justify-between py-2.5"><dt className="text-slate-500">範圍</dt><dd className="text-ink font-medium">寄生蟲與病媒 90%、中間宿主約 9%</dd></div>
                <div className="flex justify-between py-2.5"><dt className="text-slate-500">題數</dt><dd className="text-ink font-bold tnum">{maxStandardCount} 題</dd></div>
                <div className="flex justify-between py-2.5"><dt className="text-slate-500">每題</dt><dd className="text-ink font-medium tnum">20 秒</dd></div>
              </dl>
              <button onClick={startStandardExam} disabled={maxStandardCount === 0} className="btn btn-primary btn-lg btn-block mt-auto">
                <PlayIcon />開始模擬考
              </button>
            </article>

            {/* 自訂範圍 */}
            <article className="card p-6 flex flex-col">
              <h3 className="font-display text-xl font-bold text-ink">自訂範圍</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">只練某一類，題數自己選。</p>

              <fieldset className="mt-5">
                <legend className="text-[13px] font-bold text-slate-500 mb-2">類別</legend>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="chip" aria-pressed={selectedCategory === 'All'} onClick={() => setSelectedCategory('All')}>
                    全部 <span className="chip-count tnum">{fullPool.length}</span>
                  </button>
                  {orderedUniqueCategories.map(catName => (
                    <button key={catName} type="button" className="chip" aria-pressed={selectedCategory === catName} onClick={() => setSelectedCategory(catName)}>
                      {catName} <span className="chip-count tnum">{fullPool.filter(q => matchCategory(q.category, catName)).length}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-4 mb-6">
                <legend className="text-[13px] font-bold text-slate-500 mb-2">題數</legend>
                <div className="flex flex-wrap gap-2">
                  {[10, 20, 30, 40, 50].map(num => (
                    <button key={num} type="button" className="chip tnum" aria-pressed={customLimit === num} onClick={() => setCustomLimit(num)}>{num}</button>
                  ))}
                </div>
              </fieldset>

              <div className="mt-auto">
                <p className="text-sm text-slate-500 mb-3">
                  {maxCustomCount === 0
                    ? <span className="text-rose-500 font-medium">這個類別目前沒有題目</span>
                    : <>將出 <b className="text-ink tnum">{maxCustomCount}</b> 題，優先出沒看過的</>}
                </p>
                <button onClick={startCustomExam} disabled={maxCustomCount === 0} className="btn btn-primary btn-lg btn-block">
                  <PlayIcon />開始自訂測驗
                </button>
              </div>
            </article>

            {/* 錯題重考 */}
            <article className="card p-6 flex flex-col">
              <h3 className="font-display text-xl font-bold text-ink">錯題重考</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">從錯題本抽題，最快被忘記的題目優先。複習時間由記憶模型 FSRS 排定：答錯很快再考，答對間隔拉長，記牢後自動移出。</p>

              {mistakeQuestions.length > 0 && (
                <fieldset className="mt-5 mb-6">
                  <legend className="text-[13px] font-bold text-slate-500 mb-2">題數</legend>
                  <div className="flex flex-wrap gap-2">
                    {[10, 20, 30, 40, 50].map(num => (
                      <button key={num} type="button" className="chip tnum" aria-pressed={customMistakesLimit === num} onClick={() => setCustomMistakesLimit(num)}>{num}</button>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="mt-auto pt-5">
                <p className="text-sm text-slate-500 mb-3">
                  {mistakeQuestions.length === 0
                    ? '錯題本還是空的。考完一次並儲存紀錄後，答錯的題目會出現在這裡。'
                    : <>錯題本共 <b className="text-ink tnum">{mistakeQuestions.length}</b> 題，這次出 <b className="text-ink tnum">{maxMistakesCount}</b> 題{dueCount > 0 && <>；今天到期的 <b className="text-ink tnum">{dueCount}</b> 題會優先出</>}</>}
                </p>
                <button onClick={startMistakesExam} disabled={mistakeQuestions.length === 0} className="btn btn-secondary btn-lg btn-block">
                  <PlayIcon />開始錯題重考
                </button>
              </div>
            </article>
          </div>
        </section>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const isLast = currentIndex === questions.length - 1;
  const lowTime = timeLeft <= 5;
  const stationNo = String(currentIndex + 1).padStart(2, '0');

  return (
    <div className={`max-w-6xl mx-auto px-1 sm:px-2 mt-2 md:mt-4 mb-12 ${answerMode === 'handwriting' ? 'exam-write' : ''}`}>
      {guard.dialog}
      {/* Progress */}
      <div className="exam-progress card px-4 md:px-6 py-3 md:py-4 mb-4 md:mb-6 flex items-center gap-4 md:gap-6">
        <p className="text-[15px] text-slate-500 whitespace-nowrap">
          第 <b className="font-display text-xl md:text-2xl text-ink tnum">{stationNo}</b> 題
          <span className="mx-1.5 text-slate-700">/</span>
          <span className="tnum">共 {questions.length} 題</span>
        </p>
        <div className="flex-1 h-1.5 rounded-full bg-[var(--ui-line-2)] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={currentIndex + 1} aria-label="作答進度">
          <div className="h-full bg-brand-primary rounded-full transition-[width] duration-300" style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }} />
        </div>
      </div>

      <div className="exam-body grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-4 md:gap-6 items-stretch">
        {/* The slide */}
        <div className="exam-photo min-w-0 flex flex-col gap-2"><p className="text-ink font-bold">{lookup(currentQuestion.imageUrl)?.prompt}</p><motion.section
          key={currentIndex}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25 }}
          aria-label={`第 ${currentIndex + 1} 題的圖片`}
          className="slide flex-1 min-h-[300px] sm:min-h-[420px] lg:min-h-[560px]"
        >
          <div className="slide-label" aria-hidden="true">
            <span className="text-[12px] font-bold tracking-wide">第</span>
            <span className="slide-no tnum">{stationNo}</span>
            <span className="text-[12px] font-bold tracking-wide">題</span>
          </div>
          <div className="slide-field">
            <div className={`slide-timebar ${lowTime ? 'is-low' : ''}`}>
              <span style={{ width: `${(timeLeft / EXAM_DURATION) * 100}%` }} />
            </div>
            <div className="exam-frame absolute inset-0 flex items-center justify-center p-3 md:p-6 pt-5">
              {failedImageKey === qKey ? (
                <p role="alert" className="text-center text-[15px] leading-relaxed text-slate-400">
                  <AlertCircle size={32} className="mx-auto mb-2 text-amber-500" aria-hidden="true" />
                  這一題的圖片載入失敗。<br />請直接按「下一題」，考完可以把這題回報給管理員。
                </p>
              ) : (
                <BankImage
                  eager
                  src={currentQuestion.imageUrl}
                  alt={`第 ${currentIndex + 1} 題的考題圖片`}
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                  onLoad={() => beginClock(qKey)}
                  onError={() => { setFailedImageKey(qKey); beginClock(qKey); }}
                />
              )}
            </div>
          </div>
        </motion.section><Credit file={currentQuestion.imageUrl} exam/></div>

        {/* Answer column */}
        <aside className="exam-answer flex flex-col gap-4 min-w-0">
          <div className="exam-clock card px-5 py-4 flex items-center justify-between" aria-live="off">
            <span className="flex items-center gap-1">
              <b className="exam-clock-no text-ink text-[15px] tnum mr-1">{currentIndex + 1}／{questions.length}</b>
              <span className="text-[15px] text-slate-500">{activeDeadline === null ? '圖片載入中' : '剩餘時間'}</span>
              <BookmarkButton questionId={currentQuestion.id} className="ml-1" />
              <button
                type="button"
                onClick={() => setFlaggedIds(f => f.includes(currentQuestion.id) ? f.filter(x => x !== currentQuestion.id) : [...f, currentQuestion.id])}
                aria-pressed={flaggedIds.includes(currentQuestion.id)}
                title="標記這張照片需要更正（交卷後再寫原因）"
                aria-label="標記這張照片需要更正"
                className={`w-9 h-9 rounded-lg grid place-items-center ${flaggedIds.includes(currentQuestion.id) ? 'text-amber-500 bg-[var(--ui-warn-tint)]' : 'text-slate-500 hover:text-ink hover:bg-[var(--ui-hover)]'}`}
              >
                <Flag size={17} fill={flaggedIds.includes(currentQuestion.id) ? 'currentColor' : 'none'} />
              </button>
            </span>
            <span className={`font-display font-bold leading-none tnum ${lowTime ? 'text-rose-500' : 'text-ink'}`}>
              <span className="exam-clock-time text-5xl">{timeLeft}</span>
              <span className="text-lg ml-1 text-slate-500 font-sans font-medium">秒</span>
            </span>
          </div>

          <div className="exam-pad card p-5 flex-1 flex flex-col gap-3">
            {answerMode === 'paper' && (
              <>
                <h3 className="font-display text-lg font-bold text-ink">寫在紙上</h3>
                <p className="text-[15px] leading-relaxed text-slate-400">
                  觀察圖片後，把答案寫在紙上的第 <b className="font-display text-3xl text-ink tnum align-[-2px] mx-0.5">{currentIndex + 1}</b> 題。
                </p>
                <p className="mt-auto text-[13px] text-slate-500">交卷後會顯示正確答案，由你自己勾選對錯。</p>
              </>
            )}

            {answerMode === 'typing' && (
              <>
                <label htmlFor={`typing-input-${currentQuestion.id}`} className="font-display text-lg font-bold text-ink">你的答案</label>
                <input
                  id={`typing-input-${currentQuestion.id}`}
                  key={`typing-input-${currentQuestion.id}`}
                  type="text"
                  value={typedAnswers[currentQuestion.id] || ''}
                  onChange={(e) => setTypedAnswers({ ...typedAnswers, [currentQuestion.id]: e.target.value })}
                  onKeyDown={(e) => {
                    // Enter that only confirms an IME candidate (注音 / 拼音) must not skip the question
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229 && !e.repeat) pressNext();
                  }}
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="請輸入名稱或關鍵字"
                  className="w-full h-14 px-4 rounded-xl border-[1.5px] border-[var(--ui-field)] bg-surface text-lg text-ink placeholder:text-slate-700 focus:outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
                <p className="text-[13px] leading-relaxed text-slate-500">依上方題意作答。學名或英文 2 分、中文 1 分，僅有中文或主題題答對 2 分。按 Enter 到下一題。</p>
              </>
            )}

            {answerMode === 'handwriting' && (
              <>
                <div className="exam-pad-head flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-ink">你的答案</h3>
                  <button type="button" onClick={clearCanvas} className="btn btn-danger-quiet">清除重寫</button>
                </div>
                <div className="rounded-xl overflow-hidden border-[1.5px] border-[var(--ui-field)] bg-surface">
                  <canvas
                    id={`handwriting-canvas-${currentQuestion.id}`}
                    aria-label="手寫作答區"
                    className="block w-full h-44 cursor-crosshair touch-none"
                    style={{ backgroundImage: 'linear-gradient(var(--ui-line-3) 1px, transparent 1px)', backgroundSize: '100% 44px', backgroundPosition: '0 30px' }}
                  />
                </div>
                <p className="exam-hint text-[13px] leading-relaxed text-slate-500">{'學名或中文名擇一，寫在同一行。'}</p>
              </>
            )}
          </div>

          <div className="flex gap-2">
            {answerMode === 'handwriting' && <button type="button" onClick={clearCanvas} className="exam-clear btn btn-secondary shrink-0">清除重寫</button>}
            <button onClick={pressNext} onKeyDown={e => { if (e.repeat) e.preventDefault(); }} className="btn btn-primary btn-lg btn-block">
              {isLast ? '交卷，看結果' : '下一題'}
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          </div>
          <p className="exam-hint text-center text-[13px] text-slate-500 -mt-1">時間到會自動換下一題</p>
          {!isLast && (
            <div className="exam-early flex justify-center">{confirmFinishAt === currentIndex ? (
              <div className="flex items-center justify-center gap-2 text-[13px]">
                <span className="text-slate-500">後面 {questions.length - currentIndex - 1} 題會算未作答，確定交卷？</span>
                <button type="button" onClick={finishExam} className="btn btn-danger-quiet h-9 px-3">確定交卷</button>
                <button type="button" onClick={() => setConfirmFinishAt(null)} className="btn btn-quiet h-9 px-3">取消</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmFinishAt(currentIndex)} className="btn btn-quiet h-9 text-[13px]">提前交卷</button>
            )}</div>
          )}
        </aside>
      </div>
    </div>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M7 6V18L17 12L7 6Z" />
    </svg>
  );
}
