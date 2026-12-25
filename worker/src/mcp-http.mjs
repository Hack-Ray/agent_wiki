// MCP Streamable HTTP（只用 JSON 回應，不開 SSE）。不依賴 Workers 專屬 API，方便在 Node 測試。
import { handle, makeClient } from './brain-core.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export async function mcpHttp(request, env, { fetchImpl } = {}) {
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
  let msg;
  try { msg = await request.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  const client = env.NOTION_TOKEN ? makeClient({ token: env.NOTION_TOKEN, fetchImpl }) : null;
  const opts = {
    noTokenMessage: '伺服器沒有設定 NOTION_TOKEN，請到 Cloudflare 的 Worker 設定加上這個 secret。',
    ...(env.BRAIN_CARD_DB_TITLE ? { cardDbTitle: env.BRAIN_CARD_DB_TITLE } : {}),
  };
  const one = (m) => (m && typeof m === 'object' && m.jsonrpc === '2.0' && typeof m.method === 'string'
    ? handle(m, client, opts)
    : Promise.resolve(m && typeof m === 'object' && ('result' in m || 'error' in m) ? null : { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'Invalid Request' } }));
  if (Array.isArray(msg)) {
    if (!msg.length) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }, 400);
    const out = (await Promise.all(msg.map(one))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const res = await one(msg);
  return res ? json(res) : new Response(null, { status: 202 });
}
