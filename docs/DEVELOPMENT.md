# 部署與開發

網站介紹見 [README](../README.md)，各功能的實作細節見 [HANDOFF](../HANDOFF.md)，增加題庫照片見 [PHOTO_BANK](../PHOTO_BANK.md)。

- 前端：React + Vite + Tailwind
- 資料庫與登入：Firebase（Firestore + Google 登入），設定在 `firebase-applet-config.json`
- 手寫批改：Google 手寫輸入法引擎（依筆畫軌跡辨識，支援繁中與英文），辨識結果再用與打字模式相同的規則批改（學名逐字比對）。不需要任何 API key。

## 部署到 Vercel

1. 到 [vercel.com](https://vercel.com) 用 GitHub 登入 → **Add New → Project** → 選這個 repo → **Import**。
2. 按 **Deploy**。照片不在 repo 裡，第一次部署前要先接上照片儲存空間（見下一節）；影像辨識模型在 `public/models/identify/`，不需要設定。完成後會得到一個 `xxx.vercel.app` 網址；可在 Settings → Domains 改成好記的名稱。
3. 到 [Firebase 主控台](https://console.firebase.google.com) → 專案 `gen-lang-client-0504306787` → **Authentication → Settings → Authorized domains** → 加入你的 `xxx.vercel.app` 網域，否則 Google 登入會失敗。

之後只要更新這個 repo 的程式碼，Vercel 就會自動重新部署，網址不變。

## 照片

題庫照片不放在 repo，存在 Vercel Blob 的**私有**儲存空間。每次部署時，`scripts/photo-store.mjs` 依 `content/photos.json` 的清單取回照片封裝檔，核對大小與 SHA-256 後才建置；缺檔或不符就中止部署，線上版本不受影響。網站仍由 `/api/learn` 和 `/api/learn-photos` 提供照片。

1. Vercel → Storage → Create → Blob，存取方式選 **Private**，再連到這個專案。
2. 第一次要把封裝檔放進去：在有封裝檔的電腦設定 `BLOB_READ_WRITE_TOKEN`，執行 `npm run photos`。

照片各有作者與授權，逐張列在 `content/learn/bank.json` 的 `source`。部分照片不一定能隨程式碼散布，所以不放進 repo。

## 外部 AI 第二意見（選用）

影像辨識不夠確定時的「再確認一次」按鈕。在 Vercel 的環境變數設定下面這把金鑰才會出現；沒有設定時，按鈕不顯示，其他功能不受影響。

- `IDENTIFY_GEMINI_API_KEY`：Google AI Studio 的金鑰。要用獨立的 Google 專案，額度才不會和 AI 助教的 `GEMINI_API_KEY` 共用。
  目前用的 Gemini Helium 不必開啟付費。免費次數不多（每天約 20 次，全站共用，以 AI Studio 顯示為準），用完時只顯示網站模型的結果。
  免費版的內容可能被 Google 用來改進產品，按鈕旁已寫明；改用付費專案時要一起改那段文字。

模型順序在 `api/_lib/secondOpinion.ts`。每位訪客每分鐘 3 次、每天 5 次，每個網路位址每天 15 次（每份函式各自計算，是近似值）；真正的上限是金鑰的額度。

流程：外部模型不知道網站模型的答案，獨立看圖（`look`）；`settle`（`src/lib/identifyScore.ts`）合成一個答案：網站第一名的相似度有 30% 以上就用網站的，不到才用外部模型的。這個門檻是用目前的辨識模型選的，**換辨識模型時要重新檢查**。

## 本機執行（選用）

需要 Node.js 22 以上。沒有照片儲存空間的權限時，網站照樣能開，只是題庫照片不會顯示。

```bash
npm install
npm run dev                   # http://localhost:3000
```

## 測試

```bash
npm test                      # 批改規則、備註格式與影像辨識計分的測試
```

改了 `src/lib/grading.ts` 之後請先跑一次，確認沒有把對的判成錯、錯的判成對。

## 更新 Firestore 規則

`firestore.rules` 裡的擁有者信箱是佔位文字 `OWNER_EMAIL`，發布前要換成真正的信箱（不要 commit）。

`firestore.rules` 改了之後不會自動生效，要到 Firebase 主控台 → Firestore Database → 規則，把檔案內容貼上並發布（或用 `firebase deploy --only firestore:rules`）。

## 檔案結構

| 路徑 | 說明 |
|---|---|
| `src/` | 前端網頁（React） |
| `src/lib/handwritingRecognition.ts` | 手寫辨識（瀏覽器直接呼叫辨識引擎） |
| `api/recognize-handwriting.ts` | 備援用的辨識轉送 API（瀏覽器直連失敗時使用） |
| `api/_lib/inputTools.ts` | 轉送 API 的共用邏輯 |
| `api/_lib/auth.ts` | 登入驗證與流量限制 |
| `api/guest-pass.ts`、`api/_lib/guestPass.ts` | 免登入期間發給訪客的通行證 |
| `src/learn/identify.ts` | 影像辨識：在瀏覽器裡執行模型、找目標（照片預設不上傳） |
| `api/second-opinion.ts`、`api/_lib/secondOpinion.ts` | 使用者按下按鈕後，把圈選的那一塊傳給外部 AI，得到一個合併後的答案 |
| `src/lib/identifyScore.ts` | 影像辨識的排名、門檻與判斷依據規則 |
| `public/models/identify/` | 辨識模型、參考照片向量、各類測試成績（`meta.json`）與照片授權清單（`credits.csv`） |
| `tests/` | 批改與影像辨識規則的測試 |
| `server.ts` | 本機開發用伺服器 |
| `firestore.rules` | Firestore 安全規則（需在 Firebase 主控台或 CLI 部署才會生效） |
