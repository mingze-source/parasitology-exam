# 跑考圖片更新

正式站的圖庫由兩部分組成。專案內建圖片經過 /api/learn 驗證登入和帳號狀態。管理員新增的資料由 Firebase 規則管理。舊版 Firestore 題目和歷史紀錄保留，抽題只讀取新版題庫。

## 日常操作

1. 使用管理員帳號開啟「管理後台 → 題目管理」。這裡列出整個題庫，按「新增圖片」上傳。也可以從「跑考圖庫 → 上傳圖片」或教材頁「新增題圖」進入。
2. 選擇 JPG、PNG、WebP 檔案，每個原檔最多 10 MB。相同答案、來源與圖說可多選。可直接下載的 Google Drive 單張圖片可以貼上連結，按「載入雲端圖片」核對預覽，下載上限 4 MB。私人檔案可先下載或使用桌面版雲端硬碟同步資料夾。
3. 填寫題目、分類、答案與出處，核對作者、原始網頁、頁碼和授權。中間宿主與其他主題可以獨立出題。後台會將圖片轉換成 WebP 儲存副本，日後修改 Drive 原檔不會自動更新。
4. 每張圖的題目與圖檔會一起儲存。多選匯入後查看未加入清單。其他使用者重新整理即可讀到新圖。從「管理員新增」可編輯上傳題目的出處和答案。
5. 私人筆記「我的圖片」保留個人用途，請用管理後台新增全站考題。

## 維護

- content/learn/bank.json 包含內建題目和來源。content/learn/media/index.json 以檔名索引分段編號、位移和長度。伺服器按需讀取單一檔案，原始資料不放入 public。
- 執行 node scripts/photo-archive.mjs 核對圖庫，使用 unpack 參數可取出原圖和縮圖，使用 pack 可從已核對的 bank.json、img、thumb 重建封裝。原圖 ID 為 p 加上 SHA-256 前 20 個十六進位字元。更新內建圖時同步維護教材引用和來源。
- 少量增加內建圖時，把新圖放進 content/learn/img、thumb 並加進 bank.json，再執行 node scripts/photo-archive.mjs append。它只把新圖寫進新的分段，舊分段不變。
- Vercel 每支 function 連同檔案最多 250 MB（解壓後），所以圖片分兩個封裝：content/learn/media 由 api/learn.ts 提供，content/photos 由 api/learn-photos.ts 提供。bank.json 裡 archive 是 2 的題目放在 content/photos，新圖都標 2。photo-archive.mjs 會檢查兩邊都在 240 MB 以下，快滿時照同樣做法再加一支 function。
- 作答後的解析放在 content/learn/explain.json，直接編輯這個檔案。features 以 bank.json 的 zh 為索引，是每種蟲固定的特徵清單，依蟲期分組；photos 以照片 ID 為索引，note 是這張照片怎麼看，seen 列出看得到的特徵和圈的位置 [x, y, r]（x 是寬的比例、y 是高的比例、r 是半徑佔寬的比例），空陣列代表整張圖都看得到、不必圈。沒有 photos 的照片只顯示清單，不打勾。標註時要逐張看原圖，看不清楚的不要勾；圈好後把圈畫回圖上核對。
- Vercel 單次回應上限 4.5 MB。bank.json 由 api/learn.ts 以 gzip 傳送。
- source.trainingId 是這張圖在影像辨識訓練集的編號。評估模型時，有這個欄位的圖要跟訓練集對過，避免同一張圖同時拿來訓練和測試。
- 題庫有照片、蟲種頁卻沒有時，執行 npx tsx scripts/link-photos.ts 蟲種代號=封面圖編號，會把照片放進該頁並設定卡片封面。
- 新增題目的 questions 文件以 bankVersion 等於 2 篩選。meta 集合中的 photo_ 和 thumb_ 文件分開存放圖片與縮圖。帳號權限依 firestore.rules，部署網站不用重設資料庫。
- 瘧原蟲的特徵標註和「點出特徵」題讀 content/learn/species/*.json 的 hotspots，以圖片檔名為索引；x、y 是圖片比例座標，r 是作答容許半徑。來源資料在 scripts/learn-content/curated.py，更換圖片後要重新對位置。
