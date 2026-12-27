import { Credit } from '../Gallery';
import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, X, ChevronDown, Star, Image as ImageIcon, PenLine } from 'lucide-react';
import { useLearn } from '../../learn/context';
import { useLearnNotes } from '../../learn/userData';
import { SecureImage } from './SecureImage';
import { GROUP_ORDER } from '../../learn/types';

const TAG_GROUPS: [string, string][] = [['route', '感染途徑'], ['specimen', '檢體'], ['host', '宿主／病媒'], ['drug', '藥物']];
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '').replace(/ü/g, 'u');

export default function Library() {
  const { index } = useLearn();
  const { map: notes } = useLearnNotes();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const groups = params.getAll('group');
  const families = params.getAll('family');
  const tags = params.getAll('tag');
  const myTags = params.getAll('mytag');
  const onlyKey = params.get('key') === '1';
  const sort = params.get('sort') || 'course';
  const [open, setOpen] = useState<string | null>(null);

  const update = (fn: (p: URLSearchParams) => void) => { const p = new URLSearchParams(params); fn(p); setParams(p, { replace: true }); };
  const toggle = (key: string, value: string) => update(p => {
    const cur = p.getAll(key); p.delete(key);
    (cur.includes(value) ? cur.filter(v => v !== value) : [...cur, value]).forEach(v => p.append(key, v));
  });

  const all = index?.species || [];
  const familyList = useMemo(() => {
    const m = new Map<string, { group: string; n: number }>();
    for (const s of all) m.set(s.family, { group: s.group, n: (m.get(s.family)?.n || 0) + 1 });
    return [...m.entries()].sort((a, b) => GROUP_ORDER.indexOf(a[1].group) - GROUP_ORDER.indexOf(b[1].group));
  }, [all]);
  const tagValues = useMemo(() => {
    const out: Record<string, Map<string, number>> = {};
    for (const [k] of TAG_GROUPS) out[k] = new Map();
    for (const s of all) for (const [k] of TAG_GROUPS) for (const t of s.tags[k] || []) out[k].set(t, (out[k].get(t) || 0) + 1);
    return out;
  }, [all]);
  const allMyTags = useMemo(() => [...new Set([...notes.values()].flatMap(n => n.tags))], [notes]);

  const list = useMemo(() => {
    const nq = norm(q);
    let r = all.filter(s => {
      if (groups.length && !groups.includes(s.group)) return false;
      if (families.length && !families.includes(s.family)) return false;
      // a tag from each chosen group must match (all chosen tags must match)
      for (const t of tags) if (!TAG_GROUPS.some(([k]) => (s.tags[k] || []).includes(t))) return false;
      const n = notes.get(s.id);
      for (const t of myTags) if (!n?.tags.includes(t)) return false;
      if (onlyKey && !n?.keyReview) return false;
      if (nq) {
        const hay = norm([s.zh, s.latin, ...s.aliases, s.family, ...(n?.tags || []), ...s.stages].join('|'));
        if (!hay.includes(nq)) return false;
      }
      return true;
    });
    if (sort === 'photos') r = [...r].sort((a, b) => b.photos - a.photos);
    if (sort === 'questions') r = [...r].sort((a, b) => b.questions - a.questions);
    if (sort === 'name') r = [...r].sort((a, b) => a.zh.localeCompare(b.zh, 'zh-Hant-TW-u-co-stroke'));
    return r;
  }, [all, q, groups.join(), families.join(), tags.join(), myTags.join(), onlyKey, sort, notes]);

  const activeCount = groups.length + families.length + tags.length + myTags.length + (onlyKey ? 1 : 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">寄生蟲圖鑑</h1>
          {<a className="text-brand-primary underline text-sm block mt-2" href="#/learn/gallery">查看全部跑考圖片，包含中間宿主與混淆物 →</a>}
          <Link className="text-brand-primary underline text-sm block mt-1" to="/learn/portraits">看 84 種蟲的插圖 →</Link>
          <p className="mt-1 text-[14px] text-slate-500">點照片看詳解；可以用名稱、學名、別名或自己的標籤搜尋。</p>
        </div>
        <label className="text-[13px] text-slate-500 flex items-center gap-2">排序
          <select value={sort} onChange={e => update(p => p.set('sort', e.target.value))} className="h-9 rounded-lg border border-[var(--ui-field)] bg-surface px-2 text-ink">
            <option value="course">課程順序</option><option value="name">名稱筆畫</option><option value="photos">照片數</option><option value="questions">題數</option>
          </select>
        </label>
      </div>

      <div className="mt-4 relative" data-tour="library-search">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input value={q} onChange={e => update(p => e.target.value ? p.set('q', e.target.value) : p.delete('q'))} placeholder="搜尋蟲名、學名、別名…"
          aria-label="搜尋圖鑑" className="w-full h-12 rounded-xl border border-[var(--ui-field)] bg-surface pl-10 pr-10 text-[15px] text-ink focus:outline-2 focus:outline-brand-primary" />
        {q && <button onClick={() => update(p => p.delete('q'))} className="absolute right-2 top-1/2 -translate-y-1/2 btn btn-quiet w-9 h-9 px-0" aria-label="清除搜尋"><X size={16} /></button>}
      </div>

      <section className="mt-4 card p-4" aria-label="篩選" data-tour="library-filter">
        <p className="text-[13px] text-slate-500">類別、科別可複選，符合其中一個即可；特徵與我的標籤複選時要全部符合。</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {GROUP_ORDER.map(g => (
            <button key={g} className="chip" aria-pressed={groups.includes(g)} onClick={() => toggle('group', g)}>{g}<span className="chip-count">{all.filter(s => s.group === g).length}</span></button>
          ))}
          <button className="chip" aria-pressed={onlyKey} onClick={() => update(p => onlyKey ? p.delete('key') : p.set('key', '1'))}><Star size={14} />重點複習</button>
        </div>
        {[['family', `科別／類群（${familyList.length}）`], ...TAG_GROUPS.map(([k, l]) => [k, `${l}（${tagValues[k].size}）`]), ...(allMyTags.length ? [['mytag', `我的標籤（${allMyTags.length}）`]] : [])].map(([key, label]) => (
          <div key={key} className="mt-3 border-t border-[var(--ui-line-3)] pt-3">
            <button onClick={() => setOpen(o => (o === key ? null : key))} aria-expanded={open === key} className="flex items-center gap-1 text-[14px] font-bold text-ink">
              <ChevronDown size={16} className={`transition-transform ${open === key ? '' : '-rotate-90'}`} />{label}
            </button>
            {open === key && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {key === 'family' && familyList.map(([f, v]) => <button key={f} className="chip" aria-pressed={families.includes(f)} onClick={() => toggle('family', f)}>{f}<span className="chip-count">{v.n}</span></button>)}
                {key === 'mytag' && allMyTags.map(t => <button key={t} className="chip" aria-pressed={myTags.includes(t)} onClick={() => toggle('mytag', t)}>{t}</button>)}
                {key !== 'family' && key !== 'mytag' && [...tagValues[key].entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => (
                  <button key={t} className="chip" aria-pressed={tags.includes(t)} onClick={() => toggle('tag', t)}>{t}<span className="chip-count">{n}</span></button>
                ))}
              </div>
            )}
          </div>
        ))}
        {activeCount > 0 && <button onClick={() => update(p => { ['group', 'family', 'tag', 'mytag', 'key'].forEach(k => p.delete(k)); })} className="mt-3 text-[13px] text-slate-500 underline underline-offset-2">清除 {activeCount} 個篩選條件</button>}
      </section>

      <p className="mt-5 text-[13px] text-slate-500" role="status">共 {list.length} 種</p>
      <ul className="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {list.map(s => {
          const n = notes.get(s.id);
          return (
            <li key={s.id}>
              <Link to={`/learn/s/${s.id}`} className="group block card overflow-hidden hover:border-[var(--ui-strong)] focus-visible:outline-2 focus-visible:outline-brand-primary">
                <div className="relative">
                  {s.thumb ? <SecureImage file={s.thumb} alt={`${s.zh}照片`} fit="cover" className="aspect-[4/3]" /> : <div className="aspect-[4/3] bg-[var(--ui-label)] grid place-items-center text-slate-600"><ImageIcon size={28} /></div>}
                  {n?.keyReview && <span className="absolute right-2 top-2 w-7 h-7 rounded-full bg-surface/95 grid place-items-center text-amber-500" title="重點複習"><Star size={15} fill="currentColor" /></span>}
                </div>
                <div className="p-3">
                  <Credit file={s.thumb} short/><p className="font-bold text-ink leading-snug">{s.zh}{s.star && <span className="ml-1 text-[12px]">⭐</span>}</p>
                  <p className="text-[13px] text-slate-500 truncate"><i className="sci">{s.latin}</i></p>
                  <p className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-slate-500">
                    <span>{s.family}</span>
                    {s.photos > 0 && <span className="inline-flex items-center gap-0.5"><ImageIcon size={12} />{s.photos}</span>}
                    {s.questions > 0 && <span className="inline-flex items-center gap-0.5"><PenLine size={12} />{s.questions}</span>}
                  </p>
                  {n?.tags.length ? <p className="mt-1 flex flex-wrap gap-1">{n.tags.slice(0, 3).map(t => <span key={t} className="text-[11px] px-1.5 rounded bg-[var(--ui-accent-tint)] text-brand-primary font-bold">{t}</span>)}</p> : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="mt-8 text-center text-slate-500">沒有符合條件的蟲。試試減少篩選條件。</p>}

      <section className="mt-12" aria-labelledby="topics-h">
        <h2 id="topics-h" className="font-display text-2xl font-bold text-ink">主題頁</h2>
        <p className="text-[14px] text-slate-500 mt-1">不屬於單一種蟲的內容：總論、檢驗技術、雜質、比較與總複習。</p>
        <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {index?.topics.map(t => (
            <li key={t.id}><Link to={`/learn/t/${t.id}`} className="block rounded-xl border border-[var(--ui-line)] bg-surface px-4 py-3 hover:border-[var(--ui-strong)]">
              <span className="font-bold text-ink">{t.title}</span>
            </Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
