# Personal Brain 遠端 MCP（Cloudflare Workers，實驗）

把 [`mcp/`](../mcp/) 的精簡唯讀 MCP 放到 Cloudflare Workers，讓 **claude.ai（含手機 App）與 ChatGPT** 也能用 `brain_find`、`brain_read` 兩個工具查 Personal Brain。資料仍在你的 Notion，這裡只轉查、不存、不寫。

- 只能讀：Notion integration 只給 Read content，伺服器也沒有寫入工具。寫入仍用官方 Notion connector。
- 有登入保護：用 OAuth 2.1，授權時要輸入你設的 `ACCESS_PASSWORD`。登入有限速，但 Cloudflare 的計數很寬鬆（實測連錯 7 次未被擋），所以安全主要靠密碼夠長夠亂，請用密碼管理器產生。
- 授權只會送往 claude.ai、chatgpt.com 或你電腦上的程式，其他網域一律拒絕，避免有人做假的授權連結騙你輸入密碼。
- Cloudflare 免費方案就夠個人使用，不需要信用卡。限制見下方「已知限制」。

## 一鍵部署（自己用或 fork 的人都一樣）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Hack-Ray/agent_wiki/tree/main/worker)

不用先 fork。按鈕會在你的 Cloudflare 帳號部署，並自動建立需要的 KV 與限速設定；一般會在你的 GitHub 建一個新 repo（只含這個資料夾），如果按的人就是 repo 擁有者，可能會直接連到原 repo。

### 1. 先準備 Notion token（約 3 分鐘）

