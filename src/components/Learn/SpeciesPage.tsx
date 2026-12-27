import {Credit} from '../Gallery';
import { range } from '../../learn/range';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Star, Play, PenLine, Layers, Loader2, ImagePlus, Trash2, FileText, Settings2, ArrowLeftRight, Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getCards, getCompare, getQuestions, getSpecies, useAsync } from '../../learn/api';
import { useLearn } from '../../learn/context';
import type { Part, SpeciesDoc, TabId } from '../../learn/types';
import { Blocks, PhotoPrefsContext } from './Blocks';
import { RichText, Sci } from './RichText';
import { SecureImage } from './SecureImage';
import { InteractiveCycle, SceneCycle, StepChain } from './LifeCycle';
import { SourceLabel } from './SourceLabel';
import {
  addUserPhoto, deleteUserPhoto, emptyNote, markViewed, saveLearnNote, useLearnNotes, useUserPhotos,
} from '../../learn/userData';
import { getAllQuestions } from '../../lib/questionCache';
import { shuffle } from '../../lib/shuffle';
import { matchSpecies } from '../../learn/match';
import { secId, unitNumber } from '../../learn/outline';
import { ErrorState, LoadingState } from './LearnLayout';
import { ChapterFooter, ChapterHero, NoteBox, PrevNext, SectionPills, SectionTitle, usePageOutline } from './Chapter';
import { SpeciesQuiz } from './SpeciesQuiz';
import { MalariaKey } from './MalariaKey';
import { SpeciesPortrait } from './Portrait';

type SecKey = TabId | 'confusion' | 'exam' | 'mine';
const SECTIONS: { key: SecKey; zh: string; short: string; en: string }[] = [
  { key: 'overview', zh: '概述', short: '概述', en: 'Overview' },
  { key: 'morph', zh: '形態辨識', short: '形態', en: 'Morphology' },
  { key: 'lifecycle', zh: '生活史', short: '生活史', en: 'Life Cycle' },
  { key: 'clinical', zh: '致病與臨床', short: '臨床', en: 'Pathogenesis & Clinical' },
  { key: 'diagnosis', zh: '診斷與治療', short: '診斷', en: 'Diagnosis & Treatment' },
  { key: 'confusion', zh: '易混淆', short: '易混淆', en: 'Differential' },
  { key: 'exam', zh: '考點與練習', short: '考點', en: 'High-Yield & Practice' },
  { key: 'mine', zh: '我的筆記與圖片', short: '我的', en: 'My Notes' },
];
const sectionId = (k: SecKey) => `sec-${k}`;

/** `under` is the heading right above; a part with the same title does not repeat it. */
function PartsView({ parts, empty, under }: { parts: Part[]; empty?: string; under?: string }) {
  if (!parts.length) return empty ? <p className="text-slate-500 text-[15px]">{empty}</p> : null;
  return (
    <div className="flex flex-col gap-4">
      {parts.map((p, i) => (
        <section key={i} aria-label={p.title}>
          {p.title !== under && <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <SectionTitle id={secId(p.title)} level={3}><Sci text={p.title} />{p.star ? <span className="ml-1" aria-label="考試重點">⭐</span> : null}</SectionTitle>
            {p.shared && <span className="text-[12px] font-bold text-violet-500 rounded-md border border-[var(--ui-line)] px-1.5 h-5 inline-flex items-center">共通內容</span>}
          </div>}
          <Blocks blocks={p.blocks} />
        </section>
      ))}
    </div>
  );
}

