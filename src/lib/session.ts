// Who is using the site: a signed-in, approved account, or (while OPEN_ACCESS is on) a guest.
import type { User } from 'firebase/auth';
import { auth } from './firebase';
import { OPEN_ACCESS } from '../../api/_lib/openAccess';

export { OPEN_ACCESS };
export const GUEST = { uid: 'guest', email: '', displayName: '訪客', photoURL: null, emailVerified: false } as unknown as User;

// Accounts the database rules refuse (not approved, blocked) also browse as guests.
let approved = false;
export function setApproved(value: boolean) { approved = value; }

export const isGuest = () => OPEN_ACCESS && !(approved && auth.currentUser);
export const currentUser = (): User | null => (isGuest() ? GUEST : auth.currentUser);
