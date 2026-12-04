# 題庫：類別資料夾

每個資料夾就是一個類別：

```
fake-police/
  guide.md          類別說明（第一行 `# 標題` 是類別名稱）。AI 即時生成時，會把整份內容當作出題指示
  examples/
    01.json         範例題，數量不限。遊戲抽到這個類別時，會從中隨機選一題
    02.json
    03.json
```

AI 即時生成時，除了 `guide.md`，也會參考這個類別的範例題（最多隨機挑 3 題），所以範例越多，生成的題目變化越大。

範例題的格式定義在 `packages/shared/src/index.ts` 的 `QuestionSchema`。
伺服器啟動時會檢查每一題，格式不符會直接報錯並指出是哪個檔案。
也可以執行 `npm run check:content -w @game/server` 檢查所有類別，並列出每個類別有幾題範例、用了哪些格式。

新增類別：複製任一資料夾、改名（只用英文小寫和 `-`），再改寫 `guide.md` 和 `examples/` 裡的題目。

## 情境格式（format）

| format | 呈現方式 | contactName | contactDetail | title | messages |
|---|---|---|---|---|---|
| `chat` | 聊天訊息 | 對方名稱 | LINE ID 等 | 空字串 | 一來一往的訊息 |
| `sms` | 手機簡訊 | 發送號碼或名稱 | 「簡訊」等 | 空字串 | 簡訊內容 |
| `call` | 來電逐字稿 | 通常是「未知來電」 | 來電號碼 | 空字串 | 通話內容 |
| `email` | 電子郵件 | 寄件人名稱 | 寄件地址 | 信件主旨 | `them`：內文段落 |
| `social` | 社群貼文 | 帳號或粉專名稱 | 「贊助」「2 小時前」等 | 空字串 | `them`：貼文段落；`system`：別人的留言（`名字：留言`）；`me`：你的留言 |
| `web` | 網頁畫面 | 網站名稱 | 網址列的網址 | 網頁大標題 | `them`：內容段落；`system`：輸入欄位或按鈕（`輸入欄位：信用卡號`、`按鈕：確認付款`） |

`sender` 的意思：`them` 是對方、`me` 是玩家、`system` 是系統提示（在 social 和 web 有上表的特殊用法）。

## 破綻標記（redFlags）

`messageIndex` 是 `messages` 的索引，第一則是 `0`。
破綻若在**標題列**（對方名稱、電話、寄件地址、網址），`messageIndex` 填 `-1`。

## 虛構資料規則

- 電話號碼要用 X 遮蔽部分數字，例如 `09XX-XXX-214`（165、110 等官方專線除外）
- 網址與 email 一律使用 `.example` 結尾的虛構網域，例如 `https://tw-parcel-check.example/u8k`
- 人名、公司名、店名、銀行名都要虛構