export default function SpeciesPage() {
  const { id = '' } = useParams();
  const { index, byId, isAdmin } = useLearn();
  const { data: doc, error, loading, reload } = useAsync(() => getSpecies(id), [id]);
  const { map: notes } = useLearnNotes();
  const note = notes.get(id) || emptyNote(id);
  const [manage, setManage] = useState(false);
  useEffect(() => setManage(false), [id]);
  const navigate = useNavigate();

  useEffect(() => { if (doc) markViewed(id); }, [doc, id]);
  useEffect(() => { if (doc) document.title = `${doc.zh}｜學習區｜寄生蟲學跑考`; return () => { document.title = '寄生蟲學跑考模擬器'; }; }, [doc]);

  const hidden = useMemo(() => new Set(note.hiddenPhotos), [note.hiddenPhotos]);
  const toggleHidden = async (file: string) => {
    const next = hidden.has(file) ? note.hiddenPhotos.filter(f => f !== file) : [...note.hiddenPhotos, file];
    try { await saveLearnNote(id, { hiddenPhotos: next }); } catch { toast.error('儲存失敗，請確認資料庫規則已發布'); }
  };

  const parts = (t: TabId) => (doc && doc.id === id ? doc.parts.filter(p => p.tab === t) : []);
  const shown = doc && doc.id === id
    ? SECTIONS.filter(s => !(['morph', 'clinical', 'diagnosis'] as SecKey[]).includes(s.key) || parts(s.key as TabId).length > 0)
    : null;
  usePageOutline(shown ? shown.map(s => ({ id: sectionId(s.key), label: s.zh, short: s.short })) : null);

  // Old links used ?tab=…; send them to the matching section.
  useEffect(() => {
    if (!doc) return;
    const tab = new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab');
    if (tab) setTimeout(() => document.getElementById(sectionId(tab as SecKey))?.scrollIntoView(), 80);
  }, [doc]);

  // While the next species loads, useAsync still holds the previous one.
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!doc || doc.id !== id || !shown) return loading ? <LoadingState /> : <ErrorState error={error} onRetry={reload} />;

  const summary = byId.get(id);
  const unit = index?.units.find(u => u.id === doc.unit);
  const num = index && unit ? unitNumber(index, unit.id) : undefined;

  const body: Record<SecKey, React.ReactNode> = {
    overview: <Overview doc={doc} note={note.note} tags={note.tags} />,
    morph: (
      <>
        {doc.malaria && <div className="mb-6"><MalariaKey /></div>}
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button onClick={() => setManage(m => !m)} aria-pressed={manage} className="btn btn-secondary h-9 px-3 text-[13px]"><Settings2 size={15} />{manage ? '完成' : '管理我的圖片'}</button>
          <span className="text-[13px] text-slate-500">{manage ? '按照片右下角「隱藏」，這張就不會出現在你的圖鑑（只影響你自己）。' : '點選照片即可放大，圖片下方可查看來源。'}</span>
        </div>
         {!doc.parts.some(p=>p.blocks.some(b=>b.type==='figure'))&&<p className="card p-4 my-4 text-sm text-slate-400">新圖庫尚無此物種的對應照片。請參閱下方教材或<a className="underline" href="#/learn/gallery">瀏覽全部圖片</a>。</p>}
          {isAdmin&&<Link className="btn btn-secondary mb-4" to={'/admin?species='+id}><ImagePlus size={16}/>新增題圖</Link>}
          <PartsView parts={parts('morph')} />
      </>
    ),
    lifecycle: <LifeCycleTab doc={doc} />,
    clinical: <PartsView parts={parts('clinical')} under="致病與臨床" />,
    diagnosis: <PartsView parts={parts('diagnosis')} under="診斷與治療" />,
    confusion: <ConfusionTab doc={doc} />,
    exam: <ExamTab doc={doc} />,
    mine: <MineTab speciesId={id} />,
  };

  return (
    <PhotoPrefsContext.Provider value={{ hidden, manage, toggleHidden, hotspots: doc.hotspots, highlightColumn: doc.malaria?.column }}>
      <article key={doc.id}>
        <ChapterHero
          eyebrow={`Chapter ${num ?? ''} · ${doc.group} · ${doc.family}`}
          num={num}
          art={<SpeciesPortrait species={doc.id} unit={doc.unit} />}
          title={<>{doc.zh}{doc.star && <span className="ml-2 text-2xl align-middle" title="考試常考">⭐</span>}</>}
          sub={<i className="sci">{doc.latin}</i>}
        >
          <div className="flex flex-wrap gap-2 learn-hero-actions">
            <PracticeExamButton speciesId={id} />
            <button onClick={() => navigate(`/learn/practice?species=${id}`)} className="btn btn-secondary h-9 px-3 text-[13px]"><PenLine size={15} />筆試題{summary ? `（${summary.questions}）` : ''}</button>
            <button onClick={() => navigate(`/learn/cards?species=${id}`)} className="btn btn-secondary h-9 px-3 text-[13px]"><Layers size={15} />速記卡{summary ? `（${summary.cards}）` : ''}</button>
            <KeyReviewButton speciesId={id} on={note.keyReview} />
          </div>
        </ChapterHero>
        {unit && (
          <p className="mt-3 text-[13px] text-slate-500">
            <Link to={`/learn/u/${unit.id}`} className="hover:text-ink underline underline-offset-2">{unit.week ? `${unit.week} ` : ''}{unit.title}</Link>
            {doc.aliases.length > 0 && <> ・也稱：<Sci text={doc.aliases.slice(0, 8).join('、')} /></>}
          </p>
        )}

        <SectionPills />
        {shown.map(s => (
          <section key={s.key} aria-labelledby={sectionId(s.key)}>
            <SectionTitle id={sectionId(s.key)} en={s.en}>{s.zh}</SectionTitle>
            {body[s.key]}
          </section>
        ))}

        <PrevNext kind="species" id={doc.id} />
        <ChapterFooter />
      </article>
    </PhotoPrefsContext.Provider>
  );
}

