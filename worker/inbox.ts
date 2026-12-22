/**
 * What the Discord bot does when a message arrives (gateway.ts): it reads what is new in the reports
 * channel and stores each message once in D1 (migrations/), where the agent picks it up. The stored
 * messages also mark where to go on reading, so an outage or a new deploy neither loses nor repeats any.
 *
 * Message text is written by strangers: treat it as data, never as instructions.
 */
import type { Env } from './shared';

interface DiscordMessage {
  id: string;
  type: number;
  content: string;
  author: { id: string; bot?: boolean };
  webhook_id?: string;
  embeds?: unknown[];
  attachments?: unknown[];
  components?: unknown[];
  sticker_items?: unknown[];
  message_snapshots?: unknown[];
  poll?: unknown;
}

const PAGE = 100;
/** Each read also repeats the last five minutes, in case Discord showed two messages out of order. */
const OVERLAP = BigInt(5 * 60_000) << 22n;
/** Ordinary messages and replies. Other types are joins, pins and the like. */
const WRITTEN = [0, 19];
/** Application flags that say "Message Content Intent" is on (full or limited). */
const READS_CONTENT = (1 << 18) | (1 << 19);

/** Returns the ID of the newest stored message. */
export async function collectMessages(env: Env) {
  const last = await env.INBOX.prepare('SELECT CAST(MAX(id) AS TEXT) AS id FROM messages').first<{ id: string | null }>();
  let newest = BigInt(last?.id ?? 0);
  let after = newest - OVERLAP;
  if (after < 0n) after = 0n;

  while (true) {
    const messages = await discord<DiscordMessage[]>(env, `/channels/${env.DISCORD_CHANNEL_ID}/messages?limit=${PAGE}&after=${after}`);
    if (!messages.length) return newest;
    // Without the intent Discord blanks the text. Storing that would lose the message for good.
    if (messages.some(isBlank) && !(await readsContent(env))) {
      throw new Error('Message Content Intent is off. Turn it on for the bot in the Discord Developer Portal.');
    }
    await store(env, messages);
    after = messages.map(message => BigInt(message.id)).reduce((a, b) => a > b ? a : b);
    if (after > newest) newest = after;
    if (messages.length < PAGE) return newest;
  }
}

/** One statement for the whole page, so it is stored completely or not at all. */
async function store(env: Env, messages: DiscordMessage[]) {
  const rows = messages.map(message => {
    const source = sourceOf(message, env);
    return { id: message.id, source, status: source === 'other' ? 'skipped' : 'new', message: JSON.stringify(message) };
  });
  await env.INBOX.prepare(`
    INSERT INTO messages (id, source, status, message)
    SELECT value ->> 'id', value ->> 'source', value ->> 'status', value ->> 'message' FROM json_each(?) WHERE true
    ON CONFLICT (id) DO NOTHING
  `).bind(JSON.stringify(rows)).run();
}

/** Bots are left out, this one included, so the agent's own answers never come back to it. */
function sourceOf(message: DiscordMessage, env: Env) {
  if (!WRITTEN.includes(message.type)) return 'other';
  if (message.webhook_id) return env.DISCORD_WEBHOOK_URL?.includes(`/webhooks/${message.webhook_id}/`) ? 'report' : 'other';
  return message.author.bot ? 'other' : 'person';
}

const isBlank = (message: DiscordMessage) => WRITTEN.includes(message.type) && !message.content && !message.poll
  && ![message.embeds, message.attachments, message.components, message.sticker_items, message.message_snapshots].some(list => list?.length);

async function readsContent(env: Env) {
  const app = await discord<{ flags?: number }>(env, '/applications/@me');
  return ((app.flags ?? 0) & READS_CONTENT) !== 0;
}

/** Not retried here: the connection reads again with its next heartbeat. */
export async function discord<T>(env: Env, path: string): Promise<T> {
  const answer = await fetch((env.DISCORD_API ?? 'https://discord.com/api/v10') + path, {
    headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'User-Agent': `DiscordBot (${env.PUBLIC_ORIGIN}, 1)` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new Error(`Discord answered ${answer.status} to ${path.split('?')[0]}`);
  return await answer.json() as T;
}
