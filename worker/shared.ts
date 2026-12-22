interface RateLimit { limit(options: { key: string }): Promise<{ success: boolean }> }

export interface Env {
  /** The site's own address, e.g. https://analyzeforever.aroncreates.com. */
  PUBLIC_ORIGIN: string;
  /** Secrets, set with `npx wrangler secret put <name>`. */
  TURNSTILE_SECRET?: string;
  DISCORD_WEBHOOK_URL?: string;
  /** A Warcraft Logs client with a secret ("Public Client" not ticked). */
  WCL_CLIENT_ID?: string;
  WCL_CLIENT_SECRET?: string;
  REPORT_LIMIT: RateLimit;
  WCL_LIMIT: RateLimit;
}

export const reply = (status: number, error?: string, extra?: Record<string, unknown>) => Response.json(error ? { error, ...extra } : { ok: true }, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
