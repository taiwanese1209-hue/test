# LINE 排程發文（類 Buffer）

用**個人 LINE 帳號**，在指定時間自動把訊息發到群組。網頁介面可以預先排好時間與內容、設定每天/每週重複、編輯、複製、立即發送。

家裡電腦負責發送，**手機透過 Tailscale 隨時隨地管理排程**（見第三節）。

![概念](https://img.shields.io/badge/原理-模擬鍵盤操作_LINE_電腦版-06c755)

---

## 一、可行方法總覽

LINE **沒有**開放「個人帳號」的官方 API（LINE Notify 也已於 2025/3/31 停止服務），所以以個人帳號定時發訊，只能靠「自動操作 App」或非官方手段。

| # | 方法 | 用個人帳號？ | 難度 | 封號風險 | 說明 |
|---|------|:---:|:---:|:---:|------|
| 1 | **電腦版 LINE + 鍵盤自動化**（本專案） | ✅ | 中 | 低 | Python/pyautogui 模擬你打字送出。電腦需開著、不能鎖螢幕。 |
| 2 | Windows：Power Automate Desktop + 工作排程器 | ✅ | 低 | 低 | 免費、可視化錄製「開 LINE → 搜尋群組 → 貼上 → Enter」，再用工作排程器定時執行。 |
| 3 | Windows：AutoHotkey 腳本 | ✅ | 中 | 低 | 與 #1 同原理，腳本更輕量。 |
| 4 | macOS：Shortcuts / AppleScript + 行事曆或 launchd | ✅ | 中 | 低 | `tell application "LINE" to activate` 再用 System Events 送按鍵，需開「輔助使用」權限。 |
| 5 | iPhone「捷徑」個人自動化 | ⚠️ 部分 | 低 | 低 | 可設定時間觸發，但 LINE 的 Siri 傳訊動作通常只適用好友、常需手動確認，群組不穩定。 |
| 6 | Android：Tasker + AutoInput / MacroDroid | ✅ | 中 | 低 | 用無障礙服務自動點擊 LINE。手機需保持解鎖或設定自動解鎖。 |
| 7 | Android 模擬器（BlueStacks/LDPlayer）+ 巨集 | ✅ | 中 | 中 | 在電腦上跑手機版 LINE，用模擬器內建巨集排程。注意：手機版 LINE 一個帳號只能登入一台手機。 |
| 8 | 非官方協定函式庫（linepy、CHRLINE 等） | ✅ | 高 | **高** | 直接模擬 LINE 客戶端協定，違反使用條款，容易被鎖帳號，且常因 LINE 更新失效。**不建議**。 |
| 9 | 改用 LINE 官方帳號 / Messaging API 機器人 | ❌ | 低 | 無 | 官方帳號後台本身就有「預約訊息」；但顯示的是機器人身分，不是你本人。 |
| 10 | 手動替代：LINE 記事本「活動」提醒、手機鬧鐘 | ✅ | 最低 | 無 | 到時間提醒你自己手動發，不是真正自動。 |

**建議**：要「個人帳號 + 真的自動 + 低風險」，最實際的是 #1～#4（電腦版自動化）。本專案就是 #1，並加上類似 Buffer 的網頁管理介面。

---

## 二、安裝與使用（本專案）

### 需求
- Windows 10/11 或 macOS，已安裝並登入 **LINE 電腦版**
- Python 3.9+

### 步驟
```bash
cd line-scheduler
pip install -r requirements.txt
python app.py
```
第一次啟動會請你**設定密碼**（手機登入用，電腦本機開啟免密碼）。之後打開瀏覽器到 <http://127.0.0.1:5000>。

> Windows 第一次啟動可能跳出防火牆詢問，請按「允許」，手機才連得進來。

1. 預設是 **測試模式**：到時間只會在終端機印出訊息，不會真的送出。
2. 新增一則排程，按「立即發送」，確認終端機有印出內容。
3. **校正位置**（必做，否則正式模式會拒絕發送）：另開一個 PowerShell／終端機，在同一個資料夾執行
   ```
   python calibrate.py
   ```
   照提示把滑鼠移到 LINE 的「搜尋框」和「第一筆搜尋結果」上，程式會記住位置。
4. **診斷測試**（不會真的送出）：
   ```
   python diagnose.py 你的測試群組名稱
   ```
   程式會放慢速度一步一步操作，最後只把測試文字貼到輸入框、不按 Enter。確認打開的是正確群組。
5. 確認無誤後，在右上角取消勾選「測試模式」，再對一個**只有你自己的測試群組**按「立即發送」。
6. 沒問題就可以正式排程了。

### macOS 額外設定
系統設定 → 隱私權與安全性 → **輔助使用**，把「終端機」（或你執行 Python 的 App）打開，否則無法送出按鍵。

### 運作時的注意事項
- 程式與 LINE 電腦版都要開著；電腦**不能睡眠、不能鎖定螢幕**（Windows 可在電源設定中關閉睡眠）。
- 發送那幾秒程式會操作鍵盤，請勿同時使用電腦。緊急中斷：把滑鼠移到螢幕**左上角**。
- 群組名稱請盡量**獨一無二**，因為程式會開啟搜尋結果的第一筆。
- 若程式在排程時間沒開，`grace_minutes`（預設 10 分鐘）內重開會補發，超過則標為「已錯過」。
- 只有**本機**和 **Tailscale 網路內的裝置**能連線；同一個 Wi-Fi 的其他人或外網都會被拒絕（403）。從 Tailscale 連線要輸入密碼。

### 設定檔 `config.json`（第一次執行自動產生）
| 欄位 | 預設 | 說明 |
|---|---|---|
| `dry_run` | `true` | 測試模式，網頁右上角也能切換 |
| `delay` | `0.8` | 每個步驟等待秒數；電腦較慢或常點錯就調大 |
| `grace_minutes` | `10` | 錯過時間後仍補發的分鐘數 |
| `min_gap_seconds` | `5` | 兩則訊息之間最少間隔 |
| `window_title` | `"LINE"` | Windows 上 LINE 視窗標題 |
| `port` | `5000` | 網頁使用的連接埠 |
| `allow_tailscale` | `true` | 允許 Tailscale 裝置（你的手機）連線；設 `false` 就只能在電腦上用 |
| `allow_lan` | `false` | 允許同一個 Wi-Fi 的裝置連線（不建議） |
| `password_hash`、`secret_key` | 自動產生 | 不要手動修改；要改密碼請執行 `python app.py --reset-password` |
| `require_calibration` | `true` | 沒執行過 `calibrate.py` 時拒絕正式發送，避免發錯群組 |
| `click_search` / `click_first_result` / `click_message_box` | 由校正寫入 | 相對 LINE 視窗左上角的點擊位置 |
| `result_double_click` | `false` | 點一下搜尋結果打不開聊天室時，改成 `true` |
| `shortcuts_windows` / `shortcuts_mac` | 見檔案 | `chat_tab` 切到聊天分頁、`search` 開啟搜尋。若你的 LINE 版本快捷鍵不同，在這裡修改；`select_first_result` 可填 `down` 以先選第一筆結果 |

### 發錯群組／沒送出時
- **總是發到置頂或最上面的群組**：代表搜尋沒生效。執行 `python calibrate.py` 校正，再用 `python diagnose.py 群組名稱` 確認。
- **改了 LINE 視窗大小、切換最大化、換螢幕或改縮放比例**：要重新校正。移動視窗位置則不用。
- **聊天室有打開，但訊息沒貼上或沒送出**：重新校正，並在第 3 步校正「訊息輸入框」。
- **點了搜尋結果卻沒打開聊天室**：把 `config.json` 的 `result_double_click` 改成 `true`。
- 群組名稱要和 LINE 上顯示的**完全一樣**，並且最好是唯一的（不會同時搜到好幾個）。

### 檔案說明
```
line-scheduler/
├── app.py            # 網頁伺服器 + 每 10 秒檢查一次的排程器
├── line_sender.py    # 操作 LINE 電腦版送出訊息
├── calibrate.py      # 校正搜尋框與搜尋結果的位置
├── diagnose.py       # 放慢速度的診斷測試（不會送出）
├── static/index.html # 類 Buffer 的網頁介面
├── static/login.html # 手機登入頁
├── static/manifest.webmanifest, icon.png  # 加入主畫面用
├── data.json         # 你的排程（自動產生，不會進 git）
└── config.json       # 設定（自動產生，不會進 git）
```

## 三、用手機管理排程（Tailscale）

Tailscale 會在你的手機和電腦之間建立加密的私人網路，**不需要公網 IP、不用設定路由器**，在外面用行動網路也連得到。

### 設定步驟（只要做一次）
1. 到 <https://tailscale.com> 用 Google / Apple / Microsoft 帳號註冊。
2. **電腦**：下載安裝 Tailscale，用同一個帳號登入。
3. **手機**：App Store / Google Play 安裝「Tailscale」，用同一個帳號登入，允許加入 VPN 設定。
4. 電腦上執行 `python app.py`，終端機會顯示手機要開的網址，例如：
   ```
   手機上開（需開啟 Tailscale）：
     http://my-pc:5000
     http://100.88.1.2:5000  ← 上面打不開就用這個
   ```
5. 手機確認 Tailscale 是開啟狀態，用瀏覽器開上面的網址，輸入密碼登入（30 天內免重新登入）。
6. 加到主畫面，之後就像 App 一樣點開：
   - **iPhone（Safari）**：分享按鈕 → 「加入主畫面」
   - **Android（Chrome）**：右上角 ⋮ → 「加到主畫面」

### 限制
- 家裡電腦要**一直開著、不能睡眠**，LINE 電腦版保持登入，`python app.py` 的視窗不能關。
- 手機要開著 Tailscale 才連得到；手機同一時間只能開一個 VPN（例如臺大 VPN 和 Tailscale 要擇一）。
- 網址是 `http`，瀏覽器可能顯示「不安全」，但傳輸已經過 Tailscale 加密。
- 請不要對這個服務使用 Tailscale 的 **Funnel**（公開到網際網路）。

### 讓電腦不要睡眠
- **Windows**：設定 → 系統 → 電源 → 「螢幕與睡眠」中，接上電源時的「睡眠」設為「永不」。螢幕可以關，但**不要鎖定**（鎖定畫面時無法操作 LINE）。
- **macOS**：系統設定 → 能源（或電池）→ 開啟「顯示器關閉時防止自動進入睡眠」。同樣不要鎖定螢幕。

### 連不上時檢查
1. 手機與電腦的 Tailscale 都是「Connected」，且登入同一個帳號。
2. 電腦上的終端機視窗還開著。
3. 改用 `100.x.x.x` 那個網址試試。
4. Windows：控制台 → Windows Defender 防火牆 → 允許應用程式，確認 Python 有勾選。

## 四、風險提醒
- 自動化操作屬於模擬人工，風險低，但仍請避免短時間大量發送或對大量群組發廣告，以免被檢舉或觸發 LINE 的防濫用機制。
- 請只在你本來就會手動發訊息的群組使用。
