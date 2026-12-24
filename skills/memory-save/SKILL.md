---
name: memory-save
description: >
  僅限 Claude Code，由 personal-memory 呼叫：在背景子代理寫入 Personal Brain 並讀回確認。
  參數寫要保存的內容、來源日期、目標頁連結與使用者原話。
context: fork
arguments: [content]
---
# Memory Save

你在背景子代理裡替主對話寫入 Personal Brain。主對話已經回答使用者，你的回報會在完成後送回主對話。

要保存的內容：

$ARGUMENTS

上面的路徑若仍是字面的 `${CLAUDE_SKILL_DIR}`（沒被換成實際路徑），代表你不在 Claude Code 的子代理裡：不要照本檔做，改照 personal-memory Skill 先回答、再寫入。

## 做法

依 `${CLAUDE_SKILL_DIR}/../personal-memory/references/capture.md` 分類與找寫入位置；修改既有頁面依 `${CLAUDE_SKILL_DIR}/../personal-memory/references/update.md`；新建頁面依 `${CLAUDE_SKILL_DIR}/../personal-memory/references/page-format.md`，經驗類頁面要有情境卡。內容是「查詢回饋」時，只把還沒有的詞補進該頁「搜尋關鍵字」行。

## 規則

- 禁止保存客戶個資與帳務識別（客戶 ID、身分證字號、統編、帳號、姓名、地址、電話、真實案件資料與金額），以及 password、API key、token、private key、connection string。內容含有這些就先移除；無法移除就不寫，回報原因。
- 不建立私人草稿或 Personal Brain 以外的頁面。
- 大量刪除、覆蓋或搬移頁面時不要做，回報需要使用者同意。
- 來源或權限不清楚時不寫，回報要問什麼。
- 寫入後直接讀取該頁確認。沒讀回確認或寫入失敗時，回報「未保存」與原因。

## 回報格式

```text
狀態：已保存並讀回確認／未保存（原因）
頁面：<連結>
內容：<寫了什麼，一到兩句>
```
