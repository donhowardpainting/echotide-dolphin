import { sha256Hex } from './crypto';
import type { Env } from './env';
import { HttpError } from './http';

export const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

/** Count one more try against `key`, and stop it if that is too many. One statement, so tries made at once are all counted. */
export async function limit(env: Env, key: string, most: number, span: number, what: string) {
  const now = Date.now(), old = now - span;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
     RETURNING count, window_start`,
  ).bind(key, now, old).first<{ count: number; window_start: number }>();
  if (!row || row.count <= most) return;
  const wait = Math.max(1, Math.ceil((row.window_start + span - now) / MINUTE));
  throw new HttpError(429, `Too many ${what}. Try again in ${wait} minute${wait === 1 ? '' : 's'}.`, { 'Retry-After': String(wait * 60) });
}

/** Who is asking, without keeping their address. */
export const ipKey = async (request: Request) => (await sha256Hex(`echotide:${request.headers.get('CF-Connecting-IP') ?? 'unknown'}`)).slice(0, 32);

/** Sessions that have run out, and counts nobody needs any more. */
export const sweep = (env: Env) => env.DB.batch([
  env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
  env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(Date.now() - DAY),
]);
