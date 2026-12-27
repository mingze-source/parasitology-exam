# 學習區內容產生流程

學習區的文字、題目和圖片全部由這個資料夾的程式從 PDF 產生，輸出到 `content/learn/`。
`content/learn/` 只透過 `/api/learn`（需登入且帳號已核准）提供，不會被當成靜態檔公開。

## 需要的檔案（不放進 git）

放在同一個資料夾，例如 `~/learn-src/`，檔名固定：

| 檔名 | 內容 |
|---|---|
| `v1.pdf` | 寄生蟲學完整筆記 冊一 總論與檢驗技術 |
| `v2.pdf` | 冊二 原蟲 |
| `v3.pdf` | 冊三 吸蟲與絛蟲 |
| `v4.pdf` | 冊四 線蟲與節肢動物 |
| `mid_review.pdf` | 期中考複習筆記（考古題詳解） |
| `final_review.pdf` | 期末考複習筆記（考古題詳解） |
| `mid_forecast.pdf` | 國考預測與速記表 期中篇 |
| `final_forecast.pdf` | 國考預測與速記表 期末篇 |

## 執行

```bash
pip install pymupdf pillow           # 第一次
cd scripts/learn-content
SRC=~/learn-src; OUT=/tmp/learn-out; mkdir -p $OUT/img
for v in v1 v2 v3 v4; do python3 parse_notes.py $SRC/$v.pdf $v $OUT/$v.json $OUT/img; done
python3 parse_questions.py $SRC $OUT/questions.json
python3 keep_names.py ../../content/learn/img $OUT   # 換新版筆記時：沒變的圖沿用舊檔名
python3 build_content.py $OUT $OUT/content
python3 verify.py                       # 列出速覽卡用詞和筆記原文不同的地方，逐項看過
rm -rf ../../content/learn && cp -r $OUT/content ../../content/learn
python3 own_notes.py                    # 文字內容的來源改成「自編筆記」
python3 fill_gaps.py                    # 讓每個標題和底下的內容對得上
python3 keypoints.py                    # 寫入每章的「本章重點」
python3 corrections.py                  # 套用核對後的內容更正與預測題選項
```

`verify.py` 需要在 `/tmp/learn-out` 旁邊執行時，把程式裡的 `out/` 改成你的輸出資料夾。

## 各檔案做什麼

- `parse_notes.py`：用字型、顏色、位置判斷章、節、小節、段落、條列、表格、提示框、圖說；切出圖片轉 webp，「照片 A–I」圖版切成單張。
- `parse_questions.py`：國考題（兩欄排版，含逐項詳解）、校內考古題詳解、預測題、預測會怎麼變、速記聯想表。校內考古題目前不放上網站（`corrections.py` 的 `SCHOOL_QUESTIONS`）。
- `registry.py`：76 種蟲的中英名、別名、對應筆記章節、速覽卡、篩選標籤、相似蟲種；20 個主題頁；課程單元與週次；圖片來源說明。**新增或修改蟲種改這裡。**
- `curated.py`：人工校對的資料：瘧原蟲互動生活史、蟲卵大小、照片特徵熱點。
- `own_notes.py`：在 `build_content.py` 之後跑，把文字內容的講義檔名、筆記冊名與投影片頁碼改成「自編筆記」；照片的作者與授權不動。
- `fill_gaps.py`、`fill_gaps_data.py`：在 `own_notes.py` 之後跑。補上生活史步驟和缺少的速覽卡，把放在「形態辨識」底下的臨床、診斷、治療段落移到自己的標題，修復轉檔時錯亂的表格與遺失的公式，刪掉指向 PDF 章節的字句。**改生活史步驟改 `fill_gaps_data.py`，每一步配哪張插圖改 `life_scenes.py`（兩邊步驟數要一樣）。**
- `drawings.py`、`drawings.json`：「形態辨識」的自繪圖放在哪個標題底下，由 `fill_gaps.py` 呼叫。改了 `scripts/draw/morph.js` 的標示後，先跑 `node scripts/draw/render.cjs --labels scripts/learn-content/drawings.json`，再重跑 `fill_gaps.py` 和 `keypoints.py`。
- `keypoints.py`：每章的「本章重點」，由網站筆記濃縮而成，寫進 `index.json` 的 `units[].points`。**改重點改這裡。**
- `corrections.py`、`predicted_options.json`：最後跑。前者更正核對時發現的錯字、數值與用詞（復發＝relapse、再發作＝recrudescence、隱子＝hypnozoite），後者是 196 題預測題的選項順序和逐項詳解。**改預測題的選項或詳解改 `predicted_options.json`。**
- `build_content.py`：組成網站用的 JSON（物種頁、主題頁、題目、速記卡、比較資料、AI 助教檢索段落）。
- `keep_names.py`：圖片檔名依頁碼產生，新版筆記頁碼一動，檔名全部改變，照片熱點（`curated.py`）和同學存的「隱藏照片」「圖片待更正」就對不到。這支程式把像素完全相同的圖改回舊檔名；新畫的圖若剛好撞到舊檔名，加上 `-r2`。對照表寫在 `$OUT/renamed.json`（不用複製到網站）。
- `verify.py`：把速覽卡的每個詞拿去比對該物種的筆記原文。

## 圖片來源

圖說結尾的「（來源：…）」或「（本筆記繪製…）」會被解析成來源標示，顯示在每張圖下方。
來源分類（CDC DPDx／臺灣疾管署圖譜／課堂投影片／本站筆記重繪）在 `registry.py` 的 `SOURCES`。
新 PDF 的圖說請維持同樣寫法，否則會顯示「來源：未標示（請回報）」。
