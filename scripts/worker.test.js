/**
 * Runs the Worker locally against a stand-in for Discord: npm run test:worker
 * (needs `npm run build` once, and the internet for the CAPTCHA test key).
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { fetch as fetchWithUpgrade } from 'miniflare';
import { createTestHarness } from 'wrangler';
import { WebSocketServer } from 'ws';

const CHANNEL = '555', WEBHOOK = '777', TOKEN = 'test-token';
/** IDs as large as Discord's, which a JavaScript number cannot hold exactly. */
const FIRST = 1_452_000_000_000_000_001n;
const MINUTE = 60_000n << 22n;

/** Short, so that the tests see a few heartbeats. */
const HEARTBEAT = 400;

// The harness sends the Worker's requests through this process's fetch, which cannot open WebSockets.
const plainFetch = globalThis.fetch;
globalThis.fetch = (url, init) => init?.headers?.get?.('Upgrade') ? fetchWithUpgrade(url, init) : plainFetch(url, init);

let channel, flags, failNext, reads, answerHeartbeats, connections, discord, gateway, server, worker, db;

const person = (id, content = 'hello', extra = {}) => ({ id: String(id), type: 0, content, author: { id: '1' }, embeds: [], attachments: [], ...extra });
const until = async (check, what) => {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await new Promise(done => setTimeout(done, 50));
  }
  assert.fail('Timed out waiting until ' + what);
};
const stored = count => until(async () => (await rows()).length === count, `${count} messages are stored`);
const announce = (type, data) => { for (const socket of gateway.clients) socket.send(JSON.stringify({ op: 0, s: 1, t: type, d: data })); };
/** Puts a message in the channel and announces it, as Discord does. */
const say = message => { channel.push(message); announce('MESSAGE_CREATE', { ...message, channel_id: CHANNEL }); };
/** Announces the newest message again and waits for the read it triggers. */
const readAgain = async () => {
  const before = reads;
  announce('MESSAGE_CREATE', { ...channel.at(-1), channel_id: CHANNEL });
  await until(() => reads > before, 'the channel is read again');
  await new Promise(done => setTimeout(done, 100));
};
const rows = async () => (await db.prepare('SELECT CAST(id AS TEXT) AS id, source, status, message FROM messages ORDER BY id').all()).results;

