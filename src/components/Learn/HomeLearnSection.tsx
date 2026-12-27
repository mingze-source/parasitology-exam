import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, Trash2, Plus, Loader2, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { LearnProvider, useLearn } from '../../learn/context';
import { addAnnouncement, deleteAnnouncement, listAnnouncements, type Announcement } from '../../learn/userData';
import { toDate } from '../../lib/review';
import { DailyCard } from './LearnHome';
import SpecimenShelf from '../SpecimenShelf';

function Inner() {
  const { index, isAdmin } = useLearn();
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const load = () => listAnnouncements(3).then(setItems);
  useEffect(() => { load(); }, []);
  const add = async () => {
    setBusy(true);
    try { await addAnnouncement(title.trim(), body.trim()); setTitle(''); setBody(''); setAdding(false); load(); toast.success('公告已發布'); }
    catch { toast.error('發布失敗（需要管理員權限並發布最新資料庫規則）'); } finally { setBusy(false); }
  };
  return (
    <section aria-labelledby="learn-home-h" className="mt-16 md:mt-20" data-tour="home-learn">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h2 id="learn-home-h" className="font-display text-2xl md:text-3xl font-bold text-ink">學習區</h2>
          <p className="mt-1 text-sm text-slate-500">不只認得出長相，也懂這隻蟲的生活史、致病、診斷與治療。</p>
        </div>
        <Link to="/learn" className="btn btn-secondary h-10">打開學習區<ArrowRight size={16} /></Link>
      </div>
      {index && <><p className="mb-3 text-[15px] text-slate-400">每張圖代表一章，點圖就能打開那一章的筆記。</p><SpecimenShelf index={index} /></>}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4">
        {index ? <DailyCard index={index} /> : <div className="card min-h-[160px] grid place-items-center"><Loader2 className="animate-spin text-brand-primary" /></div>}
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-bold text-slate-500 flex items-center gap-1.5"><Megaphone size={15} />公告</p>
            <span className="flex gap-1">
              <button onClick={() => window.dispatchEvent(new Event('open-changelog'))} className="btn btn-quiet h-8 px-2 text-[12px]">更新日誌</button>
              {isAdmin && <button onClick={() => setAdding(a => !a)} className="btn btn-quiet h-8 px-2 text-[12px]"><Plus size={14} />新增</button>}
            </span>
          </div>
          {adding && (
            <div className="mt-3 flex flex-col gap-2">
              <input value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="標題" className="h-9 rounded-lg border border-[var(--ui-field)] bg-surface px-3 text-[14px] text-ink" />
              <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={2000} rows={3} placeholder="內容" className="rounded-lg border border-[var(--ui-field)] bg-surface p-3 text-[14px] text-ink" />
              <button onClick={add} disabled={busy || !title.trim()} className="btn btn-primary h-9 self-end text-[13px]">{busy && <Loader2 size={14} className="animate-spin" />}發布</button>
            </div>
          )}
          {items.length === 0 ? <p className="mt-3 text-[14px] text-slate-500">目前沒有公告。</p> : (
            <ul className="mt-3 flex flex-col gap-3">
              {items.map(a => (
                <li key={a.id} className="border-t border-[var(--ui-line-3)] pt-3 first:border-0 first:pt-0">
                  <p className="font-bold text-ink flex items-start justify-between gap-2">{a.title}
                    {isAdmin && <button onClick={() => deleteAnnouncement(a.id).then(load).catch(() => toast.error('刪除失敗'))} className="text-slate-500 hover:text-rose-500" aria-label="刪除公告"><Trash2 size={14} /></button>}
                  </p>
                  {a.body && <p className="mt-0.5 text-[14px] text-slate-400 whitespace-pre-wrap">{a.body}</p>}
                  <p className="mt-0.5 text-[12px] text-slate-600">{toDate(a.createdAt)?.toLocaleDateString('zh-TW')}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export default function HomeLearnSection() {
  return <LearnProvider><Inner /></LearnProvider>;
}
