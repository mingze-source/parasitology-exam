// What the guided tour shows. Each step drives the real pages, so it always looks like the site does today.
// Keep a chapter to six steps and a text under about 45 characters: people read while the cursor moves.
import { resolvePhoto } from '../BankImage';
import { getAllQuestions } from '../lib/questionCache';
import { getThemePref, resolvedTheme, setThemePref } from '../lib/theme';
import { TOUR_EXAM } from './flag';
import { EXAM_IDS, SAMPLE } from './photos';
import { labelled, visible, type Hand } from './hand';

export interface Step { title: string; body: string; play: (h: Hand) => Promise<unknown> }
export interface Chapter {
  id: string; title: string; about: string;
  /** Name of a drawing in src/assets/drawn */
  art: string;
  start: string; steps: Step[];
  /** Where 換你試試 goes */
  own: { to: string; label: string };
}

const typing = 'input[id^="typing-input-"]';
const result = '[aria-label="辨識結果"]';
const sheet = (n: number) => () => document.querySelectorAll('section[aria-labelledby="sheet-heading"] ol > li')[n];
/** A thing on the bench that is on the screen now; a phone shows only the middle of the bench */
const onBench = () => ['egg-trichuris', 'egg-ascaris', 'stage', 'body', 'giemsa'].map(id => document.querySelector(`.lab-item[data-id="${id}"]`))
  .find(el => { if (!visible(el)) return false; const r = el.getBoundingClientRect(); return r.left > 8 && r.right < innerWidth - 8 && r.top > 64; });
const picture = async (id: string) => {
  const q = (await getAllQuestions()).find(x => x.id === id);
  if (!q) throw new Error('示範照片不在題庫裡');
  return (await fetch(await resolvePhoto(q.imageUrl))).blob();
};

