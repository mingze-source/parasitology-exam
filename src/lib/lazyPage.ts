// Pages that are downloaded when they are opened. Every deploy renames the page files and
// removes the old ones, so a tab that was open before a deploy can no longer download them.
import React from 'react';

const RELOADED_AT = 'page-reloaded-at';

/** The page's file could not be downloaded. React keeps the failure, so only a reload helps. */
export class PageLoadError extends Error {}

const entryScript = (html: Document) => html.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null;

/** True when the site now serves another build than the one this tab is running. */
async function siteUpdated(): Promise<boolean> {
  try {
    const res = await fetch('/', { cache: 'no-store' });
    if (!res.ok) return false;
    const live = entryScript(new DOMParser().parseFromString(await res.text(), 'text/html'));
    return !!live && live !== entryScript(document);
  } catch {
    return false; // offline: a reload would lose the page that still works
  }
}

/** Reloads into the new build, at most once a minute. The address keeps the page being opened. */
function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) || 0) < 60_000) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    return false; // without storage there is no guard against reloading forever
  }
  window.location.reload();
  return true;
}

export function lazyPage<T extends React.ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return React.lazy(async () => {
    try {
      return await load();
    } catch (error) {
      if (await siteUpdated() && reloadOnce()) return new Promise<never>(() => {}); // keep the spinner until the reload
      throw new PageLoadError(String(error));
    }
  });
}