1. 開 [Notion integrations](https://www.notion.so/profile/integrations) → **New integration**，類型選 Internal，能力**只勾 Read content**。
2. 複製 token（`ntn_` 開頭）。不要貼到任何對話或檔案。
3. 在 Notion 打開你的記憶根頁（例如 `Personal Brain Lab`），右上角 ⋯ → **Connections** → 加入剛建的 integration。子頁會一起授權；只分享這一頁，不要分享整個工作區。**漏了這步也能登入，但查詢永遠是空的。**

### 2. 按上面的按鈕部署（約 3 分鐘）

1. 登入或註冊 Cloudflare，再連結 GitHub。
2. 設定頁照這樣填，然後按 **Deploy**：
   - Project name：`personal-brain-mcp`
   - Build command：**留空**（不需要 build；誤填會讓建置失敗）
   - Deploy command：保持預設
   - Path（在 Advanced settings）：保持自動帶入的值
   - 如果頁面有列出 `NOTION_TOKEN`、`ACCESS_PASSWORD` 兩欄就直接填；只看到空白的 Variable name／value 則留空，那是建置變數，伺服器讀不到。
3. 建置成功後，開這個 Worker 的 **Settings → Runtime variables and secrets**，確認有下面兩筆，沒有就按 **Add variable** 補上（類型選 **Secret**），存檔後立即生效，不用重新建置：
   - `NOTION_TOKEN`：上一步的 token。
   - `ACCESS_PASSWORD`：至少 16 字的登入密碼，請用密碼管理器產生並保存。含 `change me` 字樣的範例值會被拒絕。

   不要加到同一頁下方 **Build** 區塊裡的 Variables and secrets。
4. 打開 Worker 的網址，形如 `https://personal-brain-mcp.<你的子網域>.workers.dev`，首頁會寫出要填的連接器網址（結尾是 `/mcp`）。

| 症狀 | 原因 |
|---|---|
| 建置失敗，之後顯示「This Worker does not exist」且刪不掉 | 建置沒成功，Worker 沒建立。確認 Build command 是空的再重跑；留下的空殼不影響使用 |
| 授權頁顯示「尚未設定存取密碼」 | secret 加到 Build 區塊、名稱打錯、密碼不到 16 字，或用了含 `change me` 的範例值 |
| 登入成功但查什麼都是空的 | Notion 連線沒分享到記憶根頁（步驟 1 的第 3 點） |

### 3. 加到 claude.ai（手機 App 會自動同步）

1. 在電腦版 claude.ai 開 **Customize → Connectors → Add custom connector**。
2. 名稱填 `Personal Brain`，網址填 `https://…workers.dev/mcp`，其他保持預設，按 **Add**。
3. 按 **Connect**，會開出本伺服器的授權頁。確認「授權會送到 claude.ai」，輸入 `ACCESS_PASSWORD`，按「允許」。

免費方案只能加一個自訂連接器。

### 4. 加到 ChatGPT（目前只能在網頁版設定）

1. 開 **Plugins** → **+** → **Add custom MCP server**。
2. 名稱填 `Personal Brain`，Connection 填 `https://…workers.dev/mcp`，Authentication 選 OAuth。
3. 勾選風險確認，**Create as a plugin**，跳出授權頁時輸入 `ACCESS_PASSWORD`。
4. 新對話裡輸入 `@` 選這個 plugin 即可使用。

ChatGPT 的介面名稱常改；找不到時看 OpenAI 的說明「Connecting custom MCP servers in ChatGPT」。

## 用指令部署（想自己管的人）

```sh
cd worker
npm install
npx wrangler login
npx wrangler secret put NOTION_TOKEN
npx wrangler secret put ACCESS_PASSWORD
npm run deploy
```

KV 不需要事先建立，第一次 `wrangler deploy` 會自動建立。

## 選用設定

| 變數 | 用途 |
|---|---|
| `BRAIN_CARD_DB_TITLE` | 卡片資料庫的標題（預設 `經驗卡片庫`）。沒有這個資料庫也能用，`brain_find` 只會比對頁面標題 |
| `ALLOWED_REDIRECT_HOSTS` | 額外允許的授權網域，用逗號分隔。只有要接 claude.ai、ChatGPT 以外的雲端 AI 時才需要 |
| `PUBLIC_URL` | 綁自己的網域時設成該網域（例如 `https://brain.example.com`），讓授權只綁那個網址 |

## 更新

如果 Worker 直接連到原 repo（擁有者自己部署時），合併到 `main` 就會自動重新部署，不用做其他事。

其他人一鍵部署建立的是獨立的新 repo，不是 fork，不會自動跟著這個 repo 更新，也沒有 Sync fork 按鈕。要更新時，把這個 repo `worker/` 底下的檔案複製到你那個 repo 的根目錄並 commit，Cloudflare 會自動重新部署。用指令部署的人則在自己的 clone 拉新版後再 `npm run deploy`。

## 停用或換密碼

- 不想再讓任何 AI 連進來：在 Notion integrations 刪掉那個 integration，所有查詢立即失效。
- 換 `ACCESS_PASSWORD`（Cloudflare → Workers → personal-brain-mcp → Settings → Runtime variables and secrets）只影響之後的登入。已連上的 claude.ai／ChatGPT 會自動續期，最長 30 天後才要重新登入。
- 要立刻讓所有已連上的 AI 登出但保留伺服器：刪掉 Worker 的 KV 裡 `grant:owner:` 與 `token:owner:` 開頭的資料。最簡單的總開關仍是在 Notion 重新產生或刪除 integration token。

## 已知限制

- 每 30 天要在 claude.ai／ChatGPT 重新按一次連線、輸入密碼。
- Cloudflare 免費方案每次請求最多 50 個對外呼叫，`brain_read` 讀到巢狀區塊很多的頁面會在約 30 次呼叫時停下並註明未讀完，後段請改讀子頁。
- 免費方案的 KV 每天 1,000 次寫入。授權頁與註冊有限速，但若有人刻意大量請求，當天可能暫時無法登入或續期，隔天恢復。
- 搜尋只比對卡片與頁面標題，不搜內文（Notion 公開 API 的限制）。

## 程式結構與測試

| 檔案 | 說明 |
|---|---|
| `src/index.mjs` | OAuth（[`@cloudflare/workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider)）與路由 |
| `src/login.mjs` | 授權頁、密碼比對、登入失敗次數限制 |
| `src/mcp-http.mjs` | MCP Streamable HTTP（只回 JSON，不開 SSE） |
| `src/brain-core.mjs` | 查詢邏輯，和 `mcp/server/brain-core.mjs` 一模一樣（測試會檢查） |

```sh
cd worker && npm test                      # MCP HTTP、密碼、允許網域、跳脫
node --test ../mcp/server/brain.test.mjs   # 查詢邏輯，並檢查兩份核心檔一致
```

本機 `npx wrangler dev` 跑過整套流程：動態註冊 → 授權頁 → 錯密碼 401 → 對密碼 302 → 換權杖 → refresh → MCP initialize、tools/list、tools/call → 無效權杖 401。也用無頭 Chrome 走過一次授權頁，確認按「允許」後會跳回應用程式；不在允許清單的網域回 403；同 IP 第 6 次登入回 429（只在本機成立，正式環境的限速較寬鬆）。2026-12-25 已實際部署，從 claude.ai 登入並查到真實 Notion 資料。ChatGPT 尚未實測。
