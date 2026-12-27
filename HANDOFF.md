# 照片儲存空間（2026-12-27）

- 照片封裝檔（`content/learn/media/*.bin`、`content/photos/*.bin`）不進 git，存在 Vercel Blob 私有儲存空間，部署時由 `scripts/photo-store.mjs` 取回並核對 SHA-256。上線後的讀圖方式和以前相同，不會每看一張照片就用掉一次儲存空間的額度。
- 儲存空間以雜湊值當檔名，舊檔不會被覆蓋，所以可以退回舊版本。
- 免費方案每月 10 GB 傳輸、超過會停用 30 天。Vercel 會保留 `node_modules/.cache`，平常部署不用重新下載；清掉建置快取後的部署每次約 0.4 GB。

# 84 種蟲的插圖（2026-12-24）

- 名單、對應的蟲種頁和說明文字在 `src/lib/portraits.json`；圖由 `scripts/draw/species.js` 畫（一種一個函式，名稱就是 `id`），`make.sh` 輸出到 `src/assets/species/`。只重畫一張：`node scripts/draw/render.cjs <資料夾> sp-<id>`（要設 `IANSUI`，否則圖上的字會變成別的字型）。
- 84 種和影像辨識模型的寄生蟲類別一一對應（`src/lib/portraitClass.ts`），測試會檢查。增減辨識類別時要一起改。
- 蟲種頁只有 76 頁，所以血吸蟲、蟎有 3 張，蝨、獵蝽與臭蟲有 2 張，用按鈕切換；美麗筒線蟲和胰臟吸蟲沒有蟲種頁，出現在影像辨識結果和「插圖」頁（`/learn/portraits`）。

# 模擬考比例與安全標頭（2026-12-24）

- 標準模擬考的比例在 `src/lib/examMix.ts`：50 題＝寄生蟲與病媒 45、中間宿主 4、其他 1。
- 安全標頭在 `vercel.json`。改了 `index.html` 裡的 `<script>`，要更新 `Content-Security-Policy` 的雜湊（`npm test` 會列出正確的值）。HTML 裡不能寫 `onclick=""`、`onload=""`。
- 新增外部服務（API、嵌入影片、外部程式）時，要把網址加進 `Content-Security-Policy`，否則瀏覽器會擋掉。

# 批改、離開提醒與內容更正（2026-12-24）

- 蟲名的其他正確寫法寫在 `src/lib/aliases.ts`（用題庫的中文名當索引），該蟲種的每張照片都適用。只放真正的同義名，不放近親、疾病名或錯字；測試會逐一核對。
- 單張照片的給分在 `src/lib/photoGrading.ts`，`src/catalog.ts` 的 `gradePhoto` 只負責找到那張照片。
- `src/lib/useLeaveGuard.tsx`：考試中、成績未儲存時擋站內連結、上一頁和關閉分頁。不是連結、但會離開頁面的按鈕（登出、導覽）要加 `data-leaves`。
- 考試規則：每題 20 秒、不能回上一題，不要更動。換題後 0.7 秒內的「下一題」不算（`NEXT_GAP_MS`）；時間到自動換題不受影響。
- 手機與平板的手寫作答版面在 `src/index.css` 的 `.exam-write`，高度剛好一個畫面；往裡面加東西時要重看小手機。
- 內容更正與預測題詳解在 `scripts/learn-content/corrections.py`，重建內容後最後跑。

# 動畫導覽（2026-12-23）

- 游標直接操作真的頁面（不是錄影），所以網站改版後導覽會跟著變。六段在 `src/tour/chapters.ts`，每一步是標題、說明和一段 `play` 動作；游標的移動、點擊、打字、捲動在 `src/tour/hand.ts`，選單和下方控制列在 `src/tour/Tour.tsx`。
- 動作是用按鈕文字、`data-tour`、`aria-label` 找目標。改了這些文字或結構，要重看那一段；找不到目標時導覽會停在那一步並顯示提示。
- 按「下一步」會把目前這步快速做完再接下去；按「上一步」或跳段會從該段開頭快速重做，所以每一段都要能從 `start` 獨立開始。
- 播放中 `touring.on` 為真，已讀、過關、筆試紀錄都不會寫入（`src/learn/userData.ts`）。新增會自動記錄的功能時，也要檢查這個旗標。
- 示範考試由 `TOUR_EXAM` 事件開始，暫停時不會因時間到而跳題。示範照片在 `src/tour/photos.ts`，測試會檢查它們還在題庫裡。
- 新功能上線時：加一步或換掉舊的一步，每段最多 6 步、說明約 45 字內。要讓所有人再看到選單一次，就把 `TOUR_VERSION` 加 1。

