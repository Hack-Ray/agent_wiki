#!/usr/bin/env node
// personal-memory-mcp：Personal Brain 的精簡唯讀 MCP（stdio，零相依）。
// 只提供兩個說明很短的工具，讓查詢不必載入 Notion 官方工具的長說明。
// 需要環境變數 NOTION_TOKEN（Notion internal integration，只需讀取權限，並分享 Personal Brain Lab 給它）。

import { pathToFileURL } from 'node:url';
import { realpathSync } from 'node:fs';
import { makeClient, handle } from './brain-core.mjs';

export * from './brain-core.mjs';

const isMain = (() => {
  try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { return false; }
})();
if (isMain) {
  const token = process.env.NOTION_TOKEN;
  const client = token ? makeClient({ token }) : null;
  const opts = process.env.BRAIN_CARD_DB_TITLE ? { cardDbTitle: process.env.BRAIN_CARD_DB_TITLE } : {};
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', async (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      const res = await handle(msg, client, opts);
      if (res) process.stdout.write(JSON.stringify(res) + '\n');
    }
  });
}
