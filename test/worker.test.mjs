// Runs worker/index.ts in workerd, Cloudflare's own runtime, with the bindings from wrangler.jsonc.
// Turnstile and Discord are replaced here, so no test ever reaches either service.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare';
import { unstable_getMiniflareWorkerOptions as readConfig } from 'wrangler';

const ORIGIN = 'https://analyzeforever.aroncreates.com';
const script = stripTypeScriptTypes(readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8'));
let mf, bare, calls, human, discordStatus, address = 0;

function outside(request) {
  const url = new URL(request.url);
  if (url.hostname === 'challenges.cloudflare.com') {
    calls.push('turnstile');
    return Response.json(human);
  }
  if (url.hostname === 'discord.test') {
    return request.formData().then((form) => {
      calls.push({ message: JSON.parse(form.get('payload_json')), file: form.get('files[0]') });
      return new Response(null, { status: discordStatus });
    });
  }
  throw new Error('Unexpected request to ' + url.hostname);
}

before(async () => {
  const { workerOptions } = readConfig('wrangler.jsonc');
  const { compatibilityDate, compatibilityFlags, ratelimits, bindings } = workerOptions;
  const make = (secrets) => new Miniflare(convertV4MiniflareOptions({
    modules: [{ type: 'ESModule', path: 'index.mjs', contents: script }],
    compatibilityDate, compatibilityFlags, ratelimits,
    bindings: { ...bindings, ...secrets },
    outboundService: outside,
  }));
  mf = make({ TURNSTILE_SECRET: 'test', DISCORD_WEBHOOK_URL: 'https://discord.test/hook' });
  bare = make({});
  await Promise.all([mf.ready, bare.ready]);
});
after(() => Promise.all([mf?.dispose(), bare?.dispose()]));
beforeEach(() => {
  calls = [];
  human = { success: true, action: 'report', hostname: new URL(ORIGIN).hostname };
  discordStatus = 204;
  address++;
});

const report = (more = {}) => ({
  id: 'AF-20261222-7K3Q', kind: 'Wrong value', player: 'Tester', description: 'The number is wrong.',
  context: { url: ORIGIN + '/#/report/abc/fight/1', tab: 'Preparation', section: 'Stats', fightID: 1, fightName: 'Chillhowl' }, ...more,
});
const send = (body, { to = mf, path = '/api/report', method = 'POST' } = {}) => to.dispatchFetch(ORIGIN + path, {
  method, headers: { 'CF-Connecting-IP': `192.0.2.${address}` },
  body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
});

test('a good report reaches Discord once', async () => {
  const answer = await send({ report: report({ snapshot: { rows: 1 } }), token: 'ok' });
  assert.equal(answer.status, 200);
  assert.equal(calls.length, 2);
  const { message, file } = calls[1];
  assert.equal(message.embeds[0].title, 'AF-20261222-7K3Q');
  assert.deepEqual(message.allowed_mentions, { parse: [] });
  assert.ok(file);
});

test('formatting is escaped and links to other sites are dropped', async () => {
  await send({ report: report({ description: '[x](https://evil.example)', context: { url: 'https://evil.example/' } }), token: 'ok' });
  const [embed] = calls[1].message.embeds;
  assert.equal(embed.url, undefined);
  assert.ok(embed.description.startsWith('\\[x\\]\\('));
});

test('bad input is refused before any outside request', async () => {
  for (const [body, status] of [['{', 400], [{}, 400], [{ report: report({ id: 'nope' }), token: 'ok' }, 400], ['x'.repeat(1_000_001), 413]]) {
    assert.equal((await send(body)).status, status);
  }
  assert.deepEqual(calls, []);
});

test('a missing, failed or foreign CAPTCHA is refused', async () => {
  assert.equal((await send({ report: report() })).status, 403);
  human = { success: false };
  assert.equal((await send({ report: report(), token: 'bad' })).status, 403);
  human = { success: true, action: 'report', hostname: 'other.example' };
  assert.equal((await send({ report: report(), token: 'ok' })).status, 403);
  assert.ok(calls.every((call) => call === 'turnstile'));
});

test('the sixth report in a minute is refused', async () => {
  const seen = [];
  for (let i = 0; i < 6; i++) seen.push((await send({ report: report(), token: 'ok' })).status);
  assert.deepEqual(seen, [200, 200, 200, 200, 200, 429]);
});

test('a Discord failure is reported to the user', async () => {
  discordStatus = 500;
  assert.equal((await send({ report: report(), token: 'ok' })).status, 502);
});

test('other paths, methods and missing secrets', async () => {
  assert.equal((await send({}, { path: '/api/other' })).status, 404);
  assert.equal((await send(null, { method: 'GET' })).status, 405);
  assert.equal((await send({ report: report(), token: 'ok' }, { to: bare })).status, 503);
});