# 開啟速度（2026-12-23）

- `index.html` 先播開場動畫（`#boot`，見下），並在程式下載的同時抓題庫（`window.earlyBank`，由 `src/catalog.ts` 接手）。字型用不擋畫面的方式載入，不要改回 CSS 的 `@import`。
- 登入帳號上次的狀態記在瀏覽器（`account_<uid>`），下次先照它顯示，再到資料庫核對；真正的權限仍由資料庫規則與 API 判斷。
- 考試、錯題本、後台等頁面分開下載，考試與錯題本會在首頁顯示後先抓好。`/assets/` 檔名含雜湊，可長期快取；`bank.json` 在免登入期間先用上次的版本，再於背景更新。
- API 在東京（`vercel.json` 的 `regions`）執行，離台灣近；原本在美東。

# 滑到哪裡載到哪裡（2026-12-23）

- `src/lib/onScreen.ts`：`useNear` 判斷元素是否在畫面附近（上下 600 px），`useGrowing` 讓長清單捲到底才多畫一段。新的長清單請用這兩個。
- `BankImage` 與 `SecureImage` 都是接近畫面才下載；還沒開始下載就被捲走的圖會取消排隊（`src/learn/api.ts` 的 `holdImage`）。要立刻載入的地方加 `eager`（考試題圖、放大檢視、後台預覽）。
- 考試預先載入下一題用 `resolvePhoto`／`getImage`，不受上面的規則影響，也不會被取消。
- 清單裡的圖一律用縮圖（`thumbOf`），點開才載原圖。
- 跑考圖庫改成連續捲動；蟲種頁裡的照片仍分頁，否則下面的小節會被推得太遠。

# 免登入版（2026-12-23，比賽期間）

- 開關只有一個：`api/_lib/openAccess.ts` 的 `OPEN_ACCESS`。**比賽結束後改回 `false` 並重新部署，就會恢復 Google 登入、管理員核准、防截圖與浮水印。** 鎖的程式碼都還在，沒有刪。
- 沒登入（或帳號還沒核准）的人以訪客身分使用。訪客的考試紀錄、錯題、收藏、筆記存在瀏覽器的 IndexedDB（`src/lib/localStore.ts`），不進 Firestore。登入並已核准的帳號照舊用 Firestore。
- 讀寫個人資料的檔案改從 `src/lib/store.ts` 匯入（函式名稱和 `firebase/firestore` 相同），目前使用者用 `src/lib/session.ts` 的 `currentUser()`。
- 訪客看不到存在 Firestore 的東西：後台新增的照片、公告、單元影片連結、管理員加的特徵標註。也不能回報照片。
- **AI 助教對所有人開放 AI 回答**（2026-12-24）：每分鐘 3 題、每天 20 題，同一網址每天 60 題（`api/tutor.ts`，計數在記憶體，只是大略）。管理員和有 `canAI` 的帳號不受限。`OPEN_ACCESS` 改回 `false` 後只剩後者能用。
- Gemini 模型依序嘗試（`api/_lib/gemini.ts`），一個額度用完就換下一個，先用回答快、額度較多的 Flash-Lite。一個模型超過 11 秒沒回答，就換另一個 Flash-Lite；失敗原因會寫進 Vercel 的紀錄（`[gemini]`）。額度每天太平洋時間午夜重算（台灣冬天下午 4 點、夏天下午 3 點）。
- API 對訪客用 IP 和通行證計算流量上限（`api/_lib/learnAccess.ts`）。
- **訪客通行證**：`/api/learn`、`/api/learn-photos`、`/api/tutor`、`/api/recognize-handwriting` 沒有登入憑證也沒有通行證就回 401。網頁會先向 `/api/guest-pass` 拿一張（HttpOnly cookie，12 小時，伺服器簽章）。它只擋「直接抓網址」；有心人模仿瀏覽器仍然拿得到，要完全擋住只能關掉 `OPEN_ACCESS`。
- 簽章金鑰依序取自 `GUEST_PASS_SECRET`、`GEMINI_API_KEY`、`LLM_API_KEY`。Vercel 上三個都沒有時，訪客會看到 503。**免登入期間不要把它們全部移除。**
- 擁有者信箱只在 Firebase 主控台的線上規則裡；repo 的 `firestore.rules` 寫的是佔位文字 `OWNER_EMAIL`，發布前要換掉。網頁和 API 只看 `admins/{uid}`；擁有者第一次登入時會自動登記，其他人的登記會被規則拒絕。後台對擁有者的停用、刪除、移除管理員也由規則擋下，**所以除了信箱那一行，線上規則一定要和檔案一致**。

