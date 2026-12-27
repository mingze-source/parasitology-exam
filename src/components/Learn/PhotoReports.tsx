import {BankImage,thumbOf} from '../../BankImage'
import React, { useEffect, useState } from 'react';
import { Flag, Loader2, CheckCircle2, XCircle, Undo2, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteReport, listAllReports, listMyReports, setReportStatus, updateMyReport, type PhotoReport } from '../../learn/userData';
import { useLearn } from '../../learn/context';
import { SecureImage } from './SecureImage';
import { toDate } from '../../lib/review';

const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: '待處理', cls: 'text-amber-500 border-[var(--ui-warn-line)] bg-[var(--ui-warn-tint)]' },
  resolved: { label: '已更正', cls: 'text-emerald-500 border-[var(--ui-line)] bg-[var(--ui-accent-tint)]' },
  rejected: { label: '不需更正', cls: 'text-slate-500 border-[var(--ui-line)] bg-[var(--ui-surface-2)]' },
  withdrawn: { label: '已撤回', cls: 'text-slate-500 border-[var(--ui-line)] bg-[var(--ui-surface-2)]' },
};

function Thumb({ r }: { r: PhotoReport }) {
  if (r.targetType === 'figure') return <SecureImage file={r.imageUrl} alt="" fit="cover" className="w-20 h-20 rounded-lg shrink-0" />;
  return <BankImage src={thumbOf(r.imageUrl)} alt="" referrerPolicy="no-referrer" className="w-20 h-20 rounded-lg object-cover shrink-0 bg-[var(--ui-surface-3)]" />;
}

export default function PhotoReports() {
  const { isAdmin } = useLearn();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [list, setList] = useState<PhotoReport[] | null>(null);
  const [filter, setFilter] = useState<string>('open');
  const load = () => { setList(null); (scope === 'all' ? listAllReports() : listMyReports()).then(setList).catch(e => { console.error(e); setList([]); toast.error('讀取失敗，請確認資料庫規則已發布'); }); };
  useEffect(load, [scope]);

  const act = async (fn: () => Promise<void>, ok: string) => { try { await fn(); toast.success(ok); load(); } catch { toast.error('操作失敗'); } };
  const shown = (list || []).filter(r => filter === 'all' || r.status === filter);

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink flex items-center gap-2"><Flag size={28} className="text-amber-500" />圖片待更正</h1>
      <p className="mt-1 text-[14px] text-slate-500">測驗中或看圖時按「回報這張照片」，就會出現在這裡。只有你和管理員看得到你的回報。</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {isAdmin && (<>
          <button className="chip" aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>我的回報</button>
          <button className="chip" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>全部回報（管理員）</button>
          <span className="w-px bg-[var(--ui-line)] mx-1" />
        </>)}
        {[['open', '待處理'], ['resolved', '已更正'], ['rejected', '不需更正'], ['all', '全部']].map(([k, l]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {list === null ? <div className="mt-10 grid place-items-center"><Loader2 className="animate-spin text-brand-primary" /></div> : shown.length === 0 ? (
        <p className="mt-10 text-center text-slate-500">這裡沒有回報。</p>
      ) : (
        <ul className="mt-5 flex flex-col gap-3">
          {shown.map(r => (
            <li key={r.id} className="card p-4 flex gap-4">
              <Thumb r={r} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`h-6 px-2 rounded-md border text-[12px] font-bold inline-flex items-center ${STATUS[r.status]?.cls}`}>{STATUS[r.status]?.label}</span>
                  <span className="text-[12px] text-slate-500">{r.targetType === 'question' ? '跑考題' : '筆記圖片'}・{toDate(r.createdAt)?.toLocaleString('zh-TW') || ''}{scope === 'all' ? `・${r.email}` : ''}</span>
                </p>
                <p className="mt-1 text-[14px] font-bold text-ink break-words">{r.label}</p>
                <p className="mt-0.5 text-[14px] text-slate-400 break-words">{r.reason}</p>
                {r.adminNote && <p className="mt-1 text-[13px] text-brand-primary">管理員：{r.adminNote}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {scope === 'mine' && r.status === 'open' && <button onClick={() => act(() => updateMyReport(r.id, r.reason, 'withdrawn'), '已撤回')} className="btn btn-quiet h-8 px-2 text-[12px]"><Undo2 size={14} />撤回</button>}
                  {scope === 'mine' && r.status === 'withdrawn' && <button onClick={() => act(() => updateMyReport(r.id, r.reason, 'open'), '已重新送出')} className="btn btn-quiet h-8 px-2 text-[12px]">重新送出</button>}
                  {scope === 'all' && isAdmin && (<>
                    <button onClick={() => act(() => setReportStatus(r.id, 'resolved', prompt('給回報者的說明（選填）') ?? ''), '已標成已更正')} className="btn btn-quiet h-8 px-2 text-[12px] text-emerald-500"><CheckCircle2 size={14} />已更正</button>
                    <button onClick={() => act(() => setReportStatus(r.id, 'rejected', prompt('不需更正的原因（選填）') ?? ''), '已標成不需更正')} className="btn btn-quiet h-8 px-2 text-[12px]"><XCircle size={14} />不需更正</button>
                    <button onClick={() => act(() => setReportStatus(r.id, 'open'), '已改回待處理')} className="btn btn-quiet h-8 px-2 text-[12px]">改回待處理</button>
                  </>)}
                  <button onClick={() => { if (confirm('刪除這則回報？')) act(() => deleteReport(r.id), '已刪除'); }} className="btn btn-danger-quiet h-8 px-2 text-[12px]"><Trash2 size={14} />刪除</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
