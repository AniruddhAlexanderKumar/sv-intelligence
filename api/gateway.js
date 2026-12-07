const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const uuidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const filters = new Set(['section', 'metric', 'dimension', 'bucket', 'from', 'to']);
const operations = new Map([
  ['session', ['GET', '/api/auth/me']],
  ['login', ['POST', '/api/auth/login']],
  ['logout', ['POST', '/api/auth/logout']],
  ['dashboard', ['GET', '/api/intelligence/admin/dashboard']],
  ['export', ['GET', '/api/intelligence/admin/datasets']]
]);

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function readCredentials(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return null;
  let body = req.body;
  if (body === undefined) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 4096) return null;
    }
    body = raw;
  }
  if (typeof body === 'string') body = JSON.parse(body);
  if (typeof body?.email !== 'string' || typeof body?.password !== 'string' ||
      !body.email || !body.password || body.email.length > 254 || body.password.length > 200) return null;
  return JSON.stringify({ email: body.email, password: body.password });
}

export default async function gateway(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  try {
    const caller = new URL(req.url, 'http://localhost');
    const action = caller.searchParams.get('action');
    const operation = operations.get(action);
    if (!operation) return json(res, 404, { error: 'Unknown operation.' });
    let [method, path] = operation;
    if (req.method !== method) {
      res.setHeader('Allow', method);
      return json(res, 405, { error: 'Method not allowed.' });
    }

    const local = process.env.NODE_ENV !== 'production' && /^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host ?? '');
    const origin = (local ? 'http://' : 'https://') + req.headers.host;
    if (method === 'POST' && req.headers.origin !== origin) {
      return json(res, 403, { error: 'Open SV Intelligence in this browser to continue.' });
    }
    const backend = new URL(process.env.SV_INTELLIGENCE_BACKEND ?? 'https://pdlc.dalvigroup.co.in');
    if (backend.username || backend.password || (backend.protocol !== 'https:' &&
      !(local && backend.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(backend.hostname)))) {
      throw new Error('Invalid backend configuration');
    }

    if (action === 'export') {
      const id = caller.searchParams.get('id') ?? '';
      if (!uuidPattern.test(id)) return json(res, 400, { error: 'Choose a valid dataset.' });
      path += '/' + id + '/export';
    }
    const target = new URL(path, backend);
    if (action === 'dashboard') {
      for (const [key, value] of caller.searchParams) {
        if (key === 'action') continue;
        if (!filters.has(key) || value.length > 64 || target.searchParams.has(key)) {
          return json(res, 400, { error: 'Invalid dashboard filter.' });
        }
        target.searchParams.set(key, value);
      }
    }
    const cookieName = local ? 'svi_session' : '__Host-svi_session';
    const upstreamCookie = backend.protocol === 'https:' ? '__Host-sv_session' : 'sv_session';
    const browserToken = req.headers.cookie?.split(';').map(value => value.trim())
      .find(value => value.startsWith(cookieName + '='))?.split('=')[1];
    const writeCookie = (token, expiration) => {
      res.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax${local ? '' : '; Secure'}${expiration}`);
    };
    const headers = new Headers({ Accept: action === 'export' ? 'text/csv' : 'application/json' });
    if (tokenPattern.test(browserToken ?? '') && action !== 'login') headers.set('Cookie', `${upstreamCookie}=${browserToken}`);
    let body;
    if (method === 'POST') {
      headers.set('Origin', backend.origin);
      headers.set('Content-Type', 'application/json');
      body = action === 'login' ? await readCredentials(req).catch(() => null) : '{}';
      if (!body) return json(res, 400, { error: 'Enter a valid email and password.' });
    }
    if (!headers.has('Cookie') && action !== 'login' && action !== 'logout') {
      return json(res, 401, { error: 'Please sign in.' });
    }
    const upstream = await fetch(target, { method, headers, body, redirect: 'error', signal: AbortSignal.timeout(12000) });

    if (action === 'logout' && (upstream.ok || upstream.status === 401)) {
      writeCookie('', '; Max-Age=0');
      res.statusCode = 204;
      return res.end();
    }
    if (!upstream.ok) {
      if (upstream.status === 401 && action !== 'login') writeCookie('', '; Max-Age=0');
      const errors = {401:'Sign in with your platform administrator account.',403:'Platform administrator access is required.',
        404:'This Intelligence feature is unavailable.',429:'Too many requests. Try again in a minute.'};
      return json(res, upstream.status, {error: errors[upstream.status] ?? 'Solution Velocity could not process the request.'});
    }

    if (action === 'login' || action === 'session') {
      const profile = await upstream.json();
      if (profile.user?.isAdmin !== true) {
        writeCookie('', '; Max-Age=0');
        return json(res, 403, { error: 'Platform administrator access is required.' });
      }
    }
    const sessionCookie = upstream.headers.getSetCookie().find(value => value.startsWith(upstreamCookie + '='));
    const token = sessionCookie?.split(';')[0].split('=')[1];
    if (tokenPattern.test(token ?? '')) {
      const expires = sessionCookie.match(/;\s*Expires=([^;]+)/i)?.[1];
      const date = expires ? new Date(expires) : null;
      writeCookie(token, date && !Number.isNaN(date.getTime()) ? `; Expires=${date.toUTCString()}` : '');
    } else if (action === 'login') {
      return json(res, 502, { error: 'Solution Velocity did not issue a session.' });
    }
    if (action === 'login' || action === 'session') return json(res, 200, { administrator: true });
    if (action === 'export') {
      if (!upstream.headers.get('content-type')?.startsWith('text/csv')) throw new Error('Unexpected export format');
      res.setHeader('Content-Disposition', `attachment; filename="sv-intelligence-${caller.searchParams.get('id')}.csv"`);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.end(await upstream.text());
    }
    return json(res, 200, await upstream.json());
  } catch {
    return json(res, 502, { error: 'Could not reach Solution Velocity.' });
  }
}