# 開場動畫（2026-12-23）

- 從目鏡看進去：視野由模糊到清楚，隨機出現錐蟲、梨形鞭毛蟲或微絲蟲，網站準備好後視野放大、露出網頁。樣式都在 `index.html`，`src/lib/opening.ts` 負責結束；沒有設最短播放時間，不會為了動畫多等。
- 圖是 `scripts/draw/opening.js` 逐格畫的（每隻 8 格並排），`make.sh` 會一起重畫成 `src/assets/drawn/boot-*.webp`。每次只下載一種蟲，圖要維持在 65 KB 以內。

# 手繪實驗室改版（2026-12-22）

- 生活史插圖（宿主、環境、病媒、蟲體）由 `scripts/draw/life.js` 畫，輸出到 `src/assets/life/`；`make.sh` 只畫 `scripts/learn-content/life_scenes.py` 有用到的。
- 「形態辨識」的自繪圖由 `scripts/draw/morph.js` 畫，輸出到 `src/assets/morph/`；標示文字和比例尺也寫在 `morph.js`，由 `make.sh` 匯出成 `scripts/learn-content/drawings.json`。哪張圖放在哪個標題底下改 `scripts/learn-content/drawings.py`，畫面元件是 `src/components/Learn/Drawing.tsx`。
- 首頁實驗室、顯微鏡、11 章的圖和目鏡邊框都由 `scripts/draw/` 畫出來，沒有外部圖片。重畫：`IANSUI=<芫荽字體 ttf> sh scripts/draw/make.sh`（需要 Playwright 與 ImageMagick，約 20 秒），輸出到 `src/assets/drawn/`。
- `pen.js` 是色鉛筆（紙紋、筆壓、排線、輪廓線）；斜面或曲面上的字用 `decal`：先在平的紙上寫好，再貼到物件表面，不要直接旋轉文字。`microscope.js` 是顯微鏡，`lab.js` 是整張實驗桌，`figures.js` 是寄生蟲與蟲卵，`pictures.js` 列出每張圖與夜間版。
- 移動顯微鏡後，`render.cjs` 會印出兩個目鏡的新位置，要填回 `src/lab/art.ts` 的 `LAB`；`EYES`（近看圖的範圍）要和 `src/index.css` 的 `.lab-scene i` 一致。
- `src/lab/stage.ts`：轉場順序是鏡頭湊近兩個目鏡、左右眼畫面合一、對焦；也處理滑鼠、觸控、鍵盤、物鏡與調焦。`src/components/LabHero.tsx` 是版面。
- 桌上可以點的東西：內容在 `src/lab/items.ts`（依課程筆記寫），位置在 `src/lab/places.json`（圖的單位，2400×1120）。移動物件後要改位置並重跑 make.sh，特寫圖 `d-*.webp` 就是照它裁的；`items.ts` 的 `MARGIN` 要和 make.sh 的 40 一致。
- logo 是梨形鞭毛蟲的平面向量圖：`python3 scripts/draw/logo.py public` 產生 `logo.svg` 和 `logo-dark.svg`；改圖後要另外把 `logo.svg` 轉成 192×192 的分頁圖示 `logo.png`。
- 兩眼視野融合：`src/lab/fuse.ts` 算出兩個圓連成一個的外框，`stage.ts` 的 `paintView` 處理交界的模糊與照片交疊。
- 目鏡從整個題庫隨機抽照片，短邊小於 220 px 的會重抽，因為放大到整個視野會糊。
- 全站顏色集中在 `src/index.css` 開頭，綠色保留給「答對」。標題字型 Iansui（芫荽，只有一種粗細，用細描邊加重），內文 Noto Sans TC。

# 交接說明：學習區（2026-11-27）


