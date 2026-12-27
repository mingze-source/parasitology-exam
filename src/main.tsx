
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { redirectLineToExternalBrowser } from './lib/inAppBrowser';
import { initTheme } from './lib/theme';
import { endOpening } from './lib/opening';

initTheme();

// Opened from LINE: jump to the phone's default browser so Google sign-in works.
redirectLineToExternalBrowser();

async function render(){

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

}
render().catch(e=>{document.getElementById('root')!.textContent='無法啟動，請重新整理。'+e.message;endOpening()})
