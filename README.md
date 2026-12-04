# 識破詐騙大作戰

讓民眾在銀行等待叫號時，用手機練習識破金融詐騙的網頁小遊戲。
掃描號碼單上的 QR code 即可遊玩，不需要登入。

## 玩法

一局 5 題，從所有類別中隨機抽出 5 個不重複的類別：

- **4 題**：直接使用該類別的範例題
- **1 題**：由 Claude Haiku 5.5 依照該類別的 `guide.md` 即時生成，出現在第 1～5 題的隨機位置

開局時顯示「AI 正在幫你準備題目」，等待固定時間（預設 11 秒 = 生成上限 10 秒 + 1 秒；實測生成最慢約 6.4 秒）後，一次取得 5 題，之後依序作答不再等待。所有題目的回應格式完全相同，所以分不出哪一題是 AI 即時生成的。

網站中所有「165 反詐騙專線」按鈕都會開啟同一個資訊頁（只顯示號碼與返回鍵），不會直接撥出電話。
即時生成在開局時就於背景開始；若逾時或失敗，改用這局沒抽到的類別的範例題代替。

## 專案結構

```
apps/web          React + TypeScript + Tailwind 前端（Vite）
apps/server       Fastify + TypeScript 後端：出題、計時、判題、呼叫 Claude
packages/shared   前後端共用的題目格式（Zod schema）與檢查規則
content/categories 題庫：每個類別一個資料夾（guide.md + example.json）
```

## 開發

需要 Node.js 22 以上。

```bash
npm install
cp .env.example .env          # 填入 ANTHROPIC_API_KEY，或執行 ant auth login
QUESTION_DELAY_MS=3000 npm run dev   # 前端 http://localhost:5173，等待時間縮短成 3 秒
```

沒有設定 API 金鑰也能玩，即時生成的那一題會自動改用範例題。

| 指令 | 用途 |
|---|---|
| `npm run dev` | 同時啟動前後端 |
| `npm test` | 執行測試 |
| `npm run typecheck` | 型別檢查 |
| `npm run check:content -w @game/server` | 檢查題庫所有類別的格式 |
| `npm run gen:try -w @game/server -- 20` | 實測生成 20 次，看生成時間的 p95 與最慢值，用來校正等待時間 |

## 正式環境

```bash
npm run build   # 打包前端到 apps/web/dist
npm start       # 後端同時提供 API 與前端頁面（預設 port 3000）
```

## 部署（以 Render 為例）

| 欄位 | 值 |
|---|---|
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| 環境變數 | `ANTHROPIC_API_KEY`（必填）、`ROUND_LIMIT_PER_10_MIN`（選填，預設 30） |

注意：進行中的局保存在伺服器記憶體裡，所以只能開**一個** instance，重新部署或重啟會中斷正在玩的局。

部署完成後產生 QR code：

```bash
npm run qr -w @game/server -- https://你的網址
```

會在專案最上層產生 `qrcode.png`（高解析度圖片）與 `qrcode.svg`（向量檔，適合印刷）。

## 新增題目

見 [`content/README.md`](content/README.md)。
