import test from 'node:test';
import assert from 'node:assert/strict';
import { mcpHttp } from '../src/mcp-http.mjs';
import { passwordMatches, passwordConfigured, redirectAllowed, consentPage } from '../src/login.mjs';

const post = (body) => new Request('https://x.example/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('initialize 與 tools/list', async () => {
  const r = await mcpHttp(post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }), {});
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.result.protocolVersion, '2025-06-18');
  const l = await (await mcpHttp(post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }), {})).json();
  assert.deepEqual(l.result.tools.map((t) => t.name), ['brain_find', 'brain_read']);
});

test('不認得的協定版本回最新版', async () => {
  const j = await (await mcpHttp(post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } }), {})).json();
  assert.equal(j.result.protocolVersion, '2025-11-25');
});

test('通知回 202、GET 回 405、壞 JSON 回 400', async () => {
  assert.equal((await mcpHttp(post({ jsonrpc: '2.0', method: 'notifications/initialized' }), {})).status, 202);
  assert.equal((await mcpHttp(new Request('https://x.example/mcp'), {})).status, 405);
  assert.equal((await mcpHttp(post('{bad'), {})).status, 400);
  assert.equal((await mcpHttp(post({ foo: 1 }), {})).status, 200);
});

test('沒有 NOTION_TOKEN 時工具回錯誤說明', async () => {
  const j = await (await mcpHttp(post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'brain_find', arguments: { terms: ['x'] } } }), {})).json();
  assert.equal(j.result.isError, true);
  assert.match(j.result.content[0].text, /NOTION_TOKEN/);
});

test('有 token 時呼叫 Notion 並帶上卡片庫名稱設定', async () => {
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push({ url, body: opts.body && JSON.parse(opts.body), auth: opts.headers.Authorization });
    return { ok: true, status: 200, json: async () => ({ results: [] }) };
  };
  const j = await (await mcpHttp(post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'brain_find', arguments: { terms: ['死結'] } } }), { NOTION_TOKEN: 'ntn_test', BRAIN_CARD_DB_TITLE: '我的卡片' }, { fetchImpl })).json();
  assert.equal(j.result.isError, undefined);
  assert.equal(seen[0].auth, 'Bearer ntn_test');
  assert.equal(seen[0].body.query, '我的卡片');
});

test('批次請求', async () => {
  const j = await (await mcpHttp(post([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/x' }]), {})).json();
  assert.equal(j.length, 1);
});

test('密碼比對：太短的設定一律拒絕', async () => {
  assert.equal(await passwordMatches('a-very-long-password-1', 'a-very-long-password-1'), true);
  assert.equal(await passwordMatches('a-very-long-password-2', 'a-very-long-password-1'), false);
  assert.equal(await passwordMatches('short', 'short'), false);
  assert.equal(await passwordMatches('', undefined), false);
});

test('範例值或太短的密碼視為未設定', () => {
  assert.equal(passwordConfigured('change-me-to-a-long-random-password'), false);
  assert.equal(passwordConfigured('CHANGE_ME_CHANGE_ME_123'), false);
  assert.equal(passwordConfigured('short'), false);
  assert.equal(passwordConfigured(undefined), false);
  assert.equal(passwordConfigured('kX9#vQ2!mPz7&Lr4'), true);
});

test('授權只送往允許的網域', () => {
  const d = (host, loop = false) => ({ redirectHost: host, redirectIsLoopback: loop });
  assert.equal(redirectAllowed(d('claude.ai')), true);
  assert.equal(redirectAllowed(d('chatgpt.com')), true);
  assert.equal(redirectAllowed(d('127.0.0.1', true)), true);
  assert.equal(redirectAllowed(d('evil.example')), false);
  assert.equal(redirectAllowed(d('claude.ai.evil.example')), false);
  assert.equal(redirectAllowed(d('cursor.example')), false);
  assert.equal(redirectAllowed(d('cursor.example'), 'foo.com, Cursor.example'), true);
  assert.equal(redirectAllowed(null), false);
});

test('同意頁跳脫應用程式提供的文字', () => {
  const h = consentPage({ clientName: '<script>x</script>', redirectHost: 'claude.ai', redirectIsLoopback: false }, 'h"1');
  assert.doesNotMatch(h, /<script>/);
  assert.match(h, /value="h&#34;1"/);
});
