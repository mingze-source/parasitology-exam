import React, { useEffect, useState } from 'react';
import { Star, NotebookPen, Loader2, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { addBookmark, removeBookmark, restoreBookmark, saveNote, useBookmarks } from '../lib/bookmarks';

/** Star toggle. Removing a bookmark that has a note offers an undo. */
export function BookmarkButton({ questionId, className = '', withLabel = false }: { questionId: string; className?: string; withLabel?: boolean }) {
  const { map } = useBookmarks();
  const on = map.has(questionId);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        const prev = await removeBookmark(questionId);
        toast(t => (
          <span className="flex items-center gap-3">
            已取消收藏{prev?.note ? '（含筆記）' : ''}
            {prev && (
              <button className="font-bold text-brand-primary" onClick={() => { toast.dismiss(t.id); restoreBookmark(prev).catch(() => toast.error('復原失敗')); }}>復原</button>
            )}
          </span>
        ), { duration: 5000 });
      } else {
        await addBookmark(questionId);
        toast.success('已加入收藏');
      }
    } catch (e) {
      console.error(e);
      toast.error('收藏失敗。若剛更新網站，請確認資料庫規則已更新。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={on}
      aria-label={on ? '取消收藏這一題' : '收藏這一題'}
      title={on ? '取消收藏' : '收藏'}
      className={`btn btn-quiet ${withLabel ? 'h-9 px-3 text-[13px]' : 'w-9 h-9 px-0'} ${on ? 'text-amber-500' : ''} ${className}`}
    >
      <Star size={18} fill={on ? 'currentColor' : 'none'} aria-hidden="true" />
      {withLabel && (on ? '已收藏' : '收藏')}
    </button>
  );
}

/** Personal note for a question. Collapsed into a button until opened (or when a note exists). */
export function NoteEditor({ questionId, defaultOpen = false }: { questionId: string; defaultOpen?: boolean }) {
  const { map } = useBookmarks();
  const saved = map.get(questionId)?.note || '';
  const [open, setOpen] = useState(defaultOpen);
  const [text, setText] = useState(saved);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');

  useEffect(() => { setText(saved); }, [saved]);

  const dirty = text.trim() !== saved.trim();
  const save = async () => {
    if (!dirty) return;
    setState('saving');
    try {
      await saveNote(questionId, text.trim());
      setState('saved');
      setTimeout(() => setState('idle'), 1500);
    } catch (e) {
      console.error(e);
      setState('idle');
      toast.error('筆記儲存失敗');
    }
  };

  if (!open && !saved) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet h-9 px-3 text-[13px] -ml-3 self-start">
        <NotebookPen size={16} aria-hidden="true" />寫筆記
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--ui-warn-line)] bg-[var(--ui-warn-tint)] p-3">
      <label htmlFor={`note-${questionId}`} className="flex items-center gap-1.5 text-[13px] font-bold text-amber-500 mb-1.5">
        <NotebookPen size={14} aria-hidden="true" />我的筆記
      </label>
      <textarea
        id={`note-${questionId}`}
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={save}
        rows={Math.min(6, Math.max(2, text.split('\n').length))}
        maxLength={2000}
        placeholder="例如：跟大腸阿米巴的差別在核數與染色體棒…"
        className="w-full resize-y bg-transparent text-[14px] leading-relaxed text-ink placeholder:text-slate-600 focus:outline-none"
      />
      <div className="flex items-center justify-end gap-2 text-[12px] text-slate-500 h-6">
        {state === 'saving' && <><Loader2 size={12} className="animate-spin" aria-hidden="true" />儲存中</>}
        {state === 'saved' && <><Check size={12} aria-hidden="true" />已儲存</>}
        {state === 'idle' && dirty && <button type="button" onClick={save} className="font-bold text-brand-primary">儲存</button>}
      </div>
    </div>
  );
}
