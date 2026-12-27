import PhotoAdmin from './LocalAdmin'
import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, serverTimestamp, query, orderBy, updateDoc, setDoc, where, writeBatch } from 'firebase/firestore';
import { ParasiteCategory, Question, CATEGORY_LABELS } from '../../types';
import { Plus, Trash2, Image as ImageIcon, CheckCircle, AlertCircle, Loader2, Users, Database, ShieldAlert, ShieldCheck, Edit2, XCircle, History, BarChart2, Award, Calendar, ChevronRight, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Avatar from '../Avatar';
import toast from 'react-hot-toast';

import LoginLogs, { formatDateTime, formatRelative } from './LoginLogs';
import { ScientificText } from '../ScientificText';
import { ScientificNote } from '../ScientificNote';

// The site owner's account can never be blocked, deleted or demoted. Only firestore.rules knows
// which account that is, so the database refuses the change and this explains why.
const refused = (error: any, message: string) => error?.code === 'permission-denied' ? `${message}：資料庫不允許，可能是網站擁有者的帳號` : message;

export default function AdminPanel() {
  const [activeTab, setActiveTab] = useState<'questions' | 'users' | 'logins'>('questions');
  const [users, setUsers] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [examResults, setExamResults] = useState<any[]>([]);
  const [selectedUserHistory, setSelectedUserHistory] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [editingTagUserId, setEditingTagUserId] = useState<string | null>(null);
  const [tempTag, setTempTag] = useState('');
  const [newAdminId, setNewAdminId] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);

  const fetchUsers = async () => {
    try {
      const snapshot = await getDocs(collection(db, 'users'));
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUsers(data);
    } catch (error) {
      console.error("Fetch users failed:", error);
    }
  };

  const fetchAdmins = async () => {
    try {
      const snapshot = await getDocs(collection(db, 'admins'));
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAdmins(data);
    } catch (error) {
      console.error("Fetch admins failed:", error);
    }
  };

  const fetchExamResults = async () => {
    try {
      const snapshot = await getDocs(collection(db, 'examResults'));
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setExamResults(data);
    } catch (error) {
      console.error("Fetch examResults failed:", error);
    }
  };

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchUsers(), fetchAdmins()]);
      setLoading(false);
    };
    init();
  }, []);

  // Every saved exam costs one Firestore read, so the full list is only
  // downloaded when the 使用者 tab (the only place that shows it) is opened.
  const examResultsRequested = React.useRef(false);
  useEffect(() => {
    if (activeTab !== 'users' || examResultsRequested.current) return;
    examResultsRequested.current = true;
    fetchExamResults();
  }, [activeTab]);

  const handleUpdateStatus = async (userId: string, newStatus: string) => {
    setTogglingUserId(userId);
    try {
      await updateDoc(doc(db, 'users', userId), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
      toast.success(`帳號狀態已更新為 ${newStatus}`);
      fetchUsers();
    } catch (error) {
      console.error("Update status failed:", error);
      toast.error(refused(error, '操作失敗'));
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleTogglePermission = async (userId: string, field: 'canCapture' | 'canAI', value: boolean) => {
    try {
      await updateDoc(doc(db, 'users', userId), { [field]: value, updatedAt: serverTimestamp() });
      toast.success(field === 'canCapture' ? (value ? '已允許這個帳號截圖、複製' : '已關閉這個帳號的截圖、複製') : (value ? '這個帳號的 AI 回答不再限次數（會用到你的 AI 額度）' : '這個帳號的 AI 回答恢復一般限制'));
      fetchUsers();
    } catch (error) {
      console.error('Update permission failed:', error);
      toast.error('更新失敗：請確認已發布最新的資料庫規則');
    }
  };

  const handleUpdateTag = async (userId: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), {
        tag: tempTag.trim(),
        updatedAt: serverTimestamp()
      });
      toast.success('標記已更新');
      setEditingTagUserId(null);
      fetchUsers();
    } catch (error) {
      console.error("Update tag failed:", error);
      toast.error('更新標記失敗');
    }
  };

  // Making or removing an administrator always goes through one more question
  const [adminChange, setAdminChange] = useState<{ uid: string; email: string; name: string; add: boolean } | null>(null);

  const askNewAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    const wanted = newAdminId.trim();
    if (!wanted) return;
    const user = users.find(u => u.id === wanted || (u.email && u.email.toLowerCase() === wanted.toLowerCase()));
    if (!user) {
      toast.error('找不到這個帳號。對方要先登入過一次，才能設為管理員。');
      return;
    }
    if (admins.some(a => a.id === user.id)) {
      toast('這個帳號已經是管理員了。');
      return;
    }
    setAdminChange({ uid: user.id, email: user.email || '', name: user.displayName || '', add: true });
  };

  const applyAdminChange = async () => {
    if (!adminChange) return;
    const { uid, email, add } = adminChange;
    setAddingAdmin(true);
    try {
      if (add) {
        await setDoc(doc(db, 'admins', uid), { uid, email, addedAt: serverTimestamp() });
        toast.success('已新增管理員');
        setNewAdminId('');
        fetchAdmins();
      } else {
        await handleRemoveAdmin(uid);
      }
    } catch (error) {
      console.error('Add admin failed:', error);
      toast.error('新增管理員失敗');
    } finally {
      setAddingAdmin(false);
      setAdminChange(null);
    }
  };

  const [confirmRemoveAdminId, setConfirmRemoveAdminId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  const handleRemoveAdmin = async (uid: string) => {
    try {
      await deleteDoc(doc(db, 'admins', uid));
      toast.success('已移除管理權限');
      fetchAdmins();
    } catch (error) {
      console.error("Remove admin failed:", error);
      toast.error(refused(error, '沒有移除'));
    } finally {
      setConfirmRemoveAdminId(null);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    setTogglingUserId(uid);
    try {
      // Block the account first: the database refuses this for the site owner, before anything is deleted
      await updateDoc(doc(db, 'users', uid), { status: 'blocked', updatedAt: serverTimestamp() });

      // 1-2. Delete everything the user saved (in chunks: a batch holds at most 500 writes)
      const leftovers: string[] = [];
      for (const [name, label] of [
        ['mistakes', '錯題'], ['examResults', '測驗紀錄'], ['bookmarks', '收藏與筆記'],
        ['learnNotes', '學習區筆記'], ['userPhotos', '我的圖片'], ['photoReports', '圖片回報'],
        ['cardReviews', '速記卡紀錄'], ['writtenAnswers', '筆試題紀錄'],
      ] as const) {
        try {
          const snapshot = await getDocs(query(collection(db, name), where('userId', '==', uid)));
          for (let i = 0; i < snapshot.docs.length; i += 400) {
            const batch = writeBatch(db);
            snapshot.docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
            await batch.commit();
          }
        } catch (err) {
          console.warn(`Delete associated ${name} failed:`, err);
          leftovers.push(label);
        }
      }
      if (leftovers.length > 0) {
        // Keep the account so the leftovers can still be found and removed on the next try
        toast.error(`${leftovers.join('、')}沒有刪乾淨，帳號先保留並停用，請再試一次。`, { duration: 6000 });
        return;
      }

      // 3. If they are admin, remove admin first
      try {
        if (admins.some(a => a.id === uid)) {
          await deleteDoc(doc(db, 'admins', uid));
        }
      } catch (err) {
        console.warn("Remove admin entry failed:", err);
      }

      // 4. Reading progress, then the user doc
      try { await deleteDoc(doc(db, 'learnProgress', uid)); } catch (err) { console.warn('Delete learnProgress failed:', err); }
      await deleteDoc(doc(db, 'users', uid));
      toast.success('帳號與相關學習紀錄已完整刪除');
      fetchUsers();
      fetchAdmins();
    } catch (error) {
      console.error("Delete user failed:", error);
      toast.error(refused(error, '沒有刪除帳號'));
    } finally {
      setTogglingUserId(null);
      setConfirmDeleteUserId(null);
    }
  };


  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Loader2 className="animate-spin text-brand-primary" size={40} />
        <p className="text-slate-500 font-medium">載入中...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-1 sm:px-2 pb-20 mt-4 md:mt-8">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 gap-6">
        <div>
          <h1 className="font-display text-3xl md:text-[40px] font-bold text-ink leading-tight">管理後台</h1>
          <p className="text-slate-500 mt-2 text-[15px]">管理題庫、帳號權限，查看登入紀錄。</p>
        </div>
        
        <div className="flex flex-wrap gap-1 p-1 bg-[var(--ui-line-2)] rounded-xl" role="tablist" aria-label="後台分頁">
          <button 
            onClick={() => setActiveTab('questions')}
            className={`px-4 h-10 rounded-lg font-bold text-sm transition-colors flex items-center gap-2 ${
              activeTab === 'questions' ? 'bg-surface text-ink shadow-sm border border-[var(--ui-line)]' : 'text-slate-500 hover:text-ink border border-transparent'
            }`}
          >
            <Database size={18} />
            題目管理
          </button>
          <button 
            onClick={() => setActiveTab('users')}
            className={`px-4 h-10 rounded-lg font-bold text-sm transition-colors flex items-center gap-2 ${
              activeTab === 'users' ? 'bg-surface text-ink shadow-sm border border-[var(--ui-line)]' : 'text-slate-500 hover:text-ink border border-transparent'
            }`}
          >
            <Users size={18} />
            帳號權限
          </button>
          <button 
            onClick={() => setActiveTab('logins')}
            className={`px-4 h-10 rounded-lg font-bold text-sm transition-colors flex items-center gap-2 ${
              activeTab === 'logins' ? 'bg-surface text-ink shadow-sm border border-[var(--ui-line)]' : 'text-slate-500 hover:text-ink border border-transparent'
            }`}
          >
            <History size={18} />
            登入紀錄
          </button>
        </div>
      </div>

      {activeTab === 'questions' ? (
        <PhotoAdmin/>
      ) : activeTab === 'logins' ? (
        <LoginLogs />
      ) : (
        <section className="space-y-4">
          <div className="card p-4 rounded-2xl flex flex-col md:flex-row items-center justify-between mb-6 gap-4">
             <div className="flex items-center gap-4 px-4 text-slate-400 text-sm italic">
                <ShieldCheck size={16} className="text-emerald-500" />
                <span>在這裡核准或停用帳號，或增減管理員。</span>
             </div>
          </div>

          <div className="mb-10">
             <div className="flex items-center justify-between px-4 mb-4">
                <p className="text-xs font-bold text-slate-500 ">系統管理員清單</p>
                <form onSubmit={askNewAdmin} className="flex gap-2">
                   <input 
                     type="text"
                     value={newAdminId}
                     onChange={(e) => setNewAdminId(e.target.value)}
                     placeholder="UID 或 Email..."
                     className="px-3 py-1.5 bg-surface border border-[var(--ui-field)] rounded-xl text-sm text-white focus:outline-none focus:border-brand-primary min-w-[150px]"
                   />
                   <button 
                     type="submit"
                     disabled={addingAdmin}
                     className="px-3 py-1.5 bg-brand-primary text-on-accent text-xs font-bold rounded-xl hover:opacity-90 disabled:opacity-50 flex items-center gap-1"
                   >
                     {addingAdmin ? <Loader2 size={10} className="animate-spin" /> : <Plus size={10} />}
                     新增管理員
                   </button>
                </form>
             </div>
             <div className="flex flex-wrap gap-2 px-4">
                {admins.map(admin => (
                   <div key={admin.id} className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-full group">
                    <ShieldCheck size={12} className="text-blue-400" />
                    <span className="text-xs font-medium text-blue-400">{admin.email || admin.uid}</span>
                    {confirmRemoveAdminId === admin.id ? (
                      <div className="flex gap-1">
                        <button 
                          onClick={() => handleRemoveAdmin(admin.id)}
                          className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                        >
                          <CheckCircle size={12} />
                        </button>
                        <button 
                          onClick={() => setConfirmRemoveAdminId(null)}
                          className="p-1 text-slate-500 hover:bg-white/10 rounded"
                        >
                          <Plus size={12} className="rotate-45" />
                        </button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => setConfirmRemoveAdminId(admin.id)}
                        className="p-0.5 text-slate-500 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
             </div>
          </div>

          <div className="mb-4 px-4">
             <p className="text-xs font-bold text-slate-500 ">所有使用者清單</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {users.map((u) => {
              const adminRecord = admins.find(a => a.id === u.id || (u.email && a.email === u.email));
              const isAdminUser = !!adminRecord;
              const currentStatus = u.status || (u.isBlocked ? 'blocked' : 'pending'); // same default as the login check
              
              // Calculate user exam stats
              const userExams = examResults.filter(r => r.userId === u.id);
              const completedTests = userExams.length;
              const avgScore = completedTests > 0 ? Math.round(userExams.reduce((sum, exam) => sum + (exam.score || 0), 0) / completedTests) : 0;
              const maxScore = completedTests > 0 ? Math.max(...userExams.map(exam => exam.score || 0)) : 0;
              const loginCount = u.loginCount || 0;
              const lastActive: Date | null =
                u.lastActiveAt && typeof u.lastActiveAt.toDate === 'function' ? u.lastActiveAt.toDate() : null;
              
              return (
                  <motion.div
                    key={u.id}
                    initial={false}
                    animate={{ opacity: 1, y: 0 }}
                    className={`card p-6 rounded-2xl border transition-all flex flex-col justify-between ${
 currentStatus === 'blocked' ? 'border-rose-500/30 bg-rose-500/5' : 
 currentStatus === 'pending' ? 'border-amber-500/30 bg-amber-500/5' :
 ' '
 }`}
                  >
                    <div>
                      <div className="flex items-center gap-4 mb-4">
                        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-800 border border-white/10 flex-shrink-0 relative">
                          <Avatar user={u} size={62} className="" />
                          {isAdminUser && (
                            <div className="absolute top-0 right-0 p-1 bg-blue-500 text-on-accent rounded-bl-lg shadow-lg">
                              <ShieldCheck size={10} />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-grow">
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-white truncate leading-tight">{u.displayName || '未命名用戶'}</h3>
                            {u.tag && (
                              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-xs font-bold rounded tracking-tighter">
                                {u.tag}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 tnum truncate">{u.email}</p>
                        </div>
                      </div>

                      <div className="mb-4">
                        {editingTagUserId === u.id ? (
                          <div className="flex items-center gap-2 mt-2">
                            <input 
                              type="text"
                              value={tempTag}
                              autoFocus
                              onChange={(e) => setTempTag(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleUpdateTag(u.id)}
                              className="flex-grow px-3 py-1.5 bg-[var(--ui-surface-3)] border border-brand-primary/50 rounded-xl text-xs text-white focus:outline-none"
                              placeholder="輸入標註 (如: 第一組)..."
                            />
                            <button 
                              onClick={() => handleUpdateTag(u.id)}
                              className="p-1.5 text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors"
                            >
                              <CheckCircle size={16} />
                            </button>
                          </div>
                        ) : (
                          <button 
                            onClick={() => {
                              setEditingTagUserId(u.id);
                              setTempTag(u.tag || '');
                            }}
                            className="text-xs text-slate-600 hover:text-emerald-400 font-medium tracking-tight transition-colors flex items-center gap-1"
                          >
                            <Plus size={10} />
                            {u.tag ? '修改標記' : '新增個體標記'}
                          </button>
                        )}
                      </div>

                      {/* Capture / AI permissions */}
                      <div className="mb-3 grid grid-cols-2 gap-2">
                        {([['canCapture', '可截圖、複製', '不鋪浮水印、可選取文字'], ['canAI', 'AI 回答不限次數', '會用到你的 AI 額度']] as const).map(([field, label, hint]) => {
                          const on = u[field] === true || isAdminUser;
                          return (
                            <button key={field} type="button" disabled={isAdminUser} aria-pressed={on}
                              onClick={() => handleTogglePermission(u.id, field, !(u[field] === true))}
                              title={isAdminUser ? '管理員一律允許' : hint}
                              className={`px-3 py-2 rounded-xl border text-left text-xs font-bold transition-colors ${on ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-white/10 text-slate-400 hover:text-white'} disabled:opacity-70`}>
                              <span className="block">{on ? '✓ ' : ''}{label}</span>
                              <span className="block text-[10.5px] font-normal text-slate-500">{isAdminUser ? '管理員一律允許' : hint}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Last online */}
                      <div className="mb-3 flex items-center justify-between px-3 py-2 bg-[var(--ui-surface-3)] rounded-xl border border-white/5">
                        <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                          <Clock size={10} /> 最後上線
                        </span>
                        <span className="text-right">
                          <span className="block text-xs font-bold text-slate-200">{formatRelative(lastActive)}</span>
                          {lastActive && (
                            <span className="block text-[11px] text-slate-500 tnum">{formatDateTime(lastActive)}</span>
                          )}
                        </span>
                      </div>

                      {/* User Stats Grid */}
                      <div className="mb-4 grid grid-cols-2 gap-3 p-3 bg-white/5 rounded-2xl border border-white/5">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                            <Clock size={8} /> 系統使用
                          </span>
                          <span className="text-xs font-bold text-slate-300 tnum mt-0.5">{loginCount} 次</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                            <BarChart2 size={8} /> 測驗次數
                          </span>
                          <span className="text-xs font-bold text-emerald-400 tnum mt-0.5">{completedTests} 次</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                            <Award size={8} /> 平均得分
                          </span>
                          <span className="text-xs font-bold text-white tnum mt-0.5">{completedTests > 0 ? `${avgScore} 分` : '—'}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                            <Award size={8} /> 最高得分
                          </span>
                          <span className="text-xs font-bold text-amber-400 tnum mt-0.5">{completedTests > 0 ? `${maxScore} 分` : '—'}</span>
                        </div>
                      </div>

                      {completedTests > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedUserHistory({ user: u, exams: userExams })}
                          className="w-full mb-4 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                        >
                          <History size={12} />
                          檢視詳細測驗歷程
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-white/5">
                      <div className="flex flex-col">
                        <span className="text-[11px] font-bold text-slate-500 mb-1">存取狀態</span>
                        <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                                currentStatus === 'active' ? 'bg-emerald-500/10 text-emerald-500' :
                                currentStatus === 'pending' ? 'bg-amber-500/10 text-amber-500' :
                                'bg-rose-500/10 text-rose-500'
                            }`}>
                                {currentStatus.toUpperCase()}
                            </span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => setAdminChange({ uid: adminRecord?.id ?? u.id, email: u.email || '', name: u.displayName || '', add: !isAdminUser })}
                          disabled={addingAdmin}
                          className={`p-2 rounded-xl transition-all disabled:opacity-50 ${
                            isAdminUser 
                              ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' 
                              : 'bg-white/5 text-slate-500 hover:text-blue-400 hover:bg-blue-500/10'
                          }`}
                          title={isAdminUser ? "取消管理權限" : "設為管理員"}
                        >
                          <ShieldCheck size={16} />
                        </button>
                        {currentStatus !== 'active' && (
                            <button
                            onClick={() => handleUpdateStatus(u.id, 'active')}
                            disabled={togglingUserId === u.id}
                            className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl hover:bg-emerald-500/20 transition-all disabled:opacity-50"
                            title="准許存取"
                            >
                                <ShieldCheck size={16} />
                            </button>
                        )}
                        {currentStatus !== 'blocked' && (
                            <button
                            onClick={() => handleUpdateStatus(u.id, 'blocked')}
                            disabled={togglingUserId === u.id}
                            className="p-2 bg-rose-500/10 text-rose-500 rounded-xl hover:bg-rose-500/20 transition-all disabled:opacity-50"
                            title="限制存取"
                            >
                                <ShieldAlert size={16} />
                            </button>
                        )}
                        {confirmDeleteUserId === u.id ? (
                          <div className="flex gap-1 items-center bg-rose-500/10 rounded-xl p-1 px-2 border border-rose-500/20">
                            <span className="text-[11px] font-bold text-rose-500 mr-1">確定刪除?</span>
                            <button
                              onClick={() => handleDeleteUser(u.id)}
                              disabled={togglingUserId === u.id}
                              className="p-1 text-rose-500 hover:bg-rose-500 hover:text-on-accent rounded-lg transition-all"
                            >
                              <CheckCircle size={14} />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteUserId(null)}
                              disabled={togglingUserId === u.id}
                              className="p-1 text-slate-500 hover:bg-white/10 rounded-lg transition-all"
                            >
                              <Plus size={14} className="rotate-45" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteUserId(u.id)}
                            disabled={togglingUserId === u.id || isAdminUser}
                            className={`p-2 transition-all disabled:opacity-30 ${
                              isAdminUser 
                                ? 'text-slate-700 cursor-not-allowed' 
                                : 'text-rose-500 hover:bg-rose-500 hover:text-on-accent'
                            } rounded-xl`}
                            title={isAdminUser ? "請先移除管理權限再刪除帳號" : "徹底刪除帳號"}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                        {currentStatus === 'blocked' && (
                            <button
                            onClick={() => handleUpdateStatus(u.id, 'pending')}
                            disabled={togglingUserId === u.id}
                            className="p-2 bg-amber-500/10 text-amber-500 rounded-xl hover:bg-amber-500/20 transition-all disabled:opacity-50"
                            title="設為待核准"
                            >
                                <AlertCircle size={16} />
                            </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {adminChange && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="admin-change-title"
          className="fixed inset-0 z-[120] bg-[rgba(0,0,0,0.50)] grid place-items-center p-4"
          onClick={() => setAdminChange(null)} onKeyDown={e => { if (e.key === 'Escape') setAdminChange(null); }}>
          <div className="card w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <h2 id="admin-change-title" className="font-display text-xl font-bold text-ink">
              {adminChange.add ? '要把這個帳號設為管理員嗎？' : '要取消這個帳號的管理權限嗎？'}
            </h2>
            <p className="mt-3 font-bold text-ink break-all">{adminChange.name || '未命名用戶'}</p>
            <p className="text-sm text-slate-500 break-all">{adminChange.email || adminChange.uid}</p>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-400">
              {adminChange.add ? '管理員可以修改題庫、停用或刪除帳號，也能再新增其他管理員。' : '對方會立刻失去後台的所有功能，學習紀錄不受影響。'}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setAdminChange(null)} className="btn btn-secondary h-11">取消</button>
              <button type="button" onClick={applyAdminChange} disabled={addingAdmin} className={`btn h-11 ${adminChange.add ? 'btn-primary' : 'btn-danger-quiet'}`}>
                {adminChange.add ? '設為管理員' : '取消管理權限'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Learning History Modal */}
      <AnimatePresence>
        {selectedUserHistory && (
          <motion.div
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setSelectedUserHistory(null)}
          >
            <motion.div
              initial={false}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col shadow-2xl relative"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-6 md:p-8 border-b border-white/5 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-800 border border-white/10 shrink-0">
                    <Avatar user={selectedUserHistory.user} size={46} className="" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <span>{selectedUserHistory.user.displayName || '未命名用戶'}</span>
                      {selectedUserHistory.user.tag && (
                        <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[11px] font-bold rounded ">
                          {selectedUserHistory.user.tag}
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-400 tnum">{selectedUserHistory.user.email}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedUserHistory(null)}
                  className="p-2 hover:bg-white/5 rounded-full text-slate-400 hover:text-white transition-all"
                >
                  <XCircle size={24} />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 md:p-8 overflow-y-auto space-y-6">
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-[var(--ui-surface-2)] border border-[var(--ui-line-2)] rounded-2xl p-4 text-center">
                    <p className="text-xs font-bold text-slate-500 mb-1">完成測驗</p>
                    <p className="text-2xl font-bold text-emerald-400 tnum">{selectedUserHistory.exams.length} 次</p>
                  </div>
                  <div className="bg-[var(--ui-surface-2)] border border-[var(--ui-line-2)] rounded-2xl p-4 text-center">
                    <p className="text-xs font-bold text-slate-500 mb-1">平均得分</p>
                    <p className="text-2xl font-bold text-white tnum">
                      {Math.round(selectedUserHistory.exams.reduce((sum: number, exam: any) => sum + (exam.score || 0), 0) / selectedUserHistory.exams.length)} 分
                    </p>
                  </div>
                  <div className="bg-[var(--ui-surface-2)] border border-[var(--ui-line-2)] rounded-2xl p-4 text-center">
                    <p className="text-xs font-bold text-slate-500 mb-1">最高分數</p>
                    <p className="text-2xl font-bold text-amber-400 tnum">
                      {Math.max(...selectedUserHistory.exams.map((exam: any) => exam.score || 0))} 分
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-400 ">歷次測驗明細</h4>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {selectedUserHistory.exams
                      .sort((a: any, b: any) => {
                        const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : 0;
                        const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : 0;
                        return timeB - timeA;
                      })
                      .map((exam: any, idx: number) => {
                        const examDate = exam.timestamp?.toDate ? exam.timestamp.toDate() : new Date();
                        const modeLabels: Record<string, string> = {
                          typing: '打字填空',
                          handwriting: '手寫作答',
                          paper: '手動核對'
                        };
                        return (
                          <div
                            key={exam.id || idx}
                            className="bg-slate-950/40 border border-white/5 p-4 rounded-2xl flex items-center justify-between hover:border-white/10 transition-all"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white">測驗 #{selectedUserHistory.exams.length - idx}</span>
                                <span className="px-1.5 py-0.5 bg-white/5 text-slate-400 border border-white/10 text-[11px] font-bold rounded">
                                  {modeLabels[exam.answerMode] || '跑考'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 tnum">
                                {examDate.toLocaleString('zh-TW', {
                                  year: 'numeric',
                                  month: '2-digit',
                                  day: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[11px] font-bold text-slate-500 ">得分</p>
                              <p className={`text-xl font-bold tnum ${
                                exam.score >= 80 ? 'text-emerald-400' :
                                exam.score >= 60 ? 'text-amber-400' : 'text-rose-400'
                              }`}>{exam.score} 分</p>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
