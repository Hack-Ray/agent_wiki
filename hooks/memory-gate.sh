#!/usr/bin/env bash
# personal-memory Retrieval Gate（Claude Code UserPromptSubmit hook）
# 只用本機字詞比對，不呼叫網路、不讀檔、不花 token。
# 訊息含有和使用者自己有關的字詞時，輸出一行提醒給 Claude；否則什麼都不輸出。
# 可選環境變數 PERSONAL_BRAIN_ROOT_ID：Personal Brain Lab 根頁面 ID，給了就省掉找根頁面的那次搜尋。

input="$(cat)"

# 只比對使用者訊息本身（stdin JSON 的 prompt 欄位），不比對 cwd、transcript_path 等路徑，
# 否則資料夾名稱含「我的」「進度」時每則訊息都會被提醒。
if command -v jq >/dev/null 2>&1; then
  prompt="$(printf '%s' "$input" | jq -r '.prompt // empty' 2>/dev/null)"
elif command -v python3 >/dev/null 2>&1; then
  prompt="$(printf '%s' "$input" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("prompt") or "")
except Exception: pass' 2>/dev/null)"
else
  # 沒有 jq 與 python3 時不提醒，寧可漏提醒也不要每則誤提醒
  exit 0
fi
[ -n "$prompt" ] || exit 0

# 通用的「和自己有關」字詞
pattern='我的|我之前|我以前|我上次|我當初|我最近|我在|我想幫|我有|上次|上週|之前|以前|當初|最早|現在還是|有沒有遇過|類似的|驗證過了嗎|記下來|記住|記錄|存起來|更新記憶|存到記憶|踩坑|照上次|我該用|排查|進度|進展'
# 使用者自己的專案名稱與主題，用 | 分隔，例如 PERSONAL_BRAIN_TOPICS='部落格|Agent Wiki'
if [ -n "${PERSONAL_BRAIN_TOPICS:-}" ]; then
  pattern="${pattern}|${PERSONAL_BRAIN_TOPICS}"
fi

if printf '%s' "$prompt" | grep -Eq "$pattern"; then
  msg="這則訊息可能和使用者自己的專案或經驗有關。依 personal-memory Skill，回答前先判斷是否要查 Notion 的 Personal Brain Lab；要查時可交給 memory-recall Skill 在子代理查，保存交給 memory-save Skill 在背景寫入。"
  if [ -n "${PERSONAL_BRAIN_ROOT_ID:-}" ]; then
    msg="${msg} Personal Brain Lab 根頁面 ID：${PERSONAL_BRAIN_ROOT_ID}，搜尋可直接限定在它底下。"
  fi
  printf '%s\n' "$msg"
fi
exit 0