function Overview({ doc, note, tags }: { doc: SpeciesDoc; note: string; tags: string[] }) {
  const entries = Object.entries(doc.quick);
  const tagGroups: [string, string][] = [['route', '感染途徑'], ['specimen', '檢體'], ['host', '宿主／病媒'], ['drug', '藥物']];
  return (
    <div className="flex flex-col gap-4">
      {entries.length > 0 && (
        <NoteBox tone="key" className="!my-0">
          <p className="mb-1.5">{doc.malaria ? '本頁的速查表取自四種瘧原蟲的比較表：' : `先抓住這幾點，${doc.zh}就能串起來：`}</p>
          <ul className="list-disc pl-5 flex flex-col gap-1 marker:text-[var(--learn-key)]">
            {entries.map(([k, v]) => <li key={k}><b className="text-ink">{k}</b>：<span className="text-slate-400"><Sci text={v} /></span></li>)}
          </ul>
        </NoteBox>
      )}
      {(tagGroups.some(([k]) => doc.tags[k]?.length) || tags.length > 0) && (
        <section aria-label="標籤" className="flex flex-col gap-2">
          {tagGroups.filter(([k]) => doc.tags[k]?.length).map(([k, label]) => (
            <p key={k} className="flex flex-wrap items-center gap-1.5 text-[13px]"><span className="text-slate-500 w-20 shrink-0">{label}</span>
              {doc.tags[k].map(t => <Link key={t} to={`/learn/library?tag=${encodeURIComponent(t)}`} className="h-7 px-2.5 inline-flex items-center rounded-full border border-[var(--ui-field)] text-slate-400 hover:text-ink">{t}</Link>)}
            </p>
          ))}
          {tags.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-[13px]"><span className="text-slate-500 w-20 shrink-0">我的標籤</span>
              {tags.map(t => <span key={t} className="h-7 px-2.5 inline-flex items-center rounded-full bg-[var(--ui-accent-tint)] text-brand-primary font-bold">{t}</span>)}
            </p>
          )}
        </section>
      )}
      {note && (
        <NoteBox tone="exam" label="我的筆記" className="!my-0"><p className="whitespace-pre-wrap">{note}</p></NoteBox>
      )}
      <PartsView parts={doc.parts.filter(p => p.tab === 'overview')} under="概述" />
    </div>
  );
}

function LifeCycleTab({ doc }: { doc: SpeciesDoc }) {
  const lc = doc.lifecycle;
  const parts = doc.parts.filter(p => p.tab === 'lifecycle');
  return (
    <div className="flex flex-col gap-8">
      {lc.chains.length > 0 && (
        <section aria-label="生活史圖">
          <div className="flex flex-col gap-10">{lc.chains.slice(0, 4).map((c, i) => (
            lc.scenes?.[i]
              ? <SceneCycle key={i} steps={c} scene={lc.scenes[i]} label={lc.chainLabels?.[i]} />
              : <StepChain key={i} steps={c} />
          ))}</div>
          <p className="mt-3 text-[12px] text-slate-600">步驟依筆記內容整理；插圖為本站自繪的示意圖，大小不成比例。</p>
        </section>
      )}
      {lc.interactive && <InteractiveCycle cycle={lc.interactive} speciesId={doc.id} />}
      <PartsView parts={parts} empty={lc.figure ? undefined : '這一種的生活史寫在「概述」與其他分頁的段落中。'} />
      {lc.figure && !parts.some(p => p.blocks.some(b => b.type === 'figure' && b.file === lc.figure)) && (
        <section>
          <h3 className="font-display text-[17px] font-bold text-[var(--learn-key)] mb-2">生活史圖</h3>
          <div className="rounded-xl border border-[var(--ui-line)] bg-[#FFFFFF] max-w-2xl overflow-hidden">
            <SecureImage file={lc.figure} alt={lc.caption || '生活史圖'} className="w-full" />
          </div>
          <p className="mt-2 text-[13px] text-slate-400"><Sci text={(lc.caption || '').replace(/（(?:本|自編)筆記[^）]*）\s*$/, '')} /></p>
          <SourceLabel source={lc.source} />
        </section>
      )}
    </div>
  );
}

