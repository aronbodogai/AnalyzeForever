/** The parts of Cloudflare's D1 database that worker/inbox.ts uses. */
interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface RateLimit { limit(options: { key: string }): Promise<{ success: boolean }> }

export interface Env {
  /** The site's own address, e.g. https://analyzeforever.aroncreates.com. */
  PUBLIC_ORIGIN: string;
  /** Secrets, set with `npx wrangler secret put <name>`. */
  TURNSTILE_SECRET?: string;
  DISCORD_WEBHOOK_URL?: string;
  DISCORD_BOT_TOKEN?: string;
  DISCORD_CHANNEL_ID?: string;
  /** Replace Discord's API address and the pause between connections in tests. */
  DISCORD_API?: string;
  RECONNECT_MS?: string;
  /** A Warcraft Logs client with a secret ("Public Client" not ticked). */
  WCL_CLIENT_ID?: string;
  WCL_CLIENT_SECRET?: string;
  /** Messages from the reports channel, see migrations/. */
  INBOX: { prepare(sql: string): Statement };
  /** The Discord bot, see gateway.ts. */
  BOT: { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string): Promise<Response> } };
  REPORT_LIMIT: RateLimit;
  WCL_LIMIT: RateLimit;
}

export const reply = (status: number, error?: string, extra?: Record<string, unknown>) => Response.json(error ? { error, ...extra } : { ok: true }, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
