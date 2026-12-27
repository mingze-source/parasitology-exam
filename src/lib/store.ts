// Personal records: Firestore for signed-in accounts, this browser for guests.
// Same names and behaviour as 'firebase/firestore', so callers only change the import.
import * as fs from 'firebase/firestore';
import { isGuest } from './session';
import * as local from './localStore';

/** Uses the local version for a guest, Firestore otherwise. */
function pick<F>(guest: (...a: any[]) => any, account: F): F {
  return ((...a: any[]) => (isGuest() ? guest : account as any)(...a)) as F;
}

const newId = () => crypto.randomUUID();
export const collection = pick((_db, name) => ({ local: true, name, filters: [] }), fs.collection);
export const doc = pick(
  (parent, name, id) => (parent?.local ? { local: true, name: parent.name, id: newId() } : { local: true, name, id }), fs.doc);
export const query = pick((c, ...filters) => ({ ...c, filters }), fs.query);
export const where = pick((key, _equals, value) => ({ where: [key, value] }), fs.where);
export const orderBy = pick((key, dir = 'asc') => ({ orderBy: [key, dir] }), fs.orderBy);
export const limit = pick(n => ({ limit: n }), fs.limit);
export const serverTimestamp = pick(() => new Date(), fs.serverTimestamp);

export const getDoc = pick(local.read, fs.getDoc);
export const getDocs = pick(local.list, fs.getDocs);
export const setDoc = pick((ref, data, options) => local.apply([{ ref, data, merge: options?.merge }]), fs.setDoc);
export const updateDoc = pick((ref, data) => local.apply([{ ref, data, merge: true }]), fs.updateDoc);
export const deleteDoc = pick(ref => local.apply([{ ref, data: null }]), fs.deleteDoc);
export const addDoc = pick(async (c, data) => {
  const ref = { local: true as const, name: c.name, id: newId() };
  await local.apply([{ ref, data }]);
  return ref;
}, fs.addDoc);
export const writeBatch = pick(() => {
  const changes: local.Change[] = [];
  return {
    set: (ref: local.LocalRef, data: any, options?: { merge?: boolean }) => { changes.push({ ref, data, merge: options?.merge }); },
    delete: (ref: local.LocalRef) => { changes.push({ ref, data: null }); },
    commit: () => local.apply(changes),
  };
}, fs.writeBatch);
