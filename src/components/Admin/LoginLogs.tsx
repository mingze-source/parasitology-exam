import React, { useEffect, useMemo, useState } from 'react';
import {
  collection, getDocs, limit, orderBy, query, startAfter,
  type QueryDocumentSnapshot, type DocumentData,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Loader2, LogIn, RefreshCw, Search } from 'lucide-react';

const PAGE_SIZE = 100;

interface LoginLog {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  status: 'active' | 'pending' | 'blocked' | string;
  device?: string;
  time: Date | null;
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  active: { label: '已核准', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  pending: { label: '審核中', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  blocked: { label: '已封鎖', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' },
};

export function formatDateTime(d: Date | null): string {
  if (!d) return '—';
  return d.toLocaleString('zh-TW', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

export function formatRelative(d: Date | null): string {
  if (!d) return '從未記錄';
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return '剛剛';
  if (min < 60) return `${min} 分鐘前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小時前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  return formatDateTime(d);
}

function toLog(d: QueryDocumentSnapshot<DocumentData>): LoginLog {
  const data = d.data();
  const ts = data.timestamp;
  return {
    id: d.id,
    uid: data.uid || '',
    email: data.email || '',
    displayName: data.displayName || '',
    status: data.status || '',
    device: data.device || '',
    time: ts && typeof ts.toDate === 'function' ? ts.toDate() : null,
  };
}

export default function LoginLogs() {
  const [logs, setLogs] = useState<LoginLog[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'blocked'>('all');

  const loadFirstPage = async () => {
    setLoading(true);
    setError('');
    try {
      const snap = await getDocs(query(collection(db, 'loginLogs'), orderBy('timestamp', 'desc'), limit(PAGE_SIZE)));
      setLogs(snap.docs.map(toLog));
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (e: any) {
      console.error('Load login logs failed:', e);
      setError('讀取登入紀錄失敗。若剛更新網站，請確認 Firebase 的資料庫規則已更新為最新版本。');
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!lastDoc) return;
    setLoadingMore(true);
    try {
      const snap = await getDocs(query(collection(db, 'loginLogs'), orderBy('timestamp', 'desc'), startAfter(lastDoc), limit(PAGE_SIZE)));
      setLogs(prev => [...prev, ...snap.docs.map(toLog)]);
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (e) {
      console.error('Load more login logs failed:', e);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => { loadFirstPage(); }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return logs.filter(l =>
      (statusFilter === 'all' || l.status === statusFilter) &&
      (!term || l.email.toLowerCase().includes(term) || l.displayName.toLowerCase().includes(term))
    );
  }, [logs, search, statusFilter]);

  const todayCount = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return logs.filter(l => l.time && l.time >= start).length;
  }, [logs]);

  const blockedAttempts = useMemo(() => logs.filter(l => l.status !== 'active').length, [logs]);

  return (
    <div className="space-y-6">
      <div className="card p-6 rounded-2xl border space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2"><LogIn size={20} /> 登入紀錄</h2>
            <p className="text-xs text-slate-500 mt-1">
              每次有人開啟網站（新分頁或重新登入）記一筆；同一分頁重新整理不會重複記錄。
            </p>
          </div>
          <button
            onClick={loadFirstPage}
            className="self-start md:self-auto px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-2 border border-white/10"
          >
            <RefreshCw size={14} /> 重新整理
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="p-3 bg-[var(--ui-surface-3)] rounded-2xl border border-white/5">
            <p className="text-xs text-slate-500 font-bold">已載入紀錄</p>
            <p className="text-lg font-bold text-white tnum">{logs.length}</p>
          </div>
          <div className="p-3 bg-[var(--ui-surface-3)] rounded-2xl border border-white/5">
            <p className="text-xs text-slate-500 font-bold">今天</p>
            <p className="text-lg font-bold text-emerald-400 tnum">{todayCount}</p>
          </div>
          <div className="p-3 bg-[var(--ui-surface-3)] rounded-2xl border border-white/5 col-span-2 md:col-span-1">
            <p className="text-xs text-slate-500 font-bold">未核准／封鎖帳號的登入</p>
            <p className="text-lg font-bold text-amber-400 tnum">{blockedAttempts}</p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-grow">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜尋 email 或名稱..."
              className="w-full pl-9 pr-3 py-2 bg-[var(--ui-surface-3)] border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-brand-primary/50"
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 bg-[var(--ui-surface-3)] border border-white/10 rounded-xl text-sm text-white focus:outline-none"
          >
            <option value="all">全部狀態</option>
            <option value="active">已核准</option>
            <option value="pending">審核中</option>
            <option value="blocked">已封鎖</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="animate-spin text-brand-primary" size={32} /></div>
      ) : error ? (
        <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-sm">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center text-slate-500 text-sm">目前沒有符合的登入紀錄。</div>
      ) : (
        <div className="card rounded-2xl border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-white/5">
                  <th className="px-4 py-3 font-bold">時間</th>
                  <th className="px-4 py-3 font-bold">帳號</th>
                  <th className="px-4 py-3 font-bold">狀態</th>
                  <th className="px-4 py-3 font-bold">裝置</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(l => {
                  const st = STATUS_STYLE[l.status] || { label: l.status || '未知', cls: 'bg-white/5 text-slate-400 border-white/10' };
                  return (
                    <tr key={l.id} className="border-b border-white/5 last:border-0 hover:bg-white/5">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-slate-200 tnum text-xs">{formatDateTime(l.time)}</div>
                        <div className="text-xs text-slate-500">{formatRelative(l.time)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-white font-medium text-xs">{l.displayName || '（無名稱）'}</div>
                        <div className="text-xs text-slate-500 tnum break-all">{l.email}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded border ${st.cls}`}>{st.label}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{l.device || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {hasMore && (
            <div className="p-4 flex justify-center border-t border-white/5">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-2 border border-white/10 disabled:opacity-50"
              >
                {loadingMore && <Loader2 size={14} className="animate-spin" />}
                載入更早的紀錄
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
