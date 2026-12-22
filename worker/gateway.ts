/**
 * Keeps the bot connected to Discord, so a new message triggers a read of the channel at once (inbox.ts).
 * Discord announces channel messages only over a WebSocket that the bot opens itself, so one Durable
 * Object holds it. Its alarm sends the heartbeat Discord requires, which also keeps the object running,
 * and connects again after a drop, a deploy or a restart.
 *
 * An event is only the trigger: the text always comes from the channel's history. Every new connection
 * starts with a read as well, so whatever was sent in the meantime is picked up.
 */
import { collectMessages, discord } from './inbox';
import type { Env } from './shared';

interface Context {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    setAlarm(time: number): Promise<void>;
  };
}
type Socket = WebSocket & { accept(): void };
interface GatewayEvent { op: number; d: any; s: number | null; t: string | null }

/** Discord resets the bot's token after 1000 new sessions in a day. This allows 864. */
const RECONNECT_MS = 100_000;
const GUILD_MESSAGES = 1 << 9;

export class DiscordConnection {
  private socket?: Socket;
  private ready = false;
  private acknowledged = true;
  private interval = 40_000;
  private sequence: number | null = null;
  private problem?: string;
  /** Set until everything announced so far has been read; a failed read is repeated with the next heartbeat. */
  private unread = false;
  private reading = false;
  /** The newest message Discord announced, in case its history shows it a moment later. */
  private announced = 0n;

  constructor(private ctx: Context, private env: Env) {}

  /** Connects if needed and says how it went. */
  async fetch(): Promise<Response> {
    if (!this.env.DISCORD_BOT_TOKEN || !this.env.DISCORD_CHANNEL_ID) {
      return Response.json({ connected: false, problem: 'DISCORD_BOT_TOKEN or DISCORD_CHANNEL_ID is not set.' });
    }
    if (!this.socket) await this.connect();
    for (let i = 0; i < 50 && this.socket && !this.ready; i++) await new Promise(done => setTimeout(done, 100));
    return Response.json({ connected: this.ready, problem: this.problem });
  }

  async alarm() {
    // First, so that nothing below can end the chain of alarms.
    await this.ctx.storage.setAlarm(Date.now() + this.interval);
    if (!this.socket) return this.connect();
    if (!this.acknowledged) return this.drop('Discord stopped answering heartbeats.');
    this.heartbeat();
    await this.read();
  }

  private async connect() {
    const wait = (await this.ctx.storage.get<number>('connectedAt') ?? 0) + Number(this.env.RECONNECT_MS ?? RECONNECT_MS) - Date.now();
    if (wait > 0) return this.ctx.storage.setAlarm(Date.now() + wait);
    await this.ctx.storage.put('connectedAt', Date.now());
    await this.ctx.storage.setAlarm(Date.now() + this.interval);
    try {
      const { url } = await discord<{ url: string }>(this.env, '/gateway/bot');
      const answer = await fetch(url.replace(/^ws/, 'http') + '?v=10&encoding=json', { headers: { Upgrade: 'websocket' } });
      const socket = (answer as Response & { webSocket?: Socket | null }).webSocket;
      if (!socket) throw new Error('Discord refused the connection: ' + answer.status);
      this.socket = socket;
      this.sequence = null;
      this.acknowledged = true;
      socket.addEventListener('message', event => {
        if (this.socket === socket) this.receive(JSON.parse(event.data)).catch(error => this.report(error));
      });
      socket.addEventListener('close', event => {
        if (this.socket === socket) this.drop(`Discord closed the connection: ${event.code} ${event.reason}`).catch(error => this.report(error));
      });
      socket.accept();
    } catch (error) {
      this.report(error);
    }
  }

  private async receive({ op, d, s, t }: GatewayEvent) {
    if (s != null) this.sequence = s;
    if (op === 10) {
      this.interval = d.heartbeat_interval;
      this.send(2, {
        token: this.env.DISCORD_BOT_TOKEN, intents: GUILD_MESSAGES,
        properties: { os: 'cloudflare', browser: 'analyzeforever', device: 'analyzeforever' },
      });
      await this.ctx.storage.setAlarm(Date.now() + this.interval * Math.random());
    } else if (op === 11) {
      this.acknowledged = true;
    } else if (op === 1) {
      this.heartbeat();
    } else if (op === 7 || op === 9) {
      await this.drop('Discord asked for a new connection.');
    } else if (t === 'READY') {
      this.ready = true;
      this.problem = undefined;
      this.unread = true;
      await this.read();
    } else if (t === 'MESSAGE_CREATE' && d.channel_id === this.env.DISCORD_CHANNEL_ID) {
      const id = BigInt(d.id);
      if (id > this.announced) this.announced = id;
      this.unread = true;
      await this.read();
    }
  }

  private async read() {
    if (this.reading) return;
    this.reading = true;
    try {
      while (this.unread) {
        this.unread = false;
        const newest = await collectMessages(this.env);
        if (newest < this.announced) {
          // Looked for once more with the next heartbeat; by then it is there or was deleted.
          this.announced = 0n;
          this.unread = true;
          break;
        }
      }
    } catch (error) {
      this.unread = true;
      this.report(error);
    } finally {
      this.reading = false;
    }
  }

  private heartbeat() {
    this.acknowledged = false;
    this.send(1, this.sequence);
  }

  private send(op: number, d: unknown) {
    this.socket?.send(JSON.stringify({ op, d }));
  }

  private async drop(reason: string) {
    const socket = this.socket;
    this.socket = undefined;
    this.ready = false;
    this.report(reason);
    try { socket?.close(4000); } catch { /* already closed */ }
    await this.connect();
  }

  private report(problem: unknown) {
    this.problem = problem instanceof Error ? problem.message : String(problem);
    console.error('Discord bot:', this.problem);
  }
}
