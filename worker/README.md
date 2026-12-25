# Personal Brain 遠端 MCP（Cloudflare Workers，實驗）

把 [`mcp/`](../mcp/) 的精簡唯讀 MCP 放到 Cloudflare Workers，讓 **claude.ai（含手機 App）與 ChatGPT** 也能用 `brain_find`、`brain_read` 兩個工具查 Personal Brain。資料仍在你的 Notion，這裡只轉查、不存、不寫。

- 只能讀：Notion integration 只給 Read content，伺服器也沒有寫入工具。寫入仍用官方 Notion connector。
- 有登入保護：用 OAuth 2.1，授權時要輸入你設的 `ACCESS_PASSWORD`。同一個 IP 15 分鐘內錯 5 次、或全部來源 1 小時內錯 30 次，就暫停登入。
- Cloudflare 免費方案就夠用，不需要信用卡。

## 一鍵部署（自己用或 fork 的人都一樣）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Hack-Ray/agent_wiki/tree/main/worker)

不用先 fork。按鈕會在你的 GitHub 建一份副本、在你的 Cloudflare 帳號部署，並自動建立需要的 KV。

### 1. 先準備 Notion token（約 3 分鐘）

1. 開 [Notion integrations](https://www.notion.so/profile/integrations) → **New integration**，類型選 Internal，能力**只勾 Read content**。
2. 複製 token（`ntn_` 開頭）。不要貼到任何對話或檔案。
3. 在 Notion 打開你的記憶根頁（例如 `Personal Brain Lab`），右上角 ⋯ → **Connections** → 加入剛建的 integration。子頁會一起授權；只分享這一頁，不要分享整個工作區。

### 2. 按上面的按鈕部署（約 3 分鐘）

1. 登入或註冊 Cloudflare，再連結 GitHub。
2. 設定頁會要你填兩個值：
   - `NOTION_TOKEN`：上一步的 token。
   - `ACCESS_PASSWORD`：至少 16 字的登入密碼，請用密碼管理器產生並保存。
3. 按 **Deploy**。完成後會顯示網址，形如 `https://personal-brain-mcp.<你的子網域>.workers.dev`。打開它，首頁會寫出要填的連接器網址（結尾是 `/mcp`）。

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
| `PUBLIC_URL` | 綁自己的網域時設成該網域（例如 `https://brain.example.com`），讓授權只綁那個網址 |

## 更新

一鍵部署建立的是一份副本，不會自動跟著這個 repo 更新。要更新時，在你的副本按 GitHub 的 **Sync fork**（或把 `worker/` 換成新版），Cloudflare 會自動重新部署。

## 停用或換密碼

- 不想再讓任何 AI 連進來：在 Notion integrations 刪掉那個 integration，所有查詢立即失效。
- 換 `ACCESS_PASSWORD`（Cloudflare → Workers → personal-brain-mcp → Settings → Variables and Secrets）只影響之後的登入；已連上的 claude.ai／ChatGPT 仍能用到權杖過期。要全部登出，可刪掉 Worker 的 KV 裡 `grant:` 與 `token:` 開頭的資料。

## 程式結構與測試

| 檔案 | 說明 |
|---|---|
| `src/index.mjs` | OAuth（[`@cloudflare/workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider)）與路由 |
| `src/login.mjs` | 授權頁、密碼比對、登入失敗次數限制 |
| `src/mcp-http.mjs` | MCP Streamable HTTP（只回 JSON，不開 SSE） |
| `src/brain-core.mjs` | 查詢邏輯，和 `mcp/server/brain-core.mjs` 一模一樣（測試會檢查） |

```sh
cd worker && npm test                      # MCP HTTP、密碼、鎖定、跳脫
node --test ../mcp/server/brain.test.mjs   # 查詢邏輯，並檢查兩份核心檔一致
```

本機 `npx wrangler dev` 跑過整套流程：動態註冊 → 授權頁 → 錯密碼 401 → 對密碼 302 → 換權杖 → refresh → MCP initialize、tools/list、tools/call → 無效權杖 401。真實 Notion API 與 claude.ai、ChatGPT 實際連線尚未實測。
