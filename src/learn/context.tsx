import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from '../lib/store';
import { db } from '../lib/firebase';
import { currentUser } from '../lib/session';
import { getIndex, useAsync } from './api';
import type { LearnIndex, SpeciesSummary } from './types';
import { setKnownGenera } from '../components/Learn/RichText';

interface Ctx {
  index: LearnIndex | null;
  error: any;
  loading: boolean;
  reload: () => void;
  byId: Map<string, SpeciesSummary>;
  isAdmin: boolean;
}
const LearnContext = createContext<Ctx>({ index: null, error: null, loading: true, reload: () => {}, byId: new Map(), isAdmin: false });

export function useIsAdmin() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const u = currentUser();
    if (!u) return;
    getDoc(doc(db, 'admins', u.uid)).then(s => setAdmin(s.exists())).catch(() => setAdmin(false));
  }, []);
  return admin;
}

export function LearnProvider({ children }: { children: React.ReactNode }) {
  const { data, error, loading, reload } = useAsync(getIndex, []);
  const isAdmin = useIsAdmin();
  const byId = useMemo(() => new Map((data?.species || []).map(s => [s.id, s])), [data]);
  useEffect(() => {
    if (!data) return;
    const genera: string[] = [];
    for (const s of data.species) for (const n of [s.latin, ...s.aliases]) {
      const m = n.match(/^[A-Z][a-z]+/);
      if (m) genera.push(m[0]);
    }
    setKnownGenera(genera);
  }, [data]);
  return <LearnContext.Provider value={{ index: data, error, loading, reload, byId, isAdmin }}>{children}</LearnContext.Provider>;
}

export const useLearn = () => useContext(LearnContext);
