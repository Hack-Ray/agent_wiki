# personal-memory-mcp（實驗）

Claude Code 用的 Personal Brain 精簡唯讀 MCP。只有兩個工具：

| 工具 | 做什麼 |
|---|---|
| `brain_find(terms)` | 先比對「經驗卡片庫」的名稱、情境、模式、關鍵字，回傳最多 4 張精簡卡片；再用前 3 個詞搜頁面標題，列最多 5 頁，標題完全不含關鍵字的另外標明、最多 2 頁（略過卡片列、原文存檔、已在卡片出現的原頁） |
| `brain_read(page, section?, offset?)` | 讀一頁的純文字（內文的 Notion 連結附網址），一次最多 4,000 字；可只讀某個標題段落，或用 offset 續讀 |

零相依（Node 18 以上），stdio，只讀不寫。寫入仍用官方 Notion connector。

## 為什麼要做（規格第 11 節）

1. **實際問題**：每題查詢約 21～22k token 花在記憶上，其中「載入 Notion 官方搜尋、讀取兩個工具」這一步約 8.5k，主要是工具說明（[卡片庫實驗](../docs/experiments/card-db-experiment.md)）。本工具兩個說明合計 611 字元（`JSON.stringify(TOOLS)` 量出），估計數百 token。
2. **是否由現有架構造成**：是。官方工具為通用情境設計，說明很長；讀頁一次回傳整頁 Notion Markdown。
3. **現有工具能否解決**：Skill 規則改不了工具說明的長度；先讀卡片只省約 3%（在誤差內）。
4. **為什麼要寫程式**：只有說明很短、回傳精簡的自訂工具能壓這一塊。
5. **維護成本**：本機程序、隨 Claude Code 啟動，不常駐、不上雲、沒有 OAuth；要自己保管一組 Notion integration token。Notion API 改版時要跟著改。搜尋只比對卡片與頁面標題，不搜內文（Notion 公開 API 的限制），卡片覆蓋不足時會漏，需要時仍要用官方 connector。

## 安裝（只在本機 Claude Code）

要在 claude.ai、手機 App 或 ChatGPT 使用，改看 [`worker/`](../worker/README.md) 的遠端版。

雲端 session 要用的話，還要把 `api.notion.com` 加進環境的網路允許清單，並把 `NOTION_TOKEN` 設成環境的 secret；目前只在本機情境設計與說明。

1. 到 Notion 的 [integrations](https://www.notion.so/profile/integrations) 建一個 internal integration，能力只勾「Read content」。
2. 在 Notion 打開「Personal Brain Lab」，右上角 ⋯ → Connections → 加入剛建的 integration（子頁會一起授權）。
3. 在啟動 Claude Code 的 shell 設定 token（不要寫進任何 repo 檔案）：`export NOTION_TOKEN=ntn_...`
4. 在 Claude Code 執行 `/plugin marketplace update hack-ray`，再 `/plugin install personal-memory-mcp@hack-ray`，重開 Claude Code。
5. `/mcp` 應看到 `personal-brain` 已連線。

沒有設定 `NOTION_TOKEN` 時，工具會回「沒有設定 NOTION_TOKEN，請改用 Notion connector 查詢」，不影響其他功能。

## 量測方法

在**不是本 repo 的資料夾**開 Claude Code（避免讀到題目答案），對每題開一個全新子代理，兩組各跑一次，記下 Agent 工具回報的 `subagent_tokens`：

- 舊：「先讀 personal-memory 的 SKILL.md 並照做，用 Notion 工具查詢。問題：…」
- 新：「先讀 personal-memory 的 SKILL.md 並照做，但查詢只用 brain_find、brain_read，不要載入 Notion 工具。問題：…」
- 基準：「不要用任何工具，直接回答：37 × 48 等於多少？」

題目沿用卡片庫實驗的 6 題（M01、M10、C01、C02、C05、G06）。也要看答案是否完整、有沒有標明已交付或只是候選。

## 測試

```
node --test mcp/server/brain.test.mjs
```

查詢邏輯在 `server/brain-core.mjs`，`worker/src/brain-core.mjs` 是同一份檔案的複本（一鍵部署只能帶走 `worker/` 資料夾），改了要一起複製，測試會檢查兩份是否一致。

用假的 Notion API 測卡片排序、過濾、段落與續讀、stdio 握手。另測 429 重試、卡片庫查詢失敗時降級、路徑含空白與中文時能啟動。真實 Notion API 尚未實測（雲端環境不允許連 api.notion.com）。
