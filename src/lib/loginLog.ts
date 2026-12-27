// Records a "login" entry in Firestore (collection `loginLogs`) so admins can
// see who opened the site and when.
//
// Firebase keeps people signed in, so most students never press the login
// button again. We therefore log once per browser tab session: opening the
// site in a new tab/window (or logging in) creates an entry, while refreshing
// the same tab does not.

import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';

export type LoginStatus = 'active' | 'pending' | 'blocked';

export async function logLogin(user: User, status: LoginStatus): Promise<void> {
  const key = `loginLogged_${user.uid}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    // sessionStorage unavailable – still log
  }

  try {
    await addDoc(collection(db, 'loginLogs'), {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      status,
      device: describeDevice(),
      timestamp: serverTimestamp(),
    });
  } catch (e) {
    console.warn('[LoginLog] Failed to record login:', e);
  }
}

function describeDevice(): string {
  const ua = navigator.userAgent || '';
  const os =
    /iPhone|iPad|iPod/i.test(ua) ? 'iOS' :
    /Android/i.test(ua) ? 'Android' :
    /Windows/i.test(ua) ? 'Windows' :
    /Mac OS X|Macintosh/i.test(ua) ? 'Mac' :
    /Linux/i.test(ua) ? 'Linux' : '其他';
  const browser =
    /Edg\//i.test(ua) ? 'Edge' :
    /OPR\//i.test(ua) ? 'Opera' :
    /Line\//i.test(ua) ? 'LINE' :
    /Chrome\//i.test(ua) ? 'Chrome' :
    /Firefox\//i.test(ua) ? 'Firefox' :
    /Safari\//i.test(ua) ? 'Safari' : '其他';
  return `${os} · ${browser}`;
}