### 網站更新後還開著的分頁（`src/lib/lazyPage.ts`）
- 每次部署，各頁的程式檔都會換檔名，舊檔會消失。部署前就開著的分頁再點沒開過的頁，會抓不到檔案而顯示錯誤。
- 新增分頁元件時用 `lazyPage(() => import(...))`，不要直接用 `React.lazy`：抓不到檔案時它會比對首頁是不是新版本，是就自動重新載入一次；網路不穩則顯示「重新載入」按鈕。

### 學習區版面（仿 pathology-notes 的章節筆記站）
- `LearnLayout`：左側目錄（期中／期末 → 11 章 → 該章的主題頁與蟲種 → 目前頁面的小節，捲動時自動高亮）、手機版「目錄」抽屜、頂端閱讀進度條、按 `/` 的全站搜尋（`LearnSearch`，讀 `search.json`，結果直接跳到小節，以 `?sec=` 定位，因為用的是 HashRouter）。
- 每章一頁 `/learn/u/:id`（`UnitPage`）；蟲種頁、主題頁都改成一頁捲到底：漸層標題橫幅（`ChapterHero`）、重點 Key Concepts、帶色條的小節標題、注意／臨床／國考三種提示框（`NoteBox`）、上一頁／下一頁。共用元件在 `Chapter.tsx`，章節順序與小節 id 在 `src/learn/outline.ts`。
- 舊的 `?tab=` 連結仍可用（會捲到對應小節）。
- App 根容器由 `overflow-x-hidden` 改成 `overflow-x-clip`，否則 sticky 的頂欄與側欄失效。

## 合併後一定要做

1. **發布 Firestore 規則**：Firebase 主控台 → Firestore → 規則，貼上 `firestore.rules` 全文、把 `OWNER_EMAIL` 換成擁有者信箱後發布。沒發布的話，學習區的筆記、標籤、重點複習、我的圖片、圖片回報、速記卡與筆試紀錄都存不進去（頁面會跳「請確認資料庫規則已發布」）。
2. **（選用）啟用 AI 助教的回答**：Vercel → Settings → Environment Variables，擇一設定後重新部署：
   - 開源模型（OpenAI 相容介面，例如 Groq、OpenRouter、自架 Ollama）：`LLM_BASE_URL`、`LLM_MODEL`、`LLM_API_KEY`
   - Google Gemini：`GEMINI_API_KEY`（可選 `GEMINI_MODEL`，預設依 `api/_lib/gemini.ts` 的順序）
   沒設定時 AI 助教仍可用，只會列出最相關的筆記段落。
3. **（選用）單元講解影片**：管理員在「學習區 → 課程地圖」按「編輯單元影片連結」貼網址。

## 學習區有什麼

- 內容來源：寄生蟲學完整筆記冊一～冊四、期中／期末考複習筆記、國考預測與速記表。由 `scripts/learn-content/` 從 PDF 產生到 `content/learn/`（流程見該資料夾的 README）。
- **只有登入且核准的帳號看得到**：`/api/learn` 驗證 Firebase 登入，再用使用者自己的權杖讀 `users/{uid}.status`（或管理員）。圖片也走同一支 API；`content/` 不在 `dist`，本機開發也封鎖直接存取。
- 頁面：課程地圖（期中／期末、週次、單元數量與閱讀進度）、圖鑑（搜尋與多重篩選）、物種頁（速覽、形態辨識、生活史、致病與臨床、診斷與治療、易混淆、考點與練習、我的筆記與圖片）、主題頁、比較工具（蟲卵大小尺、並排比較、跨章查詢表、易混淆對照、瘧原蟲鑑別流程）、速記卡（FSRS）、筆試題（704 題）、學習進度（認圖 vs 知識、熟悉度分組）、AI 助教、圖片待更正、參考資料與圖片來源。
- 瘧原蟲試點：速覽卡直接取自筆記比較表、互動生活史、照片特徵熱點、血片鑑別流程。
- 跑考整合：考試中可標記照片（交卷後寫原因送出）；結果頁、錯題本、收藏每題有「看這隻蟲」「長得像」「回報這張照片」；物種頁與課程地圖可直接練對應的跑考題（用答案文字比對物種，見 `src/learn/match.ts`）。
- 首頁：學習區區塊（每日一蟲、公告）。第一次進首頁跳動畫導覽的選單，之後有新更新跳更新日誌，否則跳每日一蟲（可七天不推送）。頁尾可重看導覽與更新日誌。更新日誌在 `src/learn/changelog.ts`。
- 管理員：照片檢視器裡「編輯標註」可在照片上加特徵熱點（存在 `annotations`）；首頁學習區可發公告；「圖片待更正」可看全部回報並標成已更正／不需更正。
- 刪除帳號時會一併刪除學習區的個人資料（`AdminPanel.tsx`）。

