// 登入頁：只有知道 ACCESS_PASSWORD 的人能授權 claude.ai／ChatGPT 連進來。
// 不依賴 Workers 專屬 API，方便在 Node 測試。

export const MIN_PASSWORD = 16;
const FAIL_LIMIT_IP = 5; // 每個 IP 15 分鐘內
const FAIL_LIMIT_ALL = 30; // 全部來源 1 小時內
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function digest(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
}
export async function passwordMatches(given, expected) {
  if (!expected || String(expected).length < MIN_PASSWORD) return false;
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const ipKey = (ip) => `brain-login-fail:ip:${ip || 'unknown'}`;
const ALL_KEY = 'brain-login-fail:all';
export async function isLocked(kv, ip) {
  const [i, all] = await Promise.all([kv.get(ipKey(ip)), kv.get(ALL_KEY)]);
  return Number(i || 0) >= FAIL_LIMIT_IP || Number(all || 0) >= FAIL_LIMIT_ALL;
}
export async function recordFailure(kv, ip) {
  // KV 不是原子操作，計數可能少算幾次；對個人伺服器的暴力猜測仍足以大幅減速。
  const [i, all] = await Promise.all([kv.get(ipKey(ip)), kv.get(ALL_KEY)]);
  await Promise.all([
    kv.put(ipKey(ip), String(Number(i || 0) + 1), { expirationTtl: 900 }),
    kv.put(ALL_KEY, String(Number(all || 0) + 1), { expirationTtl: 3600 }),
  ]);
}

export function page(title, body) {
  return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem}input,button{font:inherit;padding:.5rem;margin:.25rem 0}input[type=password]{width:100%;box-sizing:border-box}.warn{color:#a40}.err{color:#b00}</style>
<h1>${esc(title)}</h1>${body}</html>`;
}

export function consentPage(details, handle, error) {
  const origin = details?.clientDomain ? `由 <strong>${esc(details.clientDomain)}</strong> 發布。` : details ? '這個應用程式自行註冊，名稱未經驗證。' : '';
  const where = details ? `<p>${origin}授權會送到 <strong>${esc(details.redirectHost)}</strong>。</p>` : '';
  const local = details?.redirectIsLoopback ? '<p class="warn"><strong>授權會送到你電腦上的程式。</strong>只有你剛從那裡開始登入才繼續。</p>' : '';
  return page(`允許 ${details?.clientName || '這個應用程式'} 讀取 Personal Brain？`, `${where}${local}
<p>它只能用兩個唯讀工具查詢與閱讀你的 Personal Brain，不能修改。</p>
${error ? `<p class="err">${esc(error)}</p>` : ''}
<form method="post">
<input type="hidden" name="handle" value="${esc(handle)}">
<label>存取密碼<input type="password" name="password" autocomplete="current-password" autofocus></label>
<p><button name="decision" value="approve">允許</button> <button name="decision" value="deny">拒絕</button></p>
</form>`);
}
