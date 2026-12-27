// The opening in index.html (the view through the eyepiece) covers the page until there is something to see.
let wanted = false, holds = 0;

function open() {
  const boot = document.getElementById('boot');
  if (!wanted || holds || !boot || 'done' in boot.dataset) return;
  // two frames, so that the page behind it has been drawn before the view opens
  requestAnimationFrame(() => requestAnimationFrame(() => { boot.dataset.done = ''; setTimeout(() => boot.remove(), 850); }));
}
/** The account and the question bank are ready, or there is a message to show */
export function endOpening() { wanted = true; open(); }
/** The page itself is still being downloaded: wait for it. Returns the function that lets go. */
export function holdOpening() { holds++; return () => { holds--; open(); }; }
