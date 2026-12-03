# 題庫：類別資料夾

每個資料夾就是一個類別，包含兩個檔案：

| 檔案 | 用途 |
|---|---|
| `guide.md` | 類別說明。第一行 `# 標題` 是類別名稱。AI 即時生成時，會把整份內容當作出題指示。 |
| `example.json` | 一道範例題。遊戲會直接拿它出題，AI 也會參考它的風格與長度。 |

`example.json` 的格式定義在 `packages/shared/src/index.ts` 的 `QuestionSchema`。
伺服器啟動時會檢查每個類別，格式不符會直接報錯並指出是哪個檔案。

新增類別：複製任一資料夾、改名（只用英文小寫和 `-`），再改寫兩個檔案即可。
可以執行 `npm run check:content -w @game/server` 檢查所有類別。

## 虛構資料規則

- 電話號碼要用 X 遮蔽部分數字，例如 `09XX-XXX-214`（165、110 等官方專線除外）
- 網址一律使用 `.example` 結尾的虛構網域，例如 `https://tw-parcel-check.example/u8k`
- 人名、公司名、店名都要虛構
