import React, { useState } from 'react';

interface Person { photoURL?: string | null; displayName?: string | null; email?: string | null }

/** The account's own photo, or its first letter drawn here (no outside avatar service sees the name). */
export default function Avatar({ user, size = 32, className = 'rounded-full' }: { user: Person; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const initial = (user.displayName || user.email || '?').trim().charAt(0).toUpperCase();
  if (user.photoURL && !broken) {
    return (
      <img
        src={user.photoURL}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={`${className} object-cover border border-[var(--ui-line)] shrink-0`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} bg-[var(--ui-label)] text-ink font-bold grid place-items-center shrink-0`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initial}
    </span>
  );
}