## 需要實測（正式環境）

- 用一般學生帳號（已核准）打開 `/learn`，確認圖片會載入；用未核准帳號確認看到「帳號還沒通過審核」。
- 物種頁「練這隻的跑考題」數量：依題庫答案文字比對，若某種蟲顯示 0，多半是題庫答案的寫法沒對上 `registry.py` 的名稱或別名，補別名後重產內容即可。
- 手機上的照片檢視器（雙指縮放、原始尺寸）。

## 本機預覽（不用登入）

只供看版面：`LEARN_DEV_NOAUTH=1 VITE_LEARN_PREVIEW=1 npm run dev`。兩個開關只在開發模式有效，正式 build 與 Vercel 上會被忽略。這個模式沒有連資料庫，個人資料不會儲存。

## 還沒做的

- 互動生活史只做了瘧原蟲（試點）；其他物種顯示筆記的生活史圖與依原文「→」排列的步驟。可照 `curated.py` 的 `LIFECYCLES` 格式加。
- 特徵熱點目前標了瘧原蟲 19 張照片；其餘由管理員在檢視器裡加。
- 沒有訪客模式（依需求，學習區必須登入）；沒有做每題計時可調（依需求不做）。

---

# 前次交接說明（2026-11-15）

分支 `fix/bugs-and-hardening`。這份文件列出這次改了什麼、合併後你要手動做什麼、還有哪些沒做。

## 合併後一定要做

1. **發布 Firestore 規則**：`firestore.rules` 有改，要到 Firebase 主控台貼上並發布才生效（步驟見 docs/DEVELOPMENT.md）。
   沒發布的話，後台刪除帳號時「收藏與筆記」會刪不掉，帳號會被保留並跳出提示。
2. **實際操作一次**：這次的修改沒有在瀏覽器裡跑過（開發環境裝不了套件，網站也需要登入），只做了批改測試與語法檢查。請照下面「需要實測」逐項點過。

## 需要實測

| 項目 | 怎麼測 |
|---|---|
| 能正常 build | Vercel 的 Preview 部署成功、頁面打得開 |
| 登入 | 正常登入；把彈出視窗擋掉時會出現提示 |
| 待審核自動放行 | 新帳號停在「帳號審核中」，後台按核准後，不用重新整理就進得去 |
| 20 秒計時 | 圖片出現後才開始倒數；切到別的分頁再回來，秒數是對的 |
| 注音輸入 | 打字作答用注音選字按 Enter，不會跳題；選完字再按 Enter 才換題 |
| 提前交卷 | 考到一半按「提前交卷」→「確定交卷」 |
| 手寫板 | 手機、平板、滑鼠都能寫；時間到時正在寫的那一筆有留在原本那題；轉螢幕後筆跡不偏 |
| 手寫批改 | 50 題的批改時間明顯變短（現在一次辨識 4 題） |
| 手寫轉送 API | 這條只在瀏覽器直連失敗時才會用到，不容易自然觸發。若 Firebase API key 有設「網站限制」，伺服器端驗證可能被擋，手寫辨識失敗訊息會出現「HTTP 403」，這時到 Vercel 設環境變數 `FIREBASE_WEB_API_KEY` 放一把沒有網站限制的 key |
| 圖片放大 | 拖曳移動、滾輪縮放、手機雙指縮放、點一下 1x／2x |
| 結果頁 | 儲存後對錯按鈕鎖住；沒儲存就關分頁會跳警告 |
| 後台刪除帳號 | 刪一個測試帳號，確認錯題、測驗紀錄、收藏都一起消失 |
| 後台使用者狀態 | 沒有 status 欄位的舊帳號現在顯示為「待審核」（之前顯示成啟用，但實際上登不進去） |

## 這次改了什麼

**批改（`src/lib/grading.ts`，有測試）**
- 型態字只在完整單字時才去除，`ovale`、`donovani`、`Cystoisospora`、「卵形瘧原蟲」不再被切壞。
- 同屬不同種不再給分（之前 `Plasmodium vivax` 會被當成 `Plasmodium ovale`）。
- 題庫寫縮寫 `E. histolytica` 時，寫全名也給分。`Taenia spp.` 這種只寫屬名的答案，寫對屬名就給分。
- 中文一次列好幾種蟲不給分；「中華肝吸蟲」對「肝吸蟲」給分。

