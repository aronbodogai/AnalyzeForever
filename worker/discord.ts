/** Discord's API, as far as the bot uses it. */
import type { Env } from './shared';

export class DiscordError extends Error {
  constructor(public status: number, path: string) {
    super(`Discord answered ${status} to ${path.split('?')[0]}`);
  }
}

/** Not retried here: the connection tries again with its next heartbeat. */
export async function discord<T>(env: Env, path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const answer = await fetch((env.DISCORD_API ?? 'https://discord.com/api/v10') + path, {
    method,
    headers: {
      Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'User-Agent': `DiscordBot (${env.PUBLIC_ORIGIN}, 1)`,
      ...body ? { 'Content-Type': 'application/json' } : {},
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new DiscordError(answer.status, path);
  // Reactions are answered without a body.
  return (answer.status === 204 ? undefined : await answer.json()) as T;
}

const unless = (...statuses: number[]) => <T>(answer: Promise<T>) => answer.catch(error => {
  if (error instanceof DiscordError && statuses.includes(error.status)) return null;
  throw error;
});
/** null if someone deleted the message. */
export const orGone = unless(404);
/** null if there is no such thread or the bot has no permission for it. */
export const orRefused = unless(403, 404);

export interface DiscordMessage {
  id: string;
  type: number;
  content: string;
  timestamp: string;
  author: { id: string; bot?: boolean };
  webhook_id?: string;
  embeds?: { title?: string; url?: string; description?: string; fields?: { name: string; value: string }[] }[];
  attachments?: { filename: string; url: string }[];
  components?: unknown[];
  sticker_items?: unknown[];
  message_snapshots?: unknown[];
  poll?: unknown;
  referenced_message?: { content?: string } | null;
}
