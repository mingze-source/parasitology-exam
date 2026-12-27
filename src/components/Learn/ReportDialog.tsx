import React, { useState } from 'react';
import { Flag, Loader2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { reportPhoto } from '../../learn/userData';
import { isGuest } from '../../lib/session';

const REASONS = ['照片與答案不符', '照片模糊或看不出特徵', '照片裡有其他蟲或雜質會誤導', '來源標示有誤', '其他'];

/** "標記這張照片需要更正": the report goes to 圖片待更正 (only you and the admins see it). */
export function ReportDialog({ target, onClose }: {
  target: { targetType: 'question' | 'figure'; targetId: string; imageUrl: string; label: string };
  onClose: () => void;
}) {
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await reportPhoto({ ...target, reason: detail.trim() ? `${reason}：${detail.trim()}` : reason });
      toast.success('已記錄，可到「學習區 → 圖片待更正」查看處理狀態');
      onClose();
    } catch (e) {
      console.error(e);
      toast.error(isGuest() ? '請先登入，才能把回報送給管理員。' : '回報失敗。若剛更新網站，請確認資料庫規則已發布。');
    } finally { setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="fixed inset-0 z-[120] bg-[rgba(0,0,0,0.50)] grid place-items-center p-4" onClick={onClose}>
      <div className="card w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="report-title" className="font-display text-xl font-bold text-ink flex items-center gap-2"><Flag size={18} className="text-amber-500" />標記這張照片需要更正</h2>
          <button onClick={onClose} className="btn btn-quiet w-9 h-9 px-0" aria-label="關閉"><X size={18} /></button>
        </div>
        <p className="mt-1 text-[13px] text-slate-500 break-words">{target.label}</p>
        <fieldset className="mt-4 flex flex-col gap-2">
          <legend className="text-sm font-bold text-ink mb-1">問題是</legend>
          {REASONS.map(r => (
            <label key={r} className="flex items-center gap-2 text-[14px] text-slate-400 cursor-pointer">
              <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--ui-accent)]" />{r}
            </label>
          ))}
        </fieldset>
        <label className="block mt-4 text-sm font-bold text-ink" htmlFor="report-detail">補充說明（選填）</label>
        <textarea id="report-detail" value={detail} onChange={e => setDetail(e.target.value)} maxLength={800} rows={3}
          className="mt-1 w-full rounded-xl border border-[var(--ui-field)] bg-surface p-3 text-[14px] text-ink focus:outline-2 focus:outline-brand-primary"
          placeholder="例如：這張其實是哈氏阿米巴，核仁偏心" />
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn btn-secondary h-10">取消</button>
          <button onClick={submit} disabled={busy} className="btn btn-primary h-10">{busy ? <Loader2 size={16} className="animate-spin" /> : <Flag size={16} />}送出</button>
        </div>
      </div>
    </div>
  );
}