**備註格式（`src/lib/noteFormat.ts`）**
- 不再把「4-10 m」改成「4-10 μm」。只整理 `um`、`µm` 的寫法。
- 影響：以前靠這條規則補回 μ 的備註（從 Word 貼上時 μ 不見、只剩「4-8 m」），現在會照原樣顯示成「m」，需要到後台把備註改成「μm」。

**登入與帳號（`src/App.tsx`）**
- 讀取失敗時顯示「載入失敗」與重新載入按鈕，不再卡在載入中。
- 登入失敗有提示。
- 帳號狀態即時更新（核准、停用都立刻生效）。
- 登出或被停用時清掉瀏覽器裡的題庫快取。

**考試（`ExamSession.tsx`）**
- 計時改用實際時間計算，圖片載入後才開始（最多等 8 秒），並預載下一題。
- 圖片載入失敗有提示。
- 注音選字的 Enter 不再跳題。
- 新增「提前交卷」。考試中關閉或重新整理分頁會警告。
- 手寫板改用 Pointer 事件：高解析度螢幕不糊、轉螢幕不偏移、時間到時的最後一筆不遺失、單點（i 的點）也會留下。
- 洗牌改用 Fisher–Yates。「同一種蟲只出一張」比對時忽略大小寫與多餘空格（不同型態仍算不同題）。
- 題庫讀取失敗時顯示「載入失敗」，不再誤報「題庫為空」。

**結果頁（`ResultsView.tsx`）**
- 手寫辨識一次處理 4 題。
- 儲存後鎖定對錯與手動修正。未儲存就離開會警告。

**其他頁面**
- 圖片放大（`ImageModal.tsx`）：可拖曳、滾輪縮放、雙指縮放，最大 6 倍。
- 作答歷程、錯題本：載入失敗有專屬畫面。排序改在瀏覽器做，不再需要 Firestore 複合索引（所以沒有新增 `firestore.indexes.json`）。
- 考試紀錄每次造訪只讀一次，首頁、作答歷程、考前衝刺共用（`src/lib/examResultsCache.ts`）。
- 後台：全站測驗紀錄改成打開「使用者」分頁才讀。刪除帳號會分批刪並包含收藏。新增管理員時找不到帳號會擋下。

**安全性**
- `firestore.rules`：建立帳號時 email 必須等於登入的 email；測驗紀錄的時間必須是伺服器時間、題數上限 100；管理員可以刪除使用者的收藏。
- `/api/recognize-handwriting`：要帶登入憑證，每人每分鐘上限 300 次（`api/_lib/auth.ts`）。限流存在記憶體裡，Vercel 多個執行個體之間不共用，只能擋一般濫用。

## 還沒做的

1. **題目圖片搬家**：圖片仍然走 Google Drive 直連，多人同時考試時可能被限流破圖。要搬到 Firebase Storage 之類的地方，需要你決定放哪裡，並重新上傳或寫搬移程式。
2. **統計彙總**：首頁仍會讀該使用者全部測驗紀錄（現在每次造訪只讀一次）。要再省，需要把統計數字存進 user 文件，這會動到資料結構與舊資料轉換。
3. **手寫辨識服務**：仍然用 Google 輸入法的非公開端點，沒有服務保證。失效時使用者可以在結果頁「手動修正」，但沒有自動切換到打字。
4. **沒用到的套件**：`@google/genai` 已經沒在用。移除需要重新產生 `package-lock.json`，這個環境連不上 npm，所以沒動。在本機執行 `npm uninstall @google/genai` 即可。
5. **`AdminPanel.tsx` 拆檔**：仍是 1,400 行的單一檔案，沒有拆。
6. **刪除帳號不會刪 Firebase Auth 帳號與登入紀錄**：只刪資料庫裡的資料。被刪的人再登入會重新變成待審核。要連 Auth 帳號一起刪，需要伺服器端的管理權限（service account）。
7. **刪除題目不會清掉別人錯題本裡的那一題**：錯題本存有題目副本，仍會顯示。
8. **測試範圍**：只有批改與備註格式有測試。計時、手寫板、圖片放大都沒有自動測試。
9. **`tsc --noEmit`（`npm run lint`）沒跑過**：缺套件無法完整檢查型別，只確認了沒有語法錯誤與未定義的名稱。