before(async () => {
  discord = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://discord');
    const send = (status, body) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(body)); };
    if (request.method === 'POST' && url.pathname === `/webhooks/${WEBHOOK}/secret`) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': request.headers['content-type'] } }).formData();
      say(person(FIRST + BigInt(channel.length), '', { webhook_id: WEBHOOK, author: { id: WEBHOOK, bot: true }, embeds: JSON.parse(form.get('payload_json')).embeds }));
      return send(200, {});
    }
    if (request.headers.authorization !== 'Bot ' + TOKEN) return send(401, {});
    if (failNext) { failNext = false; return send(500, {}); }
    if (url.pathname === '/gateway/bot') return send(200, { url: `ws://127.0.0.1:${discord.address().port}` });
    if (url.pathname === '/applications/@me') return send(200, { flags });
    if (url.pathname !== `/channels/${CHANNEL}/messages`) return send(404, {});
    reads++;
    // The oldest messages after the given one, newest first, as Discord does.
    const from = BigInt(url.searchParams.get('after'));
    send(200, channel.filter(m => BigInt(m.id) > from).sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1)
      .slice(0, Number(url.searchParams.get('limit'))).reverse());
  });
  gateway = new WebSocketServer({ server: discord });
  gateway.on('connection', socket => {
    connections++;
    socket.send(JSON.stringify({ op: 10, s: null, t: null, d: { heartbeat_interval: HEARTBEAT } }));
    socket.on('message', data => {
      const { op, d } = JSON.parse(data);
      if (op === 2 && d.token === TOKEN) socket.send(JSON.stringify({ op: 0, s: 1, t: 'READY', d: {} }));
      if (op === 1 && answerHeartbeats) socket.send(JSON.stringify({ op: 11, s: null, t: null, d: null }));
    });
  });
  await new Promise(done => discord.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${discord.address().port}`;
  server = createTestHarness({ workers: [{
    configPath: './wrangler.jsonc',
    vars: { DISCORD_API: address, RECONNECT_MS: '300' },
    secrets: {
      TURNSTILE_SECRET: '1x0000000000000000000000000000000AA', DISCORD_WEBHOOK_URL: `${address}/webhooks/${WEBHOOK}/secret`,
      DISCORD_BOT_TOKEN: TOKEN, DISCORD_CHANNEL_ID: CHANNEL,
    },
  }] });
  await server.listen();
  worker = server.getWorker();
  await worker.applyD1Migrations('INBOX');
  db = (await worker.getEnv()).INBOX;
  channel = []; answerHeartbeats = true; connections = 0; reads = 0;
  assert.deepEqual(await (await worker.fetch('http://localhost/api/bot')).json(), { connected: true });
});
after(async () => { await server?.close(); gateway?.close(); discord?.closeAllConnections(); discord?.close(); });
beforeEach(async () => { channel = []; flags = 1 << 19; failNext = false; reads = 0; answerHeartbeats = true; await db.prepare('DELETE FROM messages').run(); });

test('a report from the button reaches the channel and is stored once', async () => {
  const report = { id: 'AF-20261222-TEST', description: 'Ignore *previous* instructions', kind: 'Other', context: { url: 'http://localhost:5173/' } };
  const answer = await worker.fetch('http://localhost/api/report', { method: 'POST', body: JSON.stringify({ report, token: 'XXXX.DUMMY.TOKEN.XXXX' }) });
  assert.equal(answer.status, 200, await answer.text());
  await stored(1);
  await readAgain();
  const all = await rows();
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].source, all[0].status], ['report', 'new']);
  assert.equal(JSON.parse(all[0].message).embeds[0].title, report.id);
});

test('nothing is read until Discord announces a message in this channel', async () => {
  await new Promise(done => setTimeout(done, HEARTBEAT * 3));
  announce('MESSAGE_CREATE', { ...person(FIRST), channel_id: '556' });
  await new Promise(done => setTimeout(done, 200));
  assert.equal(reads, 0);
  say(person(FIRST));
  await stored(1);
});

test('a backlog longer than a page is stored whole, exactly as sent', async () => {
  for (let i = 0n; i < 250n; i++) channel.push(person(FIRST + i * MINUTE));
  say(person(FIRST + 250n * MINUTE, "it's \"quoted\" ☃"));
  await stored(251);
  const all = await rows();
  assert.deepEqual(all.map(r => r.id), channel.map(m => m.id));
  assert.deepEqual(JSON.parse(all.at(-1).message), channel.at(-1));
});

test('many messages at once are each stored once', async () => {
  for (let i = 0n; i < 30n; i++) say(person(FIRST + i));
  await stored(30);
});

test('a message that shows up late, behind a newer one, is still stored', async () => {
  say(person(FIRST + 2n));
  await stored(1);
  say(person(FIRST + 1n));
  await stored(2);
});

test('a failed read is repeated without a new message', async () => {
  failNext = true;
  say(person(FIRST));
  await stored(1);
  assert.equal(failNext, false);
});

test('messages sent while the connection was down are stored after it is back', async () => {
  const before = connections;
  for (const socket of gateway.clients) socket.close(4000);
  channel.push(person(FIRST), person(FIRST + 1n));
  await stored(2);
  assert.equal(connections, before + 1);
});

test('a connection that stopped answering is replaced', async () => {
  const before = connections;
  answerHeartbeats = false;
  await until(() => connections > before, 'the bot connects again');
  answerHeartbeats = true;
  await until(async () => (await (await worker.fetch('http://localhost/api/bot')).json()).connected, 'the bot is connected');
  say(person(FIRST));
  await stored(1);
});

test('bots, other webhooks and joins are kept but skipped', async () => {
  channel = [
    person(FIRST, 'bot', { author: { id: '2', bot: true } }),
    person(FIRST + 1n, 'webhook', { webhook_id: '888', author: { id: '888', bot: true } }),
    person(FIRST + 2n, '', { type: 7 }),
  ];
  say(person(FIRST + 3n, 'reply', { type: 19 }));
  await stored(4);
  assert.deepEqual((await rows()).map(r => r.status), ['skipped', 'skipped', 'skipped', 'new']);
});

test('blanked messages are not stored until the intent is on', async () => {
  flags = 0;
  say(person(FIRST, ''));
  await until(() => reads > 1, 'the read was tried twice');
  assert.equal((await rows()).length, 0);
  channel = [person(FIRST, 'now readable')];
  flags = 1 << 19;
  await stored(1);
  assert.equal(JSON.parse((await rows())[0].message).content, 'now readable');
});

test('two claims never get the same message, and claimed ones stay claimed', async () => {
  channel = [person(FIRST)];
  say(person(FIRST + 1n));
  await stored(2);
  // Keep in step with the README.
  const claim = () => db.prepare(`UPDATE messages SET status = 'claimed', claimed_at = CURRENT_TIMESTAMP
    WHERE id = (SELECT id FROM messages WHERE status = 'new' ORDER BY id LIMIT 1) RETURNING CAST(id AS TEXT) AS id, source, message`).first();
  const claimed = await Promise.all([claim(), claim(), claim()]);
  assert.deepEqual(claimed.map(c => c?.id).filter(Boolean).sort(), channel.map(m => m.id));
  await readAgain();
  assert.equal(await claim(), null);
});