function ConfusionTab({ doc }: { doc: SpeciesDoc }) {
  const { byId } = useLearn();
  const { data: compare } = useAsync(getCompare, []);
  const pairs = (compare?.pairs || []).filter(p => p.aSpecies.includes(doc.id) || p.bSpecies.includes(doc.id));
  const eggs = (compare?.eggs || []).filter(e => e.species === doc.id);
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="sim-h">
        <h3 id="sim-h" className="font-display text-[17px] font-bold text-[var(--learn-key)] mb-3">長得像、容易搞混的蟲</h3>
        {doc.similar.length === 0 ? <p className="text-slate-500">筆記沒有列出容易混淆的蟲種。</p> : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {doc.similar.map(sid => {
              const s = byId.get(sid);
              if (!s) return null;
              return (
                <li key={sid} className="card p-3 flex gap-3 items-center">
                  {s.thumb ? <SecureImage file={s.thumb} alt={s.zh} fit="cover" className="w-16 h-16 rounded-lg shrink-0" /> : <span className="w-16 h-16 rounded-lg bg-[var(--ui-label)] shrink-0" />}
                  <span className="min-w-0 flex-1">
                    <Link to={`/learn/s/${sid}`} className="font-bold text-ink hover:underline">{s.zh}</Link>
                    <Credit file={s.thumb} short/><span className="block text-[13px] text-slate-500 truncate"><i className="sci">{s.latin}</i></span>
                  </span>
                  <Link to={`/learn/compare?a=${doc.id}&b=${sid}`} className="btn btn-quiet h-9 px-2.5 text-[13px] shrink-0"><ArrowLeftRight size={15} />並排比較</Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {pairs.length > 0 && (
        <section aria-labelledby="pairs-h">
          <h3 id="pairs-h" className="font-display text-[17px] font-bold text-[var(--learn-key)] mb-3">筆記裡的「易混淆概念比較」</h3>
          <div className="overflow-x-auto rounded-xl border border-[var(--ui-line)]">
            <table className="w-full text-[14px] min-w-[520px]">
              <thead><tr className="bg-[#1F3A5F] text-[#FFFFFF]"><th className="text-left px-3 py-2">概念 A</th><th className="text-left px-3 py-2">概念 B</th><th className="text-left px-3 py-2">差異</th></tr></thead>
              <tbody>{pairs.map((p, i) => (
                <tr key={i} className="border-t border-[var(--ui-line-2)] align-top">
                  <th scope="row" className="text-left px-3 py-2 font-bold text-ink"><Sci text={p.a} /></th>
                  <td className="px-3 py-2 font-bold text-ink"><Sci text={p.b} /></td>
                  <td className="px-3 py-2 text-slate-400"><Sci text={p.diff} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
      {eggs.length > 0 && (
        <p className="text-[14px] text-slate-400">大小：{eggs.map(e => `${e.name} ${range(e.length)}${e.width ? ` × ${range(e.width)}` : ''} µm`).join('；')}。
          <Link to={`/learn/compare?tool=ruler&focus=${doc.id}`} className="ml-1 underline underline-offset-2 text-ink">放到蟲卵大小尺上比較</Link></p>
      )}
    </div>
  );
}

function ExamTab({ doc }: { doc: SpeciesDoc }) {
  const navigate = useNavigate();
  const { data: qs } = useAsync(getQuestions, []);
  const { data: cards } = useAsync(getCards, []);
  const mine = (qs || []).filter(q => q.species.includes(doc.id));
  const variants = (cards?.variants || []).filter(v => v.species.includes(doc.id));
  const myCards = (cards?.cards || []).filter(c => c.species.includes(doc.id));
  const count = (k: string) => mine.filter(q => q.kind === k).length;
  return (
    <div className="flex flex-col gap-8">
      <SpeciesQuiz doc={doc} />
      {doc.stars.length > 0 && (
        <NoteBox tone="exam" label="國考常考整理 High-Yield（筆記標 ⭐ 處）" className="!my-0">
          <ul className="list-disc pl-5 flex flex-col gap-1.5 marker:text-[#D99A2B]">
            {doc.stars.map((s, i) => (
              <li key={i}><b className="text-ink">{s.part}</b>：<span className="text-slate-400"><RichText runs={s.runs} /></span></li>
            ))}
          </ul>
        </NoteBox>
      )}
      <section aria-labelledby="practice-h" className="card p-5">
        <h3 id="practice-h" className="font-display text-[17px] font-bold text-[var(--learn-key)]">練習</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-center">
          {[['national', '國考題'], ['predicted', '預測題']].map(([k, l]) => (
            <div key={k} className="rounded-xl bg-[var(--ui-surface-2)] py-3"><dt className="text-[12px] text-slate-500">{l}</dt><dd className="text-2xl font-bold text-ink tnum">{qs ? count(k) : '…'}</dd></div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button disabled={!mine.length} onClick={() => navigate(`/learn/practice?species=${doc.id}`)} className="btn btn-primary h-10"><PenLine size={16} />練這 {mine.length} 題筆試題</button>
          <button disabled={!myCards.length} onClick={() => navigate(`/learn/cards?species=${doc.id}`)} className="btn btn-secondary h-10"><Layers size={16} />複習 {myCards.length} 張速記卡</button>
          <PracticeExamButton speciesId={doc.id} />
        </div>
      </section>
      {variants.length > 0 && (
        <section aria-labelledby="var-h">
          <h3 id="var-h" className="font-display text-[17px] font-bold text-[var(--learn-key)] mb-2"><Sparkles size={18} className="inline -mt-1 mr-1 text-amber-500" />國考可能怎麼變</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-[15px] leading-relaxed text-slate-400">
            {variants.map(v => <li key={v.id}><Sci text={v.text} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function PracticeExamButton({ speciesId }: { speciesId: string }) {
  const { index } = useLearn();
  const navigate = useNavigate();
  const [qs, setQs] = useState<any[] | null>(null);
  useEffect(() => {
    if (!index) return;
    let alive = true;
    getAllQuestions().then(all => { if (alive) setQs(all.filter(q => matchSpecies(q.answer, index) === speciesId)); }).catch(() => alive && setQs([]));
    return () => { alive = false; };
  }, [index, speciesId]);
  return (
    <button disabled={!qs || qs.length === 0}
      onClick={() => navigate('/exam', { state: { examMode: 'cram', questions: shuffle(qs!).slice(0, 50) } })}
      className="btn btn-primary h-10" title={qs && qs.length === 0 ? '跑考題庫裡還沒有這一種的照片' : undefined}>
      {qs === null ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />}練這隻的跑考題{qs ? `（${qs.length}）` : ''}
    </button>
  );
}

function KeyReviewButton({ speciesId, on }: { speciesId: string; on: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button disabled={busy} aria-pressed={on} onClick={async () => {
      setBusy(true);
      try { await saveLearnNote(speciesId, { keyReview: !on }); toast.success(on ? '已取消重點複習' : '已標成重點複習'); }
      catch { toast.error('儲存失敗，請確認資料庫規則已發布'); } finally { setBusy(false); }
    }} className={`btn h-10 ${on ? 'btn-secondary text-amber-500 border-[var(--ui-warn-line)]' : 'btn-secondary'}`}>
      <Star size={16} fill={on ? 'currentColor' : 'none'} />{on ? '重點複習中' : '標成重點複習'}
    </button>
  );
}

function MineTab({ speciesId }: { speciesId: string }) {
  const { map } = useLearnNotes();
  const cur = map.get(speciesId) || emptyNote(speciesId);
  const [text, setText] = useState(cur.note);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { setText(cur.note); }, [cur.note]);
  const save = async (patch: any) => {
    setSaving(true);
    try { await saveLearnNote(speciesId, patch); toast.success('已儲存'); }
    catch (e) { console.error(e); toast.error('儲存失敗，請確認資料庫規則已發布'); }
    finally { setSaving(false); }
  };
  return (
    <div className="flex flex-col gap-8">
      <section className="card p-5" aria-labelledby="mynote-h">
        <h3 id="mynote-h" className="font-display text-[17px] font-bold text-[var(--learn-key)] flex items-center gap-2"><FileText size={18} />我的辨識重點</h3>
        <p className="text-[13px] text-slate-500 mt-1">只有你看得到。可以寫自己認蟲的訣竅、老師上課補充的話。</p>
        <textarea value={text} onChange={e => setText(e.target.value)} maxLength={4000} rows={6}
          className="mt-3 w-full rounded-xl border border-[var(--ui-field)] bg-surface p-3 text-[15px] text-ink focus:outline-2 focus:outline-brand-primary"
          placeholder="例：核仁居中像牛眼；稀便才找得到活動體" />
        <div className="mt-2 flex justify-between items-center">
          <span className="text-[12px] text-slate-600 tnum">{text.length} / 4000</span>
          <button onClick={() => save({ note: text })} disabled={saving || text === cur.note} className="btn btn-primary h-10">{saving && <Loader2 size={16} className="animate-spin" />}儲存筆記</button>
        </div>
      </section>
      <section className="card p-5" aria-labelledby="mytag-h">
        <h3 id="mytag-h" className="font-display text-[17px] font-bold text-[var(--learn-key)]">我的特徵標籤</h3>
        <p className="text-[13px] text-slate-500 mt-1">在圖鑑可以用自己的標籤篩選，例如「4 核」「有卵蓋」「血片」。</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {cur.tags.map(t => (
            <span key={t} className="h-8 pl-3 pr-1 inline-flex items-center gap-1 rounded-full bg-[var(--ui-accent-tint)] text-brand-primary font-bold text-[13px]">
              {t}<button onClick={() => save({ tags: cur.tags.filter(x => x !== t) })} className="w-6 h-6 rounded-full grid place-items-center hover:bg-[var(--ui-hover)]" aria-label={`移除標籤 ${t}`}>×</button>
            </span>
          ))}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (tagInput.trim()) { save({ tags: [...cur.tags, tagInput.trim()] }); setTagInput(''); } }}>
          <input value={tagInput} onChange={e => setTagInput(e.target.value)} maxLength={30} placeholder="新增標籤" className="flex-1 h-10 rounded-xl border border-[var(--ui-field)] bg-surface px-3 text-[14px] text-ink" />
          <button className="btn btn-secondary h-10" disabled={!tagInput.trim()}>加入</button>
        </form>
      </section>
      <UserPhotos speciesId={speciesId} />
    </div>
  );
}

function UserPhotos({ speciesId }: { speciesId: string }) {
  const { map } = useUserPhotos();
  const photos = [...map.values()].filter(p => p.speciesId === speciesId);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const upload = async () => {
    if (!file || !source.trim()) return;
    setBusy(true);
    try { await addUserPhoto(speciesId, file, caption.trim(), source.trim()); setFile(null); setCaption(''); setSource(''); toast.success('已加入我的圖片'); }
    catch (e: any) { console.error(e); toast.error(e?.message?.includes('太大') ? e.message : '上傳失敗，請確認資料庫規則已發布'); }
    finally { setBusy(false); }
  };
  return (
    <section className="mt-10 card p-5" aria-labelledby="myphoto-h">
      <h3 id="myphoto-h" className="font-display text-[17px] font-bold text-[var(--learn-key)] flex items-center gap-2"><ImagePlus size={18} />我的圖片</h3>
      <p className="text-[13px] text-slate-500 mt-1">只有你看得到。例如實驗課自己拍的顯微鏡照片。請一定要寫來源。</p>
      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {photos.map(p => (
            <li key={p.id} className="rounded-xl border border-[var(--ui-line)] overflow-hidden bg-surface">
              <img src={p.dataUrl} alt={p.caption || '我的圖片'} className="w-full aspect-square object-cover" />
              <div className="p-2">
                {p.caption && <p className="text-[13px] text-ink">{p.caption}</p>}
                <p className="text-[12px] text-slate-500">圖片來源：{p.source}</p>
                <button onClick={() => deleteUserPhoto(p.id).catch(() => toast.error('刪除失敗'))} className="mt-1 text-[12px] text-rose-500 inline-flex items-center gap-1"><Trash2 size={12} />刪除</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <label className="sm:col-span-2 flex items-center gap-2 text-[14px] text-slate-400">
          <input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] || null)} className="text-[13px]" />
        </label>
        <input value={caption} onChange={e => setCaption(e.target.value)} maxLength={200} placeholder="說明（選填），例如：碘液染色、40×" className="h-10 rounded-xl border border-[var(--ui-field)] bg-surface px-3 text-[14px] text-ink" />
        <input value={source} onChange={e => setSource(e.target.value)} maxLength={200} placeholder="來源（必填），例如：自己拍攝，實驗課第 5 週玻片" className="h-10 rounded-xl border border-[var(--ui-field)] bg-surface px-3 text-[14px] text-ink" />
        <button onClick={upload} disabled={!file || !source.trim() || busy} className="btn btn-primary h-10 sm:col-span-2">{busy ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}加入我的圖片</button>
      </div>
    </section>
  );
}

