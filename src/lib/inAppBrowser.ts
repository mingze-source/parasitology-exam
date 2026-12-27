// Google sign-in does not work inside in-app browsers (LINE, Facebook,
// Instagram, Messenger...): they isolate storage between the sign-in popup and
// the site, and Google also blocks OAuth in embedded web views.

const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

export const isLineBrowser = /\bLine\//i.test(ua);
const isOtherInAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Messenger|MicroMessenger|Threads/i.test(ua);
export const isInAppBrowser = isLineBrowser || isOtherInAppBrowser;

/**
 * LINE supports the `openExternalBrowser=1` URL parameter, which makes it
 * re-open the page in the phone's default browser (Safari / Chrome).
 * Returns true if a redirect was started.
 */
export function redirectLineToExternalBrowser(): boolean {
  if (!isLineBrowser) return false;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('openExternalBrowser') === '1') return false; // already tried; avoid loops
    url.searchParams.set('openExternalBrowser', '1');
    window.location.replace(url.toString());
    return true;
  } catch {
    return false;
  }
}
