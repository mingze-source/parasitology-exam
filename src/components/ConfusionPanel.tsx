import {BankImage,thumbOf} from '../BankImage'
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Shuffle } from 'lucide-react';
import { ExamResult } from '../types';
import { getAllQuestions } from '../lib/questionCache';
import { buildSpeciesList, identifySpecies, speciesKey, parseParasiteNames, type Species } from '../lib/grading';
import { ScientificText } from './ScientificText';

interface Pair { from: string; to: string; fromLabel: string; toLabel: string; count: number; images: string[] }

function labelOf(answer: string) {
  const { chineseName, scientificName } = parseParasiteNames(answer);
  return [chineseName, scientificName].filter(Boolean).join(' ') || answer;
}

/**
 * "Which parasites do I mix up most?" Built from typed / handwritten answers
 * saved with each exam: for every wrong answer we look up which species the
 * student actually wrote, then count (correct → written) pairs.
 */
export default function ConfusionPanel({ results }: { results: ExamResult[] }) {
  const [species, setSpecies] = useState<Species[] | null>(null);

  useEffect(() => {
    getAllQuestions()
      .then(qs => setSpecies(buildSpeciesList(qs.map((q: any) => q.answer).filter(Boolean))))
      .catch(() => setSpecies([]));
  }, []);

  const data = useMemo(() => {
    if (!species) return null;
    const pairs = new Map<string, Pair>();
    let wrongWritten = 0;
    let identified = 0;
    for (const r of results as any[]) {
      if (!r.questions || !r.gradedResults || !r.userTranscriptions || r.answerMode === 'paper') continue;
      for (const q of r.questions) {
        if (r.gradedResults[q.id]) continue;
        const written = String(r.userTranscriptions[q.id] || '').trim();
        if (!written) continue;
        wrongWritten++;
        const guess = identifySpecies(written, species);
        const from = speciesKey(q.answer);
        if (!guess || guess.key === from) continue;
        identified++;
        const k = `${from}→${guess.key}`;
        const p = pairs.get(k) || { from, to: guess.key, fromLabel: labelOf(q.answer), toLabel: guess.label, count: 0, images: [] };
        p.count++;
        if (q.imageUrl?.startsWith('/media/') && p.images.length < 3 && !p.images.includes(q.imageUrl)) p.images.push(q.imageUrl);
        pairs.set(k, p);
      }
    }
    const top = [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, 10);
    return { top, wrongWritten, identified };
  }, [results, species]);

  return (
    <section aria-labelledby="confusion-heading" className="mb-6">
      <div className="mb-3">
        <h2 id="confusion-heading" className="font-display text-2xl font-bold text-ink flex items-center gap-2">
          <Shuffle size={20} className="text-brand-primary" aria-hidden="true" />最常搞混的蟲
        </h2>
        <p className="mt-1 text-[13px] text-slate-500">
          從打字與手寫作答中，找出「看到 A 卻寫成 B」的組合。紙本作答沒有留下文字，不列入。
        </p>
      </div>

      {!data ? (
        <div className="card p-6 text-sm text-slate-500">分析中…</div>
      ) : data.top.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          {data.wrongWritten === 0
            ? '還沒有可分析的資料。用「打字作答」或「螢幕手寫」考完並儲存，就會開始累積。'
            : `目前 ${data.wrongWritten} 筆答錯的作答裡，沒有寫成其他蟲名的情況（多半是空白、拼錯或只寫對一半）。`}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ol className="divide-y divide-[var(--ui-line-3)]">
            {data.top.map((p, i) => (
              <li key={`${p.from}-${p.to}`} className="px-4 md:px-6 py-3.5 flex items-center gap-3 md:gap-4">
                <span className="w-6 shrink-0 text-center font-display font-bold text-slate-500 tnum">{i + 1}</span>
                <span className="hidden sm:flex -space-x-3 shrink-0" aria-hidden="true">
                  {p.images.slice(0, 2).map(src => (
                    <BankImage key={src} src={thumbOf(src)} alt="" referrerPolicy="no-referrer" className="w-11 h-11 rounded-lg object-cover border-2 border-[var(--ui-surface)] bg-[var(--ui-surface-3)]" />
                  ))}
                </span>
                <span className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5">
                  <span className="min-w-0">
                    <span className="block text-[12px] text-slate-500">正確答案</span>
                    <span className="block font-bold text-ink truncate"><ScientificText text={p.fromLabel} /></span>
                  </span>
                  <ArrowRight size={16} className="hidden md:block text-slate-600" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-[12px] text-slate-500">你寫成</span>
                    <span className="block font-bold text-rose-500 truncate"><ScientificText text={p.toLabel} /></span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="font-display text-2xl font-bold text-ink tnum">{p.count}</span>
                  <span className="text-[13px] text-slate-500"> 次</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="px-4 md:px-6 py-3 text-[12px] text-slate-500 border-t border-[var(--ui-line-3)] bg-[var(--ui-surface-2)]">
            共分析 {data.wrongWritten} 筆答錯的打字／手寫作答，其中 {data.identified} 筆寫成了題庫裡的另一種蟲。
          </p>
        </div>
      )}
    </section>
  );
}
