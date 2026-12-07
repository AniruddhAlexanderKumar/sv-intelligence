import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import gateway from '../api/gateway.js';

test('gateway forwards only approved operations and keeps administrator sessions private', async t => {
  const token = 'a'.repeat(43);
  let calls = 0;
  const upstream = createServer(async (req, res) => {
    calls++;
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('Content-Type', 'application/json');
    if (url.pathname === '/api/auth/login') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const user = JSON.parse(Buffer.concat(chunks));
      res.setHeader('Set-Cookie', `sv_session=${token}; Path=/; HttpOnly; SameSite=Lax`);
      return res.end(JSON.stringify({ user: { isAdmin: user.email === 'admin@example.test', email: user.email } }));
    }
    if (req.headers.cookie !== `sv_session=${token}`) {
      res.statusCode = 401;
      return res.end('{}');
    }
    if (url.pathname === '/api/auth/logout') {
      res.statusCode = 204;
      return res.end();
    }
    if (url.pathname === '/api/auth/me') return res.end(JSON.stringify({ user: { isAdmin: true } }));
    if (url.pathname === '/api/intelligence/admin/dashboard') return res.end(JSON.stringify({ cells: [], truncated: false, exportEnabled: false }));
    res.statusCode = 404;
    res.end('{}');
  }).listen(0, '127.0.0.1');
  const app = createServer(gateway).listen(0, '127.0.0.1');
  await Promise.all([once(upstream, 'listening'), once(app, 'listening')]);
  const origin = 'http://127.0.0.1:' + app.address().port;
  const saved = process.env.SV_INTELLIGENCE_BACKEND;
  process.env.SV_INTELLIGENCE_BACKEND = 'http://127.0.0.1:' + upstream.address().port;
  t.after(() => {
    if (saved === undefined) delete process.env.SV_INTELLIGENCE_BACKEND;
    else process.env.SV_INTELLIGENCE_BACKEND = saved;
    app.close();
    upstream.close();
  });
  const url = action => origin + '/api/gateway?action=' + action;
  const signIn = (email, via = origin) => fetch(url('login'), {
    method: 'POST', headers: { Origin: via, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'local-fixture-password' })
  });
  assert.equal((await fetch(url('dashboard&section=market'))).status, 401);
  assert.equal((await signIn('admin@example.test', 'https://other.example.test')).status, 403);
  assert.equal((await fetch(url('dashboard&unexpected=1'))).status, 400);
  assert.equal((await fetch(url('license'))).status, 404);
  assert.equal(calls, 0);

  const denied = await signIn('member@example.test');
  assert.equal(denied.status, 403);
  assert.match(denied.headers.get('set-cookie'), /Max-Age=0/);
  const login = await signIn('admin@example.test');
  assert.deepEqual(await login.json(), { administrator: true });
  assert.equal(login.headers.get('cache-control'), 'private, no-store');
  const sessionCookie = login.headers.get('set-cookie');
  assert.match(sessionCookie, /HttpOnly; SameSite=Lax/);
  const cookie = sessionCookie.split(';')[0];
  assert.deepEqual(await (await fetch(url('session'), { headers: { cookie } })).json(), { administrator: true });
  assert.equal((await fetch(url('dashboard&section=market&section=ai'), { headers: { cookie } })).status, 400);
  assert.deepEqual((await (await fetch(url('dashboard&section=market'), { headers: { cookie } })).json()).cells, []);
  assert.equal((await fetch(url('export&id=00000000-0000-4000-8000-000000000001'), { headers: { cookie } })).status, 404);
  const logout = await fetch(url('logout'), { method: 'POST', headers: { origin, cookie } });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
});