export const CHAPTERS: Chapter[] = [
  {
    id: 'lab', title: '手繪實驗室', about: '湊近目鏡看照片，桌上的東西都能點', art: 'd-stage', start: '/', own: { to: '/', label: '自己逛逛實驗室' },
    steps: [
      { title: '湊近顯微鏡的目鏡', body: '滑鼠移到目鏡，視線會湊過去，兩眼的畫面合成一個，題庫裡的隨機照片再慢慢對焦。手機用點的。',
        play: async h => { await h.click('.lab-eye'); if (!h.quick) await h.until('.lab-hero[data-sharp]'); await h.wait(700); } },
      { title: '換物鏡、轉調焦輪', body: '和實驗課一樣，低倍、中倍、高倍都能換，糊掉就轉調焦輪。',
        play: async h => { await h.click(labelled('中倍', '.scope-turret')); await h.wait(700); await h.slide('.scope-focus input', [-0.55, 0.3, 0]); } },
      { title: '看下一片', body: '按「下一片」換一張，照片下方會寫出蟲名和來源。',
        play: async h => { await h.click('.scope-next'); await h.wait(2600); } },
      { title: '桌上 32 樣東西都能點', body: '離開目鏡後點桌上的標本、染劑或掛圖，會拉近看特寫和重點。',
        play: async h => {
          // With a mouse, moving away is enough
          if (h.has('.lab-leave')) await h.click('.lab-leave');
          else { await h.move('.lab-copy h1'); document.querySelector<HTMLElement>('.lab-eye')!.click(); }
          await h.wait(1900);
          await h.until(onBench); await h.click(onBench); await h.until('.lab-note'); await h.wait(900); await h.spot('.lab-note');
        } },
      { title: '關燈看看', body: '上方選單可以換淺色、深色。深色是關燈後的實驗室，只剩顯微鏡亮著。',
        play: async h => {
          await h.spot(null); await h.click('.lab-note-x'); await h.wait(900); await h.reveal('.lab-eye');
          const mine = getThemePref(), other = resolvedTheme() === 'dark' ? 'light' : 'dark';
          const phone = !h.has('[data-tour="theme"]');
          if (phone) await h.click('nav.site-nav button[data-tour="nav"]');
          const button = phone ? labelled(other === 'dark' ? '深色' : '淺色', '#mobile-menu') : '[data-tour="theme"] button';
          try {
            await h.press(button); setThemePref(other); await h.wait(500);
            if (phone) await h.click('nav.site-nav button[data-tour="nav"]');
            await h.wait(2200);
          } finally { setThemePref(mine); }
        } },
    ],
  },
  {
    id: 'exam', title: '模擬跑考', about: '看照片寫答案，交卷馬上看解析', art: 'd-slides', start: '/', own: { to: '/exam', label: '自己考一場' },
    steps: [
      { title: '選作答方式', body: '紙筆、打字、螢幕手寫三種。打字和手寫交卷後會自動批改。',
        play: async h => { await h.click(labelled('開始測驗', '[data-tour="home-start"]')); await h.until('[data-tour="exam-modes"]'); await h.wait(300); await h.click(labelled('打字作答', '[data-tour="exam-modes"]')); } },
      { title: '每題 20 秒', body: '標準模擬考最多 50 題，同一個答案只出一張圖。圖片出現才開始倒數。',
        play: async h => {
          await h.press(labelled('開始模擬考'));
          dispatchEvent(new CustomEvent(TOUR_EXAM, { detail: EXAM_IDS }));
          await h.until(typing); await h.wait(900); await h.type(typing, 'Trichuris trichiura');
        } },
      { title: '答完換下一題', body: '按「下一題」或 Enter。最後一題故意寫錯，等一下看解析。',
        play: async h => { for (const answer of ['Giardia lamblia', '蛔蟲']) { await h.click(labelled('下一題')); await h.wait(700); await h.type(typing, answer); }
           await h.click(labelled('交卷，看結果')); await h.until('#sheet-heading'); } },
      { title: '交卷就知道分數', body: '學名 2 分、中文 1 分。左邊是得分和各類別得分率，右邊逐題對答。',
        play: async h => { await h.move('section[aria-label="成績"] .card'); await h.spot('section[aria-label="成績"] .card'); await h.wait(1200); } },
      { title: '每張照片都有解析', body: '照片上圈出特徵，編號對應右下的清單。答錯的還會列出長得像的蟲。',
        play: async h => { await h.spot(null); await h.reveal(sheet(2), true); await h.until(() => sheet(2)()?.querySelector('[aria-label="照片解析"]')); await h.move(() => sheet(2)()?.querySelector('button')); await h.spot(sheet(2), true); } },
      { title: '記得儲存紀錄', body: '儲存後，答錯的題目會進錯題本，快忘記時排進複習；首頁的進度也會更新。',
        play: async h => { await h.spot(null); await h.move(labelled('儲存紀錄')); await h.spot(labelled('儲存紀錄')); } },
    ],
  },
  {
    id: 'learn', title: '學習區筆記', about: '照上課順序，一種蟲一頁讀完', art: 'd-notebook', start: '/learn', own: { to: '/learn', label: '打開學習區' },
    steps: [
      { title: '照上課順序的目錄', body: '期中、期末共 11 章。點一章，會展開這一章的主題頁和蟲種。',
        play: async h => { await h.contents('腸道線蟲'); await h.until('#sec-unit-overview'); } },
      { title: '一種蟲一頁', body: '概述、形態、生活史、臨床、診斷、易混淆和考點都在同一頁，捲到底就讀完。',
        play: async h => { await h.contents('蛔蟲'); await h.until('[data-tour="section-pills"]'); await h.wait(400); await h.spot('[data-tour="section-pills"]'); } },
      { title: '手繪的形態圖', body: '每個特徵都拉線標名稱和大小，下面接著看真的照片，點一下就放大。',
        play: async h => { await h.spot(null); await h.click(labelled('形態', '[data-tour="section-pills"]')); await h.wait(700); await h.move('section[aria-labelledby="sec-morph"] figure.drawing'); await h.spot('section[aria-labelledby="sec-morph"] figure.drawing'); } },
      { title: '插圖版生活史', body: '色塊分出人體、外界和病媒，標出感染期和診斷期，跟著箭頭走一圈。',
        play: async h => { await h.spot(null); await h.click(labelled('生活史', '[data-tour="section-pills"]')); await h.wait(700); await h.move('.life .life-grid'); await h.spot('.life'); } },
      { title: '讀完馬上測', body: '每種蟲都有隨堂測驗：看照片猜蟲名，再做幾題筆試題。全對的話，目錄會打勾。',
        play: async h => {
          await h.spot(null); await h.click(labelled('考點', '[data-tour="section-pills"]')); await h.wait(500);
          const quiz = 'section[aria-labelledby="quiz-h"]';
          await h.reveal(quiz, true); await h.click(labelled('蛔蟲', `${quiz} .grid`)); await h.wait(500); await h.spot(quiz, true);
        } },
    ],
  },
  {
    id: 'identify', title: '影像辨識', about: '上傳或拍一張照片，列出最像的蟲', art: 'd-objectives', start: '/learn', own: { to: '/learn/identify', label: '用自己的照片試' },
    steps: [
      { title: '上傳或直接拍', body: '用題庫的一張照片示範。第一次要先下載模型，請等一下。照片預設只在你的裝置上分析，不會上傳。',
        play: async h => {
          await h.contents('影像辨識'); await h.press(labelled('上傳照片'));
          await h.upload('#root input[type="file"]', () => picture(SAMPLE));
          await h.until(`${result}, [aria-label="選擇目標"] [aria-label="辨識目標 1"]`, 90000);
          if (!h.has(result)) await h.click('[aria-label="辨識目標 1"]');
          await h.until(result);
        } },
      { title: '看最像的幾種', body: '結果寫成「蟲名（相似度%）」，由高排到低。相似度供參考，不能當檢驗報告。',
        play: async h => { await h.move(`${result} ol > li`); await h.spot(`${result} section h2`); await h.wait(1400); } },
      { title: '它為什麼這樣判斷', body: '展開後列出看到的特徵、主要看的位置，還有圖庫裡最像的照片。',
        play: async h => { await h.spot(null); await h.reveal(`${result} ol > li`, true); await h.move(`${result} ol > li p`); await h.spot(`${result} ol > li`, true); await h.wait(600); } },
      { title: '補線索會更準', body: '選檢體種類、物鏡倍率，或填量到的長度，大小不合的蟲會往後排。',
        play: async h => { await h.spot(null); await h.click(labelled('糞便', `${result} fieldset`)); await h.wait(600); await h.spot(`${result} fieldset`); } },
    ],
  },
  {
    id: 'find', title: '搜尋與比較', about: '找一段筆記，或把像的蟲擺在一起', art: 'd-egg-trichuris', start: '/learn', own: { to: '/learn/compare', label: '打開比較工具' },
    steps: [
      { title: '一個字就找得到', body: '在學習區按鍵盤的 / 開始搜尋。蟲名、學名、症狀、關鍵字都可以。',
        play: async h => { await h.type('[data-tour="learn-search"] input', '牛眼'); await h.until('[data-tour="learn-search"] [role="option"]'); await h.wait(700); await h.spot('[data-tour="learn-search"] [role="listbox"]'); } },
      { title: '直接跳到那一段', body: '點一筆結果，會打開那一頁，捲到寫著這個關鍵字的小節。',
        play: async h => { await h.spot(null); await h.click('[data-tour="learn-search"] [role="option"]'); await h.until('[data-tour="section-pills"]'); await h.wait(1200); } },
      { title: '蟲卵大小尺', body: '所有蟲卵用同一個比例尺排好。勾選的會移到最上面，一起比大小。',
        play: async h => {
          await h.contents('比較工具'); await h.until('[aria-label="蟲卵大小尺"] li'); await h.wait(500);
          const box = (name: string) => () => [...document.querySelectorAll('[aria-label="蟲卵大小尺"] li')].find(li => li.textContent!.includes(name))?.querySelector('input');
          await h.click(box('曼森血吸蟲卵')); await h.click(box('日本血吸蟲卵')); await h.spot('[aria-label="蟲卵大小尺"] .card');
        } },
      { title: '兩種蟲並排比', body: '選兩種蟲，照片並排，下面的表格把差別一項一項列出來。',
        play: async h => {
          await h.spot(null); await h.click(labelled('並排比較', '[role="tablist"]'));
          await h.choose('select[aria-label="左邊的蟲"]', 'p-falciparum'); await h.choose('select[aria-label="右邊的蟲"]', 'p-vivax');
          await h.until('[aria-label="並排比較"] table'); await h.wait(1200); await h.spot('[aria-label="並排比較"] table');
        } },
      { title: '跑考圖庫', body: '5,821 張照片可以照類別、來源篩選。選好範圍，按「練習」就用這些照片出題。',
        play: async h => { await h.spot(null); await h.contents('跑考圖庫'); await h.click(() => [...document.querySelectorAll('button[aria-pressed]')].find(b => b.textContent!.startsWith('吸蟲'))); await h.wait(900); await h.move(labelled('練習所選')); await h.spot(labelled('練習所選')); } },
    ],
  },
  {
    id: 'review', title: '複習工具', about: '速記卡、筆試題、AI 助教和進度', art: 'd-rack', start: '/learn', own: { to: '/learn/cards', label: '翻速記卡' },
    steps: [
      { title: '速記卡', body: '正面是關鍵字，先在心裡說答案再翻面。依你記得多牢，自動排下次複習。',
        play: async h => { await h.contents('速記卡'); await h.click(labelled('開始複習')); await h.wait(1300); await h.click('button.card[aria-live]'); await h.wait(500); await h.spot('button.card[aria-live]'); } },
      { title: '筆試題附詳解', body: '國考題和預測題，答完馬上看詳解，再連回那種蟲的筆記。',
        play: async h => {
          await h.spot(null); await h.contents('筆試題'); await h.click(labelled('開始（共')); await h.wait(1000);
          await h.click('article.card ul li:nth-child(2) button');
          if (h.has(labelled('送出答案'))) await h.click(labelled('送出答案'));
          await h.until('article.card [aria-live="polite"]'); await h.move('article.card [aria-live="polite"]'); await h.spot('article.card [aria-live="polite"]');
        } },
      { title: 'AI 助教', body: '只根據本站筆記回答，並附出處。不用登入，每天可以問 20 題。',
        play: async h => {
          await h.spot(null); await h.contents('AI 助教'); await h.type('textarea[aria-label="你的問題"]', '蛔蟲卵和鞭蟲卵怎麼分？');
          await h.click(labelled('只找筆記段落')); await h.until('article.card details li', 25000); await h.spot('article.card', true);
        } },
      { title: '看自己哪裡弱', body: '「學習進度」把每種蟲分成認圖和知識兩個分數，告訴你下一步練哪一組。',
        play: async h => { await h.spot(null); await h.contents('學習進度'); await h.until('#root h1'); await h.wait(900); } },
      { title: '錯題本', body: '答錯的題目都在這裡，記牢了會自動移出去。考前先按首頁的「考前衝刺」。',
        play: async h => { await h.menu('錯題本'); await h.until('#root h1'); await h.wait(900); } },
    ],
  },
];
