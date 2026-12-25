// Personal Brain 遠端 MCP（Cloudflare Workers）。
// /mcp 是 MCP 端點，需要 OAuth 存取權杖；/authorize 是登入頁（輸入 ACCESS_PASSWORD）。
import { OAuthProvider, AuthorizationError, CimdFetchError } from '@cloudflare/workers-oauth-provider';
import { mcpHttp } from './mcp-http.mjs';
import { MIN_PASSWORD, passwordConfigured, passwordMatches, redirectAllowed, page, consentPage } from './login.mjs';

const html = (body, status = 200, headers = new Headers()) => {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  // 不要加 form-action：Chrome 會連登入後跳回 claude.ai／ChatGPT 的轉址一起擋掉。
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  headers.set('X-Frame-Options', 'DENY');
  return new Response(body, { status, headers });
};

const mcpApi = { fetch: (request, env) => mcpHttp(request, env) };

// 依 IP 限速（Workers Rate Limiting，不佔 KV 寫入額度）。沒有綁定時（例如舊設定）就不限。
async function limited(limiter, request) {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
  return !success;
}
const tooMany = () => html(page('嘗試次數太多', '<p>請一分鐘後再試。</p>'), 429);

async function authorize(request, env) {
  const oauth = env.OAUTH_PROVIDER;
  if (!passwordConfigured(env.ACCESS_PASSWORD)) {
    return html(page('尚未設定存取密碼', `<p>請到 Cloudflare 的 Worker 設定，把 secret <code>ACCESS_PASSWORD</code> 設成至少 ${MIN_PASSWORD} 字、不是範例值的密碼。</p>`), 503);
  }
  if (request.method === 'GET') {
    if (await limited(env.PAGE_LIMITER, request)) return tooMany();
    const req = await oauth.parseAuthRequest(request);
    const details = await oauth.describeConsent(req);
    if (!redirectAllowed(details, env.ALLOWED_REDIRECT_HOSTS)) {
      return html(page('不接受這個應用程式', `<p>授權會送到 <strong>${details.redirectHost.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}</strong>，不在允許清單（claude.ai、chatgpt.com、本機程式）。如果這是你信任的應用程式，把它的網域加到 Worker 的 <code>ALLOWED_REDIRECT_HOSTS</code>。</p>`), 403);
    }
    const consent = await oauth.beginConsent(req);
    return html(consentPage(details, consent.handle), 200, consent.headers);
  }
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const form = await request.formData();
  const handle = String(form.get('handle') || '');
  if (form.get('decision') !== 'approve') {
    const denied = await oauth.denyConsent(request, handle);
    return new Response(null, { status: 302, headers: denied.headers });
  }
  if (await limited(env.LOGIN_LIMITER, request)) return html(consentPage(null, handle, '嘗試次數太多，請一分鐘後再試。'), 429);
  if (!(await passwordMatches(form.get('password') || '', env.ACCESS_PASSWORD))) {
    return html(consentPage(null, handle, '密碼不對，請再試一次。'), 401);
  }
  const approved = await oauth.approveConsent(request, handle);
  const { redirectTo } = await oauth.completeAuthorization({
    request: approved.request,
    userId: 'owner',
    metadata: {},
    scope: approved.request.scope,
    props: { userId: 'owner' },
  });
  approved.headers.set('Location', redirectTo);
  return new Response(null, { status: 302, headers: approved.headers });
}

const site = {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/authorize') return await authorize(request, env);
    } catch (error) {
      if (error instanceof AuthorizationError && error.redirectTo) {
        // 只轉回允許的網域，避免本站被當成任意轉址的跳板。
        const host = new URL(error.redirectTo).hostname.replace(/^\[|\]$/g, '');
        const loopback = host === 'localhost' || host === '::1' || /^127\./.test(host);
        if (redirectAllowed({ redirectHost: host, redirectIsLoopback: loopback }, env.ALLOWED_REDIRECT_HOSTS)) return Response.redirect(error.redirectTo, 302);
      }
      if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
        const message = error instanceof AuthorizationError ? error.description : '無法驗證這個應用程式。';
        return html(page('無法授權', `<p>${String(message || '請從應用程式重新開始連線。').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}</p>`), 400);
      }
      throw error;
    }
    if (url.pathname === '/') return html(page('Personal Brain MCP', `<p>這是唯讀的 Personal Brain MCP 伺服器。</p><p>在 claude.ai 或 ChatGPT 新增自訂連接器時，網址填：<br><code>${url.origin}/mcp</code></p>`));
    return new Response('Not Found', { status: 404 });
  },
};

// 資源網址（權杖綁定的對象）必須固定寫進設定。部署前不知道網址，所以依請求的網域建立，
// 也可用 PUBLIC_URL 固定（例如綁了自己的網域時）。
const providers = new Map();
function providerFor(origin) {
  let p = providers.get(origin);
  if (!p) {
    p = new OAuthProvider({
      apiRoute: '/mcp',
      apiHandler: mcpApi,
      defaultHandler: site,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/oauth/token',
      clientRegistrationEndpoint: '/oauth/register',
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: ['offline_access'], // 讓 ChatGPT 知道會發 refresh token
      resourceMetadata: { resource: `${origin}/mcp`, resource_name: 'Personal Brain' },
    });
    providers.set(origin, p);
  }
  return p;
}

export default {
  async fetch(request, env, ctx) {
    const origin = (env.PUBLIC_URL || new URL(request.url).origin).replace(/\/+$/, '').toLowerCase();
    let provider;
    try { provider = providerFor(origin); } catch { return new Response('Bad origin', { status: 400 }); }
    if (new URL(request.url).pathname === '/oauth/register' && (await limited(env.PAGE_LIMITER, request))) return tooMany();
    return provider.fetch(request, env, ctx);
  },
};
