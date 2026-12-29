# 影像辨識的訓練程式

這裡是「影像辨識」模型的訓練程式。網站在瀏覽器裡執行的模型放在 `public/models/identify/`。

## 模型怎麼學

一張照片同時教模型三件事：

1. **蟲種**：84 種寄生蟲與病媒，加上 6 類不是寄生蟲的東西（血球、花粉、空白視野等）。
2. **形態特徵**：164 項，例如有卵蓋、有肩、兩端卵塞（`features.json`）。辨識結果的「判斷依據」就是從這裡來的。
3. **時期**：蟲卵、囊體、活動體、幼蟲、成蟲、血液中的蟲體。

另外有兩個重點：

- **專攻容易搞混的蟲**：先用訓練照片做五折交叉驗證，算出哪些蟲常被認錯，訓練時要求模型把這幾種拉開更大的差距。
- **模擬手機對著目鏡拍的照片**：隨機縮小目標、失焦、改變染色、加上目鏡暗角與測微尺。

## 檔案

| 檔案 | 用途 |
|---|---|
| `confusion.py` | 算出容易搞混的蟲種（只用訓練照片） |
| `train.py` | 訓練，內含影像增強、模型與損失函數 |
| `blend.py` | 把幾個版本的權重平均 |
| `evaluate.py` | 用沒有拿來訓練的照片評分 |
| `export_onnx.py` | 轉成網站使用的 ONNX 檔 |
| `features.json` | 每種蟲在各時期看得到的特徵 |

## 執行

```bash
pip install -r requirements.txt
python confusion.py dataset.npz siglip_features.npy confusion.npz
python train.py dataset.npz confusion.npz model_c --epochs 4 --steps 800 --warm model_a.keras
python blend.py final model_a:0.3 model_b:0.35 model_c:0.35
python evaluate.py dataset.npz final
python export_onnx.py dataset.npz final model.onnx
```

`dataset.npz` 要有這些欄位：

| 欄位 | 內容 |
|---|---|
| `X` | 照片，288 × 288，uint8 |
| `y` | 類別名稱，和 `features.json` 相同；不是寄生蟲的類別以「〔非蟲〕」開頭 |
| `id` | `照片編號/裁切編號` |
| `stage` | `egg`、`cyst`、`troph`、`larva`、`adult`、`blood`，不知道就留空 |
| `heldout` | 是否為測試照片 |
| `weight` | 抽樣權重，一般為 1 |

## 說明

- **照片不在這裡。** 訓練照片來自多個來源，授權各不相同，所以只公開程式。沒有照片就不能直接重現成績。
- 這是整理過的版本。特徵標記、易混淆蟲種的計算、影像增強和損失函數，都和最後一次訓練使用的程式比對過，結果相同。
- 網站的模型是三個版本的權重平均，前面的版本用較早的設定訓練。
- 網站的測試成績記在 `public/models/identify/meta.json`：4,618 張事先裁好目標的測試照片，第一名答對 75.6%，前三名 87.2%。由網站自動找目標的成績與測試條件，見[專案介紹](../README.md#影像辨識)。
- 骨幹是 Google 公開的 EfficientNetV2B0（ImageNet 權重）；`confusion.py` 使用 Google 的 SigLIP 2 影像特徵。程式以 TensorFlow 撰寫，由 AI（Claude）依團隊的要求撰寫並協助整理。
- 辨識結果供學習參考，不能當作檢驗報告。
